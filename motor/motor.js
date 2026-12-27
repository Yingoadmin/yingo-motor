// Motor Yingo v0.5: calcula las notas A1 (sitio), A2 (vivienda) y B (experiencia), los sellos
// del edificio, las penalizaciones y las notas finales de alquiler y de compra.
//
// Las tres notas usan el índice Yingo (D29, D36): se parte de 10 y cada criterio solo puede restar.
// A2 y B, además, parten de la nota de su entorno y se acercan a la de sus fichas a medida que
// llegan (media bayesiana, D35). La fiabilidad es una etiqueta aparte: no sube ni baja la nota.
// v0.5 (YCI v2.4): una ficha del cuestionario corto cuenta igual en la nota, pero vale media ficha
// para la fiabilidad.
//
// No guarda nada ni se conecta a nada: recibe datos y devuelve el resultado con el detalle
// de cómo se ha llegado a él, para que la metodología pueda ser pública (L16).

import { BAREMOS } from './baremos.js';
import { CONFIG } from './config.js';

const redondear1 = (x) => Math.round(x * 10 + 1e-9) / 10;
const media = (xs) => xs.reduce((a, b) => a + b, 0) / xs.length;
const desviacion = (xs) => {
  const m = media(xs);
  return Math.sqrt(media(xs.map((x) => (x - m) ** 2)));
};

export function etiqueta(nota, config = CONFIG) {
  if (nota === null || nota === undefined) return null;
  const n = redondear1(nota);
  return config.etiquetas.find(([minimo]) => n >= minimo)[1];
}

// L04: la renta se publica en tramos de 100 €.
export function tramoRenta(euros) {
  const base = Math.floor(euros / 100) * 100;
  return `${base}–${base + 100} €`;
}

