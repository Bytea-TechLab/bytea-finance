// Bootstrap principal do aplicativo (ES modules, offline-first).
import { APP_NAME, BASE_PATH } from './config.js';
import { getSessionValue, setSessionValue } from './db.js';
import { login, restoreSessionOffline } from './auth.js';
import { enterDemoMode, exitDemoMode } from './demo.js';
import { initSyncTriggers, syncNow } from './sync.js';
import { getState, setState, subscribe } from './store.js';
import { getCurrentRoute, navigate, registerRoute, startRouter } from './router.js';
import { clear, el, svgIcon } from './util/dom.js';
import { currentMonthKey, formatTimeHm } from './util/date.js';
import { renderLoginScreen } from './ui/screens/login.js';
import { renderDashboardScreen } from './ui/screens/dashboard.js';
import { renderTransactionsScreen } from './ui/screens/transactions.js';
import { renderAddScreen } from './ui/screens/add.js';
import { renderSummariesScreen } from './ui/screens/summaries.js';
import { renderBudgetsScreen } from './ui/screens/budgets.js';
import { renderSettingsScreen } from './ui/screens/settings.js';
import { destroyAllCharts } from './ui/charts.js';
import { openModal } from './ui/modal.js';
import { showToast } from './ui/toast.js';

const appRoot = document.getElementById('app');
let swWaitingWorker = null;
let iosHintDismissed = false;
let lastRenderedRouteKey = null;

function applyTheme(theme) {
  if (theme === 'dark' || theme === 'light' || theme === 'auto') {
    document.documentElement.setAttribute('data-theme', theme);
  } else {
    document.documentElement.setAttribute('data-theme', 'light');
  }
}

function isStandaloneMode() {
  return (
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
    window.navigator.standalone === true
  );
}

function isIosSafari() {
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/i.test(ua) && /Safari/i.test(ua) && !/CriOS|FxiOS|EdgiOS/i.test(ua);
}

function formatSyncStatus(st) {
  if (st.mode === 'demo') return { text: 'Demo offline', cls: 'pill' };
  if (st.syncStatus === 'auth_expired') return { text: 'Sessão expirada', cls: 'pill pill-danger' };
  if (st.syncStatus === 'syncing') return { text: st.syncProgress || 'Sincronizando…', cls: 'pill' };
  if (!st.online || st.syncStatus === 'offline') {
    return {
      text: st.pendingCount > 0 ? `Offline • ${st.pendingCount} pend.` : 'Offline',
      cls: 'pill pill-warn',
    };
  }
  if (st.syncStatus === 'error') {
    return { text: 'Erro de sync', cls: 'pill pill-danger' };
  }
  if (st.pendingCount > 0) {
    return { text: `${st.pendingCount} pendente(s)`, cls: 'pill pill-warn' };
  }
  if (st.lastSyncAt) {
    return { text: `Sincronizado às ${formatTimeHm(st.lastSyncAt)}`, cls: 'pill pill-ok' };
  }
  return { text: 'Online', cls: 'pill pill-ok' };
}

function openReloginModal() {
  const st = getState();
  const emailInput = el('input', {
    className: 'input',
    type: 'email',
    required: true,
    value: st.user?.email || '',
  });
  const passInput = el('input', { className: 'input', type: 'password', required: true });
  const errBox = el('div', { className: 'error-box hidden' });

  const modal = openModal({
    title: 'Sessão expirada — entrar novamente',
    contentNode: el(
      'form',
      {
        className: 'stack',
        onSubmit: async (e) => {
          e.preventDefault();
          errBox.classList.add('hidden');
          try {
            await login({ email: emailInput.value.trim(), password: passInput.value });
            modal.close();
            showToast('Sessão restaurada! Sincronizando…');
            syncNow().catch(() => {});
          } catch (err) {
            errBox.textContent = err instanceof Error ? err.message : 'Erro ao entrar.';
            errBox.classList.remove('hidden');
          }
        },
      },
      [
        el('p', {
          className: 'muted text-sm',
          text: 'Seus dados locais continuam salvos. Entre de novo para retomar a sincronização.',
        }),
        errBox,
        el('div', { className: 'field' }, [el('label', { text: 'E-mail' }), emailInput]),
        el('div', { className: 'field' }, [el('label', { text: 'Senha' }), passInput]),
        el('button', { type: 'submit', className: 'btn btn-primary', text: 'Entrar e sincronizar' }),
      ]
    ),
  });
}

