-- 15-dic-2026: la newsletter pasa a Resend y sólo con consentimiento explícito
-- (ley 25.326). Los perfiles nuevos arrancan con la newsletter apagada; se
-- prende únicamente con el switch del dashboard. No toca filas existentes.
ALTER TABLE profiles ALTER COLUMN newsletter_subscribed SET DEFAULT FALSE;
