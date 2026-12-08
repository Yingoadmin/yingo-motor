// Yingo · entorno de pruebas · conexión y ayudas comunes a todas las páginas.
//
// La dirección y la clave publicable del proyecto de PRUEBAS son públicas a propósito:
// con ellas solo se puede leer el mapa y llamar a las funciones que comprueban quién eres.
// Nunca pongas aquí la clave secret.
const YINGO_URL = 'https://ejkilbqilkfqstxvwhza.supabase.co';
const YINGO_CLAVE = 'sb_publishable_lukbWL5GSdtuMeTRO1NQlA_wTmqlDy3';

const sinConfigurar = YINGO_URL.includes('/*') || YINGO_CLAVE.includes('/*');
const sb = sinConfigurar ? null : supabase.createClient(YINGO_URL, YINGO_CLAVE, {
  auth: { persistSession: true, autoRefreshToken: true, storageKey: 'yingo-pruebas-sesion' },
});

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = (x, d = 1) => (x === null || x === undefined ? '—' : Number(x).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d }));
const fecha = (f) => (f ? new Date(f).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const fechaHora = (f) => (f ? new Date(f).toLocaleString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—');
const ESTADOS = { pendiente: 'Pendiente', cambio_pedido: 'Cambio pedido', publicada: 'Publicada', rechazada: 'Rechazada', retirada: 'Retirada' };
const ROLES_EQUIPO = { dueno: 'Dueño', administracion: 'Administración', moderacion: 'Moderación' };
const NIVELES = { 0: 'Solo correo', 1: 'Teléfono verificado', '2A': 'Inquilino verificado (contrato)', '2C': 'Propietario verificado (escritura)' };

// Llama a una función de la base de datos y devuelve su resultado, o lanza un error legible
async function llamar(fn, args = {}) {
  if (!sb) throw new Error('Esta página aún no está conectada al proyecto de pruebas.');
  const { data, error } = await sb.rpc(fn, args);
  if (error) {
    const m = error.message || 'Error desconocido';
    if (/permission denied|JWT|not authorized/i.test(m)) throw new Error('No tienes permiso para esto. ¿Has entrado con tu cuenta?');
    if (/Failed to fetch|NetworkError|fetch/i.test(m)) throw new Error('No hay conexión con la base de datos de pruebas. Si lleva una semana sin usarse, Supabase la habrá pausado: entra en el panel de Supabase y pulsa Restore.');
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
  try { localStorage.removeItem('yingo-pruebas-borrador'); } catch (e) {}
  await sb.auth.signOut();
  location.href = 'index.html';
}

// Banda amarilla y cabecera, iguales en todas las páginas
function pintarCabecera(titulo, yo) {
  if (!document.querySelector('.banda-pruebas')) {
    const banda = document.createElement('div');
    banda.className = 'banda-pruebas';
    banda.innerHTML = '<b>Entorno de pruebas de Yingo</b> · datos inventados · no es la web pública';
    document.body.prepend(banda);
  }
  const cab = document.getElementById('cabecera');
  if (!cab) return;
  const quien = yo ? `Cuenta ${esc(yo.alias)}${yo.equipo ? ` · ${esc(yo.equipo.codigo)} · ${esc(ROLES_EQUIPO[yo.equipo.rol])}` : ''}` : 'Sin entrar';
  cab.innerHTML = `<a class="marca" href="index.html">Yingo<small>${esc(titulo)}</small></a>
    <span class="yo">${quien}</span>${yo ? '<button type="button" id="boton-salir">Salir</button>' : ''}`;
  document.getElementById('boton-salir')?.addEventListener('click', salir);
}

function avisoSinConfigurar(donde) {
  donde.innerHTML = `<div class="tarjeta ambar"><h2>Falta conectar con el proyecto de pruebas</h2>
    <p class="ayuda">Este archivo todavía no tiene la dirección del proyecto <b>yingo-pruebas</b> ni su clave publicable.</p></div>`;
}

function formularioEntrar(donde, alEntrar, texto = 'Entra con una de las cuentas que creaste en Supabase (Authentication → Users).') {
  donde.innerHTML = `<form class="tarjeta" id="form-entrar" autocomplete="on">
      <h2>Entrar</h2>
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
