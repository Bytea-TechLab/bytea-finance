// Suite E2E real (F2, F3 offline, F4 persistencia, F5 sync 2 aparelhos, F6 360px)
// Usa Chrome headless via Chrome DevTools Protocol (CDP) com WebSocket nativo do Node (zero npm).

import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const APP_URL = 'http://localhost/bytea-finance/';
const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const DEBUG_PORT = 9234;
const CAPTURES_DIR = 'c:\\xampp\\htdocs\\bytea-finance\\docs\\capturas';
fs.mkdirSync(CAPTURES_DIR, { recursive: true });

if (!fs.existsSync(CHROME_PATH)) {
  console.error('Chrome nao encontrado em:', CHROME_PATH);
  process.exit(1);
}

const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bf-e2e-'));
const chrome = spawn(CHROME_PATH, [
  '--headless=new',
  `--remote-debugging-port=${DEBUG_PORT}`,
  `--user-data-dir=${userDataDir}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-gpu',
  'about:blank',
], { stdio: 'ignore' });

async function waitForDebugger() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/version`);
      if (res.ok) return await res.json();
    } catch {
      // aguarda Chrome subir
    }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Timeout aguardando Chrome CDP');
}

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.errors = [];
  }

  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const desc = msg.params?.exceptionDetails?.exception?.description || msg.params?.exceptionDetails?.text || 'JS error';
        this.errors.push(desc);
      }
    });
  }

  send(method, params = {}, sessionId = null) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
    });
  }

  async evalJs(sessionId, expr) {
    const res = await this.send('Runtime.evaluate', {
      expression: expr,
      awaitPromise: true,
      returnByValue: true,
    }, sessionId);
    if (res.exceptionDetails) {
      throw new Error(`Eval falhou: ${res.exceptionDetails.exception?.description || res.exceptionDetails.text}`);
    }
    return res.result?.value;
  }

  close() {
    if (this.ws) this.ws.close();
  }
}

async function waitForText(cdp, sid, substr, timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const text = await cdp.evalJs(sid, 'document.body.innerText');
    if (String(text || '').includes(substr)) return text;
    await new Promise((r) => setTimeout(r, 150));
  }
  const last = await cdp.evalJs(sid, 'document.body.innerText');
  throw new Error(`Timeout esperando texto "${substr}". Fim do texto: ${String(last).slice(-280)}`);
}

async function createIsolatedTab(cdp) {
  const { browserContextId } = await cdp.send('Target.createBrowserContext');
  const { targetId } = await cdp.send('Target.createTarget', {
    url: 'about:blank',
    browserContextId,
  });
  const { sessionId } = await cdp.send('Target.attachToTarget', {
    targetId,
    flatten: true,
  });
  await cdp.send('Page.enable', {}, sessionId);
  await cdp.send('Runtime.enable', {}, sessionId);
  await cdp.send('Network.enable', {}, sessionId);
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 360,
    height: 780,
    deviceScaleFactor: 2,
    mobile: true,
  }, sessionId);
  return { browserContextId, targetId, sessionId };
}

async function capturePng(cdp, sid, filename, { width, height, mobile }) {
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width,
    height,
    deviceScaleFactor: mobile ? 2 : 1,
    mobile,
  }, sid);
  await new Promise((r) => setTimeout(r, 350));
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true }, sid);
  fs.writeFileSync(path.join(CAPTURES_DIR, filename), Buffer.from(data, 'base64'));
}

let cdp;
let passed = 0;
function pass(label) {
  passed++;
  console.log(`[PASS] ${label}`);
}

