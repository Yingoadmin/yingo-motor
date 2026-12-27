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

// Buscador de direcciones de toda la ciudad: busca el servidor, no la página.
//   alCambiar({ texto, hits, buscando, error }) se llama mientras se escribe
const ZONA = 'Madrid capital';
const tipoEdificio = (e) => (e.tipo === 'unifamiliar' ? 'Casa unifamiliar' : 'Edificio');
function conectarBuscador(input, alCambiar, limite = 8) {
  let turno = 0; let espera = null;
  const busca = async () => {
    const texto = input.value.trim();
    const mio = ++turno;
    if (texto.length < 2) { alCambiar({ texto: '', hits: [] }); return; }
    alCambiar({ texto, hits: [], buscando: true });
    try {
      const hits = await llamar('buscar_direcciones', { p_texto: texto, p_limite: limite });
      if (mio === turno) alCambiar({ texto, hits });
    } catch (e) {
      if (mio === turno) alCambiar({ texto, hits: [], error: 'No puedo buscar ahora mismo. Inténtalo de nuevo en unos minutos.' });
    }
  };
  input.addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(busca, 180); });
}
// Texto cuando no hay resultados que enseñar
const textoBuscador = (r) => (r.error ? r.error : r.buscando ? 'Buscando…' : r.texto ? `No encuentro esa dirección en ${ZONA}. Prueba con la calle y el número.` : '');
// Un edificio por su número interno (al venir desde el mapa)
async function edificioPorId(id) {
  if (!/^\d+$/.test(String(id || ''))) return null;
  const { data, error } = await sb.from('mapa_a1').select('edificio_id,calle,numero,tipo').eq('edificio_id', id);
  if (error) throw new Error('No hay conexión con Yingo ahora mismo. Inténtalo de nuevo en unos minutos.');
  return data[0] || null;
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
      <p class="ayuda" style="margin:0">¿No tienes contraseña? <button type="button" class="enlace" id="entrar-sin-clave">Entra con un enlace a tu correo</button></p>
    </form>`;
  donde.querySelector('#entrar-sin-clave').onclick = () => formularioCorreo(donde, alEntrar, {
    texto: 'Te mandamos un enlace para entrar, sin contraseña. Sirve si enviaste una ficha rápida solo con tu correo.',
    volver: () => formularioEntrar(donde, alEntrar, texto) });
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

// Entrar (o crear la cuenta) solo con el correo: Yingo manda un correo con un enlace y un código.
// Sirve el enlace (en este mismo navegador) o el código (en cualquier dispositivo).
//   crear: si no hay cuenta con ese correo, se crea (cuestionario rápido); si no, avisa
//   volver: si se da, muestra «Entrar con contraseña» para volver al otro formulario
function formularioCorreo(donde, alEntrar, { crear = false, texto = '', boton = 'Enviarme el enlace', volver = null } = {}) {
  let correo = '';
  let hecho = false;
  const listo = async () => { if (hecho) return; hecho = true; try { sub?.data?.subscription?.unsubscribe(); } catch (e) {} await alEntrar(); };
  // Si se abre el enlace en otra pestaña de este navegador, esta también se entera
  const sub = sb.auth.onAuthStateChange((evento, s) => { if (evento === 'SIGNED_IN' && s && correo) setTimeout(listo, 0); });
  const redirige = location.origin + location.pathname + (location.search.includes('continuar=1') ? location.search : (location.search ? location.search + '&' : '?') + 'continuar=1');
  const pedir = () => {
    donde.innerHTML = `<form class="tarjeta" id="form-correo" autocomplete="on">
        <h2 id="entrar">${crear ? 'Tu correo' : 'Entrar con un enlace'}</h2>
        ${texto ? `<p class="ayuda" style="margin:0">${texto}</p>` : ''}
        <label class="campo">Correo<input type="email" name="correo" autocomplete="email" required value="${esc(correo)}"></label>
        <div class="error" role="alert"></div>
        <button class="boton" type="submit">${esc(boton)}</button>
        ${volver ? '<p class="ayuda" style="margin:0">¿Tienes contraseña? <button type="button" class="enlace" data-volver>Entra con tu contraseña</button></p>' : ''}
      </form>`;
    const f = donde.querySelector('#form-correo');
    f.querySelector('[data-volver]')?.addEventListener('click', () => { try { sub?.data?.subscription?.unsubscribe(); } catch (e) {} volver(); });
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const err = f.querySelector('.error');
      err.textContent = '';
      const b = f.querySelector('button[type=submit]');
      b.disabled = true;
      correo = f.correo.value.trim();
      try {
        const { error } = await sb.auth.signInWithOtp({ email: correo, options: { shouldCreateUser: crear, emailRedirectTo: redirige } });
        if (error) {
          const m = error.message || '';
          if (/signups? not allowed|not found|user not found/i.test(m)) throw new Error(crear ? 'Ahora mismo no se pueden crear cuentas nuevas. Inténtalo más tarde.' : 'No hay ninguna cuenta con ese correo.');
          if (/rate|seconds|too many/i.test(m)) throw new Error('Has pedido varios correos seguidos. Espera un minuto y vuelve a intentarlo.');
          throw new Error(m);
        }
        codigo();
      } catch (e) { err.textContent = e.message; b.disabled = false; }
    });
  };
  const codigo = () => {
    donde.innerHTML = `<form class="tarjeta" id="form-codigo" autocomplete="on">
        <h2 id="entrar">Mira tu correo</h2>
        <p class="ayuda" style="margin:0">Te hemos enviado un correo a <b>${esc(correo)}</b>. Pulsa el enlace que trae o escribe aquí el código. Si no lo ves en unos minutos, mira en el correo no deseado.</p>
        <label class="campo">Código<input type="text" name="codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="10" required></label>
        <div class="error" role="alert"></div>
        <button class="boton" type="submit">Confirmar</button>
        <p class="ayuda" style="margin:0"><button type="button" class="enlace" data-otro>Cambiar el correo o pedir otro</button></p>
      </form>`;
    const f = donde.querySelector('#form-codigo');
    f.querySelector('[data-otro]').onclick = pedir;
    f.codigo.focus();
    f.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const err = f.querySelector('.error');
      err.textContent = '';
      const b = f.querySelector('button[type=submit]');
      b.disabled = true;
      try {
        const { error } = await sb.auth.verifyOtp({ email: correo, token: f.codigo.value.replace(/\s/g, ''), type: 'email' });
        if (error) throw new Error('El código no es correcto o ha caducado. Pide otro.');
        await listo();
      } catch (e) { err.textContent = e.message; b.disabled = false; }
    });
  };
  pedir();
}

// Elegir contraseña (para el cuestionario completo, si la cuenta se creó solo con el correo)
function formularioClave(donde, alTerminar, texto = '') {
  donde.innerHTML = `<form class="tarjeta" id="form-clave" autocomplete="on">
      <h2>Elige una contraseña</h2>
      ${texto ? `<p class="ayuda" style="margin:0">${texto}</p>` : ''}
      <label class="campo">Contraseña <span class="ayuda">(8 caracteres o más)</span><input type="password" name="clave" autocomplete="new-password" minlength="8" required></label>
      <label class="campo">Repítela<input type="password" name="clave2" autocomplete="new-password" minlength="8" required></label>
      <div class="error" role="alert"></div>
      <button class="boton" type="submit">Guardar la contraseña</button>
    </form>`;
  const f = donde.querySelector('#form-clave');
  f.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const err = f.querySelector('.error');
    err.textContent = '';
    if (f.clave.value.length < 8) { err.textContent = 'La contraseña tiene que tener 8 caracteres o más.'; return; }
    if (f.clave.value !== f.clave2.value) { err.textContent = 'Las dos contraseñas no coinciden.'; return; }
    const b = f.querySelector('button');
    b.disabled = true;
    try {
      const { error } = await sb.auth.updateUser({ password: f.clave.value });
      if (error) throw new Error(/weak|short|characters/i.test(error.message) ? 'Esa contraseña es demasiado débil. Prueba con otra más larga.' : error.message);
      await alTerminar();
    } catch (e) { err.textContent = e.message; b.disabled = false; }
  });
}
