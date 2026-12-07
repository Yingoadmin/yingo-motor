-- =====================================================================
-- Yingo · Fase 2 · Tablas para la nota A1
-- Script 001 · versión 1 · 6 de diciembre de 2026
-- Decisiones del registro: T08 (Supabase en la UE), T09 (roles),
-- T10 (Claude sin datos personales), T11 (modelo de datos de la fase 2)
--
-- Cómo usarlo: en Supabase, SQL Editor → New query → pegar todo → Run.
-- Se ejecuta UNA sola vez. Si se ejecuta dos veces, dará error porque
-- las tablas ya existen, y no cambia nada.
--
-- Qué queda abierto al público (solo lectura): mapa_a1 y criterios.
-- Todo lo demás queda cerrado. Nadie puede escribir desde la web.
-- =====================================================================

begin;

-- PostGIS ya se activó a mano (esquema "extensions"). Esto solo lo
-- confirma y no hace nada si ya está.
create extension if not exists postgis with schema extensions;


-- ---------------------------------------------------------------------
-- 1. Secciones censales (INE): zonas pequeñas con datos de contexto
-- ---------------------------------------------------------------------
create table public.secciones_censales (
  codigo                text primary key,          -- código INE (10 dígitos)
  distrito              text not null,
  zona                  extensions.geometry(MultiPolygon, 4326) not null,
  renta_media_persona   numeric,                   -- Z10 · €/año · no puntúa
  pisos_turisticos_100  numeric,                   -- Z09 · por cada 100 viviendas
  indice_alquiler_min   numeric,                   -- Z11 · €/mes · no puntúa
  indice_alquiler_max   numeric,
  fuentes               jsonb not null default '{}'::jsonb,
  fecha_datos           date
);
create index secciones_censales_zona_idx on public.secciones_censales using gist (zona);
comment on table public.secciones_censales is
  'Secciones censales del INE con renta, pisos turísticos e índice de alquiler (Z09, Z10, Z11). Cerrada.';


-- ---------------------------------------------------------------------
-- 2. Edificios: un portal o una casa unifamiliar por fila
-- ---------------------------------------------------------------------
create table public.edificios (
  id                 bigint generated always as identity primary key,
  ref_catastral      text not null unique,          -- parcela catastral (14 caracteres)
  tipo               text not null check (tipo in ('plurifamiliar', 'unifamiliar')),
  calle              text not null,
  numero             text not null,
  codigo_postal      text,
  distrito           text not null,
  barrio             text,
  seccion_censal     text references public.secciones_censales (codigo),
  coordenadas        extensions.geometry(Point, 4326) not null,
  anio_construccion  int,                           -- Z12
  uso_principal      text,                          -- Z15 · uso catastral predominante (P01)
  num_viviendas      int,                           -- para los sellos del 20 % (D12)
  creado             timestamptz not null default now(),
  actualizado        timestamptz not null default now()
);
create index edificios_coordenadas_idx on public.edificios using gist (coordenadas);
create index edificios_distrito_idx on public.edificios (distrito);
comment on table public.edificios is
  'Edificios plurifamiliares y casas unifamiliares, con datos del Catastro. Sin pisos ni puertas en la fase 2 (T11). Cerrada.';


-- ---------------------------------------------------------------------
-- 3. Capas: lugares de referencia para medir distancias
-- ---------------------------------------------------------------------
create table public.capas (
  id            bigint generated always as identity primary key,
  tipo          text not null check (tipo in (
                  'metro_cercanias',   -- Z01
                  'parada_bus',        -- Z02
                  'estacion_aire',     -- Z04 (valor = NO2 media anual)
                  'zona_verde',        -- Z05 (superficie_ha > 1)
                  'centro_salud',      -- Z06
                  'colegio_publico',   -- Z07
                  'supermercado',      -- Z08
                  'farmacia',          -- Z08
                  'edar_vertedero'     -- P02
                )),
  nombre        text,
  lugar         extensions.geometry(Geometry, 4326) not null,
  superficie_ha numeric,
  valor         numeric,
  fuente        text not null,
  fecha_datos   date
);
create index capas_lugar_idx on public.capas using gist (lugar);
create index capas_tipo_idx on public.capas (tipo);
comment on table public.capas is
  'Estaciones, paradas, centros de salud, colegios, comercios, zonas verdes, depuradoras y estaciones de aire. Cerrada.';


