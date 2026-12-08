-- 008: cotizaciones y apartados sobre la tabla de pedidos (tipo), con abonos.
alter table pedidos add column if not exists tipo text not null default 'pedido';
alter table pedidos drop constraint if exists pedidos_tipo_check;
alter table pedidos add constraint pedidos_tipo_check check (tipo in ('pedido','cotizacion','apartado'));
alter table pedidos add column if not exists abonado numeric not null default 0;
alter table pedidos add column if not exists vence date;
create index if not exists pedidos_tipo on pedidos(empresa_id,tipo,estado);

create table if not exists pedido_abonos(
  id serial primary key,
  pedido_id int not null references pedidos(id) on delete cascade,
  valor numeric not null check (valor>0),
  forma_pago text not null,
  turno_id int references turnos(id),
  fecha timestamptz not null default now(),
  usuario uuid default auth.uid(),
  empresa_id int not null default mi_empresa() references empresas(id) on delete cascade
);
create index if not exists pedido_abonos_pedido on pedido_abonos(pedido_id);
alter table pedido_abonos enable row level security;
drop policy if exists "por empresa" on pedido_abonos;
create policy "por empresa" on pedido_abonos for all to authenticated
  using (empresa_id=(select mi_empresa()) and (select mi_rol()) in ('admin','compras','cajero'))
  with check (empresa_id=(select mi_empresa()) and (select mi_rol()) in ('admin','compras','cajero'));

-- el total abonado del apartado se lleva solo
create or replace function sumar_abono() returns trigger language plpgsql set search_path=public as $$
begin
  update pedidos set abonado=coalesce((select sum(valor) from pedido_abonos where pedido_id=new.pedido_id),0) where id=new.pedido_id;
  return new;
end $$;
drop trigger if exists sumar_abono on pedido_abonos;
create trigger sumar_abono after insert on pedido_abonos for each row execute function sumar_abono();
