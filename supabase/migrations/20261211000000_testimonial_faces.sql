-- Cabeza recortada para la pizarra de testimonios de la landing.
-- Cuando un builder deja su testimonio, un job en segundo plano mira su foto
-- de perfil: si hay una cara real, genera la cabeza sobre fondo plano, le saca
-- el fondo y la sube a storage (assets/<user_id>/testimonial-face/...).
-- La pizarra sigue mostrando solo aprobados + destacados; esto deja la cara
-- lista para cuando se aprueba.
--
-- Columnas sueltas (sin tabla nueva): la landing las lee en una consulta
-- aparte que tolera que la migración no esté aplicada todavía.

alter table public.testimonials
  add column if not exists face_status text
    check (face_status in ('processing', 'ready', 'no_face', 'failed', 'hidden')),
  add column if not exists face_url text,
  add column if not exists face_width int,
  add column if not exists face_height int,
  -- Foto de perfil con la que se generó: si no cambió, no se regenera.
  add column if not exists face_source text,
  add column if not exists face_note text,
  add column if not exists face_updated_at timestamptz;
