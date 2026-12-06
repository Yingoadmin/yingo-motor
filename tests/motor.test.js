// Tests del motor. Cada resultado esperado está calculado a mano en el comentario de al lado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calcular, etiqueta, tramoRenta, mediaEntorno } from '../motor/motor.js';
import { BAREMOS } from '../motor/baremos.js';
import { CONFIG } from '../motor/config.js';

const datos = JSON.parse(readFileSync(new URL('../datos/criterios.json', import.meta.url)));
const cerca = (a, b) => assert.ok(Math.abs(a - b) < 0.001, `${a} ≠ ${b}`);
const HOY = new Date('2026-11-15');

const edificioBase = {
  unidades: 20,
  // Z01 250 m → 10 (peso 3) · Z03 62 dB → 4 (peso 3) · Z09 2 → 7 (peso 3 × α 0,85) · Z12 1975 → 4 (peso 2)
  datosPublicos: { Z01: 250, Z03: 62, Z09: 2, Z12: 1975 },
};
const A1_BASE = (30 + 12 + 7 * 2.55 + 8) / (3 + 3 + 2.55 + 2); // 6,4313

const inquilino = (extra = {}) => ({
  id: 'f1', unidad: '4ºA', rol: 'inquilino', nivel: '2A', tipo: 'piso', planta: 4,
  // A2: V01 8 (peso 2) · V06 leves → 5 (peso 3) · V08 sin ascensor en un 4º → 1 (peso 2)
  // B:  E03 2 meses → 7 · E04 no → 10 · E13 6 (los tres con peso 3)
  respuestas: { V01: 8, V06: 'Leves', V08: 'No', E03: 2, E04: 'No', E13: 6 },
  ...extra,
});

test('el Excel y el código de los baremos coinciden', () => {
  for (const c of datos.criterios.filter((x) => x.pesoBruto > 0)) {
    assert.ok(BAREMOS[c.id], `Falta el baremo de ${c.id}`);
    assert.equal(BAREMOS[c.id].texto, c.baremoTexto, `El baremo de ${c.id} ha cambiado en el Excel`);
  }
});

test('recuento del Excel v2.1: 51 criterios, 37 puntúan', () => {
  assert.equal(datos.criterios.length, 51);
  assert.equal(datos.criterios.filter((c) => c.pesoBruto > 0).length, 37);
});

test('solo datos públicos: hay nota del sitio y de compra, no de alquiler', () => {
  const r = calcular({ edificio: edificioBase, unidad: '4ºA', hoy: HOY }, datos);
  cerca(r.A1.exacto, A1_BASE);
  assert.equal(r.A1.valor, 6.4);
  assert.equal(r.A1.etiqueta, 'Bueno');
  assert.equal(r.alquiler, null);
  cerca(r.compra.exacto, A1_BASE);
});

test('una ficha verificada: A2, B y nota de alquiler; β solo como etiqueta', () => {
  const r = calcular({ edificio: edificioBase, unidad: '4ºA', fichas: [inquilino()], hoy: HOY }, datos);
  cerca(r.A2.exacto, (16 + 15 + 2) / 7); // 4,714
  cerca(r.B.exacto, (21 + 30 + 18) / 9); // 7,667: β no toca la nota
  cerca(r.B.beta, 0.5);
  assert.equal(r.B.fiabilidad, 'Insuficiente');
  cerca(r.alquiler.exacto, A1_BASE * 0.35 + 4.7143 * 0.25 + 7.6667 * 0.40); // 6,496
  assert.equal(r.alquiler.etiqueta, 'Bueno');
  cerca(r.compra.exacto, A1_BASE * 0.6 + 4.7143 * 0.4);
});

test('modo «umbral»: β multiplica la nota B solo con más de tres cuestionarios', () => {
  const f = (id, v) => inquilino({ id, nivel: 1, respuestas: { E13: v } });
  const tres = [f('a', 9), f('b', 9), f('c', 6)];
  const umbral = { ...CONFIG, modoBeta: 'umbral' };
  const r3 = calcular({ edificio: edificioBase, unidad: '4ºA', fichas: tres, hoy: HOY }, datos, umbral);
  assert.equal(r3.B.betaAplicada, false);
  cerca(r3.B.exacto, 8); // media de 9, 9 y 6; β (0,717) solo informa
  const r4 = calcular({ edificio: edificioBase, unidad: '4ºA', fichas: [...tres, f('d', 9)], hoy: HOY }, datos, umbral);
  assert.equal(r4.B.betaAplicada, true);
  // media 8,25 · σ = 1,299 · β = 1 − 1,299/5 = 0,740 → 6,107
  cerca(r4.B.exacto, 8.25 * (1 - 1.29904 / 5));
});

