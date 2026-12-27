// Yingo · cuestionarios de la ficha. Desde el YCI v2.4 (26/12/2026) hay dos: el largo (con cuenta y
// contraseña) y el corto (10 preguntas, solo con un correo). Cuentan igual en la nota; el corto vale
// media ficha para la fiabilidad.
// Cada opción es [lo que se ve, lo que se guarda]. Lo que se guarda es exactamente la opción del
// baremo del motor (motor/baremos.js), para que la nota se calcule igual que en el repositorio.
//
// tipo: ops (una opción) · escala (0–10) · multi (varias) · numero · piso · fechas · texto
// noSe: texto de la opción «no lo sé» en preguntas de escala o de número. Se guarda en datos.no_sabe
//       (para que el equipo lo vea) y no puntúa: el peso de esa pregunta se reparte entre las demás.
// noPara: tipos de vivienda en los que no se pregunta (como «aplica» en el Excel)
// roles: relaciones con la vivienda a las que se pregunta (actual, antiguo, propietario)
const INQ = ['actual', 'antiguo'];
const NO_SE = ['No lo sé', 'No lo sé'];
const CALIDADES = [['Buenas', 'Buenas'], ['Normales', 'Normales'], ['Malas', 'Malas'], NO_SE];

const PASOS = [
  { n: 1, titulo: 'Tu vivienda y tú', intro: 'Para saber de qué vivienda hablas y desde dónde la conoces.', preguntas: [
    { id: 'F01', t: '¿Qué alquilabas o alquilas?', tipo: 'ops',
      ops: [['Piso completo', 'piso'], ['Habitación', 'habitacion'], ['Casa unifamiliar', 'unifamiliar']] },
    { id: 'F05', t: '¿En qué piso y puerta?', tipo: 'piso', noPara: ['unifamiliar'],
      ayuda: 'La ficha se publica con piso y puerta: así se distingue cada vivienda del edificio.' },
    { id: 'F06', t: '¿Cuál es tu relación con esta vivienda?', tipo: 'ops',
      ops: [['Vivo aquí de alquiler', 'actual'], ['Viví aquí de alquiler', 'antiguo'], ['Fui propietario o propietaria', 'propietario']],
      ayuda: 'Si fuiste propietario, solo te preguntaremos por la vivienda y el edificio, no por el alquiler.' },
    { id: 'F03', t: '¿Desde cuándo y hasta cuándo?', tipo: 'fechas', ayuda: 'Las fichas de hace más de 5 años dejan de contar en la nota.' },
    { id: 'F02', t: '¿El propietario vive en la vivienda o en la misma parcela?', tipo: 'ops', ops: [['No', 'No'], ['Sí', 'Sí']],
      ayuda: 'Si vive allí, no publicamos ficha de esta vivienda, para proteger su intimidad.' },
    { id: 'F04', t: '¿Quién es el propietario?', tipo: 'ops', roles: INQ,
      ops: [['Un particular', 'Un particular'], ['Una empresa o agencia', 'Una empresa o agencia'], ['Un fondo o SOCIMI', 'Un fondo o SOCIMI'], ['No lo sé', 'No lo sé']],
      ayuda: 'Es solo contexto: no puntúa y nunca se publica con un nombre.' },
  ] },
  { n: 2, titulo: 'La vivienda por dentro', intro: 'Cómo es la casa en sí. Piensa en el tiempo que viviste en ella.', preguntas: [
    { id: 'V16', t: '¿Hacia dónde dan las ventanas del salón y los dormitorios?', tipo: 'ops',
      ops: [['Al sur', 'Sur'], ['Al este o al oeste', 'Este u oeste'], ['Al norte', 'Norte'], ['Solo a un patio interior', 'Solo a un patio interior'], NO_SE],
      ayuda: 'Si dan a varios lados, elige hacia donde da la mayoría. El sur es el que más sol recibe en invierno.' },
    { id: 'V02', t: '¿Todas las habitaciones tienen ventana al exterior?', tipo: 'ops', ops: [['Sí', 'Sí'], ['No', 'No']] },
    { id: 'V17', t: '¿Cómo ves las calidades de la vivienda?', tipo: 'ops', ops: CALIDADES,
      ayuda: 'Suelos, puertas y ventanas, cocina y baño. Es tu impresión: no hace falta saber de construcción.' },
    { id: 'V19', t: '¿Qué ventanas tiene?', tipo: 'ops',
      ops: [['Doble cristal en toda la vivienda', 'Doble en toda la vivienda'], ['Doble cristal solo en parte', 'Doble en parte'], ['Cristal sencillo', 'Sencillo'], NO_SE],
      ayuda: 'El doble cristal (también llamado «climalit») aísla mucho mejor del frío, el calor y el ruido.' },
    { id: 'V06', t: '¿Hay humedades o moho?', tipo: 'ops', ops: [['No', 'No'], ['Leves', 'Leves'], ['Graves', 'Graves']] },
    { id: 'V03', t: '¿Qué calefacción tiene?', tipo: 'ops', dato: 'calefaccion', ayuda: 'Es contexto para el confort y las facturas: no puntúa.',
      ops: [['Central del edificio', 'Central del edificio'], ['Individual de gas', 'Individual de gas'], ['Eléctrica', 'Eléctrica'], ['Bomba de calor', 'Bomba de calor'], ['No tiene', 'No tiene']] },
    { id: 'V07', t: '¿Está amueblada?', tipo: 'ops', dato: 'amueblada', ayuda: 'Contexto del precio: no puntúa.',
      ops: [['Del todo', 'Del todo'], ['En parte', 'En parte'], ['No', 'No']] },
    { id: 'V08', t: '¿Hay ascensor?', tipo: 'ops', noPara: ['unifamiliar'], ops: [['Sí', 'Sí'], ['No', 'No']],
      ayuda: 'Lo cruzamos con la planta: sin ascensor pesa más en un cuarto que en un primero.' },
    { id: 'V04', t: '¿El agua caliente y la presión son suficientes?', tipo: 'ops', opcional: true,
      ops: [['Las dos', 'Ambas'], ['Solo una', 'Una'], ['Ninguna', 'Ninguna']] },
  ] },
  { n: 3, titulo: 'El edificio y la calle', intro: 'Lo que compartes con los vecinos. Lo del edificio vale para todas sus viviendas.', preguntas: [
    { id: 'V09', t: '¿Te sientes seguro o segura en la calle de día?', tipo: 'escala', min: '0 · nada', max: '10 · del todo' },
    { id: 'V10', t: '¿Y de noche?', tipo: 'escala', min: '0 · nada', max: '10 · del todo' },
    { id: 'V11', t: '¿Ha habido derramas en los últimos 5 años, o hay alguna aprobada?', tipo: 'ops', opcional: true,
      ops: [['Ninguna', 'Ninguna'], ['Pequeña (menos de 1.000 €)', 'Pequeña'], ['Grande', 'Grande'], ['No lo sé', 'No sé']],
      ayuda: 'Se publica a nivel de edificio y sin importes.' },
    { id: 'V12', t: '¿Qué resultado tuvo la última inspección técnica del edificio?', tipo: 'ops', opcional: true, noPara: ['unifamiliar'],
      ops: [['Favorable', 'Favorable'], ['Desfavorable, con las obras hechas', 'Desfavorable con obras hechas'], ['Desfavorable, obras pendientes', 'Desfavorable pendiente'], ['No lo sé', 'No sé']] },
    { id: 'V18', t: '¿Cómo ves el portal, la escalera y la fachada del edificio?', tipo: 'ops', noPara: ['unifamiliar'], ops: CALIDADES,
      ayuda: 'Tu impresión de cómo están y de cómo se cuidan.' },
    { id: 'V15', t: '¿Hay plagas en el edificio (cucarachas, chinches, roedores)?', tipo: 'ops', opcional: true,
      ops: [['No', 'No'], ['Alguna vez', 'Puntuales'], ['A menudo', 'Recurrentes']] },
  ] },
  { n: 4, titulo: 'El alquiler', intro: 'Precio y condiciones. Este paso es solo para quienes viven o vivieron aquí de alquiler.', roles: INQ, preguntas: [
    { id: 'E01', t: '¿Cuánto pagabas de alquiler al mes?', tipo: 'numero', dato: 'renta', unidad: 'euros al mes', min: 1, max: 20000,
      ayuda: 'Se publica en tramos de 100 € (por ejemplo, entre 900 y 1.000 €), nunca la cifra exacta.' },
    { id: 'gastos', t: '¿Qué gastos entraban en ese precio?', tipo: 'multi', dato: 'gastos', opcional: true,
      ops: [['Comunidad', 'Comunidad'], ['Agua', 'Agua'], ['Luz', 'Luz'], ['Gas', 'Gas'], ['Internet', 'Internet'], ['Ninguno', 'Ninguno']] },
    { id: 'E16', t: '¿Qué contrato tenías?', tipo: 'ops', noPara: ['habitacion'],
      ops: [['De vivienda habitual', 'De vivienda habitual'], ['De temporada, aunque era mi vivienda habitual', 'De temporada, aunque era mi vivienda habitual'],
        ['De temporada, porque solo la necesitaba unos meses', 'De temporada, porque solo la necesitaba unos meses'], ['Sin contrato escrito', 'Sin contrato escrito'], ['No lo sé', 'No lo sé']],
      ayuda: 'Se publica como «declarado por el inquilino».' },
    { id: 'E03', t: '¿Cuántos meses pagaste de fianza y garantías, en total?', tipo: 'numero', unidad: 'meses', min: 0, max: 24,
      ayuda: 'Suma la fianza y cualquier garantía o depósito extra.' },
    { id: 'E04', t: '¿Pagaste honorarios a una agencia?', tipo: 'ops', ops: [['No', 'No'], ['Sí', 'Sí']], ayuda: 'Se publica como «declarado por el inquilino».' },
    { id: 'E02', t: 'Si renovaste, ¿cuánto te subieron?', tipo: 'ops',
      ops: [['Igual o menos que el índice', 'Igual o menor que el índice'], ['Hasta 3 puntos más', 'Hasta 3 puntos más'], ['Más de 3 puntos por encima', 'Más de 3 puntos por encima'], ['No hubo renovación', 'Sin renovación']],
      ayuda: 'El índice es el que se usa por ley para actualizar los alquileres.' },
    { id: 'E05', t: '¿Cuánto pagabas de luz y gas al mes en invierno?', tipo: 'numero', unidad: '€ al mes', noPara: ['habitacion'], min: 0, max: 2000,
      noSe: 'No lo sé o aún no he pasado un invierno aquí' },
    { id: 'E06', t: '¿Y en verano?', tipo: 'numero', unidad: '€ al mes', noPara: ['habitacion'], min: 0, max: 2000,
      noSe: 'No lo sé o aún no he pasado un verano aquí' },
  ] },
  { n: 5, titulo: 'La gestión y la convivencia', intro: 'Cómo respondía la propiedad o la gestora y cómo se vivía en la casa.', roles: INQ, preguntas: [
    { id: 'E07', t: 'Cuando algo se estropeaba, ¿cuánto tardaban en arreglarlo?', tipo: 'ops',
      ops: [['Menos de 1 semana', 'Menos de 1 semana'], ['De 1 a 4 semanas', 'De 1 a 4 semanas'], ['Más de 1 mes', 'Más de 1 mes'], ['Nunca lo arreglaron', 'Nunca'], ['No hubo averías', 'No hubo averías']] },
    { id: 'E08', t: '¿El contrato y las condiciones estaban claros?', tipo: 'escala', min: '0 · nada', max: '10 · del todo' },
    { id: 'E17', t: '¿Pudiste empadronarte en la vivienda?', tipo: 'ops',
      ops: [['Sí, sin problema', 'Sí, sin problema'], ['Sí, con pegas', 'Sí, con pegas'], ['No, la propiedad lo impidió', 'No, la propiedad lo impidió'], ['No lo intenté', 'No lo intenté'], ['No lo sé', 'No lo sé']] },
    { id: 'E09', t: 'Al irte, ¿te devolvieron la fianza?', tipo: 'ops', roles: ['antiguo'],
      ops: [['Entera', 'Completa'], ['Una parte, con motivo', 'Parcial justificada'], ['Una parte, sin motivo', 'Parcial sin justificar'], ['No', 'No'], ['Todavía no', 'En curso']] },
    { id: 'E10', t: '¿Cuánto ruido había de vecinos y del edificio?', tipo: 'escala', noPara: ['unifamiliar'], min: '0 · muchísimo', max: '10 · ninguno' },
    { id: 'E11', t: '¿Qué tal se estaba en invierno?', tipo: 'escala', min: '0 · mucho frío', max: '10 · muy bien', noSe: 'Aún no he pasado un invierno aquí' },
    { id: 'E12', t: '¿Y en verano?', tipo: 'escala', min: '0 · mucho calor', max: '10 · muy bien', noSe: 'Aún no he pasado un verano aquí' },
  ] },
  { n: 6, titulo: 'En resumen', intro: 'Tu valoración general y, si quieres, unas palabras para quien venga detrás.', preguntas: [
    { id: 'E13', t: 'En conjunto, ¿qué nota le pones a tu experiencia aquí?', tipo: 'escala', roles: INQ, min: '0 · muy mala', max: '10 · excelente' },
    { id: 'E14', t: '¿Recomendarías esta vivienda a un amigo?', tipo: 'ops', roles: INQ, ops: [['Sí', 'Sí'], ['No lo sé', 'No sé'], ['No', 'No']] },
    { id: 'comentario', t: '¿Algo más que deba saber quien venga detrás?', tipo: 'texto', opcional: true, max: 500,
      ayuda: 'Cuenta hechos de la vivienda y de cómo se gestionaba. No pongas nombres, datos de contacto, insultos ni acusaciones. Una persona del equipo lo lee antes de publicarlo y puede pedirte que cambies algo.' },
  ] },
];

