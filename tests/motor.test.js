// Tests del motor. Cada resultado esperado está calculado a mano en el comentario de al lado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { calcular, etiqueta, tramoRenta, mediaEntorno, curva, indiceYingo } from '../motor/motor.js';
import { BAREMOS } from '../motor/baremos.js';
import { CONFIG } from '../motor/config.js';

const datos = JSON.parse(readFileSync(new URL('../datos/criterios.json', import.meta.url)));
const cerca = (a, b) => assert.ok(Math.abs(a - b) < 0.001, `${a} ≠ ${b}`);
const HOY = new Date('2026-11-15');

const edificioBase = {
  unidades: 20,
  // Índice Yingo (D29, D30). Puntos con las curvas del Excel v2.2 y factor = 1 − resta × (1 − puntos/10):
  // Z01 250 m  → 9,5 (entre 200 → 10 y 400 → 8)     · resta hasta 25 % → 0,9875
  // Z03 62 dB  → 4,5 (entre 60 → 5,5 y 65 → 3)      · resta hasta 25 % → 0,8625
  // Z09 2      → 8 (entre 1 → 9 y 3 → 7)            · resta hasta 15 % → 0,97
  // Z12 1975   → 3,897 (entre 1940 → 3 y 1979 → 4)  · resta hasta 20 % → 0,87795
  // Los demás criterios no tienen valor en este ejemplo: no restan (y se avisa).
  datosPublicos: { Z01: 250, Z03: 62, Z09: 2, Z12: 1975 },
};
const A1_BASE = 10 * 0.9875 * 0.8625 * 0.97 * (1 - 0.2 * (1 - (3 + 35 / 39) / 10)); // 7,2533

const inquilino = (extra = {}) => ({
  id: 'f1', unidad: '4ºA', rol: 'inquilino', nivel: '2A', tipo: 'piso', planta: 4,
  // A2: V01 8 (peso 2) · V06 leves → 5 (peso 3) · V08 sin ascensor en un 4º → 1 (peso 2)
  // B:  E03 2 meses → 7 · E04 no → 10 · E13 6 (los tres con peso 3)
  respuestas: { V01: 8, V06: 'Leves', V08: 'No', E03: 2, E04: 'No', E13: 6 },
  ...extra,
});

test('el Excel y el código de los baremos coinciden', () => {
  const enIndice = new Set(datos.indiceYingo.criterios.map((c) => c.id));
  for (const c of datos.criterios.filter((x) => x.pesoBruto > 0)) {
    if (enIndice.has(c.id)) {
      // nota del sitio: la regla es la curva del Excel; el texto de «Criterios MVP» la describe
      assert.ok(c.baremoTexto.startsWith('Curva continua'), `${c.id}: el Excel no describe la curva`);
      continue;
    }
    assert.ok(BAREMOS[c.id], `Falta el baremo de ${c.id}`);
    assert.equal(BAREMOS[c.id].texto, c.baremoTexto, `El baremo de ${c.id} ha cambiado en el Excel`);
  }
});

test('recuento del Excel v2.2: 51 criterios, 37 puntúan, 11 en el índice Yingo', () => {
  assert.equal(datos.criterios.length, 51);
  assert.equal(datos.criterios.filter((c) => c.pesoBruto > 0).length, 37);
  assert.equal(datos.indiceYingo.criterios.length, 11);
  assert.ok(!datos.penalizaciones.some((p) => p.id === 'P02')); // P02 pasa al índice
});

test('índice Yingo: tener todo bien no suma; cada carencia multiplica la nota a la baja (D29)', () => {
  const ideal = { Z01: 100, Z02: 50, Z03: 45, Z04: 8, Z05: 50, Z06: 200, Z07: 200,
    Z08: { supermercado: 100, farmacia: 100 }, Z09: 0, Z12: 2022, P02: 5000 };
  const r = indiceYingo(ideal, datos.indiceYingo);
  cerca(r.nota, 10);
  assert.equal(r.detalle.length, 11);
  // solo falla el metro, a 1.600 m o más (0 puntos): resta su máximo, el 25 %
  cerca(indiceYingo({ ...ideal, Z01: 2500 }, datos.indiceYingo).nota, 7.5);
  // metro y ruido a 0 puntos: 10 × 0,75 × 0,75 = 5,625 (se multiplican, no se suman)
  cerca(indiceYingo({ ...ideal, Z01: 2500, Z03: 80 }, datos.indiceYingo).nota, 5.625);
});

