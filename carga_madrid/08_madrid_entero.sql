-- =====================================================================
-- Yingo · ENTORNO DE PRUEBAS · Script 08 · Madrid entero (antes de los CSV)
-- 27 de diciembre de 2026 · decisión T19 · los 21 distritos de la capital
--
-- Para el proyecto «yingo-pruebas», que ya tiene los scripts 01 a 07.
-- Prepara la carga de los 111.118 edificios con viviendas de Madrid:
--   · una tabla de paso, «carga_madrid», donde se importan los tres CSV.
--     Un disparador convierte cada fila en su edificio y su nota del
--     sitio en el momento, y la tabla de paso se queda siempre VACÍA:
--     es lo normal
--   · el buscador de direcciones pasa a la base de datos
-- No borra nada: los 514 edificios de Sol conservan su número, así que
-- las fichas, las cuentas y la cadena siguen igual.
--
-- Cómo usarlo: SQL Editor → New query → pegar todo → Run. Después se
-- importan madrid_parte1.csv, madrid_parte2.csv y madrid_parte3.csv y se
-- ejecuta el 09.
-- Se puede repetir sin problema.
-- =====================================================================
begin;

do $$ begin
  if to_regclass('public.a1_datos') is not null or to_regclass('public.capas') is not null then
    raise exception 'Este script es solo para el proyecto de pruebas. Aquí están las tablas del mapa real: no sigo y no he tocado nada.';
  end if;
  if to_regclass('public.cadena') is null then
    raise exception 'Este script es para el entorno de pruebas ya instalado (scripts 01 a 07).';
  end if;
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'fichas' and column_name = 'cuestionario') then
    raise exception 'Falta el script 07 (los dos cuestionarios). Ejecútalo antes que este.';
  end if;
end $$;

