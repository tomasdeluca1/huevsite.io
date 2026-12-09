-- Bucket 'assets': un usuario autenticado solo puede subir dentro de su carpeta
-- (<auth.uid()>/...). Antes cualquier sesión podía escribir en la carpeta de otro
-- usuario o en la raíz del bucket público. upload-asset.ts y generate-subsite ya
-- suben a `${user.id}/...`, así que no cambia nada para el uso normal.

DROP POLICY IF EXISTS "Usuarios autenticados pueden subir imágenes" ON storage.objects;
CREATE POLICY "Usuarios autenticados pueden subir imágenes" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'assets' AND
    (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Usuarios pueden actualizar sus propios archivos" ON storage.objects;
CREATE POLICY "Usuarios pueden actualizar sus propios archivos" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'assets' AND
    (storage.foldername(name))[1] = auth.uid()::text
  )
  WITH CHECK (
    bucket_id = 'assets' AND
    (storage.foldername(name))[1] = auth.uid()::text
  );

DROP POLICY IF EXISTS "Usuarios pueden borrar sus propios archivos" ON storage.objects;
CREATE POLICY "Usuarios pueden borrar sus propios archivos" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'assets' AND
    (storage.foldername(name))[1] = auth.uid()::text
  );
