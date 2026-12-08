// Yingo · conexión y piezas comunes a todas las páginas (cabecera, pie, entrar, ayudas).
//
// La dirección y la clave publicable son públicas a propósito: con ellas solo se puede leer el
// mapa y llamar a las funciones que comprueban quién eres. Nunca pongas aquí la clave secret.
const YINGO_URL = 'https://ejkilbqilkfqstxvwhza.supabase.co';
const YINGO_CLAVE = 'sb_publishable_lukbWL5GSdtuMeTRO1NQlA_wTmqlDy3';

const sinConfigurar = YINGO_URL.includes('/*') || YINGO_CLAVE.includes('/*');
const sb = sinConfigurar || typeof supabase === 'undefined' ? null : supabase.createClient(YINGO_URL, YINGO_CLAVE, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'yingo-pruebas-sesion' },
});

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (x, d = 1) => (x === null || x === undefined ? '—' : Number(x).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d }));
const fecha = (f) => (f ? new Date(f).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const fechaLarga = (f) => (f ? new Date(f).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '—');
const fechaHora = (f) => (f ? new Date(f).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const ESTADOS = { pendiente: 'Pendiente', cambio_pedido: 'Cambio pedido', publicada: 'Publicada', rechazada: 'No publicada', retirada: 'Retirada' };
const ROLES_EQUIPO = { dueno: 'Dueño', administracion: 'Administración', moderacion: 'Moderación' };
const NIVELES = { 0: 'Sin verificar', 1: 'Teléfono verificado', '2A': 'Inquilino verificado (contrato)', '2C': 'Propietario verificado (escritura)' };

// Solicitudes de la propiedad y de derechos
const TIPOS_SOLICITUD = { datos: 'Datos de la vivienda', respuesta: 'Respuesta a una opinión', correccion: 'Corrección de un dato',
  oposicion: 'Oposición a la publicación', derechos: 'Ejercicio de un derecho' };
const ESTADOS_SOLICITUD = { pendiente: 'En revisión', info_pedida: 'Te pedimos más información', publicada: 'Publicada',
  aceptada: 'Aceptada', rechazada: 'No aceptada', retirada: 'Retirada' };
const ACREDITACION = { sin: 'Sin acreditar', pendiente: 'Acreditación pendiente', acreditada: 'Acreditada', no_acreditada: 'No acreditada' };
const QUIEN = { propietario: 'Propiedad', gestora: 'Gestora o agencia' };
const DERECHOS = { acceso: 'Saber qué datos tenemos de ti (acceso)', rectificacion: 'Corregir un dato tuyo (rectificación)',
  supresion: 'Borrar tus datos (supresión)', oposicion: 'Oponerte a un uso de tus datos (oposición)',
  limitacion: 'Que dejemos de usar tus datos mientras se revisa algo (limitación)', portabilidad: 'Llevarte tus datos (portabilidad)', otra: 'Otra petición o consulta' };
// Datos que puede declarar la propiedad: [clave, etiqueta, opciones o tipo, ámbito]
const CAMPOS_PROPIEDAD = [
  ['superficie', 'Superficie útil', 'm²', 'vivienda'],
  ['reforma', 'Año de la última reforma integral', 'año', 'vivienda'],
  ['certificado', 'Certificado energético', ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'En trámite', 'No tiene'], 'vivienda'],
  ['calefaccion', 'Calefacción', ['Central del edificio', 'Individual de gas', 'Eléctrica', 'Bomba de calor', 'No tiene'], 'vivienda'],
  ['climatizacion', 'Aire acondicionado', ['En toda la vivienda', 'En parte', 'No tiene'], 'vivienda'],
  ['ventanas', 'Ventanas', ['Doble acristalamiento en toda la vivienda', 'Doble acristalamiento en parte', 'Cristal sencillo'], 'vivienda'],
  ['amueblada', 'Amueblada', ['Del todo', 'En parte', 'No'], 'vivienda'],
  ['ascensor', 'Ascensor', ['Sí', 'No'], 'edificio'],
  ['accesible', 'Acceso sin escalones', ['Sí, sin escalones hasta la puerta', 'No'], 'edificio'],
  ['ite', 'Última inspección técnica del edificio', ['Favorable', 'Desfavorable, con las obras hechas', 'Desfavorable, obras pendientes', 'Aún no se ha hecho'], 'edificio'],
  ['derramas', 'Derramas', ['Ninguna aprobada', 'Hay una derrama aprobada'], 'edificio'],
  ['mejoras', 'Mejoras recientes', 'texto', 'vivienda'],
];
const PAGINAS_INFO = [
  ['manifiesto.html', 'Manifiesto', 'Por qué existe Yingo y qué no hará nunca'],
  ['como-puntuamos.html', 'Cómo puntuamos', 'El índice Yingo, paso a paso'],
  ['normas.html', 'Normas y moderación', 'Qué se publica, quién lo revisa y cómo'],
  ['transparencia.html', 'Transparencia', 'Registro público, números y cuentas'],
  ['privacidad.html', 'Protección de datos', 'Qué datos tratamos y para qué'],
  ['tus-derechos.html', 'Tus derechos', 'Retirar, borrar, descargar y desistir'],
];

// Direcciones en orden natural: calle y, dentro de la calle, 2 antes que 10
function ordenarDirecciones(lista) {
  return [...lista].sort((a, b) => String(a.calle).localeCompare(String(b.calle), 'es')
    || String(a.numero).localeCompare(String(b.numero), 'es', { numeric: true }));
}

// Llama a una función de la base de datos y devuelve su resultado, o lanza un error legible
async function llamar(fn, args = {}) {
  if (!sb) throw new Error('Esta página no está disponible ahora mismo.');
  const { data, error } = await sb.rpc(fn, args);
  if (error) {
    const m = error.message || 'Error desconocido';
    if (/permission denied|JWT|not authorized/i.test(m)) throw new Error('No tienes permiso para esto. ¿Has entrado con tu cuenta?');
    if (/Failed to fetch|NetworkError|fetch/i.test(m)) throw new Error('No hay conexión con Yingo ahora mismo. Inténtalo de nuevo en unos minutos.');
    throw new Error(m);
  }
  return data;
}

async function sesion() {
  if (!sb) return null;
  const { data } = await sb.auth.getSession();
  return data.session;
}

async function entrar(correo, clave) {
  const { error } = await sb.auth.signInWithPassword({ email: correo.trim(), password: clave });
  if (error) throw new Error(/invalid/i.test(error.message) ? 'El correo o la contraseña no son correctos.' : error.message);
}

async function salir() {
  try { localStorage.removeItem('yingo-pruebas-borrador'); localStorage.removeItem('yingo-pruebas-borrador-propiedad'); } catch (e) {}
  if (sb) await sb.auth.signOut();
  location.href = 'index.html';
}

// Quién soy (o null), sin fallar si no hay conexión
async function quienSoy() {
  try { return (await sesion()) ? await llamar('yo') : null; } catch (e) { return null; }
}

// Cabecera: el logo lleva siempre al inicio
function pintarCabecera(titulo, yo, actual = '') {
  if (!document.querySelector('.saltar')) {
    const s = document.createElement('a');
    s.className = 'saltar'; s.href = '#contenido'; s.textContent = 'Saltar al contenido';
    document.body.prepend(s);
  }
  if (!document.querySelector('.banda-pruebas')) {
    const banda = document.createElement('div');
    banda.className = 'banda-pruebas';
    banda.textContent = 'Versión de pruebas de Yingo';
    document.querySelector('.saltar').after(banda);
  }
  const cab = document.getElementById('cabecera');
  if (!cab) return;
  const enlace = (href, texto) => `<a href="${href}"${actual === href ? ' aria-current="page"' : ''}>${texto}</a>`;
  const quien = yo ? `<span>Cuenta <b>${esc(yo.alias)}</b>${yo.equipo ? ` · ${esc(yo.equipo.codigo)}` : ''}</span><button type="button" id="boton-salir">Salir</button>`
    : `<a class="boton-cab" href="index.html#entrar">Entrar</a>`;
  cab.innerHTML = `<a class="marca" href="index.html" aria-label="Yingo, ir al inicio"><b>Yingo</b>${titulo ? `<small>${esc(titulo)}</small>` : ''}</a>
    <nav aria-label="Principal">${enlace('mapa.html', 'Mapa')}${enlace('aportar.html', 'Aportar')}${enlace('transparencia.html', 'Transparencia')}${yo?.equipo ? enlace('moderacion.html', 'Moderación') : ''}</nav>
    <span class="yo">${quien}</span>`;
  document.getElementById('boton-salir')?.addEventListener('click', salir);
}

// Pie con las páginas de información
function pintarPie() {
  if (document.querySelector('footer.pie')) return;
  const pie = document.createElement('footer');
  pie.className = 'pie';
  pie.innerHTML = `<div class="pie-in">
    <div><div class="marca-pie">Yingo</div>
      <p>La nota de cada vivienda, con datos públicos y con lo que cuentan quienes viven en ella. Gratis y para siempre.</p>
      <p>La nota Yingo es orientativa: no sustituye a una inspección técnica, una tasación ni asesoramiento legal.</p></div>
    <nav aria-label="Conoce Yingo"><h2>Conoce Yingo</h2><ul>${PAGINAS_INFO.slice(0, 3).map(([h, t]) => `<li><a href="${h}">${t}</a></li>`).join('')}</ul></nav>
    <nav aria-label="Transparencia y derechos"><h2>Transparencia y derechos</h2><ul>${PAGINAS_INFO.slice(3).map(([h, t]) => `<li><a href="${h}">${t}</a></li>`).join('')}
      <li><a href="propiedad.html">Soy la propiedad o la gestora</a></li></ul></nav></div>`;
  document.body.append(pie);
}

function avisoSinConfigurar(donde) {
  donde.innerHTML = `<div class="tarjeta ambar"><h2>Esta página no está disponible ahora mismo</h2>
    <p class="ayuda">Inténtalo de nuevo más tarde.</p></div>`;
}

function formularioEntrar(donde, alEntrar, texto = 'Entra con tu correo y tu contraseña.') {
  donde.innerHTML = `<form class="tarjeta" id="form-entrar" autocomplete="on">
      <h2 id="entrar">Entrar</h2>
      <p class="ayuda">${texto}</p>
      <label class="campo">Correo<input type="email" name="correo" autocomplete="username" required></label>
      <label class="campo">Contraseña<input type="password" name="clave" autocomplete="current-password" required></label>
      <div class="error" id="error-entrar" role="alert"></div>
      <button class="boton" type="submit">Entrar</button>
    </form>`;
  const f = donde.querySelector('#form-entrar');
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const err = f.querySelector('#error-entrar');
    err.textContent = '';
    const b = f.querySelector('button');
    b.disabled = true;
    try {
      await entrar(f.correo.value, f.clave.value);
      await alEntrar();
    } catch (e) {
      err.textContent = e.message;
    } finally {
      b.disabled = false;
    }
  });
}

// Texto de un dato declarado por la propiedad
function textoDatoPropiedad(clave, valor) {
  if (clave === 'superficie') return `${valor} m²`;
  return String(valor);
}

// Páginas de información: cabecera con la cuenta (si la hay) y pie
async function montarPaginaInfo(titulo, actual) {
  pintarCabecera(titulo, null, actual);
  pintarPie();
  const yo = await quienSoy();
  if (yo) pintarCabecera(titulo, yo, actual);
  return yo;
}
