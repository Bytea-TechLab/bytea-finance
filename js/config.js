// Configuracao central do front-end.
// Todos os caminhos derivam de BASE_PATH para funcionar em qualquer subpasta (ex.: /financas/).

function detectBasePath() {
  if (typeof import.meta !== 'undefined' && import.meta.url) {
    try {
      const url = new URL('../', import.meta.url);
      return url.pathname.endsWith('/') ? url.pathname : `${url.pathname}/`;
    } catch {
      return '/financas/';
    }
  }
  return '/financas/';
}

export const BASE_PATH = detectBasePath();
export const APP_NAME = 'Bytea Finance';
export const APP_VERSION = '2.0.0';
export const API_URL = `${BASE_PATH}api/index.php`;
export const MAX_AMOUNT_CENTS = 99999999999;