test('índice Yingo: Calle del Espejo, 12 da lo mismo que la calculadora del Excel v2.2 (6,06)', () => {
  const espejo = { Z01: 95, Z02: 172, Z03: 58.8, Z04: 23.6, Z05: 191, Z06: 905, Z07: 354,
    Z08: { supermercado: 102, farmacia: 128 }, Z09: 6.17, Z12: 1900, P02: 4362 };
  const r = calcular({ edificio: { unidades: 12, datosPublicos: espejo }, unidad: 'x', hoy: HOY }, datos);
  cerca(r.A1.exacto, 6.05597730);
  assert.equal(r.A1.valor, 6.1);
  assert.equal(r.A1.etiqueta, 'Bueno');
  assert.equal(r.avisos.filter((a) => a.includes('Sin valor')).length, 0);
});

test('curvas continuas: sin saltos, en línea recta entre anclajes y fijas en los extremos (D30)', () => {
  const z = (id) => curva(datos.indiceYingo.criterios.find((c) => c.id === id).curva);
  cerca(z('Z03')(60), 5.5);
  cerca(z('Z03')(57.5), 6.75); // a medio camino entre 55 → 8 y 60 → 5,5
  cerca(z('Z01')(300), 9);
  assert.equal(z('Z01')(5000), 0);
  assert.equal(z('Z12')(1800), 2.5); // antes de 1900, como 1900
  assert.equal(z('Z12')(2025), 10);
  // entre dos años seguidos nunca hay un salto de más de medio punto
  for (let a = 1900; a < 2025; a++) assert.ok(z('Z12')(a + 1) - z('Z12')(a) <= 0.5 + 1e-9, `salto en ${a}`);
});

test('índice Yingo: súper y farmacia hacen media; la depuradora resta según la distancia', () => {
  const base = { Z01: 100 };
  // súper a 150 m → 10 · farmacia a 600 m → 4 · media 7 → factor 1 − 0,10 × 0,3 = 0,97
  cerca(indiceYingo({ ...base, Z08: { supermercado: 150, farmacia: 600 } }, datos.indiceYingo).nota, 9.7);
  // depuradora a 625 m → 5 puntos (entre 250 → 0 y 1.000 → 10) → factor 1 − 0,20 × 0,5 = 0,9
  cerca(indiceYingo({ ...base, P02: 625 }, datos.indiceYingo).nota, 9);
  cerca(indiceYingo({ ...base, P02: 100 }, datos.indiceYingo).nota, 8);
});

test('un criterio sin valor no resta, pero el motor avisa (los datos sin valor se estiman al cargar, D31)', () => {
  const r = calcular({ edificio: edificioBase, unidad: '4ºA', hoy: HOY }, datos);
  assert.ok(r.A1.sinValor.includes('Z02'));
  assert.ok(r.avisos.some((a) => a.includes('Sin valor')));
});

test('solo datos públicos: hay nota del sitio y de compra, no de alquiler', () => {
  const r = calcular({ edificio: edificioBase, unidad: '4ºA', hoy: HOY }, datos);
  cerca(r.A1.exacto, A1_BASE);
  assert.equal(r.A1.valor, 7.3);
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

test('las penalizaciones restan sobre la nota final y la nota no baja de 0', () => {
  const ed = { ...edificioBase, usoNoResidencial: true, reportesPecera: 3 };
  const r = calcular({ edificio: ed, unidad: '4ºA', hoy: HOY }, datos);
  cerca(r.compra.exacto, A1_BASE - 3); // P01 −2,5 y P03 −0,5 (P02 ya va dentro del índice)
  // el peor sitio posible: todo a 0 puntos salvo la antigüedad, que no baja de 2,5 → A1 = 1,54
  const peor = { Z01: 5000, Z02: 2000, Z03: 90, Z04: 80, Z05: 3000, Z06: 5000, Z07: 3000,
    Z08: { supermercado: 3000, farmacia: 3000 }, Z09: 40, Z12: 1850, P02: 100 };
  const malo = calcular({ edificio: { ...ed, datosPublicos: peor }, unidad: 'x', hoy: HOY }, datos);
  cerca(malo.A1.exacto, 10 * 0.75 * 0.9 * 0.75 * 0.85 * 0.9 * 0.85 * 0.9 * 0.9 * 0.85 * 0.85 * 0.8);
  assert.equal(malo.compra.valor, 0); // 1,54 − 3 → 0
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

test('en A2 y B, «no sé» no puntúa', () => {
  assert.equal(BAREMOS.V11.puntuar('No sé'), null);
  assert.equal(BAREMOS.E05.puntuar(120, { superficie: 60 }), 4); // 2 €/m²
});

test('etiquetas y tramos de renta', () => {
  assert.equal(etiqueta(8.96), 'Excepcional'); // se redondea a 9,0 antes de etiquetar
  assert.equal(etiqueta(4.44), 'Bajo');
  assert.equal(tramoRenta(1150), '1100–1200 €');
});
