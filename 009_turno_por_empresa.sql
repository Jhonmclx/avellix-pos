-- 009: cada negocio tiene su propia caja abierta (un usuario puede tener turno abierto en varios negocios).
drop index if exists turno_abierto;
create unique index turno_abierto on turnos(empresa_id,cajero) where estado='abierto';
