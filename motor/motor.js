// Motor Yingo: calcula las notas A1 (sitio), A2 (vivienda) y B (experiencia), los sellos
// del edificio, las penalizaciones y las notas finales de alquiler y de compra.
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

function alfaDe(criterio, config) {
  const regla = config.alfa.find(([patron]) => patron.test(criterio.fuenteConcreta || ''));
  return regla ? regla[1] : 1;
}

// Media del entorno físico de una vivienda. `vecinas` es la lista de viviendas cercanas con nota B:
// [{ distancia (metros), notaB (media de la vivienda, sin ajustar por β) }], sin incluir la propia.
// Devuelve { mediaB, viviendas, radio } o null si ni en el radio mayor hay suficientes.
export function mediaEntorno(vecinas, config = CONFIG) {
  for (const radio of config.entorno.radios) {
    const dentro = vecinas.filter((v) => v.distancia <= radio && v.notaB !== null && v.notaB !== undefined);
    if (dentro.length >= config.entorno.minimoViviendas) {
      return { mediaB: media(dentro.map((v) => v.notaB)), viviendas: dentro.length, radio };
    }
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
  if (ficha.rol === 'inquilino') return { bloques: ['A2', 'B'] };
  return { motivo: `Rol desconocido: «${ficha.rol}»` };
}

function pesoFicha(ficha, bloque, config) {
  const base = config.betaNivel[bloque][ficha.nivel];
  if (base === undefined) return 0; // nivel sin peso en este bloque (p. ej. 2C en B)
  const doble = bloque === 'B' && ficha.nivel === '2A' ? config.pesoVerificadoEnB : 1;
  return base * doble;
}

function puntuarRespuesta(criterio, ficha, contexto) {
  const valor = ficha.respuestas?.[criterio.id];
  if (valor === undefined || valor === null || valor === '') return null;
  if (!criterio.aplica[ficha.tipo]) return null;
  return BAREMOS[criterio.id].puntuar(valor, { ...contexto, planta: ficha.planta });
}

// Nota de un bloque a partir de la puntuación (0–10) de cada criterio. Los criterios sin dato
// se excluyen y su peso se reparte entre los demás (Excel «Resumen», Score A).
function notaBloque(criterios, puntuaciones, pesoDe) {
  let suma = 0;
  let pesos = 0;
  const detalle = [];
  for (const c of criterios) {
    const p = puntuaciones[c.id];
    if (p === null || p === undefined) continue;
    const w = pesoDe(c);
    suma += w * p.puntos;
    pesos += w;
    detalle.push({ id: c.id, pregunta: c.pregunta, puntos: p.puntos, peso: w, respuestas: p.n ?? 1 });
  }
  if (pesos === 0) return { nota: null, detalle: [] };
  for (const d of detalle) d.pesoEfectivo = d.peso / pesos;
  return { nota: suma / pesos, detalle };
}

// Bloque con aportaciones de personas (A2 o B).
function bloqueAportaciones(bloque, criterios, fichasUnidad, fichasEdificio, contexto, config) {
  const pesoDe = (c) => c.pesoBruto * (c.id === 'E13' ? config.multiplicadorE13 : 1);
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
      aportes.push({ puntos, peso, verificada: config.nivelesVerificados.includes(f.ficha.nivel) });
      usadas.add(f.ficha);
    }
    if (aportes.length === 0) continue;
    const sumaPesos = aportes.reduce((a, x) => a + x.peso, 0);
    puntuaciones[c.id] = {
      puntos: aportes.reduce((a, x) => a + x.peso * x.puntos, 0) / sumaPesos,
      n: aportes.length,
    };
    // β del criterio (D17)
    let beta = config.beta.fijoConPocas;
    if (aportes.length >= config.beta.minimoRespuestas) {
      const sigma = desviacion(aportes.map((x) => x.puntos));
      const V = aportes.filter((x) => x.verificada).length / aportes.length;
      beta = Math.max(config.beta.minimo, 1 - (sigma / 5) * (1 - V * 0.30));
    }
    betas.push({ beta, peso: pesoDe(c) });
  }

  const { nota, detalle } = notaBloque(criterios, puntuaciones, pesoDe);
  if (nota === null) return { nota: null, beta: null, fiabilidad: null, fichas: 0, detalle: [] };

  const beta = betas.reduce((a, x) => a + x.beta * x.peso, 0) / betas.reduce((a, x) => a + x.peso, 0);
  const pocas = usadas.size < config.beta.minimoRespuestas;
  const fiabilidad = pocas ? 'Insuficiente' : config.etiquetasFiabilidad.find(([minimo]) => beta >= minimo)[1];
  return { nota, mediaSinBeta: nota, beta, fiabilidad, fichas: usadas.size, detalle };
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
 *   edificio: { unidades, datosPublicos: {Z01: 250, …}, usoNoResidencial, edarOVertederoCerca,
 *               unidadesTuristicas, reportesPecera }
 *   unidad:   identificador de la vivienda dentro del edificio (p. ej. "3ºB")
 *   fichas:   todas las fichas del edificio. Cada una:
 *             { id, unidad, rol: 'inquilino' | 'antiguo_propietario' | 'propietario',
 *               nivel: 0 | 1 | '2A' | '2C', tipo: 'piso' | 'habitacion' | 'unifamiliar',
 *               propietarioViveAlli, planta, fechaSalida, respuestas: {V01: 7, …} }
 *   entorno:  { mediaB, viviendas, radio } — media de la nota B de las viviendas cercanas
 *             (ver mediaEntorno). Opcional: sin él, la fiabilidad solo informa.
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

  // ── A1 · Sitio ────────────────────────────────────────────────────────────
  const publicos = edificio.datosPublicos ?? {};
  const puntuacionesA1 = {};
  for (const c of porBloque('A1')) {
    const v = publicos[c.id];
    if (v === undefined || v === null || v === '') continue;
    const puntos = BAREMOS[c.id].puntuar(v, {});
    if (puntos !== null) puntuacionesA1[c.id] = { puntos };
  }
  const A1 = notaBloque(porBloque('A1'), puntuacionesA1, (c) => c.pesoBruto * alfaDe(c, config));

  // ── Sellos del edificio ───────────────────────────────────────────────────
  // Cuentan como historial las fichas de inquilinos aunque hayan caducado; no las de F02.
  const paraSellos = fichas.filter((f) => f.rol === 'inquilino' && !f.propietarioViveAlli);
  const sellos = calcularSellos(edificio, paraSellos, config);

  // ── A2 · Vivienda y B · Experiencia ───────────────────────────────────────
  const contexto = { superficie: publicos.Z13 };
  const A2 = bloqueAportaciones('A2', porBloque('A2'), deLaUnidad, validas, contexto, config);
  const B = bloqueAportaciones('B', porBloque('B'), deLaUnidad, validas, contexto, config);

  if (A2.nota !== null && sellos.granja) {
    A2.nota = Math.max(0, A2.nota + puntosPenalizacion[config.sellos.penalizacionGranja].puntos);
    A2.granjaAplicada = true;
  }
  if (B.nota !== null) {
    const bastantes = B.fichas >= config.beta.fichasParaMultiplicar;
    B.ajuste = null; // cómo ha actuado β sobre la nota: null, 'multiplica' o 'entorno'
    if (config.modoBeta === 'multiplica' || (config.modoBeta === 'umbral' && bastantes)) {
      B.nota = B.nota * B.beta;
      B.ajuste = 'multiplica';
    } else if (config.modoBeta === 'entorno' && bastantes) {
      const hayEntorno = entorno && entorno.mediaB !== null && entorno.mediaB !== undefined
        && entorno.viviendas >= config.entorno.minimoViviendas;
      if (hayEntorno) {
        B.nota = B.beta * B.nota + (1 - B.beta) * entorno.mediaB;
        B.ajuste = 'entorno';
        B.entorno = entorno;
      } else {
        avisos.push('No hay suficientes viviendas con nota en el entorno: la fiabilidad solo informa.');
      }
    }
    B.betaAplicada = B.ajuste !== null;
  }

  // ── Penalizaciones sobre la nota final ────────────────────────────────────
  const betasBloques = [A2.beta, B.beta].filter((b) => b !== null);
  const activas = [];
  if (edificio.usoNoResidencial) activas.push('P01');
  if (edificio.edarOVertederoCerca) activas.push('P02');
  if (sellos.pecera) activas.push(config.sellos.penalizacionPecera);
  if (betasBloques.length && media(betasBloques) < 0.5) activas.push('P04');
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
  const conNivel0 = validas.filter((f) => String(f.ficha.nivel) === '0').length;
  const bajaConfianza = validas.length > 0 && conNivel0 / validas.length > config.antifraude.ratioNivel0BajaConfianza;
  const notasB = validas
    .filter((f) => f.bloques.includes('B'))
    .map((f) => {
      const p = {};
      for (const c of porBloque('B')) {
        const puntos = puntuarRespuesta(c, f.ficha, contexto);
        if (puntos !== null) p[c.id] = { puntos };
      }
      return { id: f.ficha.id, nota: notaBloque(porBloque('B'), p, (c) => c.pesoBruto).nota };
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
    version: datos.version,
    A1: { ...nota(A1.nota), detalle: A1.detalle },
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
