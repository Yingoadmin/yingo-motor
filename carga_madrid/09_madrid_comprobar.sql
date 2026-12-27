-- =====================================================================
-- Yingo · ENTORNO DE PRUEBAS · Script 09 · Madrid entero (después de los CSV)
-- 27 de diciembre de 2026 · decisión T19
--
-- Para cuando ya estén importados madrid_parte1.csv, madrid_parte2.csv y
-- madrid_parte3.csv en la tabla «carga_madrid» (script 08). Si falta algún edificio, avisa
-- de cuántos y no hace nada. Si están todos: crea el índice del buscador,
-- recalcula las viviendas con fichas, lo anota en la cadena y quita la
-- tabla de paso.
--
-- Cómo usarlo: SQL Editor → New query → pegar todo → Run. Tarda unos
-- segundos. Se puede repetir sin problema.
-- =====================================================================
begin;
set local statement_timeout = '10min';

do $$
declare v_faltan int; v_partes text;
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'edificios' and column_name = 'buscar') then
    raise exception 'Primero hay que ejecutar el script 08 e importar los tres CSV.';
  end if;
  -- Qué edificios trae cada archivo (del 1 al 111118) y cuántos faltan de cada uno
  select sum(f)::int, string_agg('madrid_parte' || n || '.csv (faltan ' || f || ')', ' y ' order by n) into v_faltan, v_partes
    from (select p.n, p.hasta - p.desde + 1 - (select count(*) from public.mapa_a1 m where m.edificio_id between p.desde and p.hasta and m.version_motor = '0.5.0') as f
            from (values (1, 1, 37380), (2, 37381, 75653), (3, 75654, 111118)) p(n, desde, hasta)) t where f > 0;
  if v_faltan > 0 then
    raise exception 'Todavía faltan edificios. Vuelve a importar en la tabla carga_madrid: %. Después, ejecuta otra vez este script. No pasa nada por repetir un archivo.', v_partes;
  end if;
end $$;

create index if not exists edificios_buscar_idx on public.edificios using gin (buscar extensions.gin_trgm_ops);
analyze public.edificios;
analyze public.mapa_a1;

insert into public.motor_parametros (clave, valor) values ('zona', jsonb_build_object('nombre', 'Madrid capital', 'distritos', 21,
  'edificios', (select count(*) from public.edificios), 'fecha', '2026-12-27',
  'fuentes', '{"osm":"2026-12-27","aire":"2025","catastro":"2026-08-21","airbnb":"2026-09-17","ruido":"2021","ine":"2024","serpavi":"2024","callejero":"2026-11-29"}'::jsonb))
on conflict (clave) do update set valor = excluded.valor;

-- La página de transparencia ya no cuenta los edificios uno a uno en cada visita
create or replace function public.transparencia() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  c record;
  v_anterior text := repeat('0', 64);
  v_esperado bigint := 0;
  v_integra boolean := true;
  v_rota bigint;
