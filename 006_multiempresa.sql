-- 006: AVELLIX para varios supermercados.
-- Cada usuario pertenece a una empresa (supermercado). Cada registro lleva empresa_id y la base de datos
-- solo deja ver y cambiar lo de la empresa del usuario. Una empresa suspendida (activa=false) no ve nada.
-- El "dueño" de AVELLIX crea empresas, aprueba usuarios de cualquier empresa y puede entrar a una para dar soporte.

create table if not exists empresas(
  id serial primary key,
  nombre text not null,
  nit text,
  codigo text not null unique,            -- código que usa el personal del supermercado para registrarse
  plan text not null default 'supermercado',
  activa boolean not null default true,
  contacto text, telefono text, email text, notas text,
  creado timestamptz not null default now()
);
insert into empresas(id,nombre,codigo) values (1,'SUPERMERCADO DE PRUEBA','PRUEBA') on conflict (id) do nothing;
select setval(pg_get_serial_sequence('empresas','id'),greatest((select max(id) from empresas),1));

alter table perfiles add column if not exists empresa_id int references empresas(id);
alter table perfiles add column if not exists dueno boolean not null default false;
update perfiles set empresa_id=1 where empresa_id is null;
update perfiles set dueno=true where rol='admin' and id in (select id from auth.users where email='jhonmclx22@gmail.com');

create or replace function mi_empresa() returns int language sql stable security definer set search_path=public as $$
  select p.empresa_id from perfiles p join empresas e on e.id=p.empresa_id where p.id=auth.uid() and e.activa
$$;
create or replace function soy_dueno() returns boolean language sql stable security definer set search_path=public as $$
  select coalesce((select dueno from perfiles where id=auth.uid()),false)
$$;
-- el rol solo cuenta si la empresa está activa
create or replace function mi_rol() returns text language sql stable security definer set search_path=public as $$
  select case when p.dueno then p.rol when e.activa then p.rol else 'suspendido' end
  from perfiles p left join empresas e on e.id=p.empresa_id where p.id=auth.uid()
$$;

-- empresa_id en todas las tablas de datos
do $$
declare t text;
begin
  foreach t in array array['abonos','ajustes','bodegas','caja_movimientos','cajas','categorias','codigos','compra_items','compras','config',
    'devolucion_items','devoluciones','existencias','medios_pago','movimientos','pagos_proveedor','pedido_items','pedidos','precio_historial',
    'producto_componentes','producto_proveedor','productos','promociones','retenciones','tarifas','terceros','traslado_docs','traslados',
    'turnos','vendedores','venta_items','venta_pagos','ventas'] loop
    execute format('alter table %I add column if not exists empresa_id int references empresas(id) on delete cascade',t);
    execute format('update %I set empresa_id=1 where empresa_id is null',t);
    execute format('alter table %I alter column empresa_id set default mi_empresa()',t);
    execute format('alter table %I alter column empresa_id set not null',t);
    execute format('create index if not exists %I on %I(empresa_id)',t||'_empresa',t);
    execute format('drop policy if exists "usuarios aprobados" on %I',t);
    execute format('drop policy if exists "por empresa" on %I',t);
    execute format($p$create policy "por empresa" on %I for all to authenticated
      using (empresa_id=(select mi_empresa()) and (select mi_rol()) in ('admin','compras','cajero'))
      with check (empresa_id=(select mi_empresa()) and (select mi_rol()) in ('admin','compras','cajero'))$p$,t);
  end loop;
end $$;

-- lo que antes era único en todo el sistema ahora es único dentro de cada empresa
alter table bodegas drop constraint if exists bodegas_nombre_key;        alter table bodegas add constraint bodegas_nombre_key unique(empresa_id,nombre);
alter table categorias drop constraint if exists categorias_nombre_key;  alter table categorias add constraint categorias_nombre_key unique(empresa_id,nombre);
alter table terceros drop constraint if exists terceros_nit_key;        alter table terceros add constraint terceros_nit_key unique(empresa_id,nit);
alter table vendedores drop constraint if exists vendedores_documento_key; alter table vendedores add constraint vendedores_documento_key unique(empresa_id,documento);
alter table medios_pago drop constraint if exists medios_pago_nombre_key; alter table medios_pago add constraint medios_pago_nombre_key unique(empresa_id,nombre);
alter table cajas drop constraint if exists cajas_numero_key;           alter table cajas add constraint cajas_numero_key unique(empresa_id,numero);
alter table codigos drop constraint if exists codigos_pkey;             alter table codigos add constraint codigos_pkey primary key(empresa_id,codigo);
alter table config drop constraint if exists config_pkey;               alter table config add constraint config_pkey primary key(empresa_id,clave);

