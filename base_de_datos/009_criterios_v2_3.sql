-- =====================================================================
-- Yingo · Script 009 · Criterios al día con el Excel YCI v2.3 (producción)
-- Ejecutar UNA vez en el proyecto de PRODUCCIÓN (SQL Editor → Run).
-- Se puede repetir sin problema: deja la tabla igual.
--
-- Qué hace:
--  1. Pone los 53 criterios de la tabla «criterios» al día con el Excel
--     YCI v2.3 (el mismo «datos/criterios.json» del repositorio):
--     · Z07 pasa a «Distancia a la institución de enseñanza más cercana».
--     · V09 y V10 pasan a «Percepción de la seguridad en la calle de día /
--       de noche».
--     · Añade E16 (tipo de contrato) y E17 (empadronamiento), que faltaban.
--  2. Lo anota en el registro de procesos.
-- No toca edificios, notas ni el mapa: las notas no cambian.
-- No contiene datos personales ni claves.
-- =====================================================================
begin;

insert into public.criterios (id, bloque, pregunta, impacto, signo, peso_bruto, baremo, fuente, version_excel)
values
('F01', 'F', 'Tipo de alquiler: piso completo / habitación / unifamiliar', 'Alto', 'Filtro', 0, 'Determina el tipo de ficha', 'Cuestionario', 'YCI v2.3 MVP'),
('F02', 'F', '¿El propietario vive en la vivienda (o en la misma parcela, si es unifamiliar)?', 'Alto', 'Filtro', 0, 'Sí → NO se publica ficha; respuestas solo en agregados anónimos de zona. No → flujo normal', 'Cuestionario', 'YCI v2.3 MVP'),
('F03', 'F', 'Fechas de entrada y salida (mes/año)', 'Medio', 'Dato', 0, 'Antigüedad de la opinión: caducidad y peso en β', 'Cuestionario', 'YCI v2.3 MVP'),
('F04', 'F', 'Tipo de propietario: particular / empresa o agencia / fondo o SOCIMI / no lo sé', 'Medio', 'Dato', 0, 'Contexto; nunca se publica junto a un nombre', 'Cuestionario', 'YCI v2.3 MVP'),
('F05', 'F', 'Dirección y planta (validada contra Catastro)', 'Alto', 'Dato', 0, 'Ancla de la ficha. Se publica siempre con piso y puerta (decisión 9 nov 2026)', 'Catastro · consulta libre (INSPIRE / OVC)', 'YCI v2.3 MVP'),
('F06', 'F', 'Rol del participante: inquilino actual / antiguo inquilino / antiguo propietario', 'Alto', 'Filtro', 0, 'Antiguo propietario → solo responde el bloque A2 (no el B). Fecha de la relación con la vivienda obligatoria', 'Cuestionario', 'YCI v2.3 MVP'),
('Z01', 'A1', 'Distancia a la estación de Metro o Cercanías más cercana', 'Alto', 'Positivo', 3, 'Curva continua: ≤200 m → 10 · 400 → 8 · 800 → 4 · 1.200 → 1 · ≥1.600 → 0. En el índice resta hasta un 25 %', 'CRTM · datos abiertos GTFS', 'YCI v2.3 MVP'),
('Z02', 'A1', 'Distancia a la parada de autobús (EMT o interurbano) más cercana', 'Medio', 'Positivo', 2, 'Curva continua: ≤150 m → 10 · 300 → 7 · 500 → 3 · ≥800 → 0. En el índice resta hasta un 10 %', 'CRTM / EMT · GTFS', 'YCI v2.3 MVP'),
('Z03', 'A1', 'Ruido ambiental en fachada (Lden)', 'Alto', 'Negativo', 3, 'Curva continua: ≤50 dB → 10 · 55 → 8 · 60 → 5,5 · 65 → 3 · 70 → 1 · ≥75 → 0. En el índice resta hasta un 25 %', 'Ayto. Madrid · Mapa Estratégico de Ruido (datos abiertos)', 'YCI v2.3 MVP'),
('Z04', 'A1', 'Calidad del aire: NO₂ media anual (estación más cercana)', 'Medio', 'Negativo', 2, 'Curva continua (OMS 2021: 10 µg/m³): ≤10 → 10 · 20 → 7 · 30 → 4 · 40 → 1 · ≥50 → 0. En el índice resta hasta un 15 %', 'Ayto. Madrid · red de calidad del aire (datos abiertos)', 'YCI v2.3 MVP'),
('Z05', 'A1', 'Distancia a la zona verde de más de 1 ha más cercana', 'Medio', 'Positivo', 2, 'Curva continua: ≤100 m → 10 · 300 → 8 · 600 → 5 · 1.000 → 2 · ≥1.500 → 0. En el índice resta hasta un 10 %', 'Ayto. Madrid datos abiertos / OpenStreetMap', 'YCI v2.3 MVP'),
('Z06', 'A1', 'Centro de salud más cercano', 'Alto', 'Positivo', 3, 'Curva continua: ≤300 m → 10 · 600 → 8 · 1.000 → 5 · 1.500 → 2 · ≥2.000 → 0. En el índice resta hasta un 15 %', 'Comunidad de Madrid datos abiertos / OSM', 'YCI v2.3 MVP'),
('Z07', 'A1', 'Distancia a la institución de enseñanza más cercana', 'Medio', 'Positivo', 2, 'Curva continua: ≤300 m → 10 · 600 → 7 · 1.000 → 3 · ≥1.500 → 0. En el índice resta hasta un 10 %', 'Comunidad de Madrid · centros educativos (datos abiertos)', 'YCI v2.3 MVP'),
('Z08', 'A1', 'Distancia a supermercado y a farmacia (media de las dos)', 'Medio', 'Positivo', 2, 'Curva continua para cada distancia y media de las dos: ≤150 m → 10 · 300 → 8 · 600 → 4 · ≥1.000 → 0. En el índice resta hasta un 10 %', 'OpenStreetMap', 'YCI v2.3 MVP'),
('Z09', 'A1', 'Densidad de pisos turísticos (por 100 viviendas, sección censal)', 'Alto', 'Negativo', 3, 'Curva continua: 0 → 10 · 1 → 9 · 3 → 7 · 6 → 4,5 · 10 → 2 · ≥20 → 0. En el índice resta hasta un 15 %', 'Inside Airbnb Madrid + Ayto. Madrid VUT con licencia', 'YCI v2.3 MVP'),
('Z10', 'A1', 'Renta media por persona (sección censal)', 'Medio', 'Dato', 0, 'Contexto del mapa y del esfuerzo; no puntúa', 'INE · Atlas de Distribución de Renta de los Hogares', 'YCI v2.3 MVP'),
('Z11', 'A1', 'Rango del índice de referencia del alquiler', 'Alto', 'Dato', 0, 'Se compara con E01 para el veredicto de precio; no puntúa', 'MIVAU · Sistema Estatal de Índices (por sección censal) / SERPAVI', 'YCI v2.3 MVP'),
('Z12', 'A1', 'Año de construcción', 'Medio', 'Positivo', 2, 'Curva continua según la normativa: 1900 → 2,5 · 1940 → 3 · 1979 → 4 · 1988 → 5,5 · 2006 → 7 · 2009 → 8,5 · 2015 → 9,3 · 2021 → 10. En el índice resta hasta un 20 %', 'Catastro · consulta libre (INSPIRE)', 'YCI v2.3 MVP'),
('Z13', 'A1', 'Superficie construida', 'Medio', 'Dato', 0, 'Denominador de €/m² y de energía/m²; no puntúa', 'Catastro · consulta libre (INSPIRE)', 'YCI v2.3 MVP'),
('Z14', 'A1', 'Calificación energética (letra)', 'Medio', 'Positivo', 2, 'A 10 · B 9 · C 7,5 · D 6 · E 4 · F 2 · G 0 · sin dato → no puntúa', 'Comunidad de Madrid · Registro de certificados de eficiencia energética (CSV mensual)', 'YCI v2.3 MVP'),
('Z15', 'A1', 'Uso catastral del inmueble', 'Alto', 'Dato', 0, 'No residencial → penalización P01', 'Catastro · consulta libre', 'YCI v2.3 MVP'),
('V01', 'A2', 'Luz natural en la vivienda (0–10)', 'Medio', 'Positivo', 2, 'Escala directa', 'Cuestionario', 'YCI v2.3 MVP'),
('V02', 'A2', '¿Todas las habitaciones tienen ventana al exterior?', 'Bajo', 'Positivo', 1, 'Sí → 10 · No → 3', 'Cuestionario', 'YCI v2.3 MVP'),
('V03', 'A2', 'Sistema de calefacción', 'Medio', 'Dato', 0, 'Contexto para confort y energía; no puntúa', 'Cuestionario', 'YCI v2.3 MVP'),
('V04', 'A2', 'Agua caliente y presión suficientes', 'Bajo', 'Positivo', 1, 'Ambas → 10 · una → 5 · ninguna → 0', 'Cuestionario', 'YCI v2.3 MVP'),
('V05', 'A2', 'Estado general y calidades (0–10)', 'Medio', 'Positivo', 2, 'Escala directa', 'Cuestionario', 'YCI v2.3 MVP'),
('V06', 'A2', 'Humedades o moho', 'Alto', 'Negativo', 3, 'No → 10 · leves → 5 · graves → 0', 'Cuestionario', 'YCI v2.3 MVP'),
('V07', 'A2', '¿Amueblada? (completa / parcial / no)', 'Medio', 'Dato', 0, 'Contexto del precio; no puntúa', 'Cuestionario', 'YCI v2.3 MVP'),
('V08', 'A2', 'Ascensor (cruzado con la planta)', 'Medio', 'Positivo', 2, 'Sí → 10 · No y planta ≤1 → 8 · No y 2–3 → 4 · No y ≥4 → 1', 'Cuestionario + planta de F05', 'YCI v2.3 MVP'),
('V09', 'A2', 'Percepción de la seguridad en la calle de día (0–10)', 'Alto', 'Positivo', 3, 'Escala directa', 'Cuestionario', 'YCI v2.3 MVP'),
('V10', 'A2', 'Percepción de la seguridad en la calle de noche (0–10)', 'Alto', 'Positivo', 3, 'Escala directa', 'Cuestionario', 'YCI v2.3 MVP'),
('V11', 'A2', 'Derramas en los últimos 5 años o aprobadas', 'Alto', 'Negativo', 3, 'Ninguna → 10 · pequeña (<1.000 €) → 6 · grande → 2 · no sé → no puntúa', 'Cuestionario', 'YCI v2.3 MVP'),
('V12', 'A2', 'Resultado de la última inspección técnica del edificio (IEE/ITE)', 'Alto', 'Positivo', 3, 'Favorable → 10 · desfavorable con obras hechas → 6 · desfavorable pendiente → 1 · no sé → no puntúa', 'Cuestionario (fuente pública por confirmar)', 'YCI v2.3 MVP'),
('V13', 'A2', 'Estado de cubierta, fachada y bajantes (0–10)', 'Medio', 'Positivo', 2, 'Escala directa', 'Cuestionario', 'YCI v2.3 MVP'),
('V14', 'A2', 'Aislamiento térmico y acústico de la vivienda (0–10)', 'Medio', 'Positivo', 2, 'Escala directa', 'Cuestionario', 'YCI v2.3 MVP'),
('V15', 'A2', 'Plagas en el edificio (cucarachas, chinches, roedores)', 'Medio', 'Negativo', 2, 'No → 10 · puntuales → 5 · recurrentes → 0', 'Cuestionario', 'YCI v2.3 MVP'),
('E01', 'B', 'Renta mensual (€) y gastos incluidos', 'Alto', 'Dato', 0, 'Se publica en rangos; alimenta el veredicto vs Z11', 'Cuestionario', 'YCI v2.3 MVP'),
('E02', 'B', 'Subida en la última renovación vs índice INE de actualización', 'Alto', 'Negativo', 3, '≤ índice → 10 · hasta +3 pp → 5 · > +3 pp → 0 · sin renovación → no puntúa', 'Cuestionario (renta anterior y actual)', 'YCI v2.3 MVP'),
('E03', 'B', 'Fianza + garantías adicionales que el inquilino declara haber pagado (meses en total)', 'Alto', 'Negativo', 3, '≤1 → 10 · 2 → 7 · 3 → 4 · >3 → 0', 'Cuestionario', 'YCI v2.3 MVP'),
('E04', 'B', '¿Declaras haber pagado honorarios de agencia?', 'Alto', 'Negativo', 3, 'No → 10 · Sí → 0', 'Cuestionario', 'YCI v2.3 MVP'),
('E05', 'B', 'Factura de energía en invierno (€/mes)', 'Medio', 'Negativo', 2, 'Por m² (Z13): ≤1 → 10 · ≤1,5 → 7 · ≤2,5 → 4 · >2,5 → 1 (a calibrar)', 'Cuestionario', 'YCI v2.3 MVP'),
('E06', 'B', 'Factura de energía en verano (€/mes)', 'Medio', 'Negativo', 2, 'Mismos tramos que E05 (a calibrar)', 'Cuestionario', 'YCI v2.3 MVP'),
('E07', 'B', 'Tiempo de respuesta a averías', 'Alto', 'Positivo', 3, '<1 semana → 10 · 1–4 semanas → 6 · >1 mes → 2 · nunca → 0 · no hubo → no puntúa', 'Cuestionario', 'YCI v2.3 MVP'),
('E08', 'B', 'Transparencia del contrato (0–10)', 'Medio', 'Positivo', 2, 'Escala directa', 'Cuestionario', 'YCI v2.3 MVP'),
('E09', 'B', 'Devolución de la fianza', 'Alto', 'Positivo', 3, 'Completa → 10 · parcial justificada → 7 · parcial sin justificar → 2 · no → 0 · en curso → no puntúa', 'Cuestionario', 'YCI v2.3 MVP'),
('E10', 'B', 'Ruido de vecinos y del edificio (0–10, 10 = sin ruido)', 'Alto', 'Positivo', 3, 'Escala directa', 'Cuestionario', 'YCI v2.3 MVP'),
('E11', 'B', 'Confort térmico en invierno (0–10)', 'Medio', 'Positivo', 2, 'Escala directa', 'Cuestionario', 'YCI v2.3 MVP'),
('E12', 'B', 'Confort térmico en verano (0–10)', 'Medio', 'Positivo', 2, 'Escala directa', 'Cuestionario', 'YCI v2.3 MVP'),
('E13', 'B', 'Valoración global de la experiencia (0–10)', 'Alto', 'Positivo', 3, 'Escala directa', 'Cuestionario', 'YCI v2.3 MVP'),
('E14', 'B', '¿Recomendarías esta vivienda?', 'Medio', 'Positivo', 2, 'Sí → 10 · no sé → 5 · no → 0', 'Cuestionario', 'YCI v2.3 MVP'),
('E15', 'B', 'Comentario libre (máx. 500 caracteres)', 'Medio', 'Dato', 0, 'No puntúa; resumen en la ficha', 'Cuestionario', 'YCI v2.3 MVP'),
('E16', 'B', 'Tipo de contrato (de vivienda habitual, de temporada o sin contrato escrito) y si era tu vivienda habitual', 'Medio', 'Positivo', 2, 'Vivienda habitual → 10 · temporada siendo tu vivienda habitual → 2 · sin contrato escrito → 0 · temporada porque solo la necesitabas unos meses → no puntúa · no lo sé → no puntúa', 'Cuestionario', 'YCI v2.3 MVP'),
('E17', 'B', '¿Pudiste empadronarte en la vivienda?', 'Medio', 'Positivo', 2, 'Sí, sin problema → 10 · sí, con pegas → 4 · no, la propiedad lo impidió → 0 · no lo intenté → no puntúa · no lo sé → no puntúa', 'Cuestionario', 'YCI v2.3 MVP')
on conflict (id) do update set
  bloque = excluded.bloque, pregunta = excluded.pregunta, impacto = excluded.impacto, signo = excluded.signo,
  peso_bruto = excluded.peso_bruto, baremo = excluded.baremo, fuente = excluded.fuente, version_excel = excluded.version_excel;

insert into public.registro_procesos (tipo, detalle, filas, version_excel)
values ('carga_datos', 'Script 009: criterios al día con el Excel YCI v2.3 (Z07, V09 y V10 renombrados; E16 y E17 añadidos)', 53, 'YCI v2.3 MVP');

commit;

-- Comprobación. Tiene que salir: 53 · 53 · Distancia a la institución de enseñanza más cercana · 2
select count(*) as criterios,
       count(*) filter (where version_excel = 'YCI v2.3 MVP') as con_v2_3,
       (select pregunta from public.criterios where id = 'Z07') as z07,
       (select count(*) from public.criterios where id in ('E16', 'E17')) as e16_e17
  from public.criterios;
