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

Esta es la versión usada en la prueba de Usera del 07/12/2026 (registro de decisiones, T12). Las rutas de los archivos están escritas a mano para el espacio de trabajo donde se ejecutó. Cuando se automaticen las descargas (P15), se leerán de una configuración. Las reglas para convertir los datos en criterios están en el registro de decisiones (D26), pendientes de validar (P24).
