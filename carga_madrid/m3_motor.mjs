// Paso 3 (índice Yingo): nota del sitio de cada edificio con el motor Yingo v0.5 (repositorio, sin modificarlo).
import { readFileSync, writeFileSync } from 'node:fs';
import { calcular } from '/home/claude/madrid/repo/motor/motor.js';

const datos = JSON.parse(readFileSync('/home/claude/madrid/repo/datos/criterios.json', 'utf8'));
const a1 = JSON.parse(readFileSync('/home/claude/madrid/out/a1_datos.json', 'utf8'));
const edif = Object.fromEntries(JSON.parse(readFileSync('/home/claude/madrid/out/edificios_final.json', 'utf8')).map((e) => [e.ref, e]));

const salida = [];
let avisos = 0;
for (const d of a1) {
  const e = edif[d.edificio];
  const datosPublicos = {                // valores reales; las curvas del Excel v2.2 los convierten en puntos
    Z01: d.z01_metro_m,
    Z02: d.z02_parada_bus_m,
    Z03: d.z03_ruido_lden_db,            // Lden en la fachada más expuesta (MER 2021), estimado si faltaba (D31)
    Z04: d.z04_no2_ugm3,
    Z05: d.z05_zona_verde_m,
    Z06: d.z06_centro_salud_m,
    Z07: d.z07_colegio_m,
    Z08: { supermercado: d.z08_supermercado_m, farmacia: d.z08_farmacia_m },
    Z09: d.z09_pisos_turisticos_100,
    Z12: d.z12_anio_construccion,
    P02: d.p02_distancia_m,
    // Z14 (certificado energético): aún no entra en el índice (P31)
  };
  const r = calcular({ edificio: { unidades: e.viviendas, datosPublicos, usoNoResidencial: false }, unidad: null, fichas: [] }, datos);
  if (r.A1.sinValor && r.A1.sinValor.length) avisos++;
  salida.push({
    ref: d.edificio, entradas: datosPublicos,
    A1: { valor: r.A1.valor, exacto: r.A1.exacto, etiqueta: r.A1.etiqueta, detalle: r.A1.detalle },
    compra: r.compra, penalizaciones: r.penalizaciones, version: r.version,
  });
}
writeFileSync('/home/claude/madrid/out/notas.json', JSON.stringify(salida));
const v = salida.map((s) => s.A1.exacto).sort((a, b) => a - b);
const et = {};
for (const s of salida) et[s.A1.etiqueta] = (et[s.A1.etiqueta] || 0) + 1;
console.log(`${salida.length} notas · mín ${v[0].toFixed(2)} · mediana ${v[v.length >> 1].toFixed(2)} · máx ${v[v.length - 1].toFixed(2)} · con criterios sin valor: ${avisos}`);
console.log(et);
