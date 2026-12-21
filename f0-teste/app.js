const resultsContainer = document.getElementById('results');
const metaBar = document.getElementById('meta-bar');
const btnRerun = document.getElementById('btn-rerun');
const btnCopy = document.getElementById('btn-copy');
const btnInstall = document.getElementById('btn-install');
const copyFeedback = document.getElementById('copy-feedback');
const iosHint = document.getElementById('ios-hint');

let deferredPrompt = null;
let lastResults = [];

function detectDisplayMode() {
  if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) {
    return 'standalone';
  }
  if (window.navigator.standalone === true) {
    return 'standalone (iOS)';
  }
  return 'browser';
}

function isIosSafari() {
  const ua = navigator.userAgent || '';
  const isIos = /iPhone|iPad|iPod/i.test(ua);
  const isSafari = /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
  return isIos && isSafari;
}

function updateMetaBar() {
  const mode = detectDisplayMode();
  metaBar.textContent =
    `URL: ${location.href} | Contexto seguro: ${window.isSecureContext ? 'sim' : 'não'} | Modo de exibição: ${mode}`;

  if (isIosSafari() && mode === 'browser') {
    iosHint.hidden = false;
  }
}

function addResultCard(item) {
  lastResults.push(item);

  const card = document.createElement('article');
  card.className = 'card';

  const head = document.createElement('div');
  head.className = 'card-head';

  const title = document.createElement('h2');
  title.className = 'card-title';
  title.textContent = item.title;

  const badge = document.createElement('span');
  const statusMap = {
    ok: { cls: 'badge-ok', label: 'OK' },
    warn: { cls: 'badge-warn', label: 'Atenção' },
    fail: { cls: 'badge-fail', label: 'Falha' },
  };
  const info = statusMap[item.status] || statusMap.warn;
  badge.className = `badge ${info.cls}`;
  badge.textContent = info.label;

  head.appendChild(title);
  head.appendChild(badge);
  card.appendChild(head);

  const list = document.createElement('ul');
  list.className = 'detail-list';
  for (const line of item.details) {
    const li = document.createElement('li');
    li.textContent = line;
    list.appendChild(li);
  }
  card.appendChild(list);

  resultsContainer.appendChild(card);
}

async function fetchJsonSafe(url, options = {}) {
  const res = await fetch(url, { cache: 'no-store', ...options });
  const contentType = res.headers.get('content-type') || '';
  const rawText = await res.text();
  let data = null;
  let parseError = null;
  try {
    data = JSON.parse(rawText);
  } catch (err) {
    parseError = err instanceof Error ? err.message : String(err);
  }
  const looksLikeHtml = /<html|<script|<!doctype/i.test(rawText);
  return { res, contentType, rawText, data, parseError, looksLikeHtml };
}

async function testHttps() {
  const isHttps = location.protocol === 'https:';
  const secure = window.isSecureContext;
  addResultCard({
    title: '1. HTTPS e contexto seguro',
    status: isHttps && secure ? 'ok' : (secure ? 'warn' : 'fail'),
    details: [
      `Protocolo no navegador: ${location.protocol}`,
      `window.isSecureContext: ${secure ? 'true' : 'false'}`,
      isHttps
        ? 'HTTPS ativo (obrigatório para Service Worker e PWA no iOS).'
        : 'Sem HTTPS. Em localhost pode funcionar para teste local, mas na hospedagem HTTPS é obrigatório.',
    ],
  });
}

