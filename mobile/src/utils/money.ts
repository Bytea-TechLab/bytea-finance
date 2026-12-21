// Utilitarios monetarios em centavos inteiros (paridade exata com js/util/money.js).

export const MAX_AMOUNT_CENTS = 99999999999;

export function parseMoneyToCents(raw: string | number): number | null {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0) return null;
    return Math.round(raw * 100);
  }
  if (typeof raw !== 'string') return null;

  const s = raw.trim().replace(/^R\$\s*/i, '').replace(/\s+/g, '');
  if (!s || /^-/.test(s) || !/^[0-9.,]+$/.test(s)) return null;

  const hasComma = s.includes(',');
  const hasDot = s.includes('.');
  let intPart = '';
  let decPart = '';

  if (hasComma && hasDot) {
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    if (lastComma > lastDot) {
      intPart = s.slice(0, lastComma).replace(/\./g, '');
      decPart = s.slice(lastComma + 1);
      if (intPart.includes(',') || decPart.includes('.')) return null;
    } else {
      intPart = s.slice(0, lastDot).replace(/,/g, '');
      decPart = s.slice(lastDot + 1);
      if (intPart.includes('.') || decPart.includes(',')) return null;
    }
  } else if (hasComma) {
    const parts = s.split(',');
    if (parts.length > 2) return null;
    intPart = parts[0];
    decPart = parts[1] ?? '';
  } else if (hasDot) {
    const parts = s.split('.');
    if (parts.length === 2 && parts[1].length <= 2) {
      intPart = parts[0];
      decPart = parts[1];
    } else if (parts.length >= 2 && parts.slice(1).every((p) => p.length === 3)) {
      intPart = parts.join('');
      decPart = '';
    } else {
      return null;
    }
  } else {
    intPart = s;
  }

  if (intPart === '' && decPart === '') return null;
  if (intPart === '') intPart = '0';
  if (!/^\d+$/.test(intPart) || (decPart !== '' && !/^\d+$/.test(decPart))) return null;
  if (decPart.length > 2) return null;

  const paddedDec = decPart.padEnd(2, '0');
  const cents = Number(intPart) * 100 + Number(paddedDec);
  if (!Number.isSafeInteger(cents) || cents < 0) return null;
  return cents;
}

export function formatCents(cents: number): string {
  const safe = Number.isFinite(cents) ? Math.trunc(cents) : 0;
  const negative = safe < 0;
  const abs = Math.abs(safe);
  const reais = Math.floor(abs / 100);
  const dec = String(abs % 100).padStart(2, '0');
  const reaisStr = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${negative ? '-' : ''}R$ ${reaisStr},${dec}`;
}

export function formatCentsInput(cents: number): string {
  const safe = Math.max(0, Math.trunc(Number(cents) || 0));
  const reais = Math.floor(safe / 100);
  const dec = String(safe % 100).padStart(2, '0');
  return `${reais},${dec}`;
}

export function sanitizeMoneyInput(raw: string): string {
  let s = String(raw || '').replace(/[^0-9.,]/g, '');
  const commaIdx = s.indexOf(',');
  if (commaIdx !== -1) {
    const before = s.slice(0, commaIdx).replace(/,/g, '');
    const after = s.slice(commaIdx + 1).replace(/[.,]/g, '').slice(0, 2);
    s = `${before},${after}`;
  } else {
    const dots = s.split('.');
    if (dots.length === 2 && dots[1].length > 2 && dots[1].length !== 3) {
      s = `${dots[0]}.${dots[1].slice(0, 2)}`;
    }
  }
  return s;
}
