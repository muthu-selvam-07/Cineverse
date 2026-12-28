const KEY = 'cineverse_playback_session_v1';

export function getPlaybackSessionKey(): string {
  try {
    const existing = localStorage.getItem(KEY);
    if (existing && existing.length >= 12) return existing;
    const generated = `cv_${crypto.randomUUID().replace(/-/g, '')}`;
    localStorage.setItem(KEY, generated);
    return generated;
  } catch {
    return `cv_ephemeral_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  }
}