-- ---------------------------------------------------------------------
-- 4. Datos de A1: los valores reales de cada edificio (de dónde sale la nota)
--    Z13 (superficie) y Z14 (certificado energético) son de cada vivienda:
--    llegan en la fase 3, con los pisos (T11).
-- ---------------------------------------------------------------------
create table public.a1_datos (
  edificio_id                bigint primary key references public.edificios (id) on delete cascade,
  z01_metro_m                numeric,
  z02_paradas_bus_300m       int,
  z03_ruido_lden_db          numeric,
  z04_no2_ugm3               numeric,
  z05_zona_verde_m           numeric,
  z06_centro_salud_m         numeric,
  z07_colegios_500m          int,
  z07_colegio_a_menos_1km    boolean,
  z08_supermercado_300m      boolean,
  z08_farmacia_300m          boolean,
  z09_pisos_turisticos_100   numeric,
  z10_renta_media            numeric,
  z11_indice_alquiler_min    numeric,
  z11_indice_alquiler_max    numeric,
  z12_anio_construccion      int,
  z15_uso_catastral          text,
  p02_edar_vertedero_500m    boolean,
  fuentes                    jsonb not null default '{}'::jsonb,  -- fuente y fecha de cada dato
  fecha_datos                date not null default current_date
);
comment on table public.a1_datos is
  'Valores de los criterios A1 de cada edificio, antes de puntuar. Tabla de trabajo. Cerrada.';


-- ---------------------------------------------------------------------
-- 5. Mapa A1: lo que ve el público. La rellena el cálculo del motor.
--    Primero la tarjeta resumen (nota y etiqueta); el desglose guarda,
--    para quien quiera verlo, el valor real, la fuente, la fecha y los
--    puntos de cada criterio (T12).
-- ---------------------------------------------------------------------
create table public.mapa_a1 (
  edificio_id         bigint primary key references public.edificios (id) on delete cascade,
  tipo                text not null,
  calle               text not null,
  numero              text not null,
  distrito            text not null,
  coordenadas         extensions.geometry(Point, 4326) not null,
  nota                numeric(4, 2) not null check (nota between 0 and 10),
  etiqueta            text not null,
  penalizaciones      numeric(4, 2) not null default 0,
  desglose            jsonb not null,
  criterios_sin_dato  text[] not null default '{}',
  version_motor       text not null,
  version_excel       text not null,
  calculado           timestamptz not null default now()
);
create index mapa_a1_coordenadas_idx on public.mapa_a1 using gist (coordenadas);
comment on table public.mapa_a1 is
  'Nota A1 publicada de cada edificio, con su desglose. Lectura pública; solo escribe el cálculo del servidor.';


-- ---------------------------------------------------------------------
-- 6. Criterios: copia de los criterios del Excel YCI (D06)
-- ---------------------------------------------------------------------
create table public.criterios (
  id             text primary key,                 -- Z01, Z02…
  bloque         text not null,                    -- A1, A2, B, F
  pregunta       text not null,
  impacto        text,
  signo          text,
  peso_bruto     numeric,
  baremo         text,
  fuente         text,
  version_excel  text not null
);
comment on table public.criterios is
  'Criterios, pesos y baremos copiados del Excel YCI. Lectura pública, para explicar cada nota.';


-- ---------------------------------------------------------------------
-- 7. Registro de procesos: cada carga, cálculo o cambio de tablas
-- ---------------------------------------------------------------------
create table public.registro_procesos (
  id             bigint generated always as identity primary key,
  tipo           text not null check (tipo in ('carga_datos', 'calculo_notas', 'cambio_esquema')),
  detalle        text not null,
  filas          int,
  version_motor  text,
  version_excel  text,
  fecha          timestamptz not null default now()
);
comment on table public.registro_procesos is
  'Trazabilidad: qué se cargó o calculó, cuándo y con qué versión. Cerrada.';


-- ---------------------------------------------------------------------
-- 8. Seguridad: candado RLS en todas y permisos explícitos
-- ---------------------------------------------------------------------
alter table public.secciones_censales enable row level security;
alter table public.edificios          enable row level security;
alter table public.capas              enable row level security;
alter table public.a1_datos           enable row level security;
alter table public.mapa_a1            enable row level security;
alter table public.criterios          enable row level security;
alter table public.registro_procesos  enable row level security;

-- Por si acaso: quitar cualquier permiso a los visitantes (anon) y a los
-- usuarios con cuenta (authenticated) en todas las tablas nuevas.
revoke all on public.secciones_censales, public.edificios, public.capas,
              public.a1_datos, public.mapa_a1, public.criterios,
              public.registro_procesos
  from anon, authenticated;

-- Abrir SOLO la lectura de mapa_a1 y criterios.
grant select on public.mapa_a1, public.criterios to anon, authenticated;

create policy "Lectura pública del mapa A1"
  on public.mapa_a1 for select
  to anon, authenticated
  using (true);

create policy "Lectura pública de los criterios"
  on public.criterios for select
  to anon, authenticated
  using (true);

-- No hay ninguna regla de escritura: desde la web no se puede escribir
-- nada. Solo escriben los procesos del servidor con la clave secreta.


-- ---------------------------------------------------------------------
-- 9. Primera anotación en el registro de procesos
-- ---------------------------------------------------------------------
insert into public.registro_procesos (tipo, detalle)
values ('cambio_esquema', 'Script 001: creación de las tablas de la fase 2 (T11).');

commit;