test('β acerca la nota B a la media del entorno con más de tres cuestionarios (decisión del 15 nov 2026)', () => {
  const f = (id, nivel, v) => inquilino({ id, nivel, respuestas: { E13: v } });
  const entorno = { mediaB: 6, viviendas: 8, radio: 300 };
  const base = { edificio: edificioBase, unidad: '4ºA', hoy: HOY, entorno };
  const tres = [f('a', 1, 9), f('b', 1, 9), f('c', 1, 6)];
  const r3 = calcular({ ...base, fichas: tres }, datos);
  cerca(r3.B.exacto, 8); // con 3 cuestionarios, β solo informa
  const r4 = calcular({ ...base, fichas: [...tres, f('d', 1, 9)] }, datos);
  // media 8,25 · β = 0,740 → 0,740 × 8,25 + 0,260 × 6 = 7,665
  cerca(r4.B.exacto, 0.74019 * 8.25 + 0.25981 * 6);
  assert.equal(r4.B.ajuste, 'entorno');
  // sabotaje: tres de 9 (sello básico) y una de 2 sin sello → media 7,917 · β = 0,40 → 6,567
  const s = calcular({ ...base, fichas: [f('a', 1, 9), f('b', 1, 9), f('c', 1, 9), f('x', 0, 2)] }, datos);
  cerca(s.B.exacto, 0.4 * (27 * 0.55 + 2 * 0.30) / (3 * 0.55 + 0.30) + 0.6 * 6);
  // sin entorno suficiente, la nota no se toca y se avisa
  const sin = calcular({ ...base, entorno: { mediaB: 6, viviendas: 2 }, fichas: [...tres, f('d', 1, 9)] }, datos);
  cerca(sin.B.exacto, 8.25);
  assert.ok(sin.avisos.some((a) => a.includes('entorno')));
});

test('el entorno se busca por distancia, ampliando el radio hasta reunir 5 viviendas', () => {
  const v = (distancia, notaB) => ({ distancia, notaB });
  const vecinas = [v(100, 8), v(250, 6), v(400, 5), v(500, 7), v(580, 4), v(900, 1)];
  const e = mediaEntorno(vecinas); // en 300 m hay 2; en 600 m hay 5 → media 6
  assert.deepEqual(e, { mediaB: 6, viviendas: 5, radio: 600 });
  assert.equal(mediaEntorno(vecinas.slice(0, 3)), null);
});

test('con modoBeta «multiplica» (lectura literal del Excel), β reduce la nota B', () => {
  const r = calcular({ edificio: edificioBase, unidad: '4ºA', fichas: [inquilino()], hoy: HOY }, datos,
    { ...CONFIG, modoBeta: 'multiplica' });
  cerca(r.B.exacto, 7.6667 * 0.5); // 3,833
});

test('dos fichas verificadas pesan más que diez sin verificar (manifiesto, 9.1)', () => {
  const fichas = [];
  for (let i = 0; i < 10; i++) fichas.push(inquilino({ id: `falsa${i}`, nivel: 0, respuestas: { E13: 10 } }));
  for (let i = 0; i < 2; i++) fichas.push(inquilino({ id: `real${i}`, respuestas: { E13: 0 } }));
  const r = calcular({ edificio: edificioBase, unidad: '4ºA', fichas, hoy: HOY }, datos);
  // pesos: 10 × 0,30 = 3,0 frente a 2 × 0,95 × 2 = 3,8 → media 30 / 6,8 = 4,41
  cerca(r.B.mediaSinBeta, 30 / 6.8);
  assert.equal(r.bajaConfianza, true); // 10 de 12 son de nivel 0 (> 80%)
});

test('fichas que no cuentan: F02, propietario actual y caducadas', () => {
  const fichas = [
    inquilino({ id: 'a', propietarioViveAlli: true }),
    inquilino({ id: 'b', rol: 'propietario', nivel: '2B' }),
    inquilino({ id: 'c', fechaSalida: '2020-06-01' }),
  ];
  const r = calcular({ edificio: edificioBase, unidad: '4ºA', fichas, hoy: HOY }, datos);
  assert.equal(r.A2, null);
  assert.equal(r.fichas.excluidas.length, 3);
});