// --- Shell (banners, cabecalho, area principal, navegacao) ---
let bannersHost = null;
let desktopNavHost = null;
let syncPillNode = null;
let mainHost = null;
let navHost = null;

function ensureShell(showNav) {
  appRoot.className = showNav ? 'app-shell with-nav' : 'app-shell';
  if (!mainHost) {
    bannersHost = el('div', { id: 'banners-host' });
    desktopNavHost = el('nav', { className: 'desktop-nav', 'aria-label': 'Navegação principal' });
    syncPillNode = el('button', {
      type: 'button',
      className: 'pill',
      id: 'sync-status-pill',
      title: 'Status da sincronização',
      onClick: () => {
        const st = getState();
        if (st.mode === 'auth') {
          if (st.syncStatus === 'auth_expired') {
            openReloginModal();
          } else {
            syncNow().catch(() => {});
          }
        }
      },
    });

    const header = el('header', { className: 'app-header' }, [
      el('div', { className: 'app-header-inner' }, [
        el('a', { href: '#/dashboard', className: 'brand-mark' }, [
          el('img', {
            src: './assets/icons/icon-192.png',
            alt: APP_NAME,
            className: 'brand-logo-img',
            width: '36',
            height: '36',
          }),
          el('span', { className: 'brand-wordmark' }, [
            el('strong', { text: 'BYTEA' }),
            ' ',
            el('span', { className: 'brand-accent', text: 'FINANCE' }),
          ]),
        ]),
        desktopNavHost,
        el('div', { className: 'header-actions' }, [syncPillNode]),
      ]),
    ]);

    mainHost = el('main', { className: 'app-main', id: 'main-content' });
    navHost = el('nav', { className: 'app-nav', 'aria-label': 'Navegação mobile' });

    appRoot.appendChild(bannersHost);
    appRoot.appendChild(header);
    appRoot.appendChild(mainHost);
    appRoot.appendChild(navHost);
  }

  navHost.classList.toggle('hidden', !showNav);
  desktopNavHost.classList.toggle('hidden', !showNav);
  syncPillNode.classList.toggle('hidden', !showNav);
  updateBannersAndStatus();
  updateNavHighlight();
}