-- la vista de cartera respeta los permisos de quien consulta
alter view cartera set (security_invoker = true);

-- empresas: cada quien ve la suya; el dueño ve y maneja todas
alter table empresas enable row level security;
drop policy if exists "ver empresa" on empresas;
drop policy if exists "dueno empresas" on empresas;
create policy "ver empresa" on empresas for select to authenticated using (id=(select mi_empresa()) or (select soy_dueno()));
create policy "dueno empresas" on empresas for all to authenticated using ((select soy_dueno())) with check ((select soy_dueno()));

-- perfiles: cada quien ve el suyo y los de su empresa; el admin de la empresa edita los de su empresa; el dueño todos
drop policy if exists "ver perfiles" on perfiles;
drop policy if exists "admin edita perfiles" on perfiles;
create policy "ver perfiles" on perfiles for select to authenticated
  using (id=auth.uid() or empresa_id=(select mi_empresa()) or (select soy_dueno()));
create policy "admin edita perfiles" on perfiles for update to authenticated
  using (((select mi_rol())='admin' and empresa_id=(select mi_empresa())) or (select soy_dueno()))
  with check (((select mi_rol())='admin' and empresa_id=(select mi_empresa())) or (select soy_dueno()));

-- nadie se vuelve dueño ni cambia de empresa sin ser dueño
create or replace function proteger_perfil() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if not coalesce((select dueno from perfiles where id=auth.uid()),false) and auth.uid() is not null then
    if new.dueno is distinct from old.dueno or new.empresa_id is distinct from old.empresa_id then
      raise exception 'Solo el dueño de AVELLIX puede cambiar eso';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists proteger_perfil on perfiles;
create trigger proteger_perfil before update on perfiles for each row execute function proteger_perfil();

-- registro: el usuario escribe el código de su supermercado; queda pendiente hasta que el administrador lo apruebe
create or replace function nuevo_perfil() returns trigger language plpgsql security definer set search_path=public as $$
declare e int;
begin
  select id into e from empresas where upper(codigo)=upper(trim(coalesce(new.raw_user_meta_data->>'empresa',''))) and activa;
  insert into perfiles(id,nombre,rol,empresa_id)
  values (new.id, coalesce(new.raw_user_meta_data->>'nombre', split_part(new.email,'@',1)), 'pendiente', e);
  return new;
end $$;

-- crear un supermercado nuevo listo para usar (solo el dueño): empresa, bodega, medios de pago, tarifas y datos básicos
create or replace function crear_empresa(p_nombre text, p_nit text, p_codigo text, p_plan text default 'supermercado') returns int
language plpgsql security definer set search_path=public as $$
declare e int; b int;
begin
  if not coalesce((select dueno from perfiles where id=auth.uid()),false) then raise exception 'Solo el dueño de AVELLIX'; end if;
  insert into empresas(nombre,nit,codigo,plan) values (upper(trim(p_nombre)),nullif(trim(p_nit),''),upper(trim(p_codigo)),coalesce(p_plan,'supermercado')) returning id into e;
  insert into bodegas(nombre,empresa_id) values ('BODEGA PRINCIPAL',e) returning id into b;
  insert into categorias(nombre,empresa_id) values ('GENERAL',e);
  insert into medios_pago(nombre,tecla,tipo,visible,permite_cambio,orden,activo,empresa_id) values
    ('Efectivo','E','efectivo',true,true,1,true,e),('Tarjeta','T','otro',true,false,2,true,e),('Nequi','N','otro',true,false,3,true,e),('Crédito','C','credito',true,false,4,true,e);
  insert into tarifas(descripcion,tipo,porcentaje,visible,empresa_id) values ('Excluido','iva',0,true,e),('IVA 5%','iva',5,true,e),('IVA 19%','iva',19,true,e);
  insert into config(clave,valor,empresa_id) values ('empresa',upper(trim(p_nombre)),e),('nit',coalesce(p_nit,''),e);
  return e;
end $$;

analyze;
