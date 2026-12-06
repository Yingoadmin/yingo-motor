// Baremos: convierten cada respuesta o dato en una puntuación de 0 a 10.
//
// El Excel YCI describe cada baremo con una frase (columna «Baremo (0–10)»). Aquí está esa misma
// regla escrita como código. El campo `texto` es la frase del Excel de la que salió: un test
// comprueba que sigue siendo idéntica, así que si alguien cambia un baremo en el Excel el test
// falla y avisa de que hay que actualizar esta regla.
//
// Cada baremo devuelve un número de 0 a 10, o `null` si esa respuesta no puntúa
// (por ejemplo «no sé»). Un criterio sin puntuación se excluye y su peso se reparte entre los demás.
//
// Convención en los tramos que el Excel deja ambiguos («55–60 → 7 · 60–65 → 4»):
// el valor frontera cae en el tramo peor (60 dB puntúa 4, no 7).

const numero = (unidad, puntuar, extra = {}) => ({ entrada: { tipo: 'numero', unidad, ...extra }, puntuar });
const escala = () => ({
  entrada: { tipo: 'escala' },
  puntuar: (v) => Math.max(0, Math.min(10, v)),
});
// opciones: lista de [etiqueta, puntos]. Puntos null = no puntúa.
const opciones = (lista) => ({
  entrada: { tipo: 'opciones', opciones: lista.map(([etiqueta]) => etiqueta) },
  puntuar: (v) => {
    const o = lista.find(([etiqueta]) => etiqueta === v);
    if (!o) throw new Error(`Opción desconocida: «${v}»`);
    return o[1];
  },
});

const energiaPorM2 = numero(
  '€/mes',
  (euros, ctx) => {
    if (!ctx.superficie) return null; // sin m² (Z13) no se puede normalizar
    const r = euros / ctx.superficie;
    return r <= 1 ? 10 : r <= 1.5 ? 7 : r <= 2.5 ? 4 : 1;
  },
  { necesita: 'superficie' },
);