function updateBannersAndStatus() {
  if (!bannersHost || !syncPillNode) return;
  const st = getState();

  const statusInfo = formatSyncStatus(st);
  syncPillNode.className = statusInfo.cls;
  syncPillNode.textContent = statusInfo.text;

  clear(bannersHost);

  // Mostra apenas 1 faixa compacta por vez para manter a interface limpa
  if (st.mode === 'auth' && st.syncStatus === 'auth_expired') {
    bannersHost.appendChild(
      el('div', { className: 'banner banner-danger banner-compact', id: 'auth-expired-banner' }, [
        el('span', { text: 'Sessão expirada — entre de novo para sincronizar.' }),
        el('button', {
          type: 'button',
          className: 'btn btn-sm btn-primary',
          text: 'Entrar',
          onClick: openReloginModal,
        }),
      ])
    );
    return;
  }

  if (st.swUpdateAvailable) {
    bannersHost.appendChild(
      el('div', { className: 'banner banner-info banner-compact', id: 'sw-update-banner' }, [
        el('span', { text: 'Nova versão disponível.' }),
        el('button', {
          type: 'button',
          className: 'btn btn-sm btn-primary',
          text: 'Atualizar',
          onClick: () => {
            if (swWaitingWorker) {
              swWaitingWorker.postMessage({ type: 'SKIP_WAITING' });
            } else {
              location.reload();
            }
          },
        }),
      ])
    );
    return;
  }

  if (st.mode === 'demo') {
    bannersHost.appendChild(
      el('div', { className: 'banner banner-demo banner-compact', id: 'demo-banner' }, [
        el('span', { text: 'Modo demonstração — dados fictícios' }),
        el('div', { className: 'row' }, [
          el('button', {
            type: 'button',
            className: 'btn btn-sm',
            text: 'Resetar',
            onClick: async () => {
              await enterDemoMode({ reset: true });
              showToast('Demo restaurada.');
              renderActiveRoute(true);
            },
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-sm',
            text: 'Sair',
            onClick: async () => {
              await exitDemoMode();
              navigate('/login');
            },
          }),
        ]),
      ])
    );
    return;
  }

  if (st.installPromptEvent) {
    bannersHost.appendChild(
      el('div', { className: 'banner banner-info banner-compact', id: 'install-banner' }, [
        el('span', { text: 'Instale o app na tela inicial.' }),
        el('div', { className: 'row' }, [
          el('button', {
            type: 'button',
            className: 'btn btn-sm btn-primary',
            text: 'Instalar',
            onClick: async () => {
              const ev = getState().installPromptEvent;
              if (!ev) return;
              ev.prompt();
              await ev.userChoice;
              setState({ installPromptEvent: null });
            },
          }),
          el('button', {
            type: 'button',
            className: 'btn btn-sm btn-ghost',
            text: 'Fechar',
            onClick: () => setState({ installPromptEvent: null }),
          }),
        ]),
      ])
    );
  } else if (isIosSafari() && !isStandaloneMode() && !iosHintDismissed && st.mode === 'auth') {
    bannersHost.appendChild(
      el('div', { className: 'banner banner-info banner-compact', id: 'ios-install-banner' }, [
        el('span', { text: 'iPhone: Compartilhar → Adicionar à Tela de Início.' }),
        el('button', {
          type: 'button',
          className: 'btn btn-sm btn-ghost',
          text: 'OK',
          onClick: async () => {
            iosHintDismissed = true;
            await setSessionValue('ios_hint_dismissed', true);
            updateBannersAndStatus();
          },
        }),
      ])
    );
  }
}

const NAV_ITEMS = [
  { path: '/dashboard', label: 'Início', icon: 'home' },
  { path: '/lancamentos', label: 'Lançamentos', icon: 'list' },
  { path: '/lancar', label: 'Lançar', icon: 'plus', primary: true },
  { path: '/resumos', label: 'Resumos', icon: 'chart' },
  { path: '/ajustes', label: 'Ajustes', icon: 'settings' },
];

let mobileNavLinks = [];
let desktopNavLinks = [];

function initNavItemsIfNeeded() {
  if (!navHost || mobileNavLinks.length > 0) return;

  navHost.appendChild(el('span', { className: 'nav-sliding-pill', 'aria-hidden': 'true' }));

  mobileNavLinks = NAV_ITEMS.map((item) => {
    const iconNode = item.primary
      ? el('span', { className: 'nav-icon-wrap' }, [svgIcon(item.icon)])
      : svgIcon(item.icon);
    const link = el(
      'a',
      {
        href: `#${item.path}`,
        className: `nav-item${item.primary ? ' nav-item-primary' : ''}`,
      },
      [iconNode, el('span', { text: item.label })]
    );
    navHost.appendChild(link);
    return { item, link };
  });

  if (desktopNavHost) {
    desktopNavHost.appendChild(el('span', { className: 'desktop-sliding-pill', 'aria-hidden': 'true' }));
    desktopNavLinks = NAV_ITEMS.filter((i) => !i.primary).map((item) => {
      const link = el('a', {
        href: `#${item.path}`,
        className: 'desktop-nav-item',
        text: item.label,
      });
      desktopNavHost.appendChild(link);
      return { item, link };
    });
  }
}

function updateNavHighlight() {
  if (!navHost) return;
  initNavItemsIfNeeded();

  const { path } = getCurrentRoute();
  let activeIndex = 0;

  mobileNavLinks.forEach(({ item, link }, idx) => {
    const isActive = path === item.path || (item.path === '/ajustes' && path === '/metas');
    if (isActive) activeIndex = idx;
    link.classList.toggle('active', isActive);
  });

  navHost.dataset.activeIndex = String(activeIndex);

  let desktopIdx = 0;
  desktopNavLinks.forEach(({ item, link }, idx) => {
    const isActive = path === item.path || (item.path === '/ajustes' && path === '/metas');
    if (isActive) desktopIdx = idx;
    link.classList.toggle('active', isActive);
  });
  if (desktopNavHost) {
    desktopNavHost.dataset.activeIndex = String(desktopIdx);
  }
}

