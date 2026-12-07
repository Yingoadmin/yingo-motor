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
