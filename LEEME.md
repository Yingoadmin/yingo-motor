# Yingo · motor de cálculo (v0.1)

Este es el primer trozo de la app: el código que calcula las notas Yingo a partir del Excel YCI.
No tiene servidor ni base de datos; solo hace cuentas y explica cómo las ha hecho.

## Qué hay en cada carpeta

| Carpeta | Qué contiene |
|---|---|
| `fuentes/` | El Excel `YCI_v2.1_MVP.xlsx`. Es la fuente única de verdad (D06). |
| `herramientas/` | `excel_a_json.py` convierte el Excel en datos. `montar_pagina.mjs` monta la página de prueba. |
| `datos/` | `criterios.json`, generado desde el Excel. **No se edita a mano.** |
| `motor/` | `motor.js` (el cálculo), `baremos.js` (cómo puntúa cada respuesta) y `config.js` (parámetros). |
| `tests/` | 17 comprobaciones automáticas, con el resultado esperado calculado a mano. |
| `web/` | `index.html`: el banco de pruebas, una página que funciona sola al abrirla. |

## Cuando cambie el Excel

1. Guardar el Excel nuevo en `fuentes/`.
2. `npm run datos` → regenera `datos/criterios.json`.
3. `npm test` → si un baremo ha cambiado de texto, un test falla y dice cuál hay que actualizar en `motor/baremos.js`. Los pesos (impacto y signo) se actualizan solos.
4. `npm run pagina` → regenera el banco de pruebas.

## Cómo se calcula (resumen)

- **A1 Sitio:** media ponderada de los datos públicos. Los criterios sin dato se excluyen y su peso se reparte.
- **A2 Vivienda y B Experiencia:** en cada criterio se hace la media de las fichas, pesando cada ficha por su nivel de verificación. Después, media ponderada de los criterios.
- **Fichas que no cuentan:** F02 = sí, propietario actual (V02) y opiniones de más de 5 años (L08). El antiguo propietario solo aporta a A2.
- **Fiabilidad (β):** con hasta 3 cuestionarios solo se muestra como etiqueta; con más de 3 acerca la nota B a la media del entorno físico: B = β × vivienda + (1 − β) × entorno (decidido el 15 nov 2026).
- **Entorno:** viviendas con nota B a 300 m; si hay menos de 5, a 600 m y a 1.000 m. Si no hay bastantes, β solo informa.
- **Sellos:** Colmena, Granja (−0,5 en A2) y Pecera (−0,5 al final).
- **Alquiler:** A1 × 35% + A2 × 25% + B × 40% − penalizaciones (tope −4, mínimo 0).
- **Compra:** A1 × 60% + A2 × 40% − penalizaciones de edificio. Sin aportaciones, solo A1.

Las decisiones que he tenido que interpretar están en `motor/config.js`, marcadas con «INTERPRETACIÓN»,
y en el documento del proyecto `claude/Motor_Yingo_v0.1-notas.md`.
