// Gera a pasta dist/ apenas com os arquivos necessarios para producao
// e executa verificacao automatica de segredos e arquivos proibidos.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(rootDir, 'dist');

const INCLUDE_FILES = [
  '.htaccess',
  'index.html',
  'manifest.webmanifest',
  'sw.js',
  'config/.htaccess',
  'config/config.example.php',
  'database/.htaccess',
  'database/schema.sql',
  'logs/.htaccess',
];

const INCLUDE_DIRS = [
  'assets',
  'css',
  'js',
  'vendor',
  'api',
  'database/migrations',
];

const FORBIDDEN_PATTERNS = [
  /config\.local\.php$/i,
  /\.log$/i,
  /^tests[\\/]/i,
  /^docs[\\/]/i,
  /^f0-teste[\\/]/i,
  /^scripts[\\/]/i,
];

function copyFileSafe(relPath) {
  const src = path.join(rootDir, relPath);
  const dst = path.join(distDir, relPath);
  if (!fs.existsSync(src)) {
    throw new Error(`Arquivo obrigatorio ausente: ${relPath}`);
  }
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.copyFileSync(src, dst);
}

function copyDirRecursive(relDir) {
  const srcDir = path.join(rootDir, relDir);
  if (!fs.existsSync(srcDir)) return;
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const rel = path.join(relDir, entry.name);
    if (FORBIDDEN_PATTERNS.some((rx) => rx.test(rel))) continue;
    if (entry.isDirectory()) {
      copyDirRecursive(rel);
    } else {
      copyFileSafe(rel);
    }
  }
}

function listAllFiles(dir, prefix = '') {
  let out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? path.join(prefix, entry.name) : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out = out.concat(listAllFiles(full, rel));
    } else {
      out.push({ rel, full });
    }
  }
  return out;
}

// 1. Limpa e recria dist/
if (fs.existsSync(distDir)) {
  fs.rmSync(distDir, { recursive: true, force: true });
}
fs.mkdirSync(distDir, { recursive: true });

for (const f of INCLUDE_FILES) copyFileSafe(f);
for (const d of INCLUDE_DIRS) copyDirRecursive(d);

// 2. Auditoria do pacote gerado
const files = listAllFiles(distDir);
let errors = 0;

for (const { rel, full } of files) {
  if (FORBIDDEN_PATTERNS.some((rx) => rx.test(rel))) {
    console.error(`[FAIL] Arquivo proibido em dist/: ${rel}`);
    errors++;
  }
  if (/\.(php|js|html|css|json|webmanifest|sql)$/i.test(rel) && !rel.includes('vendor')) {
    const content = fs.readFileSync(full, 'utf8');
    if (/\blocalStorage\b/.test(content)) {
      console.error(`[FAIL] Uso de localStorage encontrado em ${rel}`);
      errors++;
    }
    if (/\.innerHTML\s*=/.test(content)) {
      console.error(`[FAIL] Uso de innerHTML encontrado em ${rel}`);
      errors++;
    }
    if (/new\s+Date\s*\(\s*['"]\d{4}-\d{2}-\d{2}['"]\s*\)/.test(content)) {
      console.error(`[FAIL] Uso proibido de new Date('YYYY-MM-DD') em ${rel}`);
      errors++;
    }
  }
}

if (errors > 0) {
  console.error(`\nBuild dist/ falhou com ${errors} problema(s).`);
  process.exit(1);
}

console.log(`[PASS] dist/ gerado com ${files.length} arquivos. Auditoria de seguranca e higiene: 0 problemas.`);
