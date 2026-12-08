-- AVELLIX POS · 002 · Todo lo que tiene Starlap y más
-- Pedidos de vendedores, pago mixto con medios configurables, vendedores, cajas con
-- resolución DIAN y alertas, 6 listas de precio, impuestos IBUA/INC, artículos compuestos,
-- proveedores por artículo, historial de cambios de precio, traslados como documento,
-- cupo de crédito, retenciones y cuentas por pagar.
-- Se puede ejecutar más de una vez.

-- ---------- Productos ----------
alter table productos
  add column if not exists ibua numeric not null default 0,
  add column if not exists inc numeric not null default 0,
  add column if not exists aproxima boolean not null default true,
  add column if not exists tipo_costo text not null default 'antes',
  add column if not exists ubicacion text,
  add column if not exists vence date,
  add column if not exists auditable boolean not null default false,
  add column if not exists embalaje_unidad text,
  add column if not exists embalaje_cant numeric not null default 1,
  add column if not exists peso_kg numeric not null default 0,
  add column if not exists codigo_visual text,
  add column if not exists stock_max numeric not null default 0;

update productos set utilidad = utilidad || array_fill(0::numeric, array[6-coalesce(array_length(utilidad,1),0)])
  where coalesce(array_length(utilidad,1),0) < 6;
update productos set precios = precios || array_fill(0::numeric, array[6-coalesce(array_length(precios,1),0)])
  where coalesce(array_length(precios,1),0) < 6;

create or replace function recalcular_precios() returns trigger language plpgsql set search_path to 'public' as $$
declare i int; v numeric;
begin
  for i in 1..6 loop
    if coalesce(new.utilidad[i],0) > 0 then
      v := new.costo*(1+new.iva/100)*(1+new.utilidad[i]/100) + coalesce(new.ibua,0) + coalesce(new.inc,0);
      new.precios[i] := case when coalesce(new.aproxima,true) then ceil(v/100)*100 else ceil(v) end;
    end if;
  end loop;
  new.actualizado := now();
  return new;
end $$;

-- Historial de cambios de costo y precio (informe "Cambio de precios" + etiquetas de góndola)
create table if not exists precio_historial(
  id bigserial primary key,
  producto_id int not null references productos(id) on delete cascade,
  costo_ant numeric, costo_nuevo numeric,
  precios_ant numeric[], precios_nuevos numeric[],
  origen text, usuario uuid default auth.uid(), fecha timestamptz not null default now(),
  etiqueta_impresa boolean not null default false);
create index if not exists precio_historial_fecha on precio_historial(fecha desc);

create or replace function registrar_cambio_precio() returns trigger language plpgsql set search_path to 'public' as $$
begin
  if old.costo is distinct from new.costo or old.precios is distinct from new.precios then
    insert into precio_historial(producto_id,costo_ant,costo_nuevo,precios_ant,precios_nuevos,origen)
    values (new.id,old.costo,new.costo,old.precios,new.precios,coalesce(nullif(current_setting('avellix.origen',true),''),'manual'));
  end if;
  return new;
end $$;
drop trigger if exists productos_historial on productos;
create trigger productos_historial after update on productos for each row execute function registrar_cambio_precio();

-- Proveedores por artículo
create table if not exists producto_proveedor(
  producto_id int references productos(id) on delete cascade,
  tercero_id int references terceros(id) on delete cascade,
  ultimo_costo numeric, ultima_compra timestamptz,
  primary key(producto_id,tercero_id));

-- Artículos compuestos (canastas, combos, packs): al venderlos se descuentan los componentes
create table if not exists producto_componentes(
  kit_id int references productos(id) on delete cascade,
  componente_id int references productos(id) on delete restrict,
  cantidad numeric not null check (cantidad>0),
  primary key(kit_id,componente_id),
  check (kit_id<>componente_id));

