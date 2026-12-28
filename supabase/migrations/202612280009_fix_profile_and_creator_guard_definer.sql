-- Fix SECURITY DEFINER on guard_profile_columns & guard_creator_profile_columns
-- Without SECURITY DEFINER, authenticated users updating their own profile or
-- creator_profile hit "permission denied for schema private" when the trigger
-- called private.is_end_user_request().

CREATE OR REPLACE FUNCTION private.guard_profile_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF private.is_end_user_request()
     AND current_setting('app.internal_profile_update', true) IS DISTINCT FROM 'on'
     AND NOT private.is_owner_admin() THEN
    IF tg_op = 'INSERT' AND new.role <> 'viewer' THEN
      RAISE EXCEPTION 'Role escalation is not permitted.';
    END IF;
    IF tg_op = 'UPDATE' AND new.role IS DISTINCT FROM old.role THEN
      RAISE EXCEPTION 'Cannot modify role directly.';
    END IF;
  END IF;
  RETURN new;
END;
$function$;

CREATE OR REPLACE FUNCTION private.guard_creator_profile_columns()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
BEGIN
  IF private.is_end_user_request()
     AND NOT private.is_owner_admin() THEN
    IF tg_op = 'INSERT' THEN
      new.is_verified := false;
      new.followers_count := 0;
      new.films_count := 0;
    ELSE
      new.is_verified := old.is_verified;
      new.followers_count := old.followers_count;
      new.films_count := old.films_count;
      new.user_id := old.user_id;
    END IF;
  END IF;
  RETURN new;
END;
$function$;