// ── Índice Yingo (D29, D30) ─────────────────────────────────────────────────
// Curva continua: lista de puntos [valor, puntos] ordenados por valor. Entre dos puntos la nota
// cambia en línea recta; por debajo del primero o por encima del último, se queda en el extremo.
export function curva(puntos) {
  return (x) => {
    if (x <= puntos[0][0]) return puntos[0][1];
    for (let i = 1; i < puntos.length; i++) {
      const [x0, y0] = puntos[i - 1];
      const [x1, y1] = puntos[i];
      if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
    return puntos[puntos.length - 1][1];
  };
}

// Nota del sitio con el índice Yingo: se parte de 10 y cada criterio multiplica la nota por
//   factor = 1 − «puede restar hasta» × (1 − puntos / 10).
// Con 10 puntos el factor es 1 (tener algo bien no suma); con 0 resta lo máximo. Así una carencia
// grave no queda tapada por muchas cosas buenas. Bebe de la misma idea que la Q de Barton de la
// geotecnia: factores que se multiplican en vez de sumarse.
//
// `valores`: { Z01: metros, Z02: metros, …, Z08: { supermercado: m, farmacia: m }, Z12: año, P02: m }.
// Un criterio sin valor no resta (factor 1). La carga de datos estima antes los que faltan (D31),
// así que esto solo es una red de seguridad, y se avisa.
export function indiceYingo(valores, indice) {
  let factor = 1;
  const detalle = [];
  const sinValor = [];
  for (const c of indice.criterios) {
    const v = valores[c.id];
    const vacio = (x) => x === undefined || x === null || x === '' || Number.isNaN(x);
    if (vacio(v)) { sinValor.push(c.id); continue; }
    const puntuar = curva(c.curva);
    let puntos;
    if (typeof v === 'object') { // Z08: media de las dos distancias, cada una con la curva
      const partes = [v.supermercado, v.farmacia].filter((x) => !vacio(x)).map(puntuar);
      if (!partes.length) { sinValor.push(c.id); continue; }
      puntos = media(partes);
    } else {
      puntos = puntuar(Number(v));
    }
    const f = 1 - c.restaHasta * (1 - puntos / 10);
    factor *= f;
    detalle.push({ id: c.id, pregunta: c.nombre, valor: v, puntos, restaHasta: c.restaHasta, factor: f, resta: 1 - f });
  }
  return { nota: detalle.length ? 10 * factor : null, detalle, sinValor };
}

// Media del entorno físico de una vivienda (D21, D22), para A2 o para B. `vecinas` es la lista de
// viviendas con nota en ese bloque: [{ distancia (metros), nota (la media de sus fichas, antes de
// mezclarla con su propio entorno) }], sin incluir la propia. Se prueba el radio más pequeño y se
// amplía hasta reunir el mínimo de viviendas; si ni en el mayor las hay, se usa la media de todas las
// viviendas con nota (radio null). Devuelve { media, viviendas, radio } o null si no hay bastantes.
export function mediaEntorno(vecinas, config = CONFIG) {
  const conNota = vecinas.filter((v) => v.nota !== null && v.nota !== undefined);
  for (const radio of config.entorno.radios) {
    const dentro = conNota.filter((v) => v.distancia <= radio);
    if (dentro.length >= config.entorno.minimoViviendas) {
      return { media: media(dentro.map((v) => v.nota)), viviendas: dentro.length, radio };
    }
  }
  if (config.entorno.todaLaCiudad && conNota.length >= config.entorno.minimoViviendas) {
    return { media: media(conNota.map((v) => v.nota)), viviendas: conNota.length, radio: null };
  }
  return null;
}

// Decide si una ficha entra en el cálculo y en qué bloques.
function clasificarFicha(ficha, hoy, config) {
  if (ficha.propietarioViveAlli) return { motivo: 'El propietario vive en la vivienda o en la parcela (F02): no se publica' };
  if (ficha.rol === 'propietario') return { motivo: 'Propietario actual: se muestra aparte y no entra en la nota (V02)' };
  if (ficha.fechaSalida) {
    const limite = new Date(hoy);
    limite.setFullYear(limite.getFullYear() - config.caducidadAnios);
    if (new Date(ficha.fechaSalida) < limite) return { motivo: `Opinión de más de ${config.caducidadAnios} años (L08)` };
  }
  if (ficha.rol === 'antiguo_propietario') return { bloques: ['A2'] };
  // D39: quien vivía de subarriendo cuenta para cómo es la vivienda (A2), pero no para la gestión
  // del alquiler (B): su casero era otro inquilino, no la propiedad.
  if (ficha.rol === 'inquilino') return { bloques: ficha.soloVivienda ? ['A2'] : ['A2', 'B'] };
  return { motivo: `Rol desconocido: «${ficha.rol}»` };
}

// Fotos comprobadas (V04): solo cuentan en fichas sin contrato.
const conFotos = (ficha, config) => Boolean(ficha.fotos) && config.fotos.niveles.includes(String(ficha.nivel));

function pesoFicha(ficha, bloque, config) {
  const base = config.betaNivel[bloque][ficha.nivel];
  if (base === undefined) return 0; // nivel sin peso en este bloque (p. ej. 2C en B)
  const doble = bloque === 'B' && ficha.nivel === '2A' ? config.pesoVerificadoEnB : 1;
  return (base + (conFotos(ficha, config) ? config.fotos.sumaPeso : 0)) * doble;
}

// Cuánto vale una ficha para la fiabilidad (YCI v2.4): 1 la del cuestionario largo; la del corto, menos
// (config.cuestionarioCorto.valorFiabilidad). En la nota cuentan igual.
const valorFiabilidad = (ficha, config) => (ficha.cuestionario === 'corto' ? config.cuestionarioCorto?.valorFiabilidad ?? 1 : 1);

// Cuánto cuenta una ficha como verificada en la fiabilidad (D17): 1 con documento, media con fotos.
function gradoVerificacion(ficha, config) {
  if (config.nivelesVerificados.includes(ficha.nivel)) return 1;
  return conFotos(ficha, config) ? config.fotos.valorVerificacion : 0;
}

// Años que cubre una ficha (hasta hoy si sigue viviendo allí). Sin fecha de entrada, 0.
function aniosCubiertos(ficha, hoy) {
  if (!ficha.fechaEntrada) return 0;
  const fin = new Date(ficha.fechaSalida ?? new Date(hoy).toISOString().slice(0, 10)); // por días, como la base de datos
  const dias = (fin - new Date(ficha.fechaEntrada)) / 86400000;
  return Math.max(0, dias / 365.25);
}

function puntuarRespuesta(criterio, ficha, contexto) {
  const valor = ficha.respuestas?.[criterio.id];
  if (valor === undefined || valor === null || valor === '') return null;
  if (!criterio.aplica[ficha.tipo]) return null;
  return BAREMOS[criterio.id].puntuar(valor, { ...contexto, planta: ficha.planta });
}

// Lo que puede restar cada criterio de A2 y B en el índice (D36): según su impacto en el Excel.
const restaDe = (c, config) => (config.indiceOpiniones.restaPorImpacto[c.impacto] ?? 0)
  * (c.id === 'E13' ? config.multiplicadorE13 : 1);

// Índice Yingo de un bloque a partir de la puntuación (0–10) de cada criterio: se parte de 10 y cada
// criterio multiplica por 1 − «puede restar hasta» × (1 − puntos / 10). Lo normal (10) no suma nada;
// un criterio sin respuesta («no sé», no aplica) no resta.
function indiceBloque(criterios, puntuaciones, config) {
  let factor = 1;
  const detalle = [];
  for (const c of criterios) {
    const p = puntuaciones[c.id];
    if (p === null || p === undefined) continue;
    const R = restaDe(c, config);
    const f = 1 - R * (1 - p.puntos / 10);
    factor *= f;
    detalle.push({ id: c.id, pregunta: c.pregunta, puntos: p.puntos, restaHasta: R, factor: f, resta: 1 - f, respuestas: p.n ?? 1 });
  }
  return { nota: detalle.length ? 10 * factor : null, detalle };
}

// Bloque con aportaciones de personas (A2 o B).
//   media: índice Yingo con las fichas de la vivienda (lo que dicen sus fichas).
//   nota:  media bayesiana (D35) = (n × media + k × previa) / (n + k), con n = fichas usadas y
//          k = config.mediaBayesiana.fichasPrevia. La previa es la media de su entorno (D21, D22) o,
//          si no hay datos, config.mediaBayesiana.previaSinDatos.
//   beta y fiabilidad: etiqueta aparte (D17). No cambian la nota.
function bloqueAportaciones(bloque, criterios, fichasUnidad, fichasEdificio, contexto, entorno, config) {
  const pesoBeta = (c) => c.pesoBruto * (c.id === 'E13' ? config.multiplicadorE13 : 1);
  const puntuaciones = {};
  const betas = [];
  const usadas = new Set();

  for (const c of criterios) {
    // L10: lo que se cuenta de los elementos comunes vale para todo el edificio.
    const fuente = c.seccion.startsWith('Edificio') ? fichasEdificio : fichasUnidad;
    const aportes = [];
    for (const f of fuente) {
      if (!f.bloques.includes(bloque)) continue;
      const peso = pesoFicha(f.ficha, bloque, config);
      if (peso === 0) continue;
      const puntos = puntuarRespuesta(c, f.ficha, contexto);
      if (puntos === null) continue;
      aportes.push({ puntos, peso, verificada: gradoVerificacion(f.ficha, config), fiab: valorFiabilidad(f.ficha, config) });
      usadas.add(f.ficha);
    }
    if (aportes.length === 0) continue;
    const sumaPesos = aportes.reduce((a, x) => a + x.peso, 0);
    puntuaciones[c.id] = {
      puntos: aportes.reduce((a, x) => a + x.peso * x.puntos, 0) / sumaPesos,
      n: aportes.length,
    };
    // β del criterio (D17): solo para la etiqueta de fiabilidad. Una ficha corta vale media respuesta.
    let beta = config.beta.fijoConPocas;
    if (aportes.reduce((s, x) => s + x.fiab, 0) >= config.beta.minimoRespuestas) {
      const sigma = desviacion(aportes.map((x) => x.puntos));
      const V = aportes.reduce((s, x) => s + x.verificada, 0) / aportes.length;
      beta = Math.max(config.beta.minimo, 1 - (sigma / 5) * (1 - V * 0.30));
    }
    betas.push({ beta, peso: pesoBeta(c) });
  }

  const { nota: mediaFichas, detalle } = indiceBloque(criterios, puntuaciones, config);
  if (mediaFichas === null) return { nota: null, beta: null, fiabilidad: null, fichas: 0, detalle: [] };

  const k = config.mediaBayesiana.fichasPrevia;
  const n = usadas.size;
  const previa = entorno && entorno.media !== null && entorno.media !== undefined
    ? { valor: entorno.media, origen: entorno.radio === null ? 'ciudad' : 'entorno', viviendas: entorno.viviendas, radio: entorno.radio }
    : { valor: config.mediaBayesiana.previaSinDatos, origen: 'sin datos' };
  const nota = (n * mediaFichas + k * previa.valor) / (n + k);

  const beta = betas.reduce((a, x) => a + x.beta * x.peso, 0) / betas.reduce((a, x) => a + x.peso, 0);
  // Fichas que cuentan para la fiabilidad: las del cuestionario corto valen menos (YCI v2.4)
  const fichasFiabilidad = [...usadas].reduce((s, f) => s + valorFiabilidad(f, config), 0);
  const pocas = fichasFiabilidad < config.beta.minimoRespuestas;
  // D41: con pocas fichas, la etiqueta depende de los años que cubren entre todas (las cortas, a medias)
  const anios = [...usadas].reduce((s, f) => s + aniosCubiertos(f, contexto.hoy) * valorFiabilidad(f, config), 0);
  const porAnios = (config.fiabilidadPorAnios ?? []).find(([minimo]) => anios >= minimo);
  const fiabilidad = pocas
    ? (porAnios ? porAnios[1] : 'Insuficiente')
    : config.etiquetasFiabilidad.find(([minimo]) => beta >= minimo)[1];
  return { nota, media: mediaFichas, previa, k, pesoFichas: n / (n + k), beta, fiabilidad, fichas: n, fichasFiabilidad, anios, detalle };
}

function calcularSellos(edificio, fichasParaSellos, config) {
  const s = config.sellos;
  const unidades = edificio.unidades;
  const unidadesDe = (tipos) => new Set(fichasParaSellos.filter((f) => tipos.includes(f.tipo)).map((f) => f.unidad)).size;
  const suficientes = fichasParaSellos.length >= s.minimoFichas;
  const ratio = (n) => (unidades ? n / unidades : 0);

  const convencional = unidadesDe(['piso', 'unifamiliar']);
  const habitaciones = unidadesDe(['habitacion']);
  const turisticas = edificio.unidadesTuristicas ?? 0;
  const reportes = edificio.reportesPecera ?? 0;
  return {
    colmena: suficientes && ratio(convencional) >= s.umbral,
    granja: suficientes && ratio(habitaciones) >= s.umbral,
    pecera: ratio(turisticas) >= s.umbral || reportes >= s.reportesPecera,
    datos: { unidades, convencional, habitaciones, turisticas, reportes, fichas: fichasParaSellos.length },
  };
}

/**
 * Calcula todo para una vivienda.
 *
 * @param {object} entrada
 *   edificio: { unidades, datosPublicos: {Z01: 250, …, Z08: {supermercado, farmacia}, P02: 3000},
 *               usoNoResidencial, unidadesTuristicas, reportesPecera }
 *             datosPublicos lleva los valores reales (metros, dB, µg/m³, año…); las curvas del
 *             índice Yingo los convierten en puntos.
 *   unidad:   identificador de la vivienda dentro del edificio (p. ej. "3ºB")
 *   fichas:   todas las fichas del edificio. Cada una:
 *             { id, unidad, rol: 'inquilino' | 'antiguo_propietario' | 'propietario',
 *               nivel: 0 | 1 | '2A' | '2C', tipo: 'piso' | 'habitacion' | 'unifamiliar',
 *               propietarioViveAlli, planta, fechaEntrada, fechaSalida, fotos (V04: fotos comprobadas),
 *               cuestionario: 'largo' | 'corto' (YCI v2.4), respuestas: {V16: 'Sur', V09: 7, …} }
 *   entorno:  { A2: { media, viviendas, radio }, B: { … } } — media de las viviendas cercanas en cada
 *             bloque (ver mediaEntorno). Es la previa de la media bayesiana (D35). Opcional: sin ella,
 *             se usa config.mediaBayesiana.previaSinDatos y se avisa.
 *   hoy:      fecha de cálculo (por defecto, ahora)
 * @param {object} datos   contenido de datos/criterios.json (generado desde el Excel)
 * @param {object} config  parámetros (por defecto, motor/config.js)
 */
export function calcular(entrada, datos, config = CONFIG) {
  const { edificio, unidad, fichas = [], entorno = null, hoy = new Date() } = entrada;
  const porBloque = (b) => datos.criterios.filter((c) => c.bloque === b && c.pesoBruto > 0);
  const puntosPenalizacion = Object.fromEntries(datos.penalizaciones.map((p) => [p.id, p]));
  const avisos = [];

  // ── Fichas: cuáles cuentan ────────────────────────────────────────────────
  const validas = [];
  const excluidas = [];
  for (const ficha of fichas) {
    const r = clasificarFicha(ficha, hoy, config);
    if (r.motivo) excluidas.push({ id: ficha.id, motivo: r.motivo });
    else validas.push({ ficha, bloques: r.bloques });
  }
  const deLaUnidad = validas.filter((f) => f.ficha.unidad === unidad);

  // ── A1 · Sitio: índice Yingo (D29) ────────────────────────────────────────
  const publicos = edificio.datosPublicos ?? {};
  const A1 = indiceYingo(publicos, datos.indiceYingo);
  if (A1.sinValor.length && A1.nota !== null) {
    avisos.push(`Sin valor en ${A1.sinValor.join(', ')}: no restan. Deberían haberse estimado al cargar los datos (D31).`);
  }

  // ── Sellos del edificio ───────────────────────────────────────────────────
  // Cuentan como historial las fichas de inquilinos aunque hayan caducado; no las de F02.
  const paraSellos = fichas.filter((f) => f.rol === 'inquilino' && !f.propietarioViveAlli);
  const sellos = calcularSellos(edificio, paraSellos, config);

  // ── A2 · Vivienda y B · Experiencia ───────────────────────────────────────
  const contexto = { superficie: publicos.Z13, hoy };
  const A2 = bloqueAportaciones('A2', porBloque('A2'), deLaUnidad, validas, contexto, entorno?.A2, config);
  const B = bloqueAportaciones('B', porBloque('B'), deLaUnidad, validas, contexto, entorno?.B, config);
  for (const [nombre, b] of [['A2', A2], ['B', B]]) {
    if (b.nota !== null && b.previa.origen === 'sin datos') {
      avisos.push(`${nombre}: no hay viviendas con nota alrededor; la vivienda parte de ${b.previa.valor} (D35).`);
    }
  }

  if (A2.nota !== null && sellos.granja) {
    A2.nota = Math.max(0, A2.nota + puntosPenalizacion[config.sellos.penalizacionGranja].puntos);
    A2.granjaAplicada = true;
  }

  // ── Penalizaciones sobre la nota final ────────────────────────────────────
  // P04 (fiabilidad baja) ya no resta: la fiabilidad es una etiqueta aparte (D35).
  const activas = [];
  if (edificio.usoNoResidencial) activas.push('P01');
  // P02 ya no está aquí: la distancia a depuradoras o vertederos entra en el índice Yingo (D29).
  if (sellos.pecera) activas.push(config.sellos.penalizacionPecera);
  const totalPen = (ids) => Math.max(config.topePenalizaciones, ids.reduce((a, id) => a + puntosPenalizacion[id].puntos, 0));

  // ── Notas finales ─────────────────────────────────────────────────────────
  let alquiler = null;
  let compra = null;
  const fa = config.formulaAlquiler;
  const fc = config.formulaCompra;
  if (A1.nota === null) {
    avisos.push('Sin datos públicos del sitio no se puede calcular ninguna nota.');
  } else {
    if (A2.nota !== null && B.nota !== null) {
      alquiler = Math.max(0, A1.nota * fa.A1 + A2.nota * fa.A2 + B.nota * fa.B + totalPen(activas));
    } else {
      avisos.push('Sin aportaciones de inquilinos sobre la vivienda no hay nota de alquiler: se muestra solo la nota del sitio.');
    }
    const penCompra = totalPen(activas.filter((id) => config.penalizacionesCompra.includes(id)));
    const baseCompra = A2.nota !== null ? A1.nota * fc.A1 + A2.nota * fc.A2 : A1.nota;
    compra = Math.max(0, baseCompra + penCompra);
  }

  // ── Antifraude (L19, reglas 2 y 3) ────────────────────────────────────────
  const alertas = [];
  const conNivel0 = validas.filter((f) => String(f.ficha.nivel) === '0' && !conFotos(f.ficha, config)).length; // con fotos ya no cuenta como «sin verificar» (V04)
  const bajaConfianza = validas.length > 0 && conNivel0 / validas.length > config.antifraude.ratioNivel0BajaConfianza;
  const notasB = validas
    .filter((f) => f.bloques.includes('B'))
    .map((f) => {
      const p = {};
      for (const c of porBloque('B')) {
        const puntos = puntuarRespuesta(c, f.ficha, contexto);
        if (puntos !== null) p[c.id] = { puntos };
      }
      return { id: f.ficha.id, nota: indiceBloque(porBloque('B'), p, config).nota };
    })
    .filter((x) => x.nota !== null);
  if (notasB.length >= 3) {
    const m = media(notasB.map((x) => x.nota));
    const s = desviacion(notasB.map((x) => x.nota));
    for (const x of notasB) {
      if (s > 0 && Math.abs(x.nota - m) > config.antifraude.desviacionesOutlier * s) {
        alertas.push({ ficha: x.id, regla: 2, texto: 'Se desvía más de 2,5σ de la media del edificio: pausar y revisar' });
      }
    }
  }

  const nota = (x) => (x === null ? null : { valor: redondear1(x), exacto: x, etiqueta: etiqueta(x, config) });
  return {
    version: datos.version, motor: '0.5.0',
    A1: A1.nota === null ? { valor: null, detalle: [] } : { ...nota(A1.nota), detalle: A1.detalle, sinValor: A1.sinValor },
    A2: A2.nota === null ? null : { ...nota(A2.nota), ...A2 },
    B: B.nota === null ? null : { ...nota(B.nota), ...B },
    alquiler: nota(alquiler),
    compra: nota(compra),
    penalizaciones: activas.map((id) => puntosPenalizacion[id]),
    sellos,
    bajaConfianza,
    alertas,
    fichas: { validas: validas.length, deLaUnidad: deLaUnidad.length, excluidas },
    avisos,
  };
}
