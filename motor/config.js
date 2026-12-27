// Parámetros del motor que NO están en la hoja «Criterios MVP» del Excel.
// Cada uno indica de qué decisión del registro sale. Los marcados con «INTERPRETACIÓN»
// son lecturas mías de algo que los documentos no fijan del todo: hay que validarlos.

export const CONFIG = {
  // D09 (propuesta, a calibrar con 20–30 fichas)
  formulaAlquiler: { A1: 0.35, A2: 0.25, B: 0.40 },
  formulaCompra: { A1: 0.60, A2: 0.40 },
  topePenalizaciones: -4.0,
  // Excel «Resumen»: «Nota de compra … − penalizaciones de edificio».
  // INTERPRETACIÓN: en compra se aplican P01 y P03. P04 (fiabilidad) ya no se aplica desde la v0.3 (D35).
  // P02 (depuradora o vertedero) ya no resta aquí: desde la v0.2 es un factor del índice Yingo (D29).
  penalizacionesCompra: ['P01', 'P03'],

  // Tabla de verificación del registro (sección 3): peso de cada ficha según su nivel.
  betaNivel: {
    A2: { 0: 0.50, 1: 0.65, '2A': 0.90, '2C': 0.90 },
    B: { 0: 0.30, 1: 0.55, '2A': 0.95 },
  },
  nivelesVerificados: ['2A', '2C'],
  pesoVerificadoEnB: 2, // hoja «Sellos»: la ficha verificada pesa ×2 en B

  // V04 (11/12/2026, propuesta): fotos de la vivienda comprobadas por el equipo y borradas.
  // Suben el peso de una ficha sin contrato (niveles 0 y 1) y cuentan como media verificación en la
  // fiabilidad. Con contrato no cambian nada (ya pesa lo máximo).
  fotos: { sumaPeso: 0.10, niveles: ['0', '1'], valorVerificacion: 0.5 },

  // D17: β = max(0,40; 1 − (σ/5) × (1 − V × 0,30)); con menos de 3 fichas, 0,50 fijo.
  // Desde la v0.3 (D35) β solo da la etiqueta de fiabilidad: no sube ni baja la nota.
  beta: { minimo: 0.40, fijoConPocas: 0.50, minimoRespuestas: 3 },

  // D36 (08/12/2026): índice Yingo también en A2 y B, como en A1 (D29). Cada criterio puede restar
  // hasta un porcentaje según su impacto en el Excel (columna «Impacto»). Lo normal no suma.
  // Propuesta a calibrar con fichas reales (P2).
  indiceOpiniones: { restaPorImpacto: { Alto: 0.20, Medio: 0.12, Bajo: 0.06 } },

  // D35 (08/12/2026): media bayesiana. Sustituye a D20 (β acercaba la nota B al entorno con 4 fichas).
  //   nota = (n × media de sus fichas + k × previa) / (n + k)
  // n = fichas usadas; k = fichasPrevia. La previa es la media de su entorno; si no hay datos,
  // previaSinDatos. Con pocas fichas la nota se parece a la de su entorno; con muchas, a la de sus
  // fichas, y nunca va más allá de lo que dicen. Propuesta a calibrar (P2, P13).
  mediaBayesiana: { fichasPrevia: 3, previaSinDatos: 6 },

  // Entorno físico (D21, D22): viviendas con nota alrededor, por distancia y no por distrito.
  // Se prueba el radio más pequeño y se amplía hasta reunir el mínimo de viviendas; si ni en el mayor
  // las hay, se usa la media de todas las viviendas con nota (todaLaCiudad).
  // INTERPRETACIÓN (propuesta a calibrar): radios de 300, 600 y 1.000 m y mínimo de 5 viviendas.
  entorno: { radios: [300, 600, 1000], minimoViviendas: 5, todaLaCiudad: true },
  // D17 pide mostrar la fiabilidad como etiqueta pero no fija los cortes. INTERPRETACIÓN (propuesta):
  etiquetasFiabilidad: [[0.85, 'Alta'], [0.70, 'Buena'], [0.55, 'Media'], [0, 'Baja']],
  // D41 (11/12/2026, propuesta): con menos de 3 fichas, la etiqueta depende de los años que cubren
  // entre todas. Una sola ficha de alguien que vivió allí muchos años no es «Insuficiente».
  fiabilidadPorAnios: [[10, 'Media'], [5, 'Baja']],
  // YCI v2.4 (26/12/2026, propuesta): cuestionario corto (se rellena solo con un correo). Cada respuesta pesa lo
  // mismo que en el largo, así que cuenta igual en la nota; pero cada ficha corta vale media ficha para la
  // fiabilidad: para llegar a las 3 fichas, en los años que cubren (D41) y en la β de cada pregunta.
  cuestionarioCorto: { valorFiabilidad: 0.5 },

  // D16: fiabilidad α por fuente. En la v0.1 multiplicaba el peso del criterio dentro de A1.
  // Con el índice Yingo (D29) los criterios ya no tienen peso en A1, así que α no se aplica:
  // queda pendiente decidir cómo encaja (P3).
  alfa: [
    [/inside airbnb/i, 0.85],
    [/mivau|ministerio de vivienda|serpavi/i, 0.90],
  ],

  // D18 (propuesta, aún no está en el Excel): la valoración global E13 pesa ×1,5 en B.
  // Con el índice (D36), E13 podría restar ×1,5. Se deja en 1 hasta que se valide.
  multiplicadorE13: 1,

  // L08 (propuesta): las opiniones de más de 5 años dejan de contar.
  caducidadAnios: 5,

  // Sellos (D12): umbral del 20% de las unidades del edificio y mínimo de 3 fichas o reportes.
  sellos: { umbral: 0.20, minimoFichas: 3, reportesPecera: 3, penalizacionGranja: 'P05', penalizacionPecera: 'P03' },

  // L19: reglas antifraude que el motor puede evaluar (la regla 1, por IP, es cosa del servidor).
  antifraude: { desviacionesOutlier: 2.5, ratioNivel0BajaConfianza: 0.80 },

  // D19: escala de etiquetas (límite inferior de cada tramo).
  etiquetas: [[9.0, 'Excepcional'], [7.5, 'Muy bueno'], [6.0, 'Bueno'], [4.5, 'Regular'], [3.0, 'Bajo'], [0, 'Muy bajo']],
};