create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------
-- 1. Buscador de direcciones en el servidor
-- ---------------------------------------------------------------------
-- Texto sin tildes, en minúsculas y sin signos (O'Donnell → odonnell)
create or replace function public._plano(t text) returns text
language sql immutable parallel safe set search_path = '' as $$
  select btrim(regexp_replace(lower(translate(t, 'áàäâÁÀÄÂéèëêÉÈËÊíìïîÍÌÏÎóòöôÓÒÖÔúùüûÚÙÜÛñÑçÇ''’´`',
                                                 'aaaaaaaaeeeeeeeeiiiiiiiioooooooouuuuuuuunncc')), '[^a-z0-9]+', ' ', 'g'))
$$;

alter table public.edificios add column if not exists buscar text
  generated always as (public._plano(calle || ' ' || numero)) stored;

-- Las direcciones que contienen todas las palabras escritas. Primero, el número exacto y las palabras
-- completas; después, las calles de nombre más corto y los números en orden.
create or replace function public.buscar_direcciones(p_texto text, p_limite int default 8) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_tipos constant text[] := array['calle', 'avenida', 'plaza', 'paseo', 'camino', 'carretera', 'travesia', 'glorieta', 'ronda',
                                   'pasaje', 'cuesta', 'costanilla', 'de', 'del', 'la', 'las', 'los', 'el', 'y'];
  v_t text[];
  v_clave text;   -- la palabra que más acota: es la que usa el índice
  v_num text;
begin
  select array_agg(case when i < n then   -- abreviaturas, salvo en la palabra que aún se está escribiendo
           case w when 'c' then 'calle' when 'cl' then 'calle' when 'av' then 'avenida' when 'avd' then 'avenida' when 'avda' then 'avenida'
                  when 'pza' then 'plaza' when 'plza' then 'plaza' when 'pso' then 'paseo' when 'ctra' then 'carretera'
                  when 'sta' then 'santa' when 'sto' then 'santo' when 'dr' then 'doctor' when 'gral' then 'general' when 'ntra' then 'nuestra'
                  else w end
           else w end order by i)
    into v_t
    from (select w, i, count(*) over () as n
            from unnest(regexp_split_to_array(public._plano(left(coalesce(p_texto, ''), 80)), ' ')) with ordinality x(w, i)
           where w <> '' limit 8) t;
  select w into v_clave from unnest(v_t) w
   where w !~ '^[0-9]' and length(w) >= 2 and not (w = any(v_tipos)) order by length(w) desc limit 1;
  if v_clave is null then return '[]'::jsonb; end if;
  select w into v_num from unnest(v_t) with ordinality x(w, i) where w ~ '^[0-9]' order by i desc limit 1;
  return coalesce((select jsonb_agg(to_jsonb(r) - 'orden' order by r.orden) from (
    select row_number() over (order by
             case when v_num is null then 0 when public._plano(e.numero) = v_num then 0
                  when public._plano(e.numero) like v_num || '%' then 1 else 2 end,
             case when (select bool_and(' ' || e.buscar like '% ' || w || '%') from unnest(v_t) w) then 0 else 1 end,
             case when (' ' || e.buscar || ' ') like '% ' || v_clave || ' %' then 0 else 1 end,
             length(e.calle), e.calle, coalesce((regexp_match(e.numero, '^\d+'))[1]::bigint, 0), e.numero, e.distrito, e.id) as orden,
           e.id as edificio_id, e.calle, e.numero, e.tipo, e.distrito, e.barrio, m.nota
      from public.edificios e left join public.mapa_a1 m on m.edificio_id = e.id
     where e.buscar like '%' || v_clave || '%'
       and e.buscar like all (select '%' || w || '%' from unnest(v_t) w)
     order by 1 limit least(greatest(coalesce(p_limite, 8), 1), 40)) r), '[]'::jsonb);
end $$;

revoke execute on function public._plano(text), public.buscar_direcciones(text, int) from public, anon, authenticated;
grant execute on function public.buscar_direcciones(text, int) to anon, authenticated;

-- ---------------------------------------------------------------------
-- 2. Tabla de paso para los CSV
-- ---------------------------------------------------------------------
-- Todo en texto, para que el importador de Supabase no cambie nada. Los criterios van compactos
-- («Z01~138~10~0~Opañel|Z02~…»: criterio, valor, puntos, lo que resta, detalle y si es estimado).
drop table if exists public.carga_madrid;
create table public.carga_madrid (
  id text, ref text, tipo text, calle text, numero text, cp text, distrito text, barrio text, seccion text, lon text, lat text,
  anio text, uso text, viviendas text, nota text, etiqueta text, compra text, criterios text, zona text
);
comment on table public.carga_madrid is 'Tabla de paso para importar madrid_parte1.csv, madrid_parte2.csv y madrid_parte3.csv. Siempre está vacía: cada fila pasa sola a edificios y mapa_a1.';
alter table public.carga_madrid enable row level security;
revoke all on public.carga_madrid from public, anon, authenticated;

create or replace function public._carga_madrid_fila() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_maximos constant jsonb := '{"Z01":0.25,"Z02":0.1,"Z03":0.25,"Z04":0.15,"Z05":0.1,"Z06":0.15,"Z07":0.1,"Z08":0.1,"Z09":0.15,"Z12":0.2,"P02":0.2}';
  v_version constant timestamptz := '2026-12-27 12:00+01';
  v_id bigint := new.id::bigint;
  v_punto extensions.geometry := extensions.st_setsrid(extensions.st_makepoint(new.lon::float8, new.lat::float8), 4326);
  v_crit jsonb;
  z text[] := string_to_array(coalesce(new.zona, ''), '~');
  v_zona jsonb;
begin
  -- Si este edificio ya está cargado con estos datos (un CSV repetido), no se vuelve a escribir: así la base no engorda
  if exists (select 1 from public.mapa_a1 where edificio_id = v_id and version_motor = '0.5.0' and calculado = v_version) then return null; end if;
  select jsonb_agg(jsonb_build_object('id', c[1],
             'valor', case when c[2] like '%/%' then jsonb_build_object('supermercado', split_part(c[2], '/', 1)::numeric, 'farmacia', split_part(c[2], '/', 2)::numeric)
                           else to_jsonb(c[2]::numeric) end,
             'puntos', c[3]::numeric, 'resta', c[4]::numeric, 'max', v_maximos -> c[1])
           || case when coalesce(c[5], '') <> '' then jsonb_build_object('detalle', c[5]) else '{}'::jsonb end
           || case when coalesce(c[6], '') <> '' then jsonb_build_object('estimado', c[6]) else '{}'::jsonb end order by i)
    into v_crit
    from (select string_to_array(t, '~') as c, i from unnest(string_to_array(new.criterios, '|')) with ordinality x(t, i)) y;
  v_zona := jsonb_build_object('seccion', new.seccion);
  if coalesce(z[1], '') <> '' then
    v_zona := v_zona || jsonb_build_object('renta_persona', jsonb_build_object('valor', z[1]::numeric, 'anio', 2024)
      || case when coalesce(z[2], '') <> '' then jsonb_build_object('estimado', z[2]) else '{}'::jsonb end);
  end if;
  if coalesce(z[3], '') <> '' then
    v_zona := v_zona || jsonb_build_object('alquiler_referencia', jsonb_build_object('min', z[3]::numeric, 'max', z[4]::numeric,
        'mediana', nullif(z[5], '')::numeric, 'm2_mediana', nullif(z[6], '')::numeric, 'viviendas', nullif(z[7], '')::numeric, 'anio', nullif(z[8], '')::int)
      || case when coalesce(z[9], '') <> '' then jsonb_build_object('estimado', z[9]) else '{}'::jsonb end);
  end if;

  insert into public.edificios (id, ref_catastral, tipo, calle, numero, codigo_postal, distrito, barrio, seccion_censal, coordenadas,
                                anio_construccion, uso_principal, num_viviendas)
  values (v_id, new.ref, new.tipo, new.calle, new.numero, nullif(new.cp, ''), new.distrito, new.barrio, new.seccion, v_punto,
          nullif(new.anio, '')::int, new.uso, new.viviendas::int)
  on conflict (id) do update set ref_catastral = excluded.ref_catastral, tipo = excluded.tipo, calle = excluded.calle, numero = excluded.numero,
    codigo_postal = excluded.codigo_postal, distrito = excluded.distrito, barrio = excluded.barrio, seccion_censal = excluded.seccion_censal,
    coordenadas = excluded.coordenadas, anio_construccion = excluded.anio_construccion, uso_principal = excluded.uso_principal,
    num_viviendas = excluded.num_viviendas;

  insert into public.mapa_a1 (edificio_id, tipo, calle, numero, distrito, coordenadas, nota, etiqueta, penalizaciones, desglose,
                              criterios_sin_dato, version_motor, version_excel, calculado)
  values (v_id, new.tipo, new.calle, new.numero, new.distrito, v_punto, new.nota::numeric, new.etiqueta, 0,
          jsonb_build_object('barrio', new.barrio, 'viviendas', new.viviendas::int, 'anio', nullif(new.anio, '')::int, 'indice', 'yingo',
            'criterios', v_crit || '[{"id":"Z14","estado":"por vivienda, en la fase 3"}]'::jsonb, 'penalizaciones', '[]'::jsonb,
            'zona', v_zona, 'nota_compra', new.compra::numeric),
          '{Z14}', '0.5.0', 'YCI v2.4 MVP', v_version)
  on conflict (edificio_id) do update set tipo = excluded.tipo, calle = excluded.calle, numero = excluded.numero, distrito = excluded.distrito,
    coordenadas = excluded.coordenadas, nota = excluded.nota, etiqueta = excluded.etiqueta, penalizaciones = 0, desglose = excluded.desglose,
    criterios_sin_dato = excluded.criterios_sin_dato, version_motor = excluded.version_motor, version_excel = excluded.version_excel,
    calculado = excluded.calculado;
  return null;   -- la fila ya está en su sitio: en la tabla de paso no se guarda nada
end $$;
revoke execute on function public._carga_madrid_fila() from public, anon, authenticated;
create trigger carga_madrid_reparte before insert on public.carga_madrid for each row execute function public._carga_madrid_fila();

commit;

notify pgrst, 'reload schema';

-- Comprobación (esperado la primera vez: sí · 514). Ahora toca importar los tres CSV en la tabla carga_madrid.
select case when to_regclass('public.carga_madrid') is not null then 'sí' else 'no' end as listo_para_los_csv,
       (select count(*) from public.edificios) as edificios_ahora;
