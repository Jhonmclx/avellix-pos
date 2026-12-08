-- AVELLIX POS · 004 · Liquidación de facturas: precio 1 nuevo por artículo
-- En cada renglón de la compra se puede poner el precio de venta nuevo. Al generar la compra
-- se actualizan costo, IVA y (si se escribió) el precio 1 del artículo.
alter table compra_items add column if not exists precio_nuevo numeric;

create or replace function generar_compra(p_compra integer) returns json language plpgsql set search_path to 'public' as $$
declare c compras; it record; tot numeric := 0;
begin
  perform set_config('avellix.origen','compra '||p_compra,true);
  select * into c from compras where id = p_compra for update;
  if c.estado <> 'borrador' then raise exception 'La compra % ya está %', p_compra, c.estado; end if;
  if c.bodega_id is null then raise exception 'Falta la bodega'; end if;
  for it in select ci.*, p.costo pc from compra_items ci join productos p on p.id=ci.producto_id where ci.compra_id = p_compra loop
    update compra_items set costo_anterior = it.pc where id = it.id;
    update productos set costo = it.costo, iva = it.iva where id = it.producto_id;
    if coalesce(it.precio_nuevo,0) > 0 then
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
