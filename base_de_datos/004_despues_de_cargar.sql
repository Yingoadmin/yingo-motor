-- =====================================================================
-- Yingo · Script 004 · Cerrar la primera carga de datos (Usera)
-- Ejecutar UNA vez, DESPUÉS de importar los 4 CSV.
-- Hace cuatro cosas: ajusta el contador de edificios, repara los campos
-- que la importación guardó mal (JSON como texto y listas vacías), copia los criterios del
-- Excel y anota la carga en el registro de procesos. Al final muestra
-- un resumen para comprobar que todo cuadra.
-- =====================================================================
begin;

-- 1. El contador de edificios sigue después del último cargado
select setval(pg_get_serial_sequence('public.edificios', 'id'),
              (select max(id) from public.edificios));

-- 2. Si algún JSON llegó como texto entre comillas, se convierte en JSON de verdad
update public.mapa_a1 set desglose = (desglose #>> '{}')::jsonb where jsonb_typeof(desglose) = 'string';
update public.a1_datos set fuentes = (fuentes #>> '{}')::jsonb where jsonb_typeof(fuentes) = 'string';
update public.secciones_censales set fuentes = (fuentes #>> '{}')::jsonb where jsonb_typeof(fuentes) = 'string';

-- 2b. La lista de criterios sin dato (el importador la deja vacía) se saca del desglose
update public.mapa_a1 m
   set criterios_sin_dato = coalesce(
         (select array_agg(c->>'id' order by c->>'id')
            from jsonb_array_elements(m.desglose->'criterios') c
           where c ? 'estado'), '{}')
 where m.criterios_sin_dato is null;
alter table public.mapa_a1 alter column criterios_sin_dato set not null;

-- 3. Criterios del Excel YCI v2.1 (lectura pública, para explicar cada nota)
insert into public.criterios (id, bloque, pregunta, impacto, signo, peso_bruto, baremo, fuente, version_excel)
values
('F01', 'F', 'Tipo de alquiler: piso completo / habitación / unifamiliar', 'Alto', 'Filtro', 0, 'Determina el tipo de ficha', 'Cuestionario', 'YCI v2.1 MVP'),
('F02', 'F', '¿El propietario vive en la vivienda (o en la misma parcela, si es unifamiliar)?', 'Alto', 'Filtro', 0, 'Sí → NO se publica ficha; respuestas solo en agregados anónimos de zona. No → flujo normal', 'Cuestionario', 'YCI v2.1 MVP'),
('F03', 'F', 'Fechas de entrada y salida (mes/año)', 'Medio', 'Dato', 0, 'Antigüedad de la opinión: caducidad y peso en β', 'Cuestionario', 'YCI v2.1 MVP'),
('F04', 'F', 'Tipo de propietario: particular / empresa o agencia / fondo o SOCIMI / no lo sé', 'Medio', 'Dato', 0, 'Contexto; nunca se publica junto a un nombre', 'Cuestionario', 'YCI v2.1 MVP'),
('F05', 'F', 'Dirección y planta (validada contra Catastro)', 'Alto', 'Dato', 0, 'Ancla de la ficha. Se publica siempre con piso y puerta (decisión 9 nov 2026)', 'Catastro · consulta libre (INSPIRE / OVC)', 'YCI v2.1 MVP'),
('F06', 'F', 'Rol del participante: inquilino actual / antiguo inquilino / antiguo propietario', 'Alto', 'Filtro', 0, 'Antiguo propietario → solo responde el bloque A2 (no el B). Fecha de la relación con la vivienda obligatoria', 'Cuestionario', 'YCI v2.1 MVP'),
('Z01', 'A1', 'Distancia a la estación de Metro o Cercanías más cercana', 'Alto', 'Positivo', 3, '≤300 m → 10 · ≤600 → 7 · ≤1.000 → 4 · >1.000 → 1', 'CRTM · datos abiertos GTFS', 'YCI v2.1 MVP'),
('Z02', 'A1', 'Paradas de autobús (EMT/interurbano) a menos de 300 m', 'Medio', 'Positivo', 2, '≥3 → 10 · 2 → 7 · 1 → 5 · 0 → 1', 'CRTM / EMT · GTFS', 'YCI v2.1 MVP'),
('Z03', 'A1', 'Ruido ambiental en fachada (Lden)', 'Alto', 'Negativo', 3, '<55 → 10 · 55–60 → 7 · 60–65 → 4 · 65–70 → 2 · >70 → 0', 'Ayto. Madrid · Mapa Estratégico de Ruido (datos abiertos)', 'YCI v2.1 MVP'),
('Z04', 'A1', 'Calidad del aire: NO₂ media anual (estación más cercana)', 'Medio', 'Negativo', 2, '≤20 → 10 · ≤30 → 7 · ≤40 → 4 · >40 → 1', 'Ayto. Madrid · red de calidad del aire (datos abiertos)', 'YCI v2.1 MVP'),
('Z05', 'A1', 'Zona verde > 1 ha cercana', 'Medio', 'Positivo', 2, '≤300 m → 10 · ≤600 → 6 · >600 → 2', 'Ayto. Madrid datos abiertos / OpenStreetMap', 'YCI v2.1 MVP'),
('Z06', 'A1', 'Centro de salud más cercano', 'Alto', 'Positivo', 3, '≤500 m → 10 · ≤1.000 → 7 · ≤1.500 → 4 · >1.500 → 1', 'Comunidad de Madrid datos abiertos / OSM', 'YCI v2.1 MVP'),
('Z07', 'A1', 'Colegios públicos a menos de 500 m', 'Medio', 'Positivo', 2, '≥2 → 10 · 1 → 7 · 0 (alguno < 1 km) → 4 · ninguno < 1 km → 1', 'Comunidad de Madrid · centros educativos (datos abiertos)', 'YCI v2.1 MVP'),
('Z08', 'A1', 'Supermercado y farmacia a menos de 300 m', 'Medio', 'Positivo', 2, 'Ambos → 10 · uno → 6 · ninguno → 2', 'OpenStreetMap', 'YCI v2.1 MVP'),
('Z09', 'A1', 'Densidad de pisos turísticos (por 100 viviendas, sección censal)', 'Alto', 'Negativo', 3, '<1 → 10 · 1–3 → 7 · 3–6 → 4 · 6–10 → 2 · >10 → 0', 'Inside Airbnb Madrid + Ayto. Madrid VUT con licencia', 'YCI v2.1 MVP'),
('Z10', 'A1', 'Renta media por persona (sección censal)', 'Medio', 'Dato', 0, 'Contexto del mapa y del esfuerzo; no puntúa', 'INE · Atlas de Distribución de Renta de los Hogares', 'YCI v2.1 MVP'),
('Z11', 'A1', 'Rango del índice de referencia del alquiler', 'Alto', 'Dato', 0, 'Se compara con E01 para el veredicto de precio; no puntúa', 'MIVAU · Sistema Estatal de Índices (por sección censal) / SERPAVI', 'YCI v2.1 MVP'),
('Z12', 'A1', 'Año de construcción', 'Medio', 'Positivo', 2, '≥2007 (CTE) → 10 · 1980–2006 → 7 · <1980 → 4', 'Catastro · consulta libre (INSPIRE)', 'YCI v2.1 MVP'),
('Z13', 'A1', 'Superficie construida', 'Medio', 'Dato', 0, 'Denominador de €/m² y de energía/m²; no puntúa', 'Catastro · consulta libre (INSPIRE)', 'YCI v2.1 MVP'),
('Z14', 'A1', 'Calificación energética (letra)', 'Medio', 'Positivo', 2, 'A 10 · B 9 · C 7,5 · D 6 · E 4 · F 2 · G 0 · sin dato → no puntúa', 'Comunidad de Madrid · Registro de certificados de eficiencia energética (CSV mensual)', 'YCI v2.1 MVP'),
('Z15', 'A1', 'Uso catastral del inmueble', 'Alto', 'Dato', 0, 'No residencial → penalización P01', 'Catastro · consulta libre', 'YCI v2.1 MVP'),
('V01', 'A2', 'Luz natural en la vivienda (0–10)', 'Medio', 'Positivo', 2, 'Escala directa', 'Cuestionario', 'YCI v2.1 MVP'),
('V02', 'A2', '¿Todas las habitaciones tienen ventana al exterior?', 'Bajo', 'Positivo', 1, 'Sí → 10 · No → 3', 'Cuestionario', 'YCI v2.1 MVP'),
('V03', 'A2', 'Sistema de calefacción', 'Medio', 'Dato', 0, 'Contexto para confort y energía; no puntúa', 'Cuestionario', 'YCI v2.1 MVP'),
('V04', 'A2', 'Agua caliente y presión suficientes', 'Bajo', 'Positivo', 1, 'Ambas → 10 · una → 5 · ninguna → 0', 'Cuestionario', 'YCI v2.1 MVP'),
('V05', 'A2', 'Estado general y calidades (0–10)', 'Medio', 'Positivo', 2, 'Escala directa', 'Cuestionario', 'YCI v2.1 MVP'),
('V06', 'A2', 'Humedades o moho', 'Alto', 'Negativo', 3, 'No → 10 · leves → 5 · graves → 0', 'Cuestionario', 'YCI v2.1 MVP'),
('V07', 'A2', '¿Amueblada? (completa / parcial / no)', 'Medio', 'Dato', 0, 'Contexto del precio; no puntúa', 'Cuestionario', 'YCI v2.1 MVP'),
('V08', 'A2', 'Ascensor (cruzado con la planta)', 'Medio', 'Positivo', 2, 'Sí → 10 · No y planta ≤1 → 8 · No y 2–3 → 4 · No y ≥4 → 1', 'Cuestionario + planta de F05', 'YCI v2.1 MVP'),
('V09', 'A2', 'Seguridad percibida en la calle de día (0–10)', 'Alto', 'Positivo', 3, 'Escala directa', 'Cuestionario', 'YCI v2.1 MVP'),
('V10', 'A2', 'Seguridad percibida en la calle de noche (0–10)', 'Alto', 'Positivo', 3, 'Escala directa', 'Cuestionario', 'YCI v2.1 MVP'),
('V11', 'A2', 'Derramas en los últimos 5 años o aprobadas', 'Alto', 'Negativo', 3, 'Ninguna → 10 · pequeña (<1.000 €) → 6 · grande → 2 · no sé → no puntúa', 'Cuestionario', 'YCI v2.1 MVP'),
('V12', 'A2', 'Resultado de la última inspección técnica del edificio (IEE/ITE)', 'Alto', 'Positivo', 3, 'Favorable → 10 · desfavorable con obras hechas → 6 · desfavorable pendiente → 1 · no sé → no puntúa', 'Cuestionario (fuente pública por confirmar)', 'YCI v2.1 MVP'),
('V13', 'A2', 'Estado de cubierta, fachada y bajantes (0–10)', 'Medio', 'Positivo', 2, 'Escala directa', 'Cuestionario', 'YCI v2.1 MVP'),
('V14', 'A2', 'Aislamiento térmico y acústico de la vivienda (0–10)', 'Medio', 'Positivo', 2, 'Escala directa', 'Cuestionario', 'YCI v2.1 MVP'),
('V15', 'A2', 'Plagas en el edificio (cucarachas, chinches, roedores)', 'Medio', 'Negativo', 2, 'No → 10 · puntuales → 5 · recurrentes → 0', 'Cuestionario', 'YCI v2.1 MVP'),
('E01', 'B', 'Renta mensual (€) y gastos incluidos', 'Alto', 'Dato', 0, 'Se publica en rangos; alimenta el veredicto vs Z11', 'Cuestionario', 'YCI v2.1 MVP'),
('E02', 'B', 'Subida en la última renovación vs índice INE de actualización', 'Alto', 'Negativo', 3, '≤ índice → 10 · hasta +3 pp → 5 · > +3 pp → 0 · sin renovación → no puntúa', 'Cuestionario (renta anterior y actual)', 'YCI v2.1 MVP'),
('E03', 'B', 'Fianza + garantías adicionales que el inquilino declara haber pagado (meses en total)', 'Alto', 'Negativo', 3, '≤1 → 10 · 2 → 7 · 3 → 4 · >3 → 0', 'Cuestionario', 'YCI v2.1 MVP'),
('E04', 'B', '¿Declaras haber pagado honorarios de agencia?', 'Alto', 'Negativo', 3, 'No → 10 · Sí → 0', 'Cuestionario', 'YCI v2.1 MVP'),
('E05', 'B', 'Factura de energía en invierno (€/mes)', 'Medio', 'Negativo', 2, 'Por m² (Z13): ≤1 → 10 · ≤1,5 → 7 · ≤2,5 → 4 · >2,5 → 1 (a calibrar)', 'Cuestionario', 'YCI v2.1 MVP'),
('E06', 'B', 'Factura de energía en verano (€/mes)', 'Medio', 'Negativo', 2, 'Mismos tramos que E05 (a calibrar)', 'Cuestionario', 'YCI v2.1 MVP'),
('E07', 'B', 'Tiempo de respuesta a averías', 'Alto', 'Positivo', 3, '<1 semana → 10 · 1–4 semanas → 6 · >1 mes → 2 · nunca → 0 · no hubo → no puntúa', 'Cuestionario', 'YCI v2.1 MVP'),
('E08', 'B', 'Transparencia del contrato (0–10)', 'Medio', 'Positivo', 2, 'Escala directa', 'Cuestionario', 'YCI v2.1 MVP'),
('E09', 'B', 'Devolución de la fianza', 'Alto', 'Positivo', 3, 'Completa → 10 · parcial justificada → 7 · parcial sin justificar → 2 · no → 0 · en curso → no puntúa', 'Cuestionario', 'YCI v2.1 MVP'),
('E10', 'B', 'Ruido de vecinos y del edificio (0–10, 10 = sin ruido)', 'Alto', 'Positivo', 3, 'Escala directa', 'Cuestionario', 'YCI v2.1 MVP'),
('E11', 'B', 'Confort térmico en invierno (0–10)', 'Medio', 'Positivo', 2, 'Escala directa', 'Cuestionario', 'YCI v2.1 MVP'),
('E12', 'B', 'Confort térmico en verano (0–10)', 'Medio', 'Positivo', 2, 'Escala directa', 'Cuestionario', 'YCI v2.1 MVP'),
('E13', 'B', 'Valoración global de la experiencia (0–10)', 'Alto', 'Positivo', 3, 'Escala directa', 'Cuestionario', 'YCI v2.1 MVP'),
('E14', 'B', '¿Recomendarías esta vivienda?', 'Medio', 'Positivo', 2, 'Sí → 10 · no sé → 5 · no → 0', 'Cuestionario', 'YCI v2.1 MVP'),
('E15', 'B', 'Comentario libre (máx. 500 caracteres)', 'Medio', 'Dato', 0, 'No puntúa; resumen en la ficha', 'Cuestionario', 'YCI v2.1 MVP')
on conflict (id) do nothing;

-- 4. Registro de procesos (trazabilidad, M02)
insert into public.registro_procesos (tipo, detalle, filas, version_motor, version_excel) values
  ('carga_datos', 'Catastro INSPIRE edificios y direcciones (agosto 2026): edificios con viviendas de Usera', (select count(*) from public.edificios), null, null),
  ('carga_datos', 'INE secciones censales (07/12/2026) + Inside Airbnb Madrid (17/09/2026): pisos turísticos por 100 viviendas', (select count(*) from public.secciones_censales), null, null),
  ('carga_datos', 'OpenStreetMap (07/12/2026) y calidad del aire del Ayuntamiento (2025): valores A1 de cada edificio', (select count(*) from public.a1_datos), null, null),
  ('calculo_notas', 'Nota A1 de Usera calculada con el motor v0.1. Sin Z03 (ruido) en la prueba; Z14 en la fase 3', (select count(*) from public.mapa_a1), '0.1.0', 'YCI v2.1 MVP');

commit;

-- 5. Resumen para comprobar (esperado: 93 · 5887 · 5887 · 5887 · 51 · 0 · 0 · 0)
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
