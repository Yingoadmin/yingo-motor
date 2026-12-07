-- =====================================================================
-- Yingo · Script 003b · Preparar la tabla mapa_a1 para importar 4_mapa_a1.csv
-- Ejecutar ANTES de importar el cuarto CSV (si ya falló una vez, también).
-- Por qué: el importador de Supabase no entiende las listas como {Z03,Z14}
-- de la columna criterios_sin_dato y las deja vacías, y la tabla las rechaza.
-- Qué hace: vacía mapa_a1 por si quedó algo a medias y deja que esa columna
-- acepte vacíos durante la importación. El script 004 la rellena a partir
-- del desglose y la vuelve a dejar obligatoria.
-- =====================================================================
truncate table public.mapa_a1;
alter table public.mapa_a1 alter column criterios_sin_dato drop not null;
