// Utilitarios monetarios: sempre em centavos inteiros (nunca float em calculos).

const brlFormatter = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
});

/**
 * Converte texto de entrada ("12,50", "12.50", "1.234,56", "R$ 45,00", "100")
 * para centavos inteiros nao-negativos. Retorna null se invalido.
 */
export function parseMoneyToCents(raw) {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0) return null;
    return Math.round(raw * 100);
  }
  if (typeof raw !== 'string') return null;

  let s = raw.trim().replace(/^R\$\s*/i, '').replace(/\s+/g, '');
  if (!s || /^-/.test(s)) return null;

  // Permite apenas digitos, pontos e virgulas
  if (!/^[0-9.,]+$/.test(s)) return null;

  const hasComma = s.includes(',');
  const hasDot = s.includes('.');

  let intPart = '';
  let decPart = '';

  if (hasComma && hasDot) {
    const lastComma = s.lastIndexOf(',');
    const lastDot = s.lastIndexOf('.');
    if (lastComma > lastDot) {
      // Formato brasileiro: 1.234,56
      intPart = s.slice(0, lastComma).replace(/\./g, '');
      decPart = s.slice(lastComma + 1);
      if (intPart.includes(',') || decPart.includes('.')) return null;
    } else {
      // Formato americano: 1,234.56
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
      // Decimal com ponto: 12.50 ou 12.5
      intPart = parts[0];
      decPart = parts[1];
    } else if (parts.length >= 2 && parts.slice(1).every((p) => p.length === 3)) {
      // Separador de milhar com ponto: 1.234 ou 1.234.567
      intPart = parts.join('');
      decPart = '';
    } else {
      return null;
    }
  } else {
    intPart = s;
    decPart = '';
  }

  if (intPart === '' && decPart === '') return null;
  if (intPart === '') intPart = '0';
  if (!/^\d+$/.test(intPart) || (decPart !== '' && !/^\d+$/.test(decPart))) {
    return null;
  }
  if (decPart.length > 2) return null;

  const paddedDec = decPart.padEnd(2, '0');
  const cents = Number(intPart) * 100 + Number(paddedDec);
  if (!Number.isSafeInteger(cents) || cents < 0) return null;
  return cents;
}

export function formatCents(cents) {
  const safe = Number.isFinite(cents) ? Math.trunc(cents) : 0;
  return brlFormatter.format(safe / 100);
}

export function formatCentsInput(cents) {
  const safe = Math.max(0, Math.trunc(Number(cents) || 0));
  const reais = Math.floor(safe / 100);
  const rem = String(safe % 100).padStart(2, '0');
  return `${reais},${rem}`;
}

/**
 * Sanitiza digitacao em tempo real: aceita apenas digitos, virgula e ponto.
 * Impede letras/simbolos e limita a 2 casas decimais apos a virgula.
 */
export function sanitizeMoneyInput(raw) {
  let s = String(raw || '').replace(/[^0-9.,]/g, '');
  // Se houver virgula, permite apenas uma e no maximo 2 casas apos ela
  const commaIdx = s.indexOf(',');
  if (commaIdx !== -1) {
    const before = s.slice(0, commaIdx).replace(/,/g, '');
    const after = s.slice(commaIdx + 1).replace(/[.,]/g, '').slice(0, 2);
    s = `${before},${after}`;
  } else {
    // Se nao houver virgula e houver um unico ponto com ate 2 digitos no final, mantem
    const dots = s.split('.');
    if (dots.length === 2 && dots[1].length > 2 && dots[1].length !== 3) {
      s = `${dots[0]}.${dots[1].slice(0, 2)}`;
    }
  }
  return s;
}

export function attachMoneyInputFilter(inputEl) {
  inputEl.addEventListener('beforeinput', (e) => {
    if (e.data && /[^0-9.,]/.test(e.data)) {
      e.preventDefault();
    }
  });
  inputEl.addEventListener('input', () => {
    const clean = sanitizeMoneyInput(inputEl.value);
    if (inputEl.value !== clean) {
      inputEl.value = clean;
    }
  });
}