begin
  for c in select * from public.cadena order by n loop
    if c.n <> v_esperado or c.huella_anterior <> v_anterior
       or c.huella <> public._huella(c.n, c.fecha, c.actor, c.accion, c.objeto, c.detalle, c.huella_anterior) then
      v_integra := false; v_rota := c.n; exit;
    end if;
    v_anterior := c.huella;
    v_esperado := v_esperado + 1;
  end loop;
  return jsonb_build_object(
    'comprobada', now(),
    'cadena', jsonb_build_object('anotaciones', (select count(*) from public.cadena), 'integra', v_integra, 'primera_rota', v_rota,
                'ultima_huella', (select huella from public.cadena order by n desc limit 1),
                'ultima_fecha', (select fecha from public.cadena order by n desc limit 1)),
    'fichas', jsonb_build_object(
      'publicadas', (select count(*) from public.fichas where estado = 'publicada'),
      'en_revision', (select count(*) from public.fichas where estado in ('pendiente', 'cambio_pedido')),
      'rechazadas', (select count(*) from public.fichas where estado = 'rechazada'),
      'retiradas', (select count(*) from public.fichas where estado = 'retirada'),
      'borradas', (select count(*) from public.cadena where accion = 'ficha_borrada'),
      'verificadas', (select count(*) from public.fichas where estado = 'publicada' and nivel in ('2A', '2C')),
      'recibidas', (select count(*) from public.cadena where accion = 'ficha_recibida'),
      'publicadas_sin_comentario', (select count(*) from public.cadena where accion = 'publicar_sin_comentario'),
      'cambios_pedidos', (select count(*) from public.cadena where accion = 'pedir_cambio'),
      'correcciones', (select count(*) from public.cadena where accion = 'corregir')),
    'solicitudes', jsonb_build_object(
      'recibidas', (select count(*) from public.cadena where accion = 'solicitud_recibida'),
      'abiertas', (select count(*) from public.solicitudes where estado in ('pendiente', 'info_pedida')),
      'resueltas_en_plazo', (select count(*) from public.cadena where accion like 'solicitud_%' and detalle ->> 'en_plazo' = 'true'),
      'resueltas_fuera_de_plazo', (select count(*) from public.cadena where accion like 'solicitud_%' and detalle ->> 'en_plazo' = 'false'),
      'datos_publicados', (select count(*) from public.solicitudes where tipo = 'datos' and estado = 'publicada'),
      'respuestas_publicadas', (select count(*) from public.solicitudes where tipo = 'respuesta' and estado = 'publicada')),
    'solapes_resueltos', (select count(*) from public.cadena where accion in ('solape_mantener', 'solape_solo_vivienda', 'solape_retirar')),
    'cuentas_borradas', (select count(*) from public.cadena where accion = 'cuenta_borrada'),
    -- Defensa (D40, V04): fichas con fotos comprobadas, cuarentenas levantadas
    'fotos_comprobadas', (select count(*) from public.fichas where fotos),
    'cuarentenas_levantadas', (select count(*) from public.cadena where accion = 'cuarentena_levantada'),
    'equipo', (select coalesce(jsonb_object_agg(rol, n), '{}'::jsonb) from (select rol, count(*) as n from public.equipo where baja is null group by rol) t),
    'motor', (select valor from public.motor_parametros where clave = 'version'),
    'edificios', coalesce((select (valor ->> 'edificios')::int from public.motor_parametros where clave = 'zona'), (select count(*) from public.edificios)::int),
    'zona', (select valor from public.motor_parametros where clave = 'zona'));
end $$;

-- Las viviendas con fichas parten de la nota del sitio, que se ha vuelto a calcular
do $$
declare e bigint; i int;
begin
  for i in 1..2 loop
    for e in select distinct edificio_id from public.fichas where estado = 'publicada' loop
      perform public._recalcular_edificio(e);
    end loop;
  end loop;
  if to_regclass('public.carga_madrid') is not null then
    perform public._anotar('sistema', 'yingo_actualizado', null,
      jsonb_build_object('script', '09', 'decisiones', jsonb_build_array('T19'), 'zona', 'Madrid capital', 'edificios', (select count(*) from public.edificios)));
    insert into public.registro_procesos (tipo, detalle, filas, version_motor, version_excel)
    values ('carga_datos', 'Madrid entero en pruebas: los 21 distritos (Catastro 08/2026, OpenStreetMap 27/12/2026, INE 2024, ruido 2021, aire 2025, Inside Airbnb 09/2026, SERPAVI 2024)',
            (select count(*) from public.edificios), '0.5.0', 'YCI v2.4 MVP');
  end if;
end $$;

drop table if exists public.carga_madrid;
drop function if exists public._carga_madrid_fila();

commit;

notify pgrst, 'reload schema';

-- Comprobación (esperado: 111118 · 21 · sí · las viviendas con fichas · true · menos de 500)
select (select count(*) from public.edificios) as edificios,
       (select count(distinct distrito) from public.edificios) as distritos,
       case when public.buscar_direcciones('arenal 18') #>> '{0,calle}' ilike '%arenal%' then 'sí' else 'no' end as buscador,
       (select count(*) from public.notas_vivienda) as viviendas_con_nota,
       (public.transparencia() #>> '{cadena,integra}') as cadena_integra,
       round(pg_database_size(current_database()) / 1048576.0) as megas_de_500;
