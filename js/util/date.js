// Utilitarios de data local (YYYY-MM-DD).
// PROIBIDO usar new Date('YYYY-MM-DD') para exibicao (converte para UTC e desloca o dia).

const MONTH_NAMES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

const MONTH_SHORT = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
];

export function pad2(n) {
  return String(n).padStart(2, '0');
}

export function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonthNumber(year, month) {
  const table = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return table[month - 1] || 30;
}

export function daysInMonth(ym) {
  const match = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(ym || ''));
  if (!match) return 30;
  return daysInMonthNumber(Number(match[1]), Number(match[2]));
}

export function isValidDateStr(str) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(str || ''));
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12) return false;
  const maxD = daysInMonthNumber(y, mo);
  return d >= 1 && d <= maxD;
}

export function parseDateParts(str) {
  if (!isValidDateStr(str)) return null;
  const [y, m, d] = str.split('-').map(Number);
  return { year: y, month: m, day: d };
}

export function todayLocal(nowDate = new Date()) {
  const y = nowDate.getFullYear();
  const m = pad2(nowDate.getMonth() + 1);
  const d = pad2(nowDate.getDate());
  return `${y}-${m}-${d}`;
}

export function currentMonthKey(nowDate = new Date()) {
  return todayLocal(nowDate).slice(0, 7);
}

export function monthKey(dateStr) {
  return String(dateStr || '').slice(0, 7);
}

export function shiftMonth(ym, delta) {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(ym || ''));
  if (!m) return currentMonthKey();
  const total = Number(m[1]) * 12 + (Number(m[2]) - 1) + Number(delta);
  const newYear = Math.floor(total / 12);
  const newMonth = (total % 12 + 12) % 12 + 1;
  return `${String(newYear).padStart(4, '0')}-${pad2(newMonth)}`;
}

export function monthLabel(ym) {
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec(String(ym || ''));
  if (!m) return String(ym || '');
  const name = MONTH_NAMES[Number(m[2]) - 1];
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} de ${m[1]}`;
}

export function monthShortLabel(monthNum) {
  return MONTH_SHORT[monthNum - 1] || '';
}

export function formatDateBr(dateStr) {
  const parts = parseDateParts(dateStr);
  if (!parts) return String(dateStr || '');
  return `${pad2(parts.day)}/${pad2(parts.month)}/${parts.year}`;
}

export function formatDayHeader(dateStr) {
  const parts = parseDateParts(dateStr);
  if (!parts) return String(dateStr || '');
  const localDate = new Date(parts.year, parts.month - 1, parts.day);
  const weekday = localDate.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
  return `${weekday}, ${pad2(parts.day)} de ${MONTH_SHORT[parts.month - 1].toLowerCase()}`;
}

/**
 * Aceita YYYY-MM-DD ou DD/MM/YYYY e devolve YYYY-MM-DD valido ou null.
 */
export function parseFlexibleDate(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim();
  if (isValidDateStr(s)) return s;

  const br = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (br) {
    const candidate = `${br[3]}-${pad2(Number(br[2]))}-${pad2(Number(br[1]))}`;
    return isValidDateStr(candidate) ? candidate : null;
  }

  // Tambem aceita ISO datetime como 2026-05-10T12:00:00Z -> pega a parte da data
  const isoPrefix = /^(\d{4}-\d{2}-\d{2})[T\s]/.exec(s);
  if (isoPrefix && isValidDateStr(isoPrefix[1])) {
    return isoPrefix[1];
  }

  return null;
}

export function formatTimeHm(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}