const PLANTAS = ['Sótano', 'Bajo', 'Entreplanta', ...Array.from({ length: 15 }, (_, i) => `${i + 1}º`), 'Ático'];

const TODAS = PASOS.flatMap((p) => p.preguntas);
const PREGUNTA = Object.fromEntries(TODAS.map((q) => [q.id, q]));

// ── Cuestionario corto (YCI v2.4): 10 preguntas para inquilinos, 4 para antiguos propietarios ──
// Las mismas preguntas que el largo (mismas opciones y puntos). La seguridad va en una sola pregunta,
// que vale como la de día (V09) y la de noche (V10) juntas. Lo que admite la base de datos sale de la
// columna «Cuestionario corto» del Excel.
const SEG = { id: 'SEG', t: '¿Te sientes seguro o segura en la calle, de día y de noche?', tipo: 'escala', min: '0 · nada', max: '10 · del todo',
  ayuda: 'En el cuestionario completo se pregunta por separado de día y de noche.' };
const SOLO_PROPIETARIO = ['propietario'];
const PASOS_CORTO = [
  { ...PASOS[0], preguntas: PASOS[0].preguntas.filter((q) => q.id !== 'F04') },
  { n: 2, titulo: 'Lo esencial', intro: 'Unas pocas preguntas rápidas. Si luego quieres contar más, podrás completar la ficha.', preguntas: [
    { ...PREGUNTA.E01, roles: INQ },
    { ...PREGUNTA.E03, roles: INQ },
    { ...PREGUNTA.E04, roles: INQ },
    { ...PREGUNTA.E07, roles: INQ },
    PREGUNTA.V06,
    { ...PREGUNTA.V17, roles: SOLO_PROPIETARIO },
    { ...PREGUNTA.E10, roles: INQ },
    SEG,
    { ...PREGUNTA.E13, roles: INQ },
    { ...PREGUNTA.E14, roles: INQ },
    PREGUNTA.comentario,
  ] },
];
const TODAS_CORTO = PASOS_CORTO.flatMap((p) => p.preguntas);
PREGUNTA.SEG = SEG;
const esCorto = (r) => r._cuestionario === 'corto';
const pasosDe = (r) => (esCorto(r) ? PASOS_CORTO : PASOS);

