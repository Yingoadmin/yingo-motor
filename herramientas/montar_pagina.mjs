// Monta web/index.html: mete dentro de la plantilla el motor y los datos del Excel,
// para que la página funcione sola, sin servidor.
//
// Uso:  node herramientas/montar_pagina.mjs

import { readFileSync, writeFileSync } from 'node:fs';

const raiz = new URL('../', import.meta.url);
const leer = (ruta) => readFileSync(new URL(ruta, raiz), 'utf8');

// Los módulos usan import/export; en una página de un solo archivo se quitan.
const sinModulos = (codigo) => codigo.replace(/^import .*$/gm, '').replace(/^export /gm, '');

const motor = [
  `const DATOS = ${JSON.stringify(JSON.parse(leer('datos/criterios.json')))};`,
  sinModulos(leer('motor/baremos.js')),
  sinModulos(leer('motor/config.js')),
  sinModulos(leer('motor/motor.js')),
].join('\n');

const pagina = leer('web/plantilla.html').replace('/*__MOTOR__*/', () => motor);
writeFileSync(new URL('web/index.html', raiz), pagina);
console.log(`web/index.html montada (${Math.round(pagina.length / 1024)} KB)`);