-- ---------- Terceros (datos para factura electrónica y crédito) ----------
alter table terceros
  add column if not exists tipo_doc text not null default 'CC',
  add column if not exists dv text,
  add column if not exists tipo_persona text not null default 'natural',
  add column if not exists departamento text,
  add column if not exists municipio text,
  add column if not exists regimen text,
  add column if not exists factura_electronica boolean not null default false,
  add column if not exists cupo_credito numeric not null default 0,
  add column if not exists plazo_dias int not null default 30;

-- ---------- Vendedores ----------
create table if not exists vendedores(
  id serial primary key, nombre text not null, documento text unique, telefono text,
  comision numeric not null default 0, activo boolean not null default true);

-- ---------- Medios de pago con tecla de acceso ----------
create table if not exists medios_pago(
  id serial primary key, nombre text not null unique, tecla text, tipo text not null default 'otro'
  check (tipo in ('efectivo','credito','otro')), visible boolean not null default true,
  permite_cambio boolean not null default false, orden int not null default 0, activo boolean not null default true);
insert into medios_pago(nombre,tecla,tipo,permite_cambio,orden) values
 ('Efectivo','E','efectivo',true,1),('Tarjeta débito','D','otro',false,2),('Tarjeta crédito','T','otro',false,3),
 ('Transferencia','R','otro',false,4),('Nequi','N','otro',false,5),('Daviplata','V','otro',false,6),
 ('Bono / vale','B','otro',false,7),('Crédito','C','credito',false,8)
on conflict (nombre) do nothing;

create table if not exists venta_pagos(
  id serial primary key, venta_id int not null references ventas(id) on delete cascade,
  medio text not null, valor numeric not null);
create index if not exists venta_pagos_venta on venta_pagos(venta_id);

-- ---------- Cajas y resoluciones DIAN ----------
create table if not exists cajas(
  id serial primary key, numero int not null unique, equipo text, bodega_id int references bodegas(id),
  prefijo text, resolucion text, fecha_resolucion date, vigencia date,
  rango_desde bigint, rango_hasta bigint, actual bigint, activa boolean not null default true);

alter table ventas
  add column if not exists vendedor_id int references vendedores(id),
  add column if not exists pedido_id int,
  add column if not exists caja_id int references cajas(id),
  add column if not exists prefijo text,
  add column if not exists numero bigint;

-- ---------- Pedidos (preventa de vendedores que se factura en caja) ----------
create sequence if not exists pedido_consecutivo;
create table if not exists pedidos(
  id serial primary key, consecutivo int not null default nextval('pedido_consecutivo'),
  bodega_id int references bodegas(id), cliente_id int references terceros(id), vendedor_id int references vendedores(id),
  estado text not null default 'pendiente' check (estado in ('pendiente','facturado','anulado')),
  total numeric not null default 0, nota text, creado_por uuid default auth.uid(),
  fecha timestamptz not null default now(), venta_id int references ventas(id));
create table if not exists pedido_items(
  id serial primary key, pedido_id int not null references pedidos(id) on delete cascade,
  producto_id int references productos(id), nombre text, cantidad numeric not null, precio numeric not null, iva numeric not null default 0);

-- ---------- Traslados como documento ----------
create table if not exists traslado_docs(
  id serial primary key, origen int references bodegas(id), destino int references bodegas(id),
  nota text, valor numeric not null default 0, usuario uuid default auth.uid(), fecha timestamptz not null default now());
alter table traslados add column if not exists doc_id int references traslado_docs(id), add column if not exists costo numeric;

-- ---------- Impuestos y retenciones ----------
create table if not exists tarifas(
  id serial primary key, descripcion text not null, tipo text not null default 'iva' check (tipo in ('iva','inc','ibua','icui')),
  porcentaje numeric not null default 0, visible boolean not null default true);
insert into tarifas(descripcion,tipo,porcentaje)
select * from (values ('Excluido','iva',0),('IVA 5%','iva',5),('IVA 19%','iva',19),('INC 8%','inc',8)) v
where not exists (select 1 from tarifas);