async function testPhpEnv() {
  try {
    const { res, contentType, data, parseError, looksLikeHtml, rawText } =
      await fetchJsonSafe('./api.php?action=env');

    if (parseError || !data) {
      addResultCard({
        title: '2. PHP, extensões e anti-bot (GET JSON)',
        status: 'fail',
        details: [
          `HTTP ${res.status} | Content-Type: ${contentType || '(vazio)'}`,
          looksLikeHtml
            ? 'Possível bloqueio anti-bot ou erro PHP: resposta veio em HTML em vez de JSON.'
            : `Falha ao interpretar JSON: ${parseError}`,
          `Trecho da resposta: ${rawText.slice(0, 120)}`,
        ],
      });
      return;
    }

    const ext = data.extensions || {};
    const fns = data.functions || {};
    const allReqOk =
      Boolean(ext.pdo) &&
      Boolean(ext.pdo_mysql) &&
      Boolean(ext.json) &&
      Boolean(ext.mbstring) &&
      Boolean(fns.password_hash) &&
      Boolean(fns.random_bytes);

    addResultCard({
      title: '2. PHP e extensões obrigatórias',
      status: allReqOk ? 'ok' : 'fail',
      details: [
        `PHP: ${data.php_version} (SAPI: ${data.php_sapi})`,
        `pdo: ${ext.pdo ? 'sim' : 'NÃO'} | pdo_mysql: ${ext.pdo_mysql ? 'sim' : 'NÃO'}`,
        `json: ${ext.json ? 'sim' : 'NÃO'} | mbstring: ${ext.mbstring ? 'sim' : 'NÃO'} | openssl: ${ext.openssl ? 'sim' : 'NÃO'}`,
        `password_hash: ${fns.password_hash ? 'sim' : 'NÃO'} | random_bytes: ${fns.random_bytes ? 'sim' : 'NÃO'}`,
        `HTTPS visto pelo PHP: ${data.https && data.https.detected_https ? 'sim' : 'não'} (porta: ${data.https ? data.https.server_port : '?'})`,
      ],
    });
  } catch (err) {
    addResultCard({
      title: '2. PHP e extensões obrigatórias',
      status: 'fail',
      details: [`Erro de rede ao chamar api.php?action=env: ${err}`],
    });
  }
}

async function testDatabase() {
  try {
    const { res, data, parseError, looksLikeHtml, rawText } =
      await fetchJsonSafe('./api.php?action=db');

    if (parseError || !data) {
      addResultCard({
        title: '3. Conexão ao banco (PDO MySQL/MariaDB)',
        status: 'fail',
        details: [
          `HTTP ${res.status}`,
          looksLikeHtml
            ? 'Resposta HTML inesperada (possível anti-bot ou erro fatal no PHP).'
            : `Erro ao ler JSON: ${parseError}`,
          `Trecho: ${rawText.slice(0, 120)}`,
        ],
      });
      return;
    }

    if (data.ok) {
      addResultCard({
        title: '3. Conexão ao banco (PDO MySQL/MariaDB)',
        status: 'ok',
        details: [
          `Conectado com sucesso via PDO (charset ${data.charset}).`,
          `Versão do banco: ${data.db_version}`,
        ],
      });
    } else if (data.error === 'config_missing') {
      addResultCard({
        title: '3. Conexão ao banco (PDO MySQL/MariaDB)',
        status: 'warn',
        details: [
          data.message,
          'Este teste fica pendente até criar secret/config.local.php no servidor.',
        ],
      });
    } else {
      addResultCard({
        title: '3. Conexão ao banco (PDO MySQL/MariaDB)',
        status: 'fail',
        details: [
          `HTTP ${res.status} | Código: ${data.error || 'erro'}`,
          data.message || 'Falha desconhecida ao conectar ao banco.',
        ],
      });
    }
  } catch (err) {
    addResultCard({
      title: '3. Conexão ao banco (PDO MySQL/MariaDB)',
      status: 'fail',
      details: [`Erro de rede ao testar banco: ${err}`],
    });
  }
}

async function testPageFetchAndToken() {
  const token = 'f0-token-pagina-teste';
  const payload = { source: 'page', ts: Date.now(), sample: 'ok' };

  try {
    const { res, contentType, data, parseError, looksLikeHtml, rawText } =
      await fetchJsonSafe('./api.php?action=echo', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Auth-Token': token,
          'Authorization': 'Bearer f0-probe-auth',
        },
        body: JSON.stringify(payload),
      });

    if (parseError || !data) {
      addResultCard({
        title: '4. POST JSON, X-Auth-Token e anti-bot (página)',
        status: 'fail',
        details: [
          `HTTP ${res.status} | Content-Type: ${contentType || '(vazio)'}`,
          looksLikeHtml
            ? 'Possível bloqueio anti-bot: resposta veio em HTML em vez de JSON.'
            : `Falha ao interpretar JSON: ${parseError}`,
          `Trecho: ${rawText.slice(0, 120)}`,
        ],
      });
      return;
    }

    const tokenOk = data.x_auth_token_received === true && data.x_auth_token_value === token;
    const jsonOk = data.json_valid === true && data.echo && data.echo.source === 'page';

    addResultCard({
      title: '4. POST JSON, X-Auth-Token e anti-bot (página)',
      status: tokenOk && jsonOk ? 'ok' : 'fail',
      details: [
        `HTTP ${res.status} | Content-Type: ${contentType}`,
        `Corpo JSON ecoado corretamente: ${jsonOk ? 'sim' : 'NÃO'}`,
        `Header X-Auth-Token recebido: ${tokenOk ? 'sim' : 'NÃO'}`,
        `Header Authorization recebido (informativo): ${data.authorization_received ? 'sim' : 'não (removido pelo servidor)'}`,
        'Anti-bot não bloqueou a chamada fetch JSON da página.',
      ],
    });
  } catch (err) {
    addResultCard({
      title: '4. POST JSON, X-Auth-Token e anti-bot (página)',
      status: 'fail',
      details: [`Erro de rede no POST JSON: ${err}`],
    });
  }
}

