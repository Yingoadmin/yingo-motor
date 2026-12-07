-- =====================================================================
-- Yingo · Script 006 · Cerrar la carga de los 5 distritos piloto
-- Ejecutar UNA vez, DESPUÉS de importar los 5 CSV:
--   1_secciones_censales · 2_edificios · 3_a1_datos ·
--   4_mapa_a1_parte1 y 4_mapa_a1_parte2 (los dos en la tabla mapa_a1)
-- Hace lo mismo que el 004: ajusta el contador de edificios, repara lo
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
  ('carga_datos', 'Catastro INSPIRE (agosto 2026): edificios con viviendas de Centro, Usera, Puente de Vallecas, Latina y Carabanchel. Calles con el nombre del callejero oficial del Ayuntamiento (29/11/2026)', (select count(*) from public.edificios), null, null),
  ('carga_datos', 'INE, secciones censales y renta media por persona 2024 (Z10); Inside Airbnb (17/09/2026) para Z09; Ministerio de Vivienda, SERPAVI 2024, alquiler de pisos entre los percentiles 25 y 75 (Z11)', (select count(*) from public.secciones_censales), null, null),
  ('carga_datos', 'OpenStreetMap (07/12/2026), calidad del aire 2025 y Mapa Estratégico de Ruido 2021 del Ayuntamiento (Z03, Lden en la fachada más expuesta): valores A1 de cada edificio', (select count(*) from public.a1_datos), null, null),
  ('calculo_notas', 'Nota A1 de los 5 distritos piloto con el motor v0.1, ya con ruido (Z03). Z14 en la fase 3', (select count(*) from public.mapa_a1), '0.1.0', 'YCI v2.1 MVP');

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
