-- Explicit newsletter consent (Ley 25.326).
--
-- New profiles default to opted out. This does not UPDATE existing rows:
-- whoever is already true or false keeps that value.
-- newsletter_consent_at is when the person opted in. NULL until they do.
-- Nullable, no default: ADD COLUMN does not rewrite the table.
--
-- Apply manually in the Supabase SQL editor BEFORE deploying the app change.
-- The app writes this column in a separate update and does not SELECT it in
-- the profile column list, so a missing column does not 404 every profile.
-- The flag itself still has to be saved; new inserts set newsletter_subscribed
-- explicitly (false unless the signup checkbox was checked).

ALTER TABLE public.profiles
  ALTER COLUMN newsletter_subscribed SET DEFAULT FALSE;

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS newsletter_consent_at TIMESTAMPTZ;
