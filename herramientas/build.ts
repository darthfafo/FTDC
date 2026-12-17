// Junta todo en un solo HTML, sin dependencias: quita los tipos y los import/export.
import { readFileSync, writeFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

const leer = (f: string) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const codigo = ['cartas', 'motor', 'ia', 'arte', 'interfaz']
  .map((m) => stripTypeScriptTypes(leer(`${m}.ts`)).replace(/^import .*$/gm, '').replace(/^export /gm, ''))
  .join('\n').replace(/[ \t]+$/gm, '').replace(/\n{2,}/g, '\n');
new Function(codigo); // falla acá si quedó algo inválido
const html = leer('pagina.html')
  .replace('/*ESTILO*/', () => leer('estilo.css'))
  .replace('/*CODIGO*/', () => `"use strict";{${codigo}}`);
writeFileSync(new URL('../index.html', import.meta.url), html);
console.log(`index.html: ${(html.length / 1024).toFixed(0)} KB`);