// ¿Se hace esta pregunta (o este paso) a esta persona?
function aplica(q, r) {
  if (q.noPara && q.noPara.includes(r.F01)) return false;
  if (q.roles && r.F06 && !q.roles.includes(r.F06)) return false;
  return true;
}

// Texto que se ve para un valor guardado
function etiquetaDe(id, valor) {
  const q = PREGUNTA[id];
  if (valor === null || valor === undefined || valor === '') return '—';
  if (valor === 'no_sabe') return q?.noSe || 'No lo sabe';
  if (q?.ops) {
    if (Array.isArray(valor)) return valor.map((v) => (q.ops.find((o) => o[1] === v) || [v])[0]).join(', ');
    return (q.ops.find((o) => o[1] === valor) || [String(valor)])[0];
  }
  if (q?.tipo === 'escala') return `${valor} de 10`;
  if (q?.tipo === 'numero') return `${valor} ${q.unidad}`;
  return String(valor);
}

// Lo que se envía a la base de datos (función enviar_ficha)
function aFicha(r, edificioId) {
  const respuestas = {};
  const datos = {};
  const noSabe = [];
  const corto = esCorto(r);
  for (const q of corto ? TODAS_CORTO : TODAS) {
    if (['F01', 'F05', 'F06', 'F03', 'F02', 'F04', 'comentario'].includes(q.id)) continue;
    if (!aplica(q, r)) continue;
    const v = r[q.id];
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) continue;
    if (q.id === 'SEG') { respuestas.V09 = Number(v); respuestas.V10 = Number(v); continue; }
    if (v === 'no_sabe') { noSabe.push(q.id); continue; }
    if (q.dato) datos[q.dato] = q.tipo === 'numero' ? Number(v) : v;
    else respuestas[q.id] = q.tipo === 'escala' || q.tipo === 'numero' ? Number(v) : v;
  }
  if (noSabe.length) datos.no_sabe = noSabe;
  if (r._ofrece && r._ofrece.length) datos.ofrece = r._ofrece.filter((x) => x === 'contrato' || x === 'fotos');
  return {
    edificio_id: edificioId, tipo: r.F01, rol: r.F06 === 'propietario' ? 'antiguo_propietario' : 'inquilino',
    planta: r.F01 === 'unifamiliar' ? null : r.planta, puerta: r.F01 === 'unifamiliar' ? null : r.puerta,
    entrada: r.entrada, salida: r.F06 === 'actual' ? null : r.salida,
    propietario_vive_alli: r.F02 === 'Sí', tipo_propietario: !corto && aplica(PREGUNTA.F04, r) ? r.F04 : null,
    respuestas, datos, comentario: r.comentario || null, cuestionario: corto ? 'corto' : 'largo',
  };
}