create table if not exists retenciones(
  id serial primary key, descripcion text not null, tipo text not null check (tipo in ('fuente','ica','iva')),
  porcentaje numeric not null, base_minima numeric not null default 0, activa boolean not null default true);
insert into retenciones(descripcion,tipo,porcentaje,base_minima)
select * from (values ('Retefuente compras 2.5%','fuente',2.5,0),('ReteICA 0.414%','ica',0.414,0),('ReteIVA 15%','iva',15,0)) v
where not exists (select 1 from retenciones);

alter table compras
  add column if not exists fecha_factura date,
  add column if not exists vence date,
  add column if not exists retefuente numeric not null default 0,
  add column if not exists reteica numeric not null default 0,
  add column if not exists reteiva numeric not null default 0,
  add column if not exists pagado numeric not null default 0;

create table if not exists pagos_proveedor(
  id serial primary key, compra_id int not null references compras(id) on delete cascade,
  valor numeric not null, medio text not null default 'Transferencia', nota text,
  usuario uuid default auth.uid(), fecha timestamptz not null default now());

-- ---------- Permisos (mismo criterio del resto: usuarios aprobados) ----------
do $$ declare t text; begin
  foreach t in array array['precio_historial','producto_proveedor','producto_componentes','vendedores','medios_pago',
    'venta_pagos','cajas','pedidos','pedido_items','traslado_docs','tarifas','retenciones','pagos_proveedor'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "usuarios aprobados" on %I', t);
    execute format($p$create policy "usuarios aprobados" on %I for all to authenticated
      using (mi_rol() = any (array['admin','compras','cajero'])) with check (mi_rol() = any (array['admin','compras','cajero']))$p$, t);
  end loop;
end $$;

-- ---------- Cartera: lo fiado sale de los pagos "Crédito" ----------
drop view if exists cartera;
create view cartera with (security_invoker = true) as
select t.id cliente_id, t.nit, t.nombre, t.telefono, t.cupo_credito, t.plazo_dias,
  coalesce((select sum(vp.valor) from venta_pagos vp join ventas v on v.id=vp.venta_id
            where v.cliente_id=t.id and v.estado='activa' and (vp.medio='Crédito' or vp.medio in (select nombre from medios_pago where tipo='credito'))),0)
  + coalesce((select sum(v.total) from ventas v where v.cliente_id=t.id and v.estado='activa' and v.forma_pago='Crédito'
            and not exists (select 1 from venta_pagos vp where vp.venta_id=v.id)),0) as debe,
  coalesce((select sum(a.valor) from abonos a where a.cliente_id=t.id),0) as abonado
from terceros t;

-- ---------- Descuento de inventario con artículos compuestos ----------
create or replace function mover_stock(p_producto int, p_bodega int, p_cant numeric, p_tipo text, p_ref text)
returns void language plpgsql set search_path to 'public' as $$
declare c record;
begin
  if exists (select 1 from producto_componentes where kit_id=p_producto) then
    for c in select * from producto_componentes where kit_id=p_producto loop
      perform mover_stock(c.componente_id, p_bodega, p_cant*c.cantidad, p_tipo, p_ref);
    end loop;
    return;
  end if;
  insert into existencias(producto_id,bodega_id,cantidad) values (p_producto,p_bodega,p_cant)
  on conflict (producto_id,bodega_id) do update set cantidad = existencias.cantidad + p_cant;
  insert into movimientos(producto_id,bodega_id,tipo,cantidad,referencia) values (p_producto,p_bodega,p_tipo,p_cant,p_ref);
end $$;

-- ---------- Venta: pago mixto, vendedor, pedido, caja con numeración, cupo de crédito ----------
create or replace function registrar_venta(p jsonb) returns json language plpgsql set search_path to 'public' as $$
declare v_id int; v_cons int; it jsonb; pg jsonb; sub numeric := 0; bruto numeric := 0; tot numeric;
  dsc numeric := coalesce((p->>'descuento')::numeric,0); bod int := (p->>'bodega_id')::int; pc numeric;
  uid uuid := nullif(p->>'client_uuid','')::uuid; cli int := nullif(p->>'cliente_id','')::int;
  fp text := coalesce(p->>'forma_pago','Efectivo'); tur int; pagos jsonb; credito numeric := 0;
  cupo numeric; saldo numeric; cj cajas; v_num bigint; v_pref text;
begin
  if uid is not null then
    select id, consecutivo, total into v_id, v_cons, tot from ventas where client_uuid = uid;
    if v_id is not null then return json_build_object('id',v_id,'consecutivo',v_cons,'total',tot,'repetida',true); end if;
  end if;
  tur := turno_actual(bod);
  if tur is null and not coalesce((p->>'offline')::boolean,false) then raise exception 'Abra un turno de caja antes de vender'; end if;
  for it in select * from jsonb_array_elements(p->'items') loop
    bruto := bruto + (it->>'cantidad')::numeric * (it->>'precio')::numeric;
    sub := sub + (it->>'cantidad')::numeric * (it->>'precio')::numeric / (1 + (it->>'iva')::numeric/100);
  end loop;
  tot := bruto - dsc;
  pagos := coalesce(nullif(p->'pagos','null'::jsonb), jsonb_build_array(jsonb_build_object('medio',fp,'valor',tot)));
  if jsonb_array_length(pagos) > 1 then fp := 'Mixto'; else fp := pagos->0->>'medio'; end if;
  select coalesce(sum((x->>'valor')::numeric),0) into credito from jsonb_array_elements(pagos) x where x->>'medio'='Crédito' or x->>'medio' in (select nombre from medios_pago where tipo='credito');
  if abs((select coalesce(sum((x->>'valor')::numeric),0) from jsonb_array_elements(pagos) x) - tot) > 1 then
    raise exception 'Los pagos no suman el total de la venta'; end if;
  if credito > 0 then
    if cli is null then raise exception 'Una venta a crédito necesita cliente'; end if;
    select cupo_credito into cupo from terceros where id=cli;
    select debe-abonado into saldo from cartera where cliente_id=cli;
    if coalesce(cupo,0) > 0 and coalesce(saldo,0) + credito > cupo then
      raise exception 'Supera el cupo de crédito del cliente (cupo %, saldo %)', cupo, saldo; end if;
  end if;
  if nullif(p->>'caja_id','') is not null then
    update cajas set actual = coalesce(actual, rango_desde - 1, 0) + 1 where id=(p->>'caja_id')::int returning * into cj;
    v_num := cj.actual; v_pref := cj.prefijo;
  end if;
  v_cons := nextval('venta_consecutivo');
  insert into ventas(consecutivo,bodega_id,cliente_id,subtotal,iva,descuento,total,forma_pago,recibido,cambio,turno_id,client_uuid,offline,fecha,
                     vendedor_id,pedido_id,caja_id,prefijo,numero)
  values (v_cons,bod,cli,round(sub),round(bruto-sub),dsc,tot,fp,(p->>'recibido')::numeric,greatest((p->>'recibido')::numeric - tot,0),tur,uid,
          coalesce((p->>'offline')::boolean,false),coalesce((p->>'fecha')::timestamptz,now()),
          nullif(p->>'vendedor_id','')::int,nullif(p->>'pedido_id','')::int,cj.id,v_pref,v_num)
  returning id into v_id;
  for pg in select * from jsonb_array_elements(pagos) loop
    if (pg->>'valor')::numeric <> 0 then insert into venta_pagos(venta_id,medio,valor) values (v_id,pg->>'medio',(pg->>'valor')::numeric); end if;
  end loop;
  for it in select * from jsonb_array_elements(p->'items') loop
    select costo into pc from productos where id = (it->>'producto_id')::int;
    insert into venta_items(venta_id,producto_id,nombre,cantidad,precio,iva,costo)
    values (v_id,(it->>'producto_id')::int,it->>'nombre',(it->>'cantidad')::numeric,(it->>'precio')::numeric,(it->>'iva')::numeric,pc);
    perform mover_stock((it->>'producto_id')::int, bod, -(it->>'cantidad')::numeric, 'venta', 'Venta '||v_cons);
  end loop;
  if nullif(p->>'pedido_id','') is not null then
    update pedidos set estado='facturado', venta_id=v_id where id=(p->>'pedido_id')::int;
  end if;
  return json_build_object('id',v_id,'consecutivo',v_cons,'total',tot,'prefijo',v_pref,'numero',v_num);
end $$;

create or replace function anular_venta(p_id integer) returns void language plpgsql set search_path to 'public' as $$
declare v ventas; it record;
begin
  if (select rol from perfiles where id = auth.uid()) <> 'admin' then raise exception 'Solo un administrador puede anular'; end if;
  select * into v from ventas where id = p_id for update;
  if v.estado = 'anulada' then return; end if;
  for it in select * from venta_items where venta_id = p_id loop
    perform mover_stock(it.producto_id, v.bodega_id, it.cantidad, 'anulación', 'Venta '||v.consecutivo);
  end loop;
  update ventas set estado='anulada' where id = p_id;
  if v.pedido_id is not null then update pedidos set estado='pendiente', venta_id=null where id=v.pedido_id; end if;
end $$;

create or replace function devolver(p_venta integer, p_items jsonb, p_motivo text) returns json language plpgsql set search_path to 'public' as $$
declare v ventas; d_id int; it jsonb; tot numeric := 0; vend numeric; ya numeric;
begin
  select * into v from ventas where id=p_venta;
  if v.estado<>'activa' then raise exception 'La venta está anulada'; end if;
  insert into devoluciones(venta_id,bodega_id,total,motivo,turno_id) values (p_venta,v.bodega_id,0,p_motivo,turno_actual(v.bodega_id)) returning id into d_id;
  for it in select * from jsonb_array_elements(p_items) loop
    select sum(cantidad) into vend from venta_items where venta_id=p_venta and producto_id=(it->>'producto_id')::int;
    select coalesce(sum(di.cantidad),0) into ya from devolucion_items di join devoluciones d on d.id=di.devolucion_id
      where d.venta_id=p_venta and di.producto_id=(it->>'producto_id')::int and d.id<>d_id;
    if (it->>'cantidad')::numeric > coalesce(vend,0)-ya then raise exception 'Cantidad a devolver mayor a la vendida'; end if;
    insert into devolucion_items(devolucion_id,producto_id,cantidad,precio) values (d_id,(it->>'producto_id')::int,(it->>'cantidad')::numeric,(it->>'precio')::numeric);
    perform mover_stock((it->>'producto_id')::int, v.bodega_id, (it->>'cantidad')::numeric, 'devolución', 'NC '||d_id||' venta '||v.consecutivo);
    tot := tot + (it->>'cantidad')::numeric*(it->>'precio')::numeric;
  end loop;
  update devoluciones set total=tot where id=d_id;
  return json_build_object('nota',d_id,'total',tot);
end $$;

-- Cierre Z: las formas de pago salen de los pagos (cuenta bien el pago mixto)
create or replace function cerrar_turno(p_turno integer, p_contado numeric) returns jsonb language plpgsql set search_path to 'public' as $$
declare t turnos; r jsonb; efe numeric; ab numeric; ing numeric; egr numeric; dev numeric;
begin
  select * into t from turnos where id=p_turno for update;
  if t.estado<>'abierto' then raise exception 'El turno ya está cerrado'; end if;
  if t.cajero<>auth.uid() and mi_rol()<>'admin' then raise exception 'Solo el cajero o un administrador puede cerrarlo'; end if;
  with pagos as (
    select vp.medio, vp.valor from venta_pagos vp join ventas v on v.id=vp.venta_id where v.turno_id=p_turno and v.estado='activa'
    union all
    select v.forma_pago, v.total from ventas v where v.turno_id=p_turno and v.estado='activa' and not exists (select 1 from venta_pagos vp where vp.venta_id=v.id))
  select coalesce(jsonb_object_agg(medio, s),'{}'), coalesce(sum(s) filter (where medio='Efectivo'),0) into r, efe
  from (select medio, sum(valor) s from pagos group by 1) x;
  select coalesce(sum(valor),0) into ab from abonos where turno_id=p_turno and forma_pago='Efectivo';
  select coalesce(sum(valor) filter (where tipo='ingreso'),0), coalesce(sum(valor) filter (where tipo='egreso'),0) into ing, egr from caja_movimientos where turno_id=p_turno;
  select coalesce(sum(total),0) into dev from devoluciones where turno_id=p_turno;
  r := jsonb_build_object('formas',r,'ventas',(select count(*) from ventas where turno_id=p_turno and estado='activa'),
    'total',(select coalesce(sum(total),0) from ventas where turno_id=p_turno and estado='activa'),
    'base',t.base,'efectivo_ventas',efe,'abonos',ab,'ingresos',ing,'egresos',egr,'devoluciones',dev,
    'esperado',t.base+efe+ab+ing-egr-dev,'contado',p_contado,'diferencia',p_contado-(t.base+efe+ab+ing-egr-dev));
  update turnos set estado='cerrado', cerrado=now(), contado=p_contado, resumen=r where id=p_turno;
  return r;
end $$;

-- Compra: también guarda el proveedor de cada artículo y marca el origen del cambio de precio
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
    update compra_items set precio1 = (select precios[1] from productos where id = it.producto_id) where id = it.id;
    perform mover_stock(it.producto_id, c.bodega_id, it.cantidad, 'compra', 'Compra '||p_compra);
    insert into producto_proveedor(producto_id,tercero_id,ultimo_costo,ultima_compra) values (it.producto_id,c.tercero_id,it.costo,now())
      on conflict (producto_id,tercero_id) do update set ultimo_costo=excluded.ultimo_costo, ultima_compra=excluded.ultima_compra;
    tot := tot + it.cantidad*it.costo*(1+it.iva/100);
  end loop;
  update compras set estado='generada', generado=now(), total=ceil(tot) where id = p_compra;
  return json_build_object('id',p_compra,'total',ceil(tot));
end $$;

-- Traslado de varios artículos en un solo documento numerado
create or replace function trasladar_doc(p_origen int, p_destino int, p_items jsonb, p_nota text) returns json
language plpgsql set search_path to 'public' as $$
declare d int; it jsonb; c numeric; val numeric := 0;
begin
  if p_origen = p_destino then raise exception 'Elija sedes distintas'; end if;
  insert into traslado_docs(origen,destino,nota) values (p_origen,p_destino,p_nota) returning id into d;
  for it in select * from jsonb_array_elements(p_items) loop
    select costo*(1+iva/100) into c from productos where id=(it->>'producto_id')::int;
    perform mover_stock((it->>'producto_id')::int, p_origen, -(it->>'cantidad')::numeric, 'traslado', 'Traslado '||d||' a bodega '||p_destino);
    perform mover_stock((it->>'producto_id')::int, p_destino, (it->>'cantidad')::numeric, 'traslado', 'Traslado '||d||' de bodega '||p_origen);
    insert into traslados(origen,destino,producto_id,cantidad,doc_id,costo) values (p_origen,p_destino,(it->>'producto_id')::int,(it->>'cantidad')::numeric,d,c);
    val := val + coalesce(c,0)*(it->>'cantidad')::numeric;
  end loop;
  update traslado_docs set valor=round(val) where id=d;
  return json_build_object('id',d,'valor',round(val));
end $$;

-- Pedidos en vivo para la caja
do $$ begin
  begin alter publication supabase_realtime add table pedidos; exception when others then null; end;
end $$;
