// Parámetros del motor que NO están en la hoja «Criterios MVP» del Excel.
// Cada uno indica de qué decisión del registro sale. Los marcados con «INTERPRETACIÓN»
// son lecturas mías de algo que los documentos no fijan del todo: hay que validarlos.

export const CONFIG = {
  // D09 (propuesta, a calibrar con 20–30 fichas)
  formulaAlquiler: { A1: 0.35, A2: 0.25, B: 0.40 },
  formulaCompra: { A1: 0.60, A2: 0.40 },
  topePenalizaciones: -4.0,
  // Excel «Resumen»: «Nota de compra … − penalizaciones de edificio».
  // INTERPRETACIÓN: en compra se aplican P01 y P03; P04 (fiabilidad) solo en alquiler.
  // P02 (depuradora o vertedero) ya no resta aquí: desde la v0.2 es un factor del índice Yingo (D29).
  penalizacionesCompra: ['P01', 'P03'],

  // Tabla de verificación del registro (sección 3): peso de cada ficha según su nivel.
  betaNivel: {
    A2: { 0: 0.50, 1: 0.65, '2A': 0.90, '2C': 0.90 },
    B: { 0: 0.30, 1: 0.55, '2A': 0.95 },
  },
  nivelesVerificados: ['2A', '2C'],
  pesoVerificadoEnB: 2, // hoja «Sellos»: la ficha verificada pesa ×2 en B

  // D17: β = max(0,40; 1 − (σ/5) × (1 − V × 0,30)); con menos de 3 respuestas, 0,50 fijo.
  beta: { minimo: 0.40, fijoConPocas: 0.50, minimoRespuestas: 3, fichasParaMultiplicar: 4 },
  // Excel «Resumen»: «Score B = media ponderada del bloque B × β».
  //   'multiplica' → se aplica tal cual (la nota B baja cuando hay pocas fichas o mucha dispersión)
  //   'etiqueta'   → β solo se muestra como etiqueta de fiabilidad y no toca la nota
  //   'umbral'     → β es informativa hasta que hay más de tres cuestionarios (fichasParaMultiplicar);
  //                  a partir de ahí multiplica la nota B
  //   'entorno'    → informativa hasta que hay más de tres cuestionarios; a partir de ahí acerca la
  //                  nota B a la media del entorno físico: B = β × vivienda + (1 − β) × entorno
  // Decidido el 15 nov 2026: 'entorno' (D20). Recogido en el Excel v2.2.
  modoBeta: 'entorno',
  // Entorno físico: viviendas con nota B alrededor de la vivienda, por distancia y no por distrito.
  // Se prueba el radio más pequeño y se amplía hasta reunir el mínimo de viviendas.
  // INTERPRETACIÓN (propuesta a calibrar): radios de 300, 600 y 1.000 m y mínimo de 5 viviendas.
  entorno: { radios: [300, 600, 1000], minimoViviendas: 5 },
  // D17 pide mostrar la fiabilidad como etiqueta pero no fija los cortes. INTERPRETACIÓN (propuesta):
  etiquetasFiabilidad: [[0.85, 'Alta'], [0.70, 'Buena'], [0.55, 'Media'], [0, 'Baja']],

  // D16: fiabilidad α por fuente. En la v0.1 multiplicaba el peso del criterio dentro de A1.
  // Con el índice Yingo (D29) los criterios ya no tienen peso en A1, así que α no se aplica:
  // queda pendiente decidir cómo encaja (P3).
  alfa: [
    [/inside airbnb/i, 0.85],
    [/mivau|ministerio de vivienda|serpavi/i, 0.90],
  ],

  // D18 (propuesta, aún no está en el Excel): la valoración global E13 pesa ×1,5 en B.
  // Se deja en 1 hasta que se valide; para activarlo, poner 1.5.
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