test('el antiguo propietario solo aporta a A2', () => {
  const f = inquilino({ rol: 'antiguo_propietario', nivel: '2C' });
  const r = calcular({ edificio: edificioBase, unidad: '4ºA', fichas: [f], hoy: HOY }, datos);
  cerca(r.A2.exacto, 33 / 7);
  assert.equal(r.B, null);
  assert.equal(r.alquiler, null);
});

test('los elementos comunes valen para todo el edificio (L10)', () => {
  const vecina = inquilino({ id: 'v', unidad: '1ºB', respuestas: { V15: 'Recurrentes', V01: 10 } });
  const r = calcular({ edificio: edificioBase, unidad: '4ºA', fichas: [inquilino(), vecina], hoy: HOY }, datos);
  // V15 (plagas, peso 2) entra con 0; V01 de la vecina no entra porque es de su vivienda
  cerca(r.A2.exacto, (16 + 15 + 2 + 0) / 9);
});

test('sellos: Granja resta 0,5 en A2 y Pecera 0,5 al final', () => {
  const fichas = ['1ºA', '1ºB', '2ºA', '4ºA'].map((u, i) => inquilino({ id: `h${i}`, unidad: u, tipo: 'habitacion' }));
  const sin = calcular({ edificio: edificioBase, unidad: '4ºA', fichas: [inquilino()], hoy: HOY }, datos);
  const r = calcular({ edificio: { ...edificioBase, unidadesTuristicas: 4 }, unidad: '4ºA', fichas, hoy: HOY }, datos);
  assert.equal(r.sellos.granja, true); // 4 de 20 unidades = 20%
  assert.equal(r.sellos.colmena, false);
  assert.equal(r.sellos.pecera, true);
  cerca(r.A2.exacto, sin.A2.exacto - 0.5);
  assert.deepEqual(r.penalizaciones.map((p) => p.id), ['P03']);
});

test('las penalizaciones tienen tope de −4 y la nota no baja de 0', () => {
  const ed = { ...edificioBase, usoNoResidencial: true, edarOVertederoCerca: true, reportesPecera: 3 };
  const r = calcular({ edificio: ed, unidad: '4ºA', hoy: HOY }, datos);
  cerca(r.compra.exacto, A1_BASE - 4); // −2,5 − 2 − 0,5 = −5 → tope −4
  const malo = { ...ed, datosPublicos: { Z01: 5000, Z03: 80 } }; // A1 = 0,5
  assert.equal(calcular({ edificio: malo, unidad: 'x', hoy: HOY }, datos).compra.valor, 0);
});

test('β baja con la dispersión y sube con las verificadas (D17)', () => {
  const f = (id, nivel, v) => inquilino({ id, nivel, respuestas: { E13: v } });
  const dispersas = [f('a', 1, 0), f('b', 1, 10), f('c', 1, 5)]; // σ = 4,082
  const r = calcular({ edificio: edificioBase, unidad: '4ºA', fichas: dispersas, hoy: HOY }, datos);
  cerca(r.B.beta, 0.4); // 1 − 4,082/5 = 0,18 → mínimo 0,40
  const juntas = [f('a', '2A', 7), f('b', '2A', 8), f('c', '2A', 7)]; // σ = 0,471
  const r2 = calcular({ edificio: edificioBase, unidad: '4ºA', fichas: juntas, hoy: HOY }, datos);
  cerca(r2.B.beta, 1 - (0.4714 / 5) * 0.7); // 0,934
  assert.equal(r2.B.fiabilidad, 'Alta');
});

test('un valor frontera cae en el tramo peor; «no sé» no puntúa', () => {
  assert.equal(BAREMOS.Z03.puntuar(60), 4);
  assert.equal(BAREMOS.Z01.puntuar(300), 10);
  assert.equal(BAREMOS.V11.puntuar('No sé'), null);
  assert.equal(BAREMOS.E05.puntuar(120, { superficie: 60 }), 4); // 2 €/m²
});

test('etiquetas y tramos de renta', () => {
  assert.equal(etiqueta(8.96), 'Excepcional'); // se redondea a 9,0 antes de etiquetar
  assert.equal(etiqueta(4.44), 'Bajo');
  assert.equal(tramoRenta(1150), '1100–1200 €');
});
