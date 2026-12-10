-- AVELLIX POS · 010 · Permisos por usuario y liquidación con utilidad editable
-- 1) Cada usuario puede tener su lista de permisos (si está vacía se usan los de su rol).
alter table perfiles add column if not exists permisos text[];

-- solo el administrador de la empresa (o el dueño de AVELLIX) cambia rol y permisos
create or replace function proteger_permisos() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is not null and (new.rol is distinct from old.rol or new.permisos is distinct from old.permisos) then
    if not (coalesce((select dueno from perfiles where id=auth.uid()),false)
            or ((select rol from perfiles where id=auth.uid())='admin' and old.empresa_id=(select empresa_id from perfiles where id=auth.uid()))) then
      raise exception 'Solo el administrador puede cambiar roles y permisos';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists proteger_permisos on perfiles;
create trigger proteger_permisos before update on perfiles for each row execute function proteger_permisos();

-- 2) Liquidación: utilidad y precio de las listas 1, 2 y 3 por renglón
alter table compra_items add column if not exists utilidad_nueva numeric[];
alter table compra_items add column if not exists precios_nuevos numeric[];

create or replace function generar_compra(p_compra integer) returns json language plpgsql set search_path to 'public' as $$
declare c compras; it record; tot numeric := 0; k int;
begin
  perform set_config('avellix.origen','compra '||p_compra,true);
  select * into c from compras where id = p_compra for update;
  if c.estado <> 'borrador' then raise exception 'La compra % ya está %', p_compra, c.estado; end if;
  if c.bodega_id is null then raise exception 'Falta la bodega'; end if;
  for it in select ci.*, p.costo pc from compra_items ci join productos p on p.id=ci.producto_id where ci.compra_id = p_compra loop
    update compra_items set costo_anterior = it.pc where id = it.id;
    update productos set costo = it.costo, iva = it.iva where id = it.producto_id;
    if it.utilidad_nueva is not null or it.precios_nuevos is not null then
      for k in 1..3 loop
        if coalesce(it.precios_nuevos[k],0) > 0 then
          update productos set precios[k] = it.precios_nuevos[k], utilidad[k] = 0 where id = it.producto_id;
        else
          update productos set utilidad[k] = coalesce(it.utilidad_nueva[k],0) where id = it.producto_id;
        end if;
      end loop;
    elsif coalesce(it.precio_nuevo,0) > 0 then
      update productos set precios[1] = it.precio_nuevo, utilidad[1] = 0 where id = it.producto_id;
    end if;
    update compra_items set precio1 = (select precios[1] from productos where id = it.producto_id) where id = it.id;
    perform mover_stock(it.producto_id, c.bodega_id, it.cantidad, 'compra', 'Compra '||p_compra);
    insert into producto_proveedor(producto_id,tercero_id,ultimo_costo,ultima_compra) values (it.producto_id,c.tercero_id,it.costo,now())
      on conflict (producto_id,tercero_id) do update set ultimo_costo=excluded.ultimo_costo, ultima_compra=excluded.ultima_compra;
    tot := tot + it.cantidad*it.costo*(1+it.iva/100);
  end loop;
  update compras set estado='generada', generado=now(), total=ceil(tot) where id = p_compra;
  return json_build_object('id',p_compra,'total',ceil(tot));
end $$;
