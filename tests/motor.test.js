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
  // Índice Yingo en A2 y B (D36): factor = 1 − resta × (1 − puntos/10); resta según el impacto del
  // Excel: Alto 20 %, Medio 12 %, Bajo 6 %.
  // A2: V17 normales → 7 (Medio) → 0,964 · V06 leves → 5 (Alto) → 0,90 · V08 sin ascensor en un 4º → 1 (Medio) → 0,892
  // B:  E03 2 meses → 7 (Alto) → 0,94 · E04 no → 10 (Alto) → 1 · E13 6 (Alto) → 0,92
  respuestas: { V17: 'Normales', V06: 'Leves', V08: 'No', E03: 2, E04: 'No', E13: 6 },
  ...extra,
});
const A2_FICHA = 10 * 0.964 * 0.9 * 0.892; // 7,739: lo que dice la ficha
const B_FICHA = 10 * 0.94 * 1 * 0.92; // 8,648
// Media bayesiana (D35): sin entorno, la previa es 6 y pesa como 3 fichas
const bayes = (n, mediaFichas, previa = 6, k = 3) => (n * mediaFichas + k * previa) / (n + k);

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

test('recuento del Excel v2.4: 53 criterios, 39 puntúan, 11 en el índice Yingo', () => {
  assert.equal(datos.version, 'YINGO CRITERIA INDEX · v2.4 MVP');
  assert.equal(datos.criterios.length, 53);
  for (const viejo of ['V01', 'V05', 'V13', 'V14']) assert.ok(!datos.criterios.some((c) => c.id === viejo), `${viejo} sigue en el Excel`);
  assert.equal(datos.criterios.filter((c) => c.pesoBruto > 0).length, 39);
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

test('una ficha: A2 y B parten de la previa y se acercan a lo que dice la ficha (D35, D36)', () => {
  const r = calcular({ edificio: edificioBase, unidad: '4ºA', fichas: [inquilino()], hoy: HOY }, datos);
  cerca(r.A2.media, A2_FICHA);
  cerca(r.A2.exacto, bayes(1, A2_FICHA)); // (7,739 + 3 × 6) / 4 = 6,435
  cerca(r.B.media, B_FICHA);
  cerca(r.B.exacto, bayes(1, B_FICHA)); // (8,648 + 18) / 4 = 6,662
  assert.equal(r.B.previa.origen, 'sin datos');
  cerca(r.B.beta, 0.5);
  assert.equal(r.B.fiabilidad, 'Insuficiente');
  cerca(r.alquiler.exacto, A1_BASE * 0.35 + bayes(1, A2_FICHA) * 0.25 + bayes(1, B_FICHA) * 0.40); // 6,818
  assert.equal(r.alquiler.etiqueta, 'Bueno');
  cerca(r.compra.exacto, A1_BASE * 0.6 + bayes(1, A2_FICHA) * 0.4);
  assert.ok(r.avisos.some((a) => a.includes('parte de 6')));
});

test('índice Yingo en B: lo normal no suma y cada pega resta (D36)', () => {
  const f = (respuestas) => inquilino({ respuestas });
  // un alquiler sin abusos (contrato habitual, empadronado, fianza entera) no gana puntos por ello
  const normal = calcular({ edificio: edificioBase, unidad: '4ºA', hoy: HOY,
    fichas: [f({ E16: 'De vivienda habitual', E17: 'Sí, sin problema', E09: 'Completa' })] }, datos);
  cerca(normal.B.media, 10);
  // las pegas se multiplican: E07 más de un mes (2, Alto) × E12 verano 3 (Medio)
  const pegas = calcular({ edificio: edificioBase, unidad: '4ºA', hoy: HOY,
    fichas: [f({ E16: 'De vivienda habitual', E07: 'Más de 1 mes', E12: 3 })] }, datos);
  cerca(pegas.B.media, 10 * (1 - 0.2 * 0.8) * (1 - 0.12 * 0.7)); // 7,694
  const d = pegas.B.detalle.find((x) => x.id === 'E07');
  cerca(d.resta, 0.16);
  cerca(d.restaHasta, 0.2);
});
test('media bayesiana: parte del entorno, se acerca a las fichas y nunca va más allá (D35)', () => {
  const f = (id, nivel, v) => inquilino({ id, nivel, respuestas: { E13: v } });
  const entorno = { A2: null, B: { media: 6, viviendas: 8, radio: 300 } };
  const base = { edificio: edificioBase, unidad: '4ºA', hoy: HOY, entorno };
  const mediaNueve = 10 * (1 - 0.2 * 0.1); // E13 = 9 → 9,8
  const notas = [1, 2, 4, 10, 40].map((n) => {
    const fichas = Array.from({ length: n }, (_, i) => f(`a${i}`, 1, 9));
    const r = calcular({ ...base, fichas }, datos);
    cerca(r.B.media, mediaNueve);
    cerca(r.B.exacto, bayes(n, mediaNueve));
    assert.equal(r.B.previa.origen, 'entorno');
    return r.B.exacto;
  });
  // 6,95 · 7,52 · 8,17 · 8,92 · 9,53: sube con cada ficha que confirma, sin saltos y sin pasar de 9,8
  for (let i = 1; i < notas.length; i++) assert.ok(notas[i] > notas[i - 1] && notas[i] < mediaNueve);
  // una sola ficha de todo dieces no da un 10
  const diez = calcular({ ...base, fichas: [f('x', 1, 10)] }, datos);
  cerca(diez.B.exacto, (10 + 18) / 4); // 7,0
  // sabotaje: tres de 9 (sello básico) y una de 2 sin sello → E13 = 7,92 → media 9,58 → 6,05 con el entorno
  const s = calcular({ ...base, fichas: [f('a', 1, 9), f('b', 1, 9), f('c', 1, 9), f('x', 0, 2)] }, datos);
  const e13 = (27 * 0.55 + 2 * 0.30) / (3 * 0.55 + 0.30);
  cerca(s.B.exacto, bayes(4, 10 * (1 - 0.2 * (1 - e13 / 10))));
});

test('la fiabilidad es una etiqueta aparte: no cambia la nota (D35)', () => {
  const f = (id, v) => inquilino({ id, nivel: 1, respuestas: { E13: v } });
  const dispersas = calcular({ edificio: edificioBase, unidad: '4ºA', hoy: HOY, fichas: [f('a', 0), f('b', 10), f('c', 5)] }, datos);
  const iguales = calcular({ edificio: edificioBase, unidad: '4ºA', hoy: HOY, fichas: [f('a', 5), f('b', 5), f('c', 5)] }, datos);
  cerca(dispersas.B.exacto, iguales.B.exacto); // misma media, mismas fichas → misma nota
  assert.equal(dispersas.B.fiabilidad, 'Baja');
  assert.equal(iguales.B.fiabilidad, 'Alta');
  assert.deepEqual(dispersas.penalizaciones, []); // P04 ya no resta
});
test('el entorno se busca por distancia, ampliando el radio hasta reunir 5 viviendas', () => {
  const v = (distancia, nota) => ({ distancia, nota });
  const vecinas = [v(100, 8), v(250, 6), v(400, 5), v(500, 7), v(580, 4), v(900, 1)];
  const e = mediaEntorno(vecinas); // en 300 m hay 2; en 600 m hay 5 → media 6
  assert.deepEqual(e, { media: 6, viviendas: 5, radio: 600 });
  // si ni a 1.000 m hay 5, se usa la media de todas las viviendas con nota
  const lejos = [v(100, 8), v(2000, 6), v(3000, 5), v(4000, 7), v(5000, 4)];
  assert.deepEqual(mediaEntorno(lejos), { media: 6, viviendas: 5, radio: null });
  assert.equal(mediaEntorno(vecinas.slice(0, 3)), null);
});

test('dos fichas verificadas pesan más que diez sin verificar (manifiesto, 9.1)', () => {
  const fichas = [];
  for (let i = 0; i < 10; i++) fichas.push(inquilino({ id: `falsa${i}`, nivel: 0, respuestas: { E13: 10 } }));
  for (let i = 0; i < 2; i++) fichas.push(inquilino({ id: `real${i}`, respuestas: { E13: 0 } }));
  const r = calcular({ edificio: edificioBase, unidad: '4ºA', fichas, hoy: HOY }, datos);
  // pesos: 10 × 0,30 = 3,0 frente a 2 × 0,95 × 2 = 3,8 → E13 = 30 / 6,8 = 4,41
  cerca(r.B.detalle.find((d) => d.id === 'E13').puntos, 30 / 6.8);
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
  cerca(r.A2.exacto, bayes(1, A2_FICHA));
  assert.equal(r.B, null);
  assert.equal(r.alquiler, null);
});

test('subarriendo: la ficha cuenta para la vivienda (A2) y no para la gestión del alquiler (B) (D39)', () => {
  const principal = inquilino({ id: 'f1' });
  const subarrendado = inquilino({ id: 'f2', nivel: 0, soloVivienda: true, respuestas: { V17: 'Malas', E13: 0 } });
  const r = calcular({ edificio: edificioBase, unidad: '4ºA', fichas: [principal, subarrendado], hoy: HOY }, datos);
  assert.equal(r.A2.fichas, 2); // las dos cuentan para la vivienda
  assert.equal(r.B.fichas, 1); // solo la del inquilino principal cuenta para la gestión
  cerca(r.B.media, B_FICHA); // el 0 de E13 del subarrendado no entra
});

test('los elementos comunes valen para todo el edificio (L10)', () => {
  const vecina = inquilino({ id: 'v', unidad: '1ºB', respuestas: { V15: 'Recurrentes', V17: 'Buenas' } });
  const r = calcular({ edificio: edificioBase, unidad: '4ºA', fichas: [inquilino(), vecina], hoy: HOY }, datos);
  // V15 (plagas, Medio) entra con 0 → × 0,88; V17 de la vecina no entra porque es de su vivienda.
  // Cuentan 2 fichas (la propia y la de la vecina, por lo común).
  cerca(r.A2.exacto, bayes(2, A2_FICHA * 0.88));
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

test('tipo de contrato y empadronamiento (D32): la temporada solo resta si era la vivienda habitual', () => {
  assert.equal(BAREMOS.E16.puntuar('De vivienda habitual'), 10);
  assert.equal(BAREMOS.E16.puntuar('De temporada, aunque era mi vivienda habitual'), 2);
  assert.equal(BAREMOS.E16.puntuar('Sin contrato escrito'), 0);
  assert.equal(BAREMOS.E16.puntuar('De temporada, porque solo la necesitaba unos meses'), null);
  assert.equal(BAREMOS.E17.puntuar('Sí, con pegas'), 4);
  assert.equal(BAREMOS.E17.puntuar('No lo intenté'), null);
  const e16 = datos.criterios.find((c) => c.id === 'E16');
  assert.equal(e16.aplica.habitacion, false); // no se pregunta en habitaciones
});


test('fotos comprobadas: suben el peso de una ficha sin contrato y no cambian una con contrato (V04)', () => {
  // Dos fichas sin verificar que dicen cosas distintas de V09 (8 y 0): con fotos, la primera pesa más.
  const buena = (extra = {}) => inquilino({ id: 'b', nivel: 0, respuestas: { V09: 8 }, ...extra });
  const mala = inquilino({ id: 'm', nivel: 0, respuestas: { V09: 0 } });
  const sin = calcular({ edificio: edificioBase, unidad: '4ºA', fichas: [buena(), mala], hoy: HOY }, datos);
  const con = calcular({ edificio: edificioBase, unidad: '4ºA', fichas: [buena({ fotos: true }), mala], hoy: HOY }, datos);
  // V09 sin fotos: (0,50·8 + 0,50·0) / 1,00 = 4,0 · con fotos: (0,60·8 + 0,50·0) / 1,10 = 4,364
  const v01 = (r) => r.A2.detalle.find((d) => d.id === 'V09').puntos;
  cerca(v01(sin), 4.0);
  cerca(v01(con), 4.8 / 1.1);
  assert.ok(con.A2.media > sin.A2.media);
  // Con contrato las fotos no cambian nada
  const c1 = calcular({ edificio: edificioBase, unidad: '4ºA', fichas: [inquilino(), mala], hoy: HOY }, datos);
  const c2 = calcular({ edificio: edificioBase, unidad: '4ºA', fichas: [inquilino({ fotos: true }), mala], hoy: HOY }, datos);
  cerca(c1.A2.exacto, c2.A2.exacto);
});

test('fiabilidad con pocas fichas según los años que cubren (D41)', () => {
  const desde = (anios) => {
    const d = new Date(HOY); d.setFullYear(d.getFullYear() - anios); return d.toISOString().slice(0, 10);
  };
  const etiqueta = (f) => calcular({ edificio: edificioBase, unidad: '4ºA', fichas: [f], hoy: HOY }, datos).B.fiabilidad;
  assert.equal(etiqueta(inquilino({ fechaEntrada: desde(12) })), 'Media'); // sigue viviendo allí: 12 años
  assert.equal(etiqueta(inquilino({ fechaEntrada: desde(10), fechaSalida: desde(4) })), 'Baja'); // 6 años (y salió hace 4: no caduca)
  assert.equal(etiqueta(inquilino({ fechaEntrada: desde(2) })), 'Insuficiente');
  assert.equal(etiqueta(inquilino()), 'Insuficiente'); // sin fechas
});

test('preguntas nuevas del YCI v2.4: orientación, calidades y ventanas, todas con «no lo sé»', () => {
  assert.equal(BAREMOS.V16.puntuar('Sur'), 10);
  assert.equal(BAREMOS.V16.puntuar('Solo a un patio interior'), 2);
  assert.equal(BAREMOS.V17.puntuar('Normales'), 7);
  assert.equal(BAREMOS.V18.puntuar('Malas'), 2);
  assert.equal(BAREMOS.V19.puntuar('Doble en parte'), 6);
  for (const id of ['V16', 'V17', 'V18', 'V19']) assert.equal(BAREMOS[id].puntuar('No lo sé'), null, id);
  // V18 es del edificio: vale para todas sus viviendas, y no se pregunta en casas unifamiliares
  const v18 = datos.criterios.find((c) => c.id === 'V18');
  assert.ok(v18.seccion.startsWith('Edificio'));
  assert.equal(v18.aplica.unifamiliar, false);
  // la ficha de la vecina sobre el portal (V18) cuenta para el 4ºA; su orientación (V16) no
  const vecina = inquilino({ id: 'v', unidad: '1ºB', respuestas: { V18: 'Malas', V16: 'Norte' } });
  const r = calcular({ edificio: edificioBase, unidad: '4ºA', fichas: [inquilino(), vecina], hoy: HOY }, datos);
  cerca(r.A2.media, A2_FICHA * (1 - 0.12 * 0.8));
  assert.ok(!r.A2.detalle.some((d) => d.id === 'V16'));
});

test('cuestionario corto: qué preguntas lleva (columna T del Excel)', () => {
  const corto = datos.criterios.filter((c) => c.corto && c.pesoBruto > 0).map((c) => c.id).sort();
  assert.deepEqual(corto, ['E03', 'E04', 'E07', 'E10', 'E13', 'E14', 'V06', 'V09', 'V10', 'V17']);
});

test('cuestionario corto: cuenta igual en la nota y vale media ficha para la fiabilidad (YCI v2.4)', () => {
  const f = (id, cuestionario, v) => inquilino({ id, nivel: 1, cuestionario, respuestas: { E13: v } });
  const largas = calcular({ edificio: edificioBase, unidad: '4ºA', hoy: HOY, fichas: [f('a', 'largo', 7), f('b', 'largo', 7), f('c', 'largo', 7)] }, datos);
  const cortas = calcular({ edificio: edificioBase, unidad: '4ºA', hoy: HOY, fichas: [f('a', 'corto', 7), f('b', 'corto', 7), f('c', 'corto', 7)] }, datos);
  cerca(cortas.B.exacto, largas.B.exacto); // misma nota
  assert.equal(cortas.B.fichas, 3);
  assert.equal(largas.B.fiabilidad, 'Alta');
  cerca(cortas.B.fichasFiabilidad, 1.5); // tres cortas valen como una y media
  assert.equal(cortas.B.fiabilidad, 'Insuficiente');
  // seis cortas ya llegan a tres fichas
  const seis = Array.from({ length: 6 }, (_, i) => f(`s${i}`, 'corto', 7));
  assert.equal(calcular({ edificio: edificioBase, unidad: '4ºA', hoy: HOY, fichas: seis }, datos).B.fiabilidad, 'Alta');
  // y en los años que cubren (D41), una corta de 12 años vale como 6
  const desde = (anios) => { const d = new Date(HOY); d.setFullYear(d.getFullYear() - anios); return d.toISOString().slice(0, 10); };
  const una = (cuestionario) => calcular({ edificio: edificioBase, unidad: '4ºA', hoy: HOY,
    fichas: [inquilino({ cuestionario, fechaEntrada: desde(12) })] }, datos).B;
  assert.equal(una('largo').fiabilidad, 'Media');
  assert.equal(una('corto').fiabilidad, 'Baja');
  cerca(una('corto').anios, una('largo').anios / 2);
});
