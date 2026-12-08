-- AVELLIX POS · 003 · (revertido) El código con app autenticadora se quitó a pedido del dueño.
-- mi_rol() vuelve a no exigir aal2.
create or replace function mi_rol() returns text language sql stable security definer set search_path to 'public' as $$
  select rol from perfiles where id = auth.uid()
$$;