async function renderActiveRoute(force = false) {
  const st = getState();
  const { path, params } = getCurrentRoute();

  if (!st.mode && path !== '/login') {
    navigate('/login');
    return;
  }
  if (st.mode && path === '/login') {
    navigate('/dashboard');
    return;
  }

  const routeKey = `${st.mode}:${path}:${params.toString()}:${st.dataVersion}`;
  if (!force && routeKey === lastRenderedRouteKey) {
    updateNavHighlight();
    return;
  }
  lastRenderedRouteKey = routeKey;

  const isAuthScreen = path === '/login';
  ensureShell(!isAuthScreen);
  destroyAllCharts();

  if (path === '/login') {
    renderLoginScreen(mainHost, {
      onAuthenticated: async () => {
        await syncNow({ isInitialPull: true });
      },
    });
    return;
  }

  if (path === '/dashboard') {
    await renderDashboardScreen(mainHost);
  } else if (path === '/lancamentos') {
    await renderTransactionsScreen(mainHost);
  } else if (path === '/lancar') {
    await renderAddScreen(mainHost, { params });
  } else if (path === '/resumos') {
    await renderSummariesScreen(mainHost);
  } else if (path === '/metas') {
    await renderBudgetsScreen(mainHost);
  } else if (path === '/ajustes') {
    await renderSettingsScreen(mainHost, { applyTheme });
  } else {
    navigate('/dashboard');
  }
}

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.register(`${BASE_PATH}sw.js`, { scope: BASE_PATH });
    const markWaiting = (worker) => {
      if (worker && navigator.serviceWorker.controller) {
        swWaitingWorker = worker;
        setState({ swUpdateAvailable: true });
      }
    };

    if (reg.waiting) {
      markWaiting(reg.waiting);
    }
    reg.addEventListener('updatefound', () => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener('statechange', () => {
        if (installing.state === 'installed') {
          markWaiting(installing);
        }
      });
    });

    // Forca checagem imediata de nova versao do SW ao abrir o app
    reg.update().catch(() => {});

    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return;
      refreshing = true;
      location.reload();
    });
  } catch {
    // Em contextos sem HTTPS (exceto localhost) o SW pode nao registrar
  }
}

async function bootstrap() {
  document.title = APP_NAME;

  const savedTheme = (await getSessionValue('theme', 'light')) || 'light';
  iosHintDismissed = Boolean(await getSessionValue('ios_hint_dismissed', false));
  setState({
    theme: savedTheme,
    currentMonth: currentMonthKey(),
    currentYear: new Date().getFullYear(),
  });
  applyTheme(savedTheme);

  // Pede armazenamento persistente sem insistir se negado
  if (navigator.storage && navigator.storage.persist) {
    navigator.storage.persist().catch(() => {});
  }

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    setState({ installPromptEvent: event });
  });

  await restoreSessionOffline();
  initSyncTriggers();
  registerServiceWorker();

  let prevDataVersion = getState().dataVersion;
  subscribe((next) => {
    updateBannersAndStatus();
    // Re-renderiza tela atual se dados mudaram (ex.: apos sync concluir), exceto na tela de formulario /lancar
    if (next.dataVersion !== prevDataVersion) {
      prevDataVersion = next.dataVersion;
      const { path } = getCurrentRoute();
      if (path !== '/lancar' && path !== '/login') {
        renderActiveRoute(true);
      }
    }
  });

  registerRoute('/login', () => {});
  startRouter(() => {
    renderActiveRoute(true);
  });

  // Sincroniza ao abrir o app se estiver autenticado e online
  if (getState().mode === 'auth' && navigator.onLine) {
    syncNow().catch(() => {});
  }
}

bootstrap();
