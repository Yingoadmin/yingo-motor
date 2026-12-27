// Baremos: convierten cada respuesta o dato en una puntuación de 0 a 10.
//
// El Excel YCI describe cada baremo con una frase (columna «Baremo (0–10)»). Aquí está esa misma
// regla escrita como código. El campo `texto` es la frase del Excel de la que salió: un test
// comprueba que sigue siendo idéntica, así que si alguien cambia un baremo en el Excel el test
// falla y avisa de que hay que actualizar esta regla.
//
// Cada baremo devuelve un número de 0 a 10, o `null` si esa respuesta no puntúa
// (por ejemplo «no sé»). En A2 y B, un criterio sin puntuación se excluye y su peso se reparte
// entre los demás. La nota del sitio (A1) no usa estos baremos: usa las curvas del índice Yingo.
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
  // Desde la v0.2 (decisiones D29 y D30) la nota del sitio se calcula con el índice Yingo y las
  // curvas de la hoja «Índice Yingo» del Excel (motor.js, función indiceYingo). Aquí solo queda
  // Z14, que aún no entra en el índice (pendiente P31).
  Z14: { texto: 'A 10 · B 9 · C 7,5 · D 6 · E 4 · F 2 · G 0 · sin dato → no puntúa',
    ...opciones([['A', 10], ['B', 9], ['C', 7.5], ['D', 6], ['E', 4], ['F', 2], ['G', 0]]) },

  // ── A2 · Vivienda (aportaciones) ─────────────────────────────────────────────
  V02: { texto: 'Sí → 10 · No → 3', ...opciones([['Sí', 10], ['No', 3]]) },
  V04: { texto: 'Ambas → 10 · una → 5 · ninguna → 0',
    ...opciones([['Ambas', 10], ['Una', 5], ['Ninguna', 0]]) },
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
  V15: { texto: 'No → 10 · puntuales → 5 · recurrentes → 0',
    ...opciones([['No', 10], ['Puntuales', 5], ['Recurrentes', 0]]) },

  // v2.4 (26/12/2026): preguntas más precisas, todas con «no lo sé». Sustituyen a V01 (luz natural),
  // V05 (estado y acabados), V13 (cubierta, fachada y bajantes) y V14 (aislamiento), que eran escalas de 0 a 10.
  V16: { texto: 'Sur → 10 · este u oeste → 7 · norte → 4 · solo a un patio interior → 2 · no lo sé → no puntúa',
    ...opciones([['Sur', 10], ['Este u oeste', 7], ['Norte', 4], ['Solo a un patio interior', 2], ['No lo sé', null]]) },
  V17: { texto: 'Buenas → 10 · normales → 7 · malas → 2 · no lo sé → no puntúa',
    ...opciones([['Buenas', 10], ['Normales', 7], ['Malas', 2], ['No lo sé', null]]) },
  V18: { texto: 'Buenas → 10 · normales → 7 · malas → 2 · no lo sé → no puntúa',
    ...opciones([['Buenas', 10], ['Normales', 7], ['Malas', 2], ['No lo sé', null]]) },
  V19: { texto: 'Doble acristalamiento en toda la vivienda → 10 · en parte → 6 · cristal sencillo → 2 · no lo sé → no puntúa',
    ...opciones([['Doble en toda la vivienda', 10], ['Doble en parte', 6], ['Sencillo', 2], ['No lo sé', null]]) },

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
  // v2.3 (D32). E16 no se pregunta en habitaciones. Una temporada elegida porque solo hacía falta
  // unos meses no puntúa: solo baja la nota si era la vivienda habitual.
  E16: { texto: 'Vivienda habitual → 10 · temporada siendo tu vivienda habitual → 2 · sin contrato escrito → 0 · temporada porque solo la necesitabas unos meses → no puntúa · no lo sé → no puntúa',
    ...opciones([['De vivienda habitual', 10], ['De temporada, aunque era mi vivienda habitual', 2],
      ['Sin contrato escrito', 0], ['De temporada, porque solo la necesitaba unos meses', null], ['No lo sé', null]]) },
  E17: { texto: 'Sí, sin problema → 10 · sí, con pegas → 4 · no, la propiedad lo impidió → 0 · no lo intenté → no puntúa · no lo sé → no puntúa',
    ...opciones([['Sí, sin problema', 10], ['Sí, con pegas', 4], ['No, la propiedad lo impidió', 0],
      ['No lo intenté', null], ['No lo sé', null]]) },
};