async function testHtaccessHeadersAndDeny() {
  const details = [];
  let hasFail = false;
  let hasWarn = false;

  try {
    const res = await fetch('./index.html', { cache: 'no-store' });
    const expected = [
      'x-content-type-options',
      'referrer-policy',
      'x-frame-options',
      'permissions-policy',
      'content-security-policy',
    ];

    let missingCount = 0;
    for (const h of expected) {
      const val = res.headers.get(h);
      if (val) {
        details.push(`Header ${h}: presente (${val.slice(0, 60)}${val.length > 60 ? '…' : ''})`);
      } else {
        missingCount++;
        details.push(`Header ${h}: AUSENTE (hospedagem pode ter ignorado mod_headers)`);
      }
    }
    if (missingCount > 0) {
      hasWarn = true;
    }
  } catch (err) {
    hasWarn = true;
    details.push(`Erro ao verificar headers de index.html: ${err}`);
  }

  try {
    const manifestRes = await fetch('./manifest.webmanifest', { cache: 'no-store' });
    const mType = manifestRes.headers.get('content-type') || '(vazio)';
    details.push(`MIME de manifest.webmanifest: ${mType} (HTTP ${manifestRes.status})`);
  } catch (err) {
    hasWarn = true;
    details.push(`Erro ao verificar manifest.webmanifest: ${err}`);
  }

  try {
    const denyRes = await fetch('./secret/deny-probe.txt', { cache: 'no-store' });
    const denyBody = await denyRes.text();
    const exposed = denyRes.status === 200 && denyBody.includes('F0_DENY_PROBE_EXPOSED');
    if (exposed) {
      hasFail = true;
      details.push('BLOQUEIO FALHOU: ./secret/deny-probe.txt retornou HTTP 200 com conteúdo exposto! (.htaccess Deny NÃO funcionou)');
    } else {
      details.push(`Bloqueio de pasta secret/: OK (HTTP ${denyRes.status})`);
    }
  } catch (err) {
    details.push(`Bloqueio de pasta secret/: requisição bloqueada (${err})`);
  }

  addResultCard({
    title: '5. .htaccess (headers de segurança, MIME e Deny)',
    status: hasFail ? 'fail' : (hasWarn ? 'warn' : 'ok'),
    details,
  });
}

async function testServiceWorkerAndSwFetch() {
  if (!('serviceWorker' in navigator)) {
    addResultCard({
      title: '6. Service Worker na subpasta e fetch pelo SW',
      status: 'fail',
      details: ['Navegador não suporta navigator.serviceWorker neste contexto (verifique HTTPS).'],
    });
    return;
  }

  try {
    const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
    const readyReg = await navigator.serviceWorker.ready;
    const activeWorker = readyReg.active || reg.active || reg.waiting || reg.installing;

    const details = [
      `Registrado com sucesso. Escopo: ${readyReg.scope}`,
      `Script ativo: ${activeWorker ? activeWorker.scriptURL : '(aguardando ativação)'}`,
    ];

    if (!activeWorker) {
      addResultCard({
        title: '6. Service Worker na subpasta e fetch pelo SW',
        status: 'warn',
        details: [...details, 'Recarregue a página uma vez para concluir o teste de fetch a partir do SW.'],
      });
      return;
    }

    const swReply = await new Promise((resolve, reject) => {
      const channel = new MessageChannel();
      const timeoutId = setTimeout(() => reject(new Error('Timeout (8s) aguardando resposta do SW')), 8000);
      channel.port1.onmessage = (event) => {
        clearTimeout(timeoutId);
        resolve(event.data);
      };
      activeWorker.postMessage({ type: 'F0_SW_FETCH_TEST' }, [channel.port2]);
    });

    if (!swReply || !swReply.ok) {
      addResultCard({
        title: '6. Service Worker na subpasta e fetch pelo SW',
        status: 'fail',
        details: [...details, `Erro no fetch disparado pelo SW: ${swReply ? swReply.error : 'sem resposta'}`],
      });
      return;
    }

    if (swReply.parseError || !swReply.parsed) {
      addResultCard({
        title: '6. Service Worker na subpasta e fetch pelo SW',
        status: 'fail',
        details: [
          ...details,
          `Fetch pelo SW recebeu HTTP ${swReply.status} | Content-Type: ${swReply.contentType || '(vazio)'}`,
          swReply.looksLikeHtml
            ? 'Possível bloqueio anti-bot no SW: resposta veio em HTML em vez de JSON.'
            : `Erro ao interpretar JSON no SW: ${swReply.parseError}`,
          `Trecho: ${swReply.preview}`,
        ],
      });
      return;
    }

    const tokenOk =
      swReply.parsed.x_auth_token_received === true &&
      swReply.parsed.x_auth_token_value === swReply.expectedToken;
    const jsonOk =
      swReply.parsed.json_valid === true &&
      swReply.parsed.echo &&
      swReply.parsed.echo.source === 'service-worker';

    addResultCard({
      title: '6. Service Worker na subpasta e fetch pelo SW',
      status: tokenOk && jsonOk ? 'ok' : 'fail',
      details: [
        ...details,
        `Fetch JSON a partir do SW: HTTP ${swReply.status} (${jsonOk ? 'JSON OK' : 'JSON FALHOU'})`,
        `X-Auth-Token enviado pelo SW recebido no PHP: ${tokenOk ? 'sim' : 'NÃO'}`,
      ],
    });
  } catch (err) {
    addResultCard({
      title: '6. Service Worker na subpasta e fetch pelo SW',
      status: 'fail',
      details: [`Falha ao registrar ou comunicar com o Service Worker: ${err}`],
    });
  }
}

