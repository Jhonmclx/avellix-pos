-- 007: tipo de negocio por empresa. Los supermercados siguen igual; un restaurante ve además
-- botones de platos, mesas con comanda e informes de consumo de ingredientes y costo de platos.
alter table empresas add column if not exists tipo text not null default 'supermercado';
alter table empresas drop constraint if exists empresas_tipo_check;
alter table empresas add constraint empresas_tipo_check check (tipo in ('supermercado','restaurante'));

drop function if exists crear_empresa(text,text,text,text);
create or replace function crear_empresa(p_nombre text, p_nit text, p_codigo text, p_plan text default 'supermercado', p_tipo text default 'supermercado') returns int
language plpgsql security definer set search_path=public as $$
declare e int; t text:=coalesce(nullif(p_tipo,''),'supermercado');
begin
  if not coalesce((select dueno from perfiles where id=auth.uid()),false) then raise exception 'Solo el dueño de AVELLIX'; end if;
  insert into empresas(nombre,nit,codigo,plan,tipo) values (upper(trim(p_nombre)),nullif(trim(p_nit),''),upper(trim(p_codigo)),coalesce(p_plan,'supermercado'),t) returning id into e;
  insert into bodegas(nombre,empresa_id) values (case when t='restaurante' then 'COCINA' else 'BODEGA PRINCIPAL' end,e);
  if t='restaurante' then
    insert into categorias(nombre,empresa_id) values ('PLATOS',e),('BEBIDAS',e),('ADICIONALES',e),('INGREDIENTES',e);
    insert into config(clave,valor,empresa_id) values ('mesas','12',e);
  else
    insert into categorias(nombre,empresa_id) values ('GENERAL',e);
  end if;
  insert into medios_pago(nombre,tecla,tipo,visible,permite_cambio,orden,activo,empresa_id) values
    ('Efectivo','E','efectivo',true,true,1,true,e),('Tarjeta','T','otro',true,false,2,true,e),('Nequi','N','otro',true,false,3,true,e),('Crédito','C','credito',true,false,4,true,e);
  insert into tarifas(descripcion,tipo,porcentaje,visible,empresa_id) values ('Excluido','iva',0,true,e),('IVA 5%','iva',5,true,e),('IVA 19%','iva',19,true,e);
  insert into config(clave,valor,empresa_id) values ('empresa',upper(trim(p_nombre)),e),('nit',coalesce(p_nit,''),e);
  return e;
end $$;
