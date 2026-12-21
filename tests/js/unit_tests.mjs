// Testes unitarios de money.js e date.js (Etapa F2)
import assert from 'node:assert/strict';
import { formatCents, formatCentsInput, parseMoneyToCents, sanitizeMoneyInput } from '../../js/util/money.js';
import {
  daysInMonth,
  formatDateBr,
  isValidDateStr,
  monthKey,
  parseFlexibleDate,
  shiftMonth,
  todayLocal,
} from '../../js/util/date.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`[PASS] ${name}`);
}

// --- money.js ---
test('money: aceita virgula (12,50 -> 1250)', () => {
  assert.equal(parseMoneyToCents('12,50'), 1250);
  assert.equal(parseMoneyToCents('0,05'), 5);
  assert.equal(parseMoneyToCents('12,5'), 1250);
});

test('money: aceita ponto decimal (12.50 -> 1250)', () => {
  assert.equal(parseMoneyToCents('12.50'), 1250);
  assert.equal(parseMoneyToCents('0.99'), 99);
});

test('money: aceita formato brasileiro com milhar (1.234,56 -> 123456)', () => {
  assert.equal(parseMoneyToCents('1.234,56'), 123456);
  assert.equal(parseMoneyToCents('R$ 12.345,67'), 1234567);
  assert.equal(parseMoneyToCents('1.000'), 100000);
});

test('money: rejeita negativos, letras e 3 casas decimais', () => {
  assert.equal(parseMoneyToCents('-10,00'), null);
  assert.equal(parseMoneyToCents('abc'), null);
  assert.equal(parseMoneyToCents('12,345'), null);
  assert.equal(parseMoneyToCents(''), null);
});

test('money: formata BRL e input corretamente', () => {
  assert.match(formatCents(123456), /1\.234,56/);
  assert.equal(formatCentsInput(1250), '12,50');
  assert.equal(formatCentsInput(5), '0,05');
});

test('money: sanitizeMoneyInput bloqueia letras e limita 2 decimais', () => {
  assert.equal(sanitizeMoneyInput('s'), '');
  assert.equal(sanitizeMoneyInput('abc12,50xyz'), '12,50');
  assert.equal(sanitizeMoneyInput('12,345'), '12,34');
  assert.equal(sanitizeMoneyInput('1.234,56'), '1.234,56');
});

// --- date.js ---
test('date: validacao rigorosa (inclui ano bissexto)', () => {
  assert.equal(isValidDateStr('2024-02-29'), true);
  assert.equal(isValidDateStr('2025-02-29'), false);
  assert.equal(isValidDateStr('2026-04-31'), false);
  assert.equal(isValidDateStr('2026-12-31'), true);
});

test('date: virada de mes e ano com shiftMonth', () => {
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2026-03', -3), '2025-12');
  assert.equal(shiftMonth('2026-10', 4), '2027-02');
});

test('date: formatDateBr nao desloca o dia por fuso horario', () => {
  // Em Sao Paulo (UTC-3), new Date('2026-01-01') viraria 31/12/2025.
  // Nossa funcao manipula partes puras sem UTC.
  assert.equal(formatDateBr('2026-01-01'), '01/01/2026');
  assert.equal(formatDateBr('2026-12-31'), '31/12/2026');
  assert.equal(monthKey('2026-01-01'), '2026-01');
});

test('date: daysInMonth e parseFlexibleDate', () => {
  assert.equal(daysInMonth('2024-02'), 29);
  assert.equal(daysInMonth('2026-02'), 28);
  assert.equal(parseFlexibleDate('05/03/2026'), '2026-03-05');
  assert.equal(parseFlexibleDate('2026-03-05'), '2026-03-05');
  assert.equal(parseFlexibleDate('31/02/2026'), null);
  assert.match(todayLocal(new Date(2026, 0, 5)), /^2026-01-05$/);
});

console.log(`\nResumo F2 unitarios: ${passed} passaram.`);
