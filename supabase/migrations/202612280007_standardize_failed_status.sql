-- =============================================================================
-- CINEVERSE: Standardize processing_status values
-- Consistent lifecycle statuses:
--   awaiting_upload | uploading | processing | ready | failed
-- Preserves all existing film records.
-- =============================================================================

update public.films
set processing_status = 'failed'
where processing_status = 'errored';

alter table public.films
  drop constraint if exists films_processing_status_check;

alter table public.films
  add constraint films_processing_status_check
  check (processing_status in ('awaiting_upload', 'uploading', 'processing', 'ready', 'failed'));
