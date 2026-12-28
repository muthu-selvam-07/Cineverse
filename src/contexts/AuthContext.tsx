import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  ensureSupabaseConfigured,
  isSupabaseConfigured,
  supabase,
  uploadStorageAsset,
} from '../lib/supabase';
import type { CreatorProfile, Profile } from '../types/database';

export interface CreatorSignupPayload {
  fullName: string;
  email: string;
  password: string;
  displayName: string;
  country: string;
  state: string;
  city: string;
  bio: string;
  avatarFile?: File | null;
}

export interface BecomeCreatorPayload {
  fullName?: string;
  displayName: string;
  country: string;
  state: string;
  city: string;
  bio: string;
  avatarFile?: File | null;
}

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  creatorProfile: CreatorProfile | null;
  isLoading: boolean;
  isConfigured: boolean;
  isCreator: boolean;
  isAdmin: boolean;
  refreshAccount: () => Promise<{ profile: Profile | null; creatorProfile: CreatorProfile | null }>;
  signIn: (email: string, password: string) => Promise<{
    user: User;
    profile: Profile | null;
    creatorProfile: CreatorProfile | null;
  }>;
  signUpViewer: (payload: {
    fullName: string;
    email: string;
    password: string;
  }) => Promise<{ needsEmailConfirmation: boolean }>;
  registerCreator: (payload: CreatorSignupPayload) => Promise<{
    needsEmailConfirmation: boolean;
    creatorProfile: CreatorProfile | null;
  }>;
  completeCreatorOnboarding: (payload: BecomeCreatorPayload) => Promise<CreatorProfile>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const PENDING_CREATOR_KEY = 'cineverse_pending_creator_onboarding_v1';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [creatorProfile, setCreatorProfile] = useState<CreatorProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(isSupabaseConfigured);

  const loadAccountData = useCallback(async (userId: string) => {
    const [{ data: profileData }, { data: creatorData }, { data: adminFlag }] = await Promise.all([
      supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
      supabase.from('creator_profiles').select('*').eq('user_id', userId).maybeSingle(),
      supabase.rpc('is_current_user_admin'),
    ]);
    const nextProfile = (profileData as Profile | null) ?? null;
    const nextCreator = (creatorData as CreatorProfile | null) ?? null;
    setProfile(nextProfile);
    setCreatorProfile(nextCreator);
    setIsAdmin(Boolean(adminFlag));
    // Record throttled user activity heartbeat silently for real Active/Inactive metrics
    void Promise.resolve(supabase.rpc('record_user_heartbeat', { p_event_type: 'heartbeat' })).catch(() => {});
    return { profile: nextProfile, creatorProfile: nextCreator };
  }, []);

  const refreshAccount = useCallback(async () => {
    if (!isSupabaseConfigured || !user) {
      return { profile: null, creatorProfile: null };
    }
    return loadAccountData(user.id);
  }, [loadAccountData, user]);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setIsLoading(false);
      return;
    }

    let active = true;

    const init = async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!active) return;
        const currentSession = data.session ?? null;
        setSession(currentSession);
        setUser(currentSession?.user ?? null);
        if (currentSession?.user) {
          await loadAccountData(currentSession.user.id);
        } else {
          setProfile(null);
          setCreatorProfile(null);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };

    init();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        // Defer query slightly to avoid auth deadlock inside callback
        window.setTimeout(() => {
          if (active) {
            loadAccountData(nextSession.user.id).finally(() => {
              if (active) setIsLoading(false);
            });
          }
        }, 0);
      } else {
        setProfile(null);
        setCreatorProfile(null);
        setIsAdmin(false);
        setIsLoading(false);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadAccountData]);

  const completeCreatorOnboarding = useCallback(
    async (payload: BecomeCreatorPayload): Promise<CreatorProfile> => {
      ensureSupabaseConfigured();
      const { data: userData } = await supabase.auth.getUser();
      const currentUser = userData.user;
      if (!currentUser) {
        throw new Error('You must be signed in to complete creator setup.');
      }

      let avatarUrl: string | null = null;
      if (payload.avatarFile) {
        const uploaded = await uploadStorageAsset('avatars', currentUser.id, payload.avatarFile, 'creator-avatar');
        avatarUrl = uploaded.publicUrl;
      }

      const { data, error } = await supabase.rpc('become_creator', {
        p_display_name: payload.displayName.trim(),
        p_full_name: payload.fullName?.trim() || null,
        p_country: payload.country.trim() || null,
        p_state: payload.state.trim() || null,
        p_city: payload.city.trim() || null,
        p_bio: payload.bio.trim() || null,
        p_avatar_url: avatarUrl,
      });

      if (error) {
        throw new Error(error.message);
      }

      const created = data as CreatorProfile;
      await loadAccountData(currentUser.id);
      sessionStorage.removeItem(PENDING_CREATOR_KEY);
      return created;
    },
    [loadAccountData]
  );

  const signIn = useCallback(
    async (email: string, password: string) => {
      ensureSupabaseConfigured();
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error || !data.user) {
        throw new Error(error?.message ?? 'Invalid email or password.');
      }

      setSession(data.session);
      setUser(data.user);

      // If user previously initiated creator signup before confirming email, finish creator profile now.
      let loaded = await loadAccountData(data.user.id);
      if (!loaded.creatorProfile) {
        try {
          const pendingRaw = sessionStorage.getItem(PENDING_CREATOR_KEY);
          if (pendingRaw) {
            const pending = JSON.parse(pendingRaw) as Omit<BecomeCreatorPayload, 'avatarFile'>;
            if (pending.displayName) {
              await supabase.rpc('become_creator', {
                p_display_name: pending.displayName,
                p_full_name: pending.fullName ?? null,
                p_country: pending.country ?? null,
                p_state: pending.state ?? null,
                p_city: pending.city ?? null,
                p_bio: pending.bio ?? null,
                p_avatar_url: null,
              });
              sessionStorage.removeItem(PENDING_CREATOR_KEY);
              loaded = await loadAccountData(data.user.id);
            }
          }
        } catch {
          // ignore invalid pending draft
        }
      }

      return { user: data.user, profile: loaded.profile, creatorProfile: loaded.creatorProfile };
    },
    [loadAccountData]
  );

  const signUpViewer = useCallback(
    async (payload: { fullName: string; email: string; password: string }) => {
      ensureSupabaseConfigured();
      const { data, error } = await supabase.auth.signUp({
        email: payload.email.trim(),
        password: payload.password,
        options: {
          data: {
            full_name: payload.fullName.trim(),
          },
          emailRedirectTo: `${window.location.origin}/login`,
        },
      });
      if (error) {
        throw new Error(error.message);
      }
      if (data.session && data.user) {
        setSession(data.session);
        setUser(data.user);
        await loadAccountData(data.user.id);
        return { needsEmailConfirmation: false };
      }
      return { needsEmailConfirmation: true };
    },
    [loadAccountData]
  );

  const registerCreator = useCallback(
    async (payload: CreatorSignupPayload) => {
      ensureSupabaseConfigured();

      const { data, error } = await supabase.auth.signUp({
        email: payload.email.trim(),
        password: payload.password,
        options: {
          data: {
            full_name: payload.fullName.trim(),
          },
          emailRedirectTo: `${window.location.origin}/creator/login`,
        },
      });

      if (error) {
        throw new Error(error.message);
      }

      if (!data.session || !data.user) {
        // Save non-sensitive onboarding draft so post-confirmation login completes creator profile
        sessionStorage.setItem(
          PENDING_CREATOR_KEY,
          JSON.stringify({
            fullName: payload.fullName.trim(),
            displayName: payload.displayName.trim(),
            country: payload.country.trim(),
            state: payload.state.trim(),
            city: payload.city.trim(),
            bio: payload.bio.trim(),
          })
        );
        return { needsEmailConfirmation: true, creatorProfile: null };
      }

      setSession(data.session);
      setUser(data.user);

      const created = await completeCreatorOnboarding({
        fullName: payload.fullName,
        displayName: payload.displayName,
        country: payload.country,
        state: payload.state,
        city: payload.city,
        bio: payload.bio,
        avatarFile: payload.avatarFile,
      });

      return { needsEmailConfirmation: false, creatorProfile: created };
    },
    [completeCreatorOnboarding]
  );

  const signOut = useCallback(async () => {
    if (isSupabaseConfigured) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setUser(null);
    setProfile(null);
    setCreatorProfile(null);
    setIsAdmin(false);
  }, []);

  const isCreator = Boolean(creatorProfile && (profile?.role === 'creator' || profile?.role === 'admin' || creatorProfile.id));

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        profile,
        creatorProfile,
        isLoading,
        isConfigured: isSupabaseConfigured,
        isCreator,
        isAdmin,
        refreshAccount,
        signIn,
        signUpViewer,
        registerCreator,
        completeCreatorOnboarding,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