try {
  const ver = await waitForDebugger();
  cdp = new CdpClient(ver.webSocketDebuggerUrl);
  await cdp.connect();

  // --- Teste 1: F2 Demo offline + F3 SW + F6 Dashboard 360px + Capturas visuais ---
  const tabDemo = await createIsolatedTab(cdp);
  await cdp.send('Page.navigate', { url: APP_URL }, tabDemo.sessionId);
  await waitForText(cdp, tabDemo.sessionId, 'Ver demonstração');
  await capturePng(cdp, tabDemo.sessionId, 'login-mobile-360.png', { width: 360, height: 780, mobile: true });

  // Entra no modo demo
  await cdp.evalJs(tabDemo.sessionId, `document.getElementById('btn-enter-demo').click()`);
  await waitForText(cdp, tabDemo.sessionId, 'Modo demonstração');
  await waitForText(cdp, tabDemo.sessionId, 'Gastos por categoria');

  // Verifica Chart.js renderizado em 360px sem overflow horizontal e sem erro JS
  const layoutCheck = await cdp.evalJs(tabDemo.sessionId, `({
    canvases: document.querySelectorAll('canvas').length,
    tables: document.querySelectorAll('table.data-table').length,
    overflowX: document.documentElement.scrollWidth > 362
  })`);
  assert.ok(layoutCheck.canvases >= 3, 'Dashboard deve ter 3 graficos');
  assert.ok(layoutCheck.tables >= 3, 'Cada grafico deve ter tabela de apoio');
  assert.equal(layoutCheck.overflowX, false, 'Sem overflow horizontal em 360px');
  pass('F2/F6: Modo demo + Dashboard com Chart.js e tabelas de apoio legiveis em 360px');

  // Capturas visuais com dados ficticios (mobile 360px e desktop 1280x800)
  await capturePng(cdp, tabDemo.sessionId, 'dashboard-mobile-360.png', { width: 360, height: 780, mobile: true });
  await capturePng(cdp, tabDemo.sessionId, 'dashboard-desktop.png', { width: 1280, height: 800, mobile: false });

  await cdp.evalJs(tabDemo.sessionId, `location.hash = '#/lancamentos'`);
  await waitForText(cdp, tabDemo.sessionId, 'Supermercado exemplo');
  await capturePng(cdp, tabDemo.sessionId, 'lancamentos-mobile-360.png', { width: 360, height: 780, mobile: true });

  await cdp.evalJs(tabDemo.sessionId, `location.hash = '#/lancar'`);
  await waitForText(cdp, tabDemo.sessionId, 'Salvar lançamento');
  // Garante que letras sao bloqueadas no campo de valor
  const cleanAmount = await cdp.evalJs(tabDemo.sessionId, `(() => {
    const inp = document.getElementById('tx-amount');
    inp.value = 'abc12,50xyz';
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    return inp.value;
  })()`);
  assert.equal(cleanAmount, '12,50', 'Campo de valor deve bloquear letras');
  await cdp.evalJs(tabDemo.sessionId, `(() => {
    const inp = document.getElementById('tx-amount');
    inp.value = '';
  })()`);
  await capturePng(cdp, tabDemo.sessionId, 'lancar-mobile-360.png', { width: 360, height: 780, mobile: true });

  await cdp.evalJs(tabDemo.sessionId, `location.hash = '#/resumos'`);
  await waitForText(cdp, tabDemo.sessionId, 'Resumo mensal');
  await capturePng(cdp, tabDemo.sessionId, 'resumos-desktop.png', { width: 1280, height: 800, mobile: false });
  await cdp.evalJs(tabDemo.sessionId, `location.hash = '#/dashboard'`);
  await waitForText(cdp, tabDemo.sessionId, 'Gastos por categoria');
  pass('Visual: 6 capturas geradas em docs/capturas/ (360px e 1280x800, dados ficticios)');

  // Aguarda Service Worker ficar ativo e testa abertura OFFLINE (F3)
  const swReady = await cdp.evalJs(tabDemo.sessionId, `(async () => {
    const reg = await navigator.serviceWorker.ready;
    return Boolean(reg && reg.active);
  })()`);
  assert.equal(swReady, true, 'Service Worker deve estar ativo');

  await cdp.send('Network.emulateNetworkConditions', {
    offline: true,
    latency: 0,
    downloadThroughput: 0,
    uploadThroughput: 0,
  }, tabDemo.sessionId);

  await cdp.send('Page.reload', { ignoreCache: false }, tabDemo.sessionId);
  await waitForText(cdp, tabDemo.sessionId, 'Modo demonstração');
  pass('F3: App abre completamente offline via Service Worker + IndexedDB');

  // --- Teste 2: F4 + F5 Sync multi-aparelho (Contexto A e Contexto B) ---
  const uniqueEmail = `e2e_${Date.now()}@teste.local`;
  const passWord = 'senhaE2e12345';

  const devA = await createIsolatedTab(cdp);
  await cdp.send('Page.navigate', { url: APP_URL }, devA.sessionId);
  await waitForText(cdp, devA.sessionId, 'Criar conta');
  await new Promise((r) => setTimeout(r, 200));

  // Registra conta no Aparelho A
  await cdp.evalJs(devA.sessionId, `(() => {
    const tabs = document.querySelectorAll('.segmented button');
    tabs[1].click();
    document.getElementById('auth-name').value = 'Teste E2E';
    document.getElementById('auth-email').value = ${JSON.stringify(uniqueEmail)};
    document.getElementById('auth-password').value = ${JSON.stringify(passWord)};
    document.querySelector('form button[type="submit"]').click();
  })()`);
  await waitForText(cdp, devA.sessionId, 'Sincronizado');
  // Aguarda seeds iniciais subirem
  await new Promise((r) => setTimeout(r, 800));
  pass('F2/F5: Cadastro real + pull inicial + seeds no Aparelho A');

  // Login na mesma conta no Aparelho B
  const devB = await createIsolatedTab(cdp);
  await cdp.send('Page.navigate', { url: APP_URL }, devB.sessionId);
  await waitForText(cdp, devB.sessionId, 'Entrar');
  await new Promise((r) => setTimeout(r, 200));
  await cdp.evalJs(devB.sessionId, `(() => {
    document.getElementById('auth-email').value = ${JSON.stringify(uniqueEmail)};
    document.getElementById('auth-password').value = ${JSON.stringify(passWord)};
    document.querySelector('form button[type="submit"]').click();
  })()`);
  await waitForText(cdp, devB.sessionId, 'Sincronizado');
  pass('F5: Login do Aparelho B na mesma conta');

  // Aparelho A fica OFFLINE e cria um lancamento (F4 + F5)
  await cdp.send('Network.emulateNetworkConditions', {
    offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
  }, devA.sessionId);

  await cdp.evalJs(devA.sessionId, `location.hash = '#/lancar'`);
  await waitForText(cdp, devA.sessionId, 'Salvar lançamento');
  await cdp.evalJs(devA.sessionId, `(() => {
    document.getElementById('tx-amount').value = '42,50';
    document.getElementById('tx-desc').value = 'Cafe Offline A';
    document.getElementById('btn-save-tx').click();
  })()`);
  await waitForText(cdp, devA.sessionId, 'Cafe Offline A');

  // Recarrega Aparelho A ainda offline para confirmar persistencia no IndexedDB (F4)
  await cdp.send('Page.reload', {}, devA.sessionId);
  await waitForText(cdp, devA.sessionId, 'Cafe Offline A');
  pass('F4: Lancamento criado offline persiste apos recarregar o navegador');

  // Aparelho A volta ONLINE e sincroniza
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1,
  }, devA.sessionId);
  await cdp.evalJs(devA.sessionId, `document.getElementById('sync-status-pill').click()`);
  await waitForText(cdp, devA.sessionId, 'Sincronizado');

  // Aparelho B sincroniza e deve enxergar 'Cafe Offline A'
  await cdp.evalJs(devB.sessionId, `location.hash = '#/lancamentos'`);
  await cdp.evalJs(devB.sessionId, `document.getElementById('sync-status-pill').click()`);
  await waitForText(cdp, devB.sessionId, 'Cafe Offline A');
  pass('F5: Criar offline no A -> sincronizar -> aparece no B');

  // Conflito LWW: editar o MESMO lancamento offline nos dois aparelhos (B edita depois -> B vence)
  await cdp.send('Network.emulateNetworkConditions', {
    offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
  }, devA.sessionId);
  await cdp.send('Network.emulateNetworkConditions', {
    offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0,
  }, devB.sessionId);

  // A edita primeiro
  await cdp.evalJs(devA.sessionId, `(() => {
    const item = [...document.querySelectorAll('.tx-item')].find(n => n.innerText.includes('Cafe Offline A'));
    item.click();
  })()`);
  await waitForText(cdp, devA.sessionId, 'Salvar alterações');
  await cdp.evalJs(devA.sessionId, `(() => {
    document.getElementById('tx-desc').value = 'Editado Antes A';
    document.getElementById('btn-save-tx').click();
  })()`);
  await waitForText(cdp, devA.sessionId, 'Editado Antes A');

  await new Promise((r) => setTimeout(r, 1100));

  // B edita depois (timestamp mais novo -> deve vencer LWW)
  await cdp.evalJs(devB.sessionId, `(() => {
    const item = [...document.querySelectorAll('.tx-item')].find(n => n.innerText.includes('Cafe Offline A'));
    item.click();
  })()`);
  await waitForText(cdp, devB.sessionId, 'Salvar alterações');
  await cdp.evalJs(devB.sessionId, `(() => {
    document.getElementById('tx-desc').value = 'Editado Depois B Vence';
    document.getElementById('btn-save-tx').click();
  })()`);
  await waitForText(cdp, devB.sessionId, 'Editado Depois B Vence');

  // A volta online e sincroniza primeiro, depois B volta online e sincroniza, depois A puxa
  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1,
  }, devA.sessionId);
  await new Promise((r) => setTimeout(r, 400));
  await cdp.evalJs(devA.sessionId, `document.getElementById('sync-status-pill').click()`);
  await new Promise((r) => setTimeout(r, 800));
  await waitForText(cdp, devA.sessionId, 'Sincronizado');

  await cdp.send('Network.emulateNetworkConditions', {
    offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1,
  }, devB.sessionId);
  await new Promise((r) => setTimeout(r, 400));
  await cdp.evalJs(devB.sessionId, `document.getElementById('sync-status-pill').click()`);
  await new Promise((r) => setTimeout(r, 800));
  await waitForText(cdp, devB.sessionId, 'Sincronizado');

  await cdp.evalJs(devA.sessionId, `document.getElementById('sync-status-pill').click()`);
  await new Promise((r) => setTimeout(r, 800));
  await waitForText(cdp, devA.sessionId, 'Editado Depois B Vence');
  pass('F5: Conflito offline em A e B -> vence a ultima edicao (LWW)');

  // Excluir no A -> sincronizar -> some no B
  await cdp.evalJs(devA.sessionId, `(() => {
    const item = [...document.querySelectorAll('.tx-item')].find(n => n.innerText.includes('Editado Depois B Vence'));
    item.click();
  })()`);
  await waitForText(cdp, devA.sessionId, 'Excluir lançamento');
  await cdp.evalJs(devA.sessionId, `document.getElementById('btn-delete-tx').click()`);
  await new Promise((r) => setTimeout(r, 300));
  await cdp.evalJs(devA.sessionId, `document.getElementById('sync-status-pill').click()`);
  await waitForText(cdp, devA.sessionId, 'Sincronizado');

  await cdp.evalJs(devB.sessionId, `document.getElementById('sync-status-pill').click()`);
  await new Promise((r) => setTimeout(r, 600));
  const bTextAfterDel = await cdp.evalJs(devB.sessionId, 'document.body.innerText');
  assert.equal(bTextAfterDel.includes('Editado Depois B Vence'), false, 'Exclusao no A deve propagar ao B');
  pass('F5: Exclusao no A propaga ao B');

  // 401 nao apaga dados locais: cria novo lancamento local no B, revoga sessoes pelo A (logout_all), B tenta sincronizar -> 401 mas mantem dado local
  await cdp.evalJs(devB.sessionId, `location.hash = '#/lancar'`);
  await waitForText(cdp, devB.sessionId, 'Salvar lançamento');
  await cdp.evalJs(devB.sessionId, `(() => {
    document.getElementById('tx-amount').value = '19,90';
    document.getElementById('tx-desc').value = 'Dado Local Protegido 401';
    document.getElementById('btn-save-tx').click();
  })()`);
  await waitForText(cdp, devB.sessionId, 'Dado Local Protegido 401');

  // Aparelho A faz logout_all (revoga token do B no servidor)
  await cdp.evalJs(devA.sessionId, `location.hash = '#/ajustes'`);
  await waitForText(cdp, devA.sessionId, 'Sair de todos os aparelhos');
  await cdp.evalJs(devA.sessionId, `(() => {
    const btn = [...document.querySelectorAll('button')].find(b => b.textContent === 'Sair de todos os aparelhos');
    btn.click();
  })()`);
  await waitForText(cdp, devA.sessionId, 'Ver demonstração');

  // Aparelho B tenta sincronizar -> recebe 401 -> mostra faixa Sessao expirada e NAO apaga 'Dado Local Protegido 401'
  await cdp.evalJs(devB.sessionId, `document.getElementById('sync-status-pill').click()`);
  await waitForText(cdp, devB.sessionId, 'Sessão expirada');
  const bAfter401 = await cdp.evalJs(devB.sessionId, 'document.body.innerText');
  assert.ok(bAfter401.includes('Dado Local Protegido 401'), '401 nao pode apagar dados locais');
  pass('F5: 401 exibe aviso de sessao expirada e preserva dados locais intactos');

  assert.equal(cdp.errors.length, 0, `Erros JS nao tratados: ${cdp.errors.join('; ')}`);
  console.log(`\nResumo E2E: ${passed} passaram, 0 erros JS.`);
} finally {
  if (cdp) cdp.close();
  chrome.kill();
  try {
    fs.rmSync(userDataDir, { recursive: true, force: true });
  } catch {
    // ignora lock temporario no Windows
  }
}
