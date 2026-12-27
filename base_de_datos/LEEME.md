# Yingo · Base de datos (fase 2)

Scripts para crear y llenar la base de datos de Yingo en Supabase (PostgreSQL con PostGIS, región de la UE).
Aquí solo hay código. Los datos descargados y los CSV generados se quedan en el ordenador de Javier (carpeta `YINGO\datos`) y no se suben a GitHub.

## Scripts SQL, en orden

Se ejecutan en Supabase → SQL Editor → pegar → Run.

| Script | Qué hace | Cuándo |
|---|---|---|
| `001_fase2_tablas.sql` | Crea las 7 tablas de la fase 2, con RLS (candado por filas) en todas. Solo `mapa_a1` y `criterios` se pueden leer desde fuera, y nadie puede escribir desde la web | Una vez, al crear la base de datos (hecho el 07/12/2026) |
| `002_comprobacion_fase2.sql` | Solo lee: comprueba que las tablas existen, que todas tienen RLS y qué se puede leer desde fuera | Después del 001, o cuando se quiera revisar |
| `003_antes_de_cargar.sql` | Permite cargar los edificios con su número de identificación ya puesto | Antes de importar los CSV |
| `003b_antes_de_importar_mapa_a1.sql` | Vacía `mapa_a1` y deja la columna `criterios_sin_dato` aceptar vacíos, porque el importador de CSV de Supabase no lee listas | Antes de importar el cuarto CSV |
| `004_despues_de_cargar.sql` | Ajusta el contador de edificios, repara lo que el importador guarda mal (JSON como texto y listas vacías), copia los 51 criterios del Excel YCI y anota la carga en `registro_procesos`. Termina con un resumen para comprobar | Después de importar los 4 CSV |
| `009_criterios_v2_3.sql` | Pone los criterios al día con el Excel YCI v2.3: «Institución de enseñanza» (Z07), «Percepción de la seguridad en la calle de día / de noche» (V09, V10), y añade E16 (tipo de contrato) y E17 (empadronamiento). No cambia ninguna nota. Se puede repetir | Una vez, después del 008 (11/12/2026) |

Los CSV se importan en este orden, desde Table Editor → tabla → Insert → Import data from CSV: `1_secciones_censales.csv` → `2_edificios.csv` → `3_a1_datos.csv` → `4_mapa_a1.csv`.

Las filas de `registro_procesos` del 004 describen la carga de Usera del 07/12/2026. Para otro distrito hay que cambiarlas.

## Programas de la carga (`carga/`)

Convierten las descargas públicas en los CSV y calculan la nota A1 con el motor (`motor/motor.js`, sin modificarlo).

| Programa | Qué hace |
|---|---|
| `p1_catastro.py` | Lee los edificios y las direcciones del Catastro (INSPIRE) y se queda con los del distrito que tienen al menos una vivienda |
| `p2_a1_datos.py` | Calcula para cada edificio los datos de la nota A1: distancias a metro, bus, parques, centros de salud, colegios y comercios (OpenStreetMap), calidad del aire (Ayuntamiento de Madrid) y pisos turísticos por sección censal (Inside Airbnb e INE). De Inside Airbnb nunca se usa el nombre del anfitrión |
| `p3_motor.mjs` | Pasa esos datos por el motor Yingo y obtiene la nota A1 y su desglose |
| `p4_csv.py` | Escribe los 4 CSV para Supabase |
| `p5_mapa.py` y `mapa_plantilla.html` | Generan el mapa de prueba con las notas |

Esta es la versión usada en la prueba de Usera del 07/12/2026 (registro de decisiones, T12). La carga de los 5 distritos piloto está en `carga_5_distritos/`. Las rutas de los archivos están escritas a mano para el espacio de trabajo donde se ejecutó. Cuando se automaticen las descargas (P15), se leerán de una configuración. Las reglas para convertir los datos en criterios están en el registro de decisiones (D26), pendientes de validar (P24).

## Carga de los 5 distritos piloto (`carga_5_distritos/`, 07/12/2026)

Sustituye a la prueba de Usera: vuelve a cargar Usera junto con Centro, Puente de Vallecas, Latina y Carabanchel, y añade el ruido del tráfico (Z03, que sí puntúa), la renta media por persona (Z10) y el alquiler habitual de la zona (Z11), que son solo contexto, y los nombres oficiales de las calles, con tildes.

