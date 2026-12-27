# Yingo

Yingo pone nota a las viviendas de Madrid para quien busca alquilar o comprar. La nota combina datos públicos del sitio con lo que cuentan las personas que han vivido allí, y explica siempre de dónde sale cada punto.

Este repositorio es público para que cualquiera pueda comprobar cómo se calculan las notas.

**Estado:** en pruebas. La versión de pruebas cubre **Madrid capital entera** (21 distritos, 111.118 edificios con viviendas) con el cuestionario, la moderación y las páginas de información. El primer mapa, con los 5 distritos piloto (38.289 edificios) y solo la nota del sitio, sigue publicado.

**Versión de pruebas:** https://yingoadmin.github.io/yingo-motor/pruebas/

**Mapa de los 5 distritos piloto:** https://yingoadmin.github.io/yingo-motor/

## Qué hay en cada carpeta

| Carpeta | Qué contiene |
|---|---|
| `motor/` | El cálculo de las notas: `motor.js` (el cálculo), `baremos.js` (cómo puntúa cada respuesta) y `config.js` (parámetros) |
| `fuentes/` | El Excel `YCI_v2.4_MVP.xlsx`, con los criterios, los pesos, los baremos y las curvas del índice Yingo. Es la fuente única de verdad |
| `datos/` | `criterios.json`, generado desde el Excel. No se edita a mano |
| `herramientas/` | `excel_a_json.py` convierte el Excel en datos. `montar_pagina.mjs` monta el banco de pruebas |
| `tests/` | 29 comprobaciones automáticas del motor, con el resultado esperado calculado a mano |
| `web/` | Banco de pruebas del motor: una página que funciona sola al abrirla |
| `base_de_datos/` | Los scripts que crean la base de datos y los programas que cargan los datos públicos. Tiene su propia nota (`LEEME.md`) |
| `docs/` | Lo que se publica en la web: el mapa de los 5 distritos piloto y, en `docs/pruebas/`, la versión de pruebas completa (mapa de Madrid, cuestionario, propiedad, moderación y páginas de información). Los archivos `madrid_*.json` de `docs/pruebas/` son los tres niveles del mapa: nota media por barrios, por zonas (secciones censales) y nota de cada edificio |

## Cómo se calcula (resumen)

Hay tres notas:

- **A1 · Sitio:** solo datos públicos: transporte, ruido del tráfico, calidad del aire, zonas verdes, centros de salud, centros de enseñanza, comercios, pisos turísticos, año de construcción y distancia a depuradoras o vertederos. Se calcula con el **índice Yingo** (ver abajo).
- **A2 · Vivienda:** lo que cuentan inquilinos y antiguos propietarios sobre la vivienda y el edificio.
- **B · Experiencia:** lo que cuentan los inquilinos sobre el alquiler.

### El índice Yingo (las tres notas)

- Se parte de 10 y cada criterio **solo puede restar**, como mucho hasta su máximo: el metro y el ruido, hasta un 25 %; el año de construcción y las depuradoras o vertederos, hasta un 20 %; el aire, el centro de salud y los pisos turísticos, hasta un 15 %; el autobús, el parque, el colegio y los comercios, hasta un 10 %.
- Las restas **se multiplican**: nota = 10 × (1 − resta del metro) × (1 − resta del ruido) × … Así, ir muy bien en una cosa no tapa ir mal en otra, y un criterio con un 10 no suma nada.
- Cada criterio puntúa con una **curva continua**, sin saltos: por ejemplo, el metro a 200 m o menos da un 10, a 400 m un 8, a 800 m un 4 y a 1.600 m o más un 0, y entre medias se reparte en línea recta. Para el aire se usa la guía de la OMS (10 µg/m³ de NO₂ al año).
- Si falta un dato, se usa la media de los 3 edificios (o zonas) más cercanos que sí lo tienen; si no los hay, la del barrio o la del distrito. La ficha indica qué datos son estimados.
- Multiplicar factores bebe de la misma idea que la Q de Barton, el índice de calidad de la roca que se usa en ingeniería del terreno. El índice Yingo es propio: sus criterios, curvas y máximos están en la hoja «Índice Yingo» del Excel.

**A2 y B usan el mismo índice** (motor v0.3): cada respuesta solo puede restar, según su impacto en el Excel: hasta un 20 % si es alto, un 12 % si es medio y un 6 % si es bajo. Lo normal (un contrato de vivienda habitual, la fianza devuelta entera) no suma nada; las pegas restan y se multiplican.

**Media bayesiana en A2 y B** (motor v0.3): una vivienda parte de la nota de las viviendas de su alrededor, que vale como 3 fichas, y se acerca a lo que dicen sus fichas a medida que llegan:

nota = (n × lo que dicen sus n fichas + 3 × media del entorno) ÷ (n + 3)

