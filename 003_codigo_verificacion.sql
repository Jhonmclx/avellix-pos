-- AVELLIX POS · 003 · Código de verificación (app autenticadora) obligatorio
-- Sin el código de 6 dígitos la sesión queda en nivel aal1 y mi_rol() devuelve null:
-- todas las políticas de las tablas niegan el acceso aunque la clave sea correcta.
create or replace function mi_rol() returns text language sql stable security definer set search_path to 'public' as $$
  select rol from perfiles where id = auth.uid() and coalesce(auth.jwt()->>'aal','aal1') = 'aal2'
$$;
