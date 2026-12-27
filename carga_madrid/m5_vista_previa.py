"""Paso 5 (Madrid capital): una sola página HTML con el mapa y las 111.118 fichas dentro, para abrirla con doble clic
sin subir nada. Sale de la misma mapa.html de la web: solo cambia de dónde lee los datos (YINGO_FUENTE)."""
import base64, gzip
R = "/home/claude/madrid"
gz = lambda t: base64.b64encode(gzip.compress(t.encode(), 9)).decode()
b64 = lambda ruta: gz(open(ruta, encoding="utf-8").read())
# Las fichas van en bloques de 500: al abrir una solo se descomprime el suyo. Para buscar, un índice aparte
filas = open(f"{R}/out/local.tsv", encoding="utf-8").read().split("\n")
BLOQUE = 500
bloques = "\n".join(gz("\n".join(filas[i:i + BLOQUE])) for i in range(0, len(filas), BLOQUE))
indice = "\n".join("\t".join(f.split("\t")[k] for k in (1, 2, 0, 3, 4, 8)) for f in filas).replace("plurifamiliar", "p").replace("unifamiliar", "u")
s = open(f"{R}/pages/mapa.html", encoding="utf-8").read()
def c(a, b, n=1):
    global s
    assert s.count(a) == n, (a[:80], s.count(a)); s = s.replace(a, b)
WEB = "https://yingoadmin.github.io/yingo-motor/pruebas/"
c("<title>Yingo · mapa de Madrid (pruebas)</title>", "<title>Yingo · Madrid entero (vista previa)</title>")
c("Madrid · versión de pruebas", "Madrid · vista previa")
c('href="index.html"', f'href="{WEB}"')
c('href="como-puntuamos.html"', f'href="{WEB}como-puntuamos.html" target="_blank" rel="noopener"')
c('href="normas.html"', f'href="{WEB}normas.html" target="_blank" rel="noopener"')
c("</style>\n</head>", ".cab-enlaces{display:none}\n</style>\n</head>")
c("`${total} · <b>${estado.conOpinion.size}</b> con opiniones (anillo oscuro)`", "`${total} · vista previa, sin opiniones`")
fuente = r'''<script>
// Vista previa: los datos van dentro de este archivo, comprimidos
const abre = async (b64) => {
  const b = Uint8Array.from(atob(b64), (x) => x.charCodeAt(0));
  return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
};
const datos = (id) => abre(document.getElementById(id).textContent);
const plano = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/['’´`]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
let bloques = null, indiceMadrid = null;
const fila = async (i) => { bloques ??= document.getElementById('datos-fichas').textContent.split('\n'); return (await abre(bloques[Math.floor(i / 500)])).split('\n')[i % 500]; };
const indice = () => (indiceMadrid ??= datos('datos-indice').then((t) => t.split('\n').map((l) => { const [calle, numero, t, distrito, barrio, nota] = l.split('\t');
  return { calle, numero, tipo: t === 'u' ? 'unifamiliar' : 'plurifamiliar', distrito, barrio, nota, b: ' ' + plano(calle + ' ' + numero) }; })));
const TOPE = { Z01: 0.25, Z02: 0.1, Z03: 0.25, Z04: 0.15, Z05: 0.1, Z06: 0.15, Z07: 0.1, Z08: 0.1, Z09: 0.15, Z12: 0.2, P02: 0.2 };
const n = (x) => (x === undefined || x === '' ? null : Number(x));
window.YINGO_FUENTE = {
  barrios: async () => JSON.parse(await datos('datos-barrios')),
  zonas: async () => JSON.parse(await datos('datos-zonas')),
  puntos: async () => JSON.parse(await datos('datos-mapa')),
  async ficha(id) {
    const [tipo, calle, numero, distrito, barrio, seccion, anio, viviendas, nota, etiqueta, compra, crit, zona] = (await fila(id - 1)).split('\t');
    const z = (zona || '').split('~');
    const d = { barrio, viviendas: n(viviendas), anio: n(anio), indice: 'yingo', penalizaciones: [], nota_compra: n(compra), zona: { seccion },
      criterios: crit.split('|').map((t) => { const [cid, v, p, r, det, est] = t.split('~');
        const s = v.split('/');
        return { id: cid, valor: s.length > 1 ? { supermercado: +s[0], farmacia: +s[1] } : +v, puntos: +p, resta: +r, max: TOPE[cid], detalle: det || undefined, estimado: est || undefined }; }) };
    d.criterios.push({ id: 'Z14', estado: 'por vivienda, en la fase 3' });
    if (z[0]) d.zona.renta_persona = { valor: +z[0], anio: 2024, estimado: z[1] || undefined };
    if (z[2]) d.zona.alquiler_referencia = { min: +z[2], max: +z[3], mediana: n(z[4]), m2_mediana: n(z[5]), viviendas: n(z[6]), anio: n(z[7]), estimado: z[8] || undefined };
    return { edificio_id: id, tipo, calle, numero, distrito, nota: n(nota), etiqueta, penalizaciones: 0, desglose: d, calculado: '2026-12-27T12:00:00+01:00' };
  },
  opinionesDe: async () => null,
  opiniones: async () => [[], []],
  async buscar(texto) {
    const t = plano(texto).split(' ').filter(Boolean);
    const cifra = t.findLast((w) => /^\d/.test(w));
    if (!t.some((w) => w.length > 1 && !/^\d/.test(w))) return [];
    const r = [];
    (await indice()).forEach((e, i) => {
      if (!t.every((w) => e.b.includes(w))) return;
      const num = plano(e.numero);
      r.push({ ...e, edificio_id: i + 1,
        k: (!cifra || num === cifra ? 0 : num.startsWith(cifra) ? 1e6 : 2e6) + (t.every((w) => e.b.includes(' ' + w)) ? 0 : 5e5) + e.calle.length * 1000 });
    });
    return r.sort((a, b) => a.k - b.k || a.calle.localeCompare(b.calle, 'es') || a.numero.localeCompare(b.numero, 'es', { numeric: true })).slice(0, 8);
  },
};
</script>
<script>
// ── Conexión con Supabase'''
piezas = {"barrios": b64(R + "/web/madrid_barrios.json"), "zonas": b64(R + "/web/madrid_zonas.json"), "mapa": b64(R + "/web/madrid_edificios.json"), "indice": gz(indice), "fichas": bloques}
c("<script>\n// ── Conexión con Supabase", "\n".join(f'<script type="text/plain" id="datos-{k}">{v}</script>' for k, v in piezas.items()) + "\n" + fuente)
open(f"{R}/web/Yingo_Madrid_entero.html", "w", encoding="utf-8").write(s)
print(round(len(s.encode()) / 1e6, 1), "MB")
