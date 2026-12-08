-- AVELLIX POS · 005 · Que siempre sea rápida
-- Índices para las consultas que más se usan y permisos que se calculan una sola vez por consulta.
create index if not exists productos_actualizado on productos(actualizado);
create index if not exists productos_nombre on productos(nombre);
create index if not exists ventas_fecha on ventas(fecha);
create index if not exists ventas_turno on ventas(turno_id);
create index if not exists ventas_cliente on ventas(cliente_id);
create index if not exists venta_items_venta on venta_items(venta_id);
create index if not exists venta_items_producto on venta_items(producto_id);
create index if not exists movimientos_producto_fecha on movimientos(producto_id, fecha);
create index if not exists movimientos_fecha on movimientos(fecha);
create index if not exists compra_items_compra on compra_items(compra_id);
create index if not exists compras_creado on compras(creado);
create index if not exists existencias_bodega on existencias(bodega_id);
create index if not exists pedidos_estado_bodega on pedidos(estado, bodega_id);
create index if not exists pedido_items_pedido on pedido_items(pedido_id);
create index if not exists traslados_doc on traslados(doc_id);
create index if not exists abonos_cliente on abonos(cliente_id);
create index if not exists precio_historial_producto on precio_historial(producto_id);

-- Permisos: (select mi_rol()) se evalúa una vez por consulta y no una vez por cada fila.
do $$ declare t text; begin
  for t in select tablename from pg_policies where schemaname='public' and policyname='usuarios aprobados' loop
    execute format('drop policy "usuarios aprobados" on %I', t);
    execute format($p$create policy "usuarios aprobados" on %I for all to authenticated
      using ((select mi_rol()) = any (array['admin','compras','cajero'])) with check ((select mi_rol()) = any (array['admin','compras','cajero']))$p$, t);
  end loop;
end $$;
analyze;