export const BAREMOS = {
  // ── A1 · Sitio (datos públicos) ──────────────────────────────────────────────
  Z01: { texto: '≤300 m → 10 · ≤600 → 7 · ≤1.000 → 4 · >1.000 → 1',
    ...numero('m', (m) => (m <= 300 ? 10 : m <= 600 ? 7 : m <= 1000 ? 4 : 1)) },
  Z02: { texto: '≥3 → 10 · 2 → 7 · 1 → 5 · 0 → 1',
    ...numero('paradas', (n) => (n >= 3 ? 10 : n === 2 ? 7 : n === 1 ? 5 : 1)) },
  Z03: { texto: '<55 → 10 · 55–60 → 7 · 60–65 → 4 · 65–70 → 2 · >70 → 0',
    ...numero('dB(A)', (d) => (d < 55 ? 10 : d < 60 ? 7 : d < 65 ? 4 : d <= 70 ? 2 : 0)) },
  Z04: { texto: '≤20 → 10 · ≤30 → 7 · ≤40 → 4 · >40 → 1',
    ...numero('µg/m³', (v) => (v <= 20 ? 10 : v <= 30 ? 7 : v <= 40 ? 4 : 1)) },
  Z05: { texto: '≤300 m → 10 · ≤600 → 6 · >600 → 2',
    ...numero('m', (m) => (m <= 300 ? 10 : m <= 600 ? 6 : 2)) },
  Z06: { texto: '≤500 m → 10 · ≤1.000 → 7 · ≤1.500 → 4 · >1.500 → 1',
    ...numero('m', (m) => (m <= 500 ? 10 : m <= 1000 ? 7 : m <= 1500 ? 4 : 1)) },
  Z07: { texto: '≥2 → 10 · 1 → 7 · 0 (alguno < 1 km) → 4 · ninguno < 1 km → 1',
    ...opciones([['2 o más a menos de 500 m', 10], ['1 a menos de 500 m', 7],
      ['Ninguno a 500 m, alguno a menos de 1 km', 4], ['Ninguno a menos de 1 km', 1]]) },
  Z08: { texto: 'Ambos → 10 · uno → 6 · ninguno → 2',
    ...opciones([['Ambos', 10], ['Uno', 6], ['Ninguno', 2]]) },
  Z09: { texto: '<1 → 10 · 1–3 → 7 · 3–6 → 4 · 6–10 → 2 · >10 → 0',
    ...numero('por 100 viviendas', (r) => (r < 1 ? 10 : r < 3 ? 7 : r < 6 ? 4 : r <= 10 ? 2 : 0)) },
  Z12: { texto: '≥2007 (CTE) → 10 · 1980–2006 → 7 · <1980 → 4',
    ...numero('año', (a) => (a >= 2007 ? 10 : a >= 1980 ? 7 : 4)) },
  Z14: { texto: 'A 10 · B 9 · C 7,5 · D 6 · E 4 · F 2 · G 0 · sin dato → no puntúa',
    ...opciones([['A', 10], ['B', 9], ['C', 7.5], ['D', 6], ['E', 4], ['F', 2], ['G', 0]]) },

  // ── A2 · Vivienda (aportaciones) ─────────────────────────────────────────────
  V01: { texto: 'Escala directa', ...escala() },
  V02: { texto: 'Sí → 10 · No → 3', ...opciones([['Sí', 10], ['No', 3]]) },
  V04: { texto: 'Ambas → 10 · una → 5 · ninguna → 0',
    ...opciones([['Ambas', 10], ['Una', 5], ['Ninguna', 0]]) },
  V05: { texto: 'Escala directa', ...escala() },
  V06: { texto: 'No → 10 · leves → 5 · graves → 0',
    ...opciones([['No', 10], ['Leves', 5], ['Graves', 0]]) },
  V08: { texto: 'Sí → 10 · No y planta ≤1 → 8 · No y 2–3 → 4 · No y ≥4 → 1',
    entrada: { tipo: 'opciones', opciones: ['Sí', 'No'], necesita: 'planta' },
    puntuar: (v, ctx) => {
      if (v === 'Sí') return 10;
      if (ctx.planta === undefined || ctx.planta === null) return null;
      return ctx.planta <= 1 ? 8 : ctx.planta <= 3 ? 4 : 1;
    } },
  V09: { texto: 'Escala directa', ...escala() },
  V10: { texto: 'Escala directa', ...escala() },
  V11: { texto: 'Ninguna → 10 · pequeña (<1.000 €) → 6 · grande → 2 · no sé → no puntúa',
    ...opciones([['Ninguna', 10], ['Pequeña', 6], ['Grande', 2], ['No sé', null]]) },
  V12: { texto: 'Favorable → 10 · desfavorable con obras hechas → 6 · desfavorable pendiente → 1 · no sé → no puntúa',
    ...opciones([['Favorable', 10], ['Desfavorable con obras hechas', 6],
      ['Desfavorable pendiente', 1], ['No sé', null]]) },
  V13: { texto: 'Escala directa', ...escala() },
  V14: { texto: 'Escala directa', ...escala() },
  V15: { texto: 'No → 10 · puntuales → 5 · recurrentes → 0',
    ...opciones([['No', 10], ['Puntuales', 5], ['Recurrentes', 0]]) },

  // ── B · Experiencia de alquiler ──────────────────────────────────────────────
  E02: { texto: '≤ índice → 10 · hasta +3 pp → 5 · > +3 pp → 0 · sin renovación → no puntúa',
    ...opciones([['Igual o menor que el índice', 10], ['Hasta 3 puntos más', 5],
      ['Más de 3 puntos por encima', 0], ['Sin renovación', null]]) },
  E03: { texto: '≤1 → 10 · 2 → 7 · 3 → 4 · >3 → 0',
    ...numero('meses', (n) => (n <= 1 ? 10 : n <= 2 ? 7 : n <= 3 ? 4 : 0)) },
  E04: { texto: 'No → 10 · Sí → 0', ...opciones([['No', 10], ['Sí', 0]]) },
  E05: { texto: 'Por m² (Z13): ≤1 → 10 · ≤1,5 → 7 · ≤2,5 → 4 · >2,5 → 1 (a calibrar)', ...energiaPorM2 },
  E06: { texto: 'Mismos tramos que E05 (a calibrar)', ...energiaPorM2 },
  E07: { texto: '<1 semana → 10 · 1–4 semanas → 6 · >1 mes → 2 · nunca → 0 · no hubo → no puntúa',
    ...opciones([['Menos de 1 semana', 10], ['De 1 a 4 semanas', 6], ['Más de 1 mes', 2],
      ['Nunca', 0], ['No hubo averías', null]]) },
  E08: { texto: 'Escala directa', ...escala() },
  E09: { texto: 'Completa → 10 · parcial justificada → 7 · parcial sin justificar → 2 · no → 0 · en curso → no puntúa',
    ...opciones([['Completa', 10], ['Parcial justificada', 7], ['Parcial sin justificar', 2],
      ['No', 0], ['En curso', null]]) },
  E10: { texto: 'Escala directa', ...escala() },
  E11: { texto: 'Escala directa', ...escala() },
  E12: { texto: 'Escala directa', ...escala() },
  E13: { texto: 'Escala directa', ...escala() },
  E14: { texto: 'Sí → 10 · no sé → 5 · no → 0', ...opciones([['Sí', 10], ['No sé', 5], ['No', 0]]) },
};