async function testPwaCapabilities() {
  const mode = detectDisplayMode();
  const hasManifestLink = Boolean(document.querySelector('link[rel="manifest"]'));
  const hasAppleIcon = Boolean(document.querySelector('link[rel="apple-touch-icon"]'));
  const persistSupported = Boolean(navigator.storage && navigator.storage.persisted);
  let persisted = 'não suportado';
  if (persistSupported) {
    try {
      persisted = (await navigator.storage.persisted()) ? 'sim' : 'não (padrão antes de pedir)';
    } catch {
      persisted = 'erro ao consultar';
    }
  }

  addResultCard({
    title: '7. PWA (Manifest, ícones e modo standalone)',
    status: hasManifestLink && hasAppleIcon ? 'ok' : 'warn',
    details: [
      `Modo de exibição atual: ${mode}`,
      `Link manifest presente: ${hasManifestLink ? 'sim' : 'não'} | apple-touch-icon: ${hasAppleIcon ? 'sim' : 'não'}`,
      `beforeinstallprompt disparado (Android/Desktop Chrome): ${deferredPrompt ? 'sim' : 'ainda não / não aplicável no iOS'}`,
      `Storage persisted: ${persisted}`,
      'Validação final de instalação precisa ser feita manualmente no iPhone (Safari) e no Android (Chrome).',
    ],
  });
}

async function runAllTests() {
  resultsContainer.textContent = '';
  lastResults = [];
  updateMetaBar();

  await testHttps();
  await testPhpEnv();
  await testDatabase();
  await testPageFetchAndToken();
  await testHtaccessHeadersAndDeny();
  await testServiceWorkerAndSwFetch();
  await testPwaCapabilities();
}

function buildMarkdownSummary() {
  const lines = [
    `Data/Hora local: ${new Date().toLocaleString('pt-BR')}`,
    `URL: ${location.href}`,
    `User-Agent: ${navigator.userAgent}`,
    `Modo de exibição: ${detectDisplayMode()}`,
    '',
  ];
  for (const item of lastResults) {
    lines.push(`### ${item.title} [${item.status.toUpperCase()}]`);
    for (const d of item.details) {
      lines.push(`- ${d}`);
    }
    lines.push('');
  }
  return lines.join('\n');
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredPrompt = event;
  btnInstall.classList.remove('hidden');
});

btnInstall.addEventListener('click', async () => {
  if (!deferredPrompt) {
    return;
  }
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  btnInstall.classList.add('hidden');
});

btnRerun.addEventListener('click', () => {
  copyFeedback.textContent = '';
  runAllTests();
});

btnCopy.addEventListener('click', async () => {
  const summary = buildMarkdownSummary();
  try {
    await navigator.clipboard.writeText(summary);
    copyFeedback.textContent = 'Resumo copiado!';
  } catch {
    copyFeedback.textContent = 'Não foi possível copiar automaticamente.';
  }
});

runAllTests();
