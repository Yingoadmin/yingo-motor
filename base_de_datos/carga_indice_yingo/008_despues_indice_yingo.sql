-- =====================================================================
-- Yingo · Script 008 · Cerrar la carga con el índice Yingo (motor v0.2)
-- Ejecutar UNA vez, DESPUÉS de importar los 5 CSV:
--   1_secciones_censales · 2_edificios · 3_a1_datos ·
--   4_mapa_a1_parte1 y 4_mapa_a1_parte2 (los dos en la tabla mapa_a1)
-- Hace lo mismo que el 006: ajusta el contador de edificios, repara lo
-- que el importador guarda mal (JSON como texto y listas vacías) y anota
-- la carga en el registro de procesos. Al final muestra un resumen.
-- =====================================================================
begin;

-- 1. El contador de edificios sigue después del último cargado
select setval(pg_get_serial_sequence('public.edificios', 'id'),
              (select max(id) from public.edificios));

-- 2. Si algún JSON llegó como texto entre comillas, se convierte en JSON de verdad
update public.mapa_a1 set desglose = (desglose #>> '{}')::jsonb where jsonb_typeof(desglose) = 'string';
update public.a1_datos set fuentes = (fuentes #>> '{}')::jsonb where jsonb_typeof(fuentes) = 'string';
update public.a1_datos set estimados = (estimados #>> '{}')::jsonb where jsonb_typeof(estimados) = 'string';
update public.secciones_censales set fuentes = (fuentes #>> '{}')::jsonb where jsonb_typeof(fuentes) = 'string';

-- 3. La lista de criterios sin dato (el importador la deja vacía) se saca del desglose
update public.mapa_a1 m
   set criterios_sin_dato = coalesce(
         (select array_agg(c->>'id' order by c->>'id')
            from jsonb_array_elements(m.desglose->'criterios') c
           where c ? 'estado'), '{}')
 where m.criterios_sin_dato is null;
alter table public.mapa_a1 alter column criterios_sin_dato set not null;

-- 4. Registro de procesos (trazabilidad, M02)
insert into public.registro_procesos (tipo, detalle, filas, version_motor, version_excel) values
  ('carga_datos', 'Catastro INSPIRE (agosto 2026): edificios con viviendas de Centro, Usera, Puente de Vallecas, Latina y Carabanchel, con el nombre oficial de la calle (callejero del Ayuntamiento, 29/11/2026)', (select count(*) from public.edificios), null, null),
  ('carga_datos', 'INE, secciones censales y renta 2024 (Z10); Inside Airbnb (17/09/2026) para Z09; SERPAVI 2024 (Z11). Alquiler de referencia estimado en 15 secciones (D31)', (select count(*) from public.secciones_censales), null, null),
  ('carga_datos', 'OpenStreetMap (07/12/2026), aire 2025 y Mapa Estratégico de Ruido 2021: valores A1 con distancias continuas (D30). Datos sin valor estimados (D31): ruido en 348 edificios y año en 2, con la media de los 3 edificios más cercanos', (select count(*) from public.a1_datos), null, null),
  ('calculo_notas', 'Nota del sitio con el índice Yingo (D29) y curvas continuas (D30): se parte de 10 y cada criterio resta según lo lejos que esté de lo ideal. Z14 en la fase 3', (select count(*) from public.mapa_a1), '0.2.0', 'YCI v2.2 MVP');

commit;

-- 5. Resumen para comprobar (esperado: 756 · 38289 · 38289 · 38289 · 51 · 0 · 0 · 0)
select
  (select count(*) from public.secciones_censales)                          as secciones,
  (select count(*) from public.edificios)                                   as edificios,
  (select count(*) from public.a1_datos)                                    as a1_datos,
  (select count(*) from public.mapa_a1)                                     as notas_publicadas,
  (select count(*) from public.criterios)                                   as criterios,
  (select count(*) from public.mapa_a1 where jsonb_typeof(desglose) <> 'object') as desgloses_mal,
  (select count(*) from public.mapa_a1 where cardinality(criterios_sin_dato) = 0) as listas_mal,
  (select count(*) from public.edificios e
     where not exists (select 1 from public.mapa_a1 m where m.edificio_id = e.id)) as edificios_sin_nota;