| Script o programa | Qué hace |
|---|---|
| `005_antes_de_cargar_5_distritos.sql` | Vacía secciones, edificios, datos A1 y notas (los criterios y el registro no se tocan) y prepara las columnas como el 003 y el 003b |
| `006_despues_de_cargar_5_distritos.sql` | Lo mismo que el 004, sin volver a copiar los criterios, y con el resumen esperado: 756 · 38289 · 38289 · 38289 · 51 · 0 · 0 · 0 |
| `c1_catastro.py` | Edificios con al menos una vivienda dentro de los 5 distritos (Catastro INSPIRE), con su contorno para medir el ruido |
| `c2_a1_datos.py` y `serpavi.py` | Distrito y sección censal (INE), nombre oficial de la calle (callejero del Ayuntamiento) y datos A1. Ruido: el valor Lden más alto del Mapa Estratégico de Ruido 2021 alrededor del edificio, a 2 m de su contorno (fachada más expuesta). Alquiler: percentiles 25 y 75 del alquiler mensual de pisos en la sección (SERPAVI, último año) |
| `c3_motor.mjs` | Nota A1 con el motor v0.1, sin modificarlo, ya con Z03 |
| `c4_csv.py` | Los CSV para Supabase; `mapa_a1` va en dos partes de menos de 40 MB |

Los CSV se importan en este orden: `1_secciones_censales.csv` → `2_edificios.csv` → `3_a1_datos.csv` → `4_mapa_a1_parte1.csv` y `4_mapa_a1_parte2.csv` (los dos en `mapa_a1`).

## Índice Yingo y motor v0.2 (`carga_indice_yingo/`, 07/12/2026)

Recalcula la nota A1 de los mismos 38.289 edificios con el índice Yingo (registro de decisiones, D29 a D31): cada criterio solo resta, las restas se multiplican, cada criterio puntúa con una curva continua y los datos que faltan se estiman con los vecinos más cercanos. Las curvas salen de la hoja «Índice Yingo» del Excel YCI v2.2.

| Script o programa | Qué hace |
|---|---|
| `007_antes_indice_yingo.sql` | Vacía secciones, edificios, datos A1 y notas (el registro no se toca), añade a `a1_datos` las distancias nuevas (parada de autobús, colegio, supermercado, farmacia, depuradora o vertedero) y la columna `estimados`, y actualiza los 51 criterios al texto del Excel v2.2 |
| `008_despues_indice_yingo.sql` | Lo mismo que el 006, repara también `estimados`, anota la carga en `registro_procesos` y termina con el resumen esperado: 756 · 38289 · 38289 · 38289 · 51 · 0 · 0 · 0 |
| `i2_a1_datos.py`, `estimar.py` y `serpavi.py` | Los datos A1, ahora con la distancia a lo más cercano en vez de contar lo que hay a menos de X metros. `estimar.py` rellena los datos que faltan: para un edificio, la media de los 3 edificios más cercanos con dato a menos de 300 m, y si no, la del barrio, la del distrito o la de los 5 distritos; para una sección censal, la media de las 3 secciones más cercanas con dato a menos de 1 km, y si no, la del distrito. Cada estimación queda anotada en `estimados` |
| `i3_motor.mjs` | Nota A1 con el motor v0.2 (`motor/motor.js`, función `indiceYingo`) |
| `i4_csv.py` | Los CSV para Supabase; `mapa_a1` va en dos partes |

Usa los edificios del `c1_catastro.py` de la carga de los 5 distritos. Los CSV se importan en el mismo orden que en esa carga.

## Madrid capital en la versión de pruebas (`carga_madrid/`, 27/12/2026)

Los 21 distritos: 111.118 edificios con viviendas. Solo para el proyecto de pruebas, con su modelo de datos (una sola copia del desglose por edificio: unos 1,7 KB). Los 38.289 edificios del piloto conservan su número. Mismas reglas que la carga del índice Yingo, con dos cambios: OpenStreetMap se lee de la respuesta original de Overpass, y un vertedero de OpenStreetMap solo cuenta si mide 1 ha o más.

| Script o programa | Qué hace |
|---|---|
| `m1_catastro.py` | Edificios con al menos una vivienda en todo el término municipal |
| `m2_a1_datos.py`, `osm_bruto.py`, `estimar.py` y `serpavi.py` | Distrito, sección censal, nombre oficial de la calle y datos del sitio de cada edificio |
| `m3_motor.mjs` | Nota del sitio con el motor v0.5, sin modificarlo |
| `m4_salidas.py` | Tres CSV compactos (una fila por edificio), el archivo de los edificios del mapa (`docs/pruebas/madrid_edificios.json`) y una copia de referencia para comprobar la carga |
| `m6_zonas.py` | Los otros dos niveles del mapa (`madrid_barrios.json` y `madrid_zonas.json`): nota media de los edificios de cada barrio y de cada sección censal, con el contorno recortado a la parte habitada. Se ejecuta antes del `m5` |
| `m5_vista_previa.py` | Una sola página HTML con el mapa y todas las fichas dentro, para abrirla sin conexión a la base de datos |
| `08_madrid_entero.sql` | Antes de los CSV: buscador de direcciones en el servidor y tabla de paso `carga_madrid`. Un disparador convierte cada fila importada en su edificio y su nota |
| `09_madrid_comprobar.sql` | Después de los CSV: comprueba que no falta ningún edificio, crea el índice del buscador, recalcula las viviendas con fichas y quita la tabla de paso |