Así una sola ficha, buena o mala, no decide la nota, no hay saltos y las fichas que confirman nunca la llevan más allá de lo que dicen. Si no hay viviendas con nota alrededor (300, 600 o 1.000 m), se usa la media de todas; si aún no hay ninguna, se parte de 6. Cada ficha pesa según su nivel de verificación. La **fiabilidad** (cuántas fichas hay y cuánto coinciden) se muestra aparte, como etiqueta: no sube ni baja la nota.

**Subarriendo** (motor v0.3.1): si dos fichas de la misma vivienda coinciden en fechas porque una persona alquilaba una habitación a otra que tenía el contrato, el equipo puede marcar la del subarrendado para que cuente en A2 (cómo es la vivienda) pero no en B (la gestión del alquiler): su casero no era la propiedad.

**Fotos y años vividos** (motor v0.4): una ficha sin contrato con fotos de la vivienda comprobadas (y borradas) pesa un poco más (+0,10) y cuenta como medio verificada al calcular la fiabilidad. Y si hay pocas fichas pero entre todas cubren muchos años viviendo allí, la fiabilidad no es «Insuficiente»: 10 años o más dan «Media», y de 5 a 9, «Baja». La defensa ante oleadas de fichas (cuarentena de un edificio, avisos de rachas, cuentas nuevas, comentarios casi iguales y fechas que no encajan) está en la base de datos de la versión de pruebas.

**Dos cuestionarios** (motor v0.5, Excel v2.4): el rápido (10 preguntas, se envía solo con un correo) y el completo (con una cuenta con contraseña). Cada respuesta pesa lo mismo en los dos, así que cuentan igual en la nota; pero una ficha rápida vale media ficha para la fiabilidad: para llegar a las 3 fichas, en los años que cubren y en la β de cada pregunta. Las preguntas de la v2.4 son más precisas y todas admiten «no lo sé»: la orientación de las ventanas (V16) en vez de la luz natural, las calidades percibidas de la vivienda (V17) y del edificio (V18) en vez del estado y los acabados y de la cubierta, la fachada y las bajantes, y el tipo de ventanas (V19) en vez del aislamiento. La columna «Cuestionario corto» del Excel dice qué preguntas entran en el rápido.

- **Nota de alquiler:** A1 × 35 % + A2 × 25 % + B × 40 %, menos las penalizaciones (como mucho −4).
- **Nota de compra:** A1 × 60 % + A2 × 40 %, menos las penalizaciones del edificio.

**Lo que nunca cuenta en la nota:** lo que declare la propiedad (se muestra aparte), las opiniones de más de cinco años y las fichas de viviendas en las que vive el propietario. Yingo no publica nombres de personas y nunca cobra a propietarios ni a gestoras por nada que afecte a la nota.

La nota es orientativa: no sustituye a una inspección técnica, una tasación ni asesoramiento legal.

## Cuando cambie el Excel

1. Guardar el Excel nuevo en `fuentes/`.
2. `npm run datos` regenera `datos/criterios.json`.
3. `npm test` comprueba el motor. Si un baremo ha cambiado de texto, un test falla y dice cuál hay que actualizar en `motor/baremos.js`. Los pesos y las curvas del índice Yingo se actualizan solos.
4. `npm run pagina` regenera el banco de pruebas.

## Datos y atribuciones

La nota del sitio usa datos abiertos:

- **Catastro**, Dirección General del Catastro (edificios y direcciones, INSPIRE).
- **OpenStreetMap**, © colaboradores de OpenStreetMap, licencia ODbL (transporte, parques, centros de salud, colegios y comercios).
- **Ayuntamiento de Madrid**, portal de datos abiertos (calidad del aire, Mapa Estratégico de Ruido 2021 y callejero oficial).
- **INE** (secciones censales y Atlas de Distribución de Renta de los Hogares).
- **Ministerio de Vivienda y Agenda Urbana**, Sistema Estatal de Referencia del Precio del Alquiler de Vivienda (SERPAVI), como dato de contexto.
- **Inside Airbnb**, licencia CC BY 4.0 (pisos turísticos). Solo se usan datos agregados por zona; nunca nombres de anfitriones.

El fondo del mapa es de OpenFreeMap, con datos de OpenStreetMap. Los iconos son de Tabler Icons (licencia MIT, ver `docs/LICENCIA-iconos-tabler.txt`).

## Licencia

El código de Yingo se publica con la licencia **PolyForm Noncommercial 1.0.0** (texto completo en `LICENSE.md`).

En pocas palabras: cualquiera puede leerlo, usarlo, modificarlo y compartirlo **sin fines comerciales**. Por ejemplo, para estudiar, investigar, en proyectos personales, en ONG, universidades o administraciones públicas. No se puede usar para hacer negocio. Este resumen no sustituye al texto de la licencia.

Si quieres proponer cambios, abre una *issue*. Antes de aceptar código de otras personas se les pedirá que cedan los derechos de su aportación, para que el proyecto pueda seguir decidiendo sobre todo su código.