// Y al revés: de una ficha guardada a las respuestas del cuestionario (para cambiarla)
function deFicha(f) {
  const r = { F01: f.tipo, planta: f.planta, puerta: f.puerta, F02: 'No', F04: f.tipo_propietario,
    F06: f.rol === 'antiguo_propietario' ? 'propietario' : f.fecha_salida ? 'antiguo' : 'actual',
    entrada: f.fecha_entrada ? f.fecha_entrada.slice(0, 7) : '', salida: f.fecha_salida ? f.fecha_salida.slice(0, 7) : '',
    comentario: f.comentario || '' };
  for (const [k, v] of Object.entries(f.respuestas || {})) r[k] = typeof v === 'number' ? String(v) : v;
  for (const id of (f.datos && f.datos.no_sabe) || []) r[id] = 'no_sabe';
  for (const q of TODAS) if (q.dato && f.datos && f.datos[q.dato] !== undefined) r[q.id] = Array.isArray(f.datos[q.dato]) ? f.datos[q.dato] : String(f.datos[q.dato]);
  r._ofrece = (f.datos && f.datos.ofrece) || [];
  r._cuestionario = f.cuestionario || 'largo';
  if (f.respuestas && f.respuestas.V09 !== undefined) r.SEG = String(f.respuestas.V09);
  return r;
}
