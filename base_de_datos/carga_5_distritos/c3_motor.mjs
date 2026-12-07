// Paso 3 (5 distritos): nota A1 de cada edificio con el motor Yingo v0.1 (sin modificarlo).
import { readFileSync, writeFileSync } from 'node:fs';
import { calcular } from '/home/claude/zipcheck/yingo/motor/motor.js';

const datos = JSON.parse(readFileSync('/home/claude/zipcheck/yingo/datos/criterios.json', 'utf8'));
const a1 = JSON.parse(readFileSync('/home/claude/cinco/out/a1_datos.json', 'utf8'));
const edif = Object.fromEntries(JSON.parse(readFileSync('/home/claude/cinco/out/edificios_final.json', 'utf8')).map((e) => [e.ref, e]));

const z07 = (n, unKm) => (n >= 2 ? '2 o más a menos de 500 m' : n === 1 ? '1 a menos de 500 m'
  : unKm ? 'Ninguno a 500 m, alguno a menos de 1 km' : 'Ninguno a menos de 1 km');
const z08 = (s, f) => (s && f ? 'Ambos' : s || f ? 'Uno' : 'Ninguno');

const salida = [];
for (const d of a1) {
  const e = edif[d.edificio];
  const datosPublicos = {
    Z01: d.z01_metro_m,
    Z02: d.z02_paradas_bus_300m,
    Z03: d.z03_ruido_lden_db,              // Lden en la fachada más expuesta (MER 2021); null = sin dato
    Z04: d.z04_no2_ugm3,
    Z05: d.z05_zona_verde_m,
    Z06: d.z06_centro_salud_m,
    Z07: z07(d.z07_colegios_500m, d.z07_colegio_a_menos_1km),
    Z08: z08(d.z08_supermercado_300m, d.z08_farmacia_300m),
    Z09: d.z09_pisos_turisticos_100,
    Z12: d.z12_anio_construccion,
    // Z14 (certificado energético): es de cada vivienda, entra en la fase 3 (T11)
  };
  const r = calcular({
    edificio: {
      unidades: e.unidades, datosPublicos,
      usoNoResidencial: false,               // P01 se evalúa por vivienda (fase 3): ver lecturas
      edarOVertederoCerca: d.p02_edar_vertedero_500m,
    },
    unidad: null, fichas: [],
  }, datos);
  salida.push({
    ref: d.edificio,
    entradas: datosPublicos,
    A1: { valor: r.A1.valor, exacto: r.A1.exacto, etiqueta: r.A1.etiqueta, detalle: r.A1.detalle },
    compra: r.compra,
    penalizaciones: r.penalizaciones,
    version: r.version,
  });
}
writeFileSync('/home/claude/cinco/out/notas.json', JSON.stringify(salida));
console.log('notas', salida.length);
