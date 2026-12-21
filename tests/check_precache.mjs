// Verifica se todo arquivo listado em PRECACHE_URLS no sw.js existe em disco.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const swPath = path.join(rootDir, 'sw.js');
const swSource = fs.readFileSync(swPath, 'utf8');

const match = /PRECACHE_URLS\s*=\s*\[([\s\S]*?)\];/.exec(swSource);
if (!match) {
  console.error('[FAIL] PRECACHE_URLS nao encontrado em sw.js');
  process.exit(1);
}

const urls = [...match[1].matchAll(/['"]([^'"]+)['"]/g)].map((m) => m[1]);
if (urls.length === 0) {
  console.error('[FAIL] Lista PRECACHE_URLS vazia');
  process.exit(1);
}

let missing = 0;
for (const u of urls) {
  if (u === './') continue;
  const rel = u.replace(/^\.\//, '');
  const full = path.join(rootDir, rel);
  if (!fs.existsSync(full)) {
    console.error(`[FAIL] Arquivo ausente no precache: ${u} (${full})`);
    missing++;
  }
}

if (missing > 0) {
  console.error(`\nTotal de arquivos ausentes: ${missing}`);
  process.exit(1);
}

console.log(`[PASS] Todos os ${urls.length} itens de PRECACHE_URLS em sw.js existem em disco.`);
