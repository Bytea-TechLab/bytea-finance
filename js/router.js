// Roteador por hash (#/dashboard, #/lancamentos, #/lancar, #/resumos, #/metas, #/ajustes, #/login).

const routes = new Map();
let onRouteChangeCb = null;

export function registerRoute(path, handler) {
  routes.set(path, handler);
}

export function getCurrentRoute() {
  const raw = (location.hash || '#/dashboard').replace(/^#/, '');
  const [path, queryStr] = raw.split('?');
  const params = new URLSearchParams(queryStr || '');
  return { path: path || '/dashboard', params };
}

export function navigate(path) {
  const target = path.startsWith('#') ? path : `#${path}`;
  if (location.hash === target) {
    dispatchCurrentRoute();
  } else {
    location.hash = target;
  }
}

export function dispatchCurrentRoute() {
  if (onRouteChangeCb) {
    onRouteChangeCb(getCurrentRoute(), routes);
  }
}

export function startRouter(onChange) {
  onRouteChangeCb = onChange;
  window.addEventListener('hashchange', dispatchCurrentRoute);
  dispatchCurrentRoute();
}
