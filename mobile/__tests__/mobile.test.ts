// Testes automatizados do aplicativo mobile (unitarios + integracao real contra a API PHP local).
import assert from 'node:assert/strict';
import { formatCents, parseMoneyToCents, sanitizeMoneyInput } from '../src/utils/money.ts';
import { daysInMonth, formatDateBr, isValidDateStr, shiftMonth } from '../src/utils/date.ts';
import { exportTransactionsCsv, sanitizeCsvCell } from '../src/utils/csv.ts';
import { generateUuid } from '../src/utils/uuid.ts';

let passed = 0;
async function test(name: string, fn: () => void | Promise<void>) {
  await fn();
  passed++;
  console.log(`[PASS] ${name}`);
}

const API_URL = 'http://localhost/bytea-finance/api/index.php';

async function callHttp(route: string, method: 'GET' | 'POST', body: unknown, token?: string, query: Record<string, string> = {}) {
  const qs = new URLSearchParams({ r: route, ...query }).toString();
  const headers: Record<string, string> = {};
  if (token) {
    headers['X-Auth-Token'] = token;
    headers['Authorization'] = `Bearer ${token}`;
  }
  if (method === 'POST') headers['Content-Type'] = 'application/json';
  const res = await fetch(`${API_URL}?${qs}`, {
    method,
    headers,
    body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
  });
  const data = await res.json();
  return { status: res.status, data };
}

// 1. Unitarios mobile (money, date, csv, uuid)
await test('Mobile money: centavos inteiros e bloqueio de letras', () => {
  assert.equal(parseMoneyToCents('1.234,56'), 123456);
  assert.equal(parseMoneyToCents('42.50'), 4250);
  assert.equal(parseMoneyToCents('-10,00'), null);
  assert.equal(sanitizeMoneyInput('abc99,85xyz'), '99,85');
  assert.equal(formatCents(123456), 'R$ 1.234,56');
});

await test('Mobile date: datas locais e virada de ano sem UTC shift', () => {
  assert.equal(isValidDateStr('2024-02-29'), true);
  assert.equal(isValidDateStr('2025-02-29'), false);
  assert.equal(shiftMonth('2026-12', 1), '2027-01');
  assert.equal(shiftMonth('2026-01', -1), '2025-12');
  assert.equal(daysInMonth('2024-02'), 29);
  assert.equal(formatDateBr('2026-01-01'), '01/01/2026');
});

await test('Mobile csv: protecao contra injecao de formula e BOM UTF-8', () => {
  assert.equal(sanitizeCsvCell('=SUM(A1)'), "'=SUM(A1)");
  assert.equal(sanitizeCsvCell('+100'), "'+100");
  const csv = exportTransactionsCsv(
    [
      {
        id: generateUuid(),
        type: 'expense',
        amount_cents: 1550,
        occurred_on: '2026-12-10',
        category_id: null,
        payment_method_id: null,
        description: '=CMD()',
        notes: null,
        created_at: 1,
        updated_at: 1,
        client_updated_at: 1,
        deleted_at: null,
      },
    ],
    [],
    []
  );
  assert.ok(csv.startsWith('\uFEFF'));
  assert.ok(csv.includes("'=CMD()"));
});

// 2. Integracao real Web <-> Mobile contra API PHP local
const email = `mob_int_${Date.now()}@teste.local`;
const pass = 'Senha Móbile! @# 🚀';
let tokenMobile = '';

await test('Integracao: cadastro pelo site e login no mobile com senha Unicode/emoji', async () => {
  const regWeb = await callHttp('auth/register', 'POST', {
    name: 'Integração Web+Mobile',
    email,
    password: pass,
    device_label: 'Web Browser',
  });
  assert.equal(regWeb.status, 201);

  const loginMob = await callHttp('auth/login', 'POST', {
    email,
    password: pass,
    device_label: 'Bytea Finance Mobile (android)',
  });
  assert.equal(loginMob.status, 200);
  tokenMobile = loginMob.data.token;
  assert.ok(tokenMobile.length >= 32);
});

await test('Integracao: sync do mobile + calculo autoritativo stats/monthly e stats/yearly no servidor', async () => {
  const now = Date.now();
  const pmId = generateUuid();
  const catId = generateUuid();
  const txInc = generateUuid();
  const txExp = generateUuid();

  const syncRes = await callHttp(
    'sync',
    'POST',
    {
      device_id: generateUuid(),
      cursors: {},
      push: {
        payment_methods: [
          {
            id: pmId,
            name: 'Pix Mobile',
            type: 'pix',
            color: '#14b8a6',
            sort_order: 0,
            archived: 0,
            created_at: now,
            client_updated_at: now,
            deleted_at: null,
          },
        ],
        categories: [
          {
            id: catId,
            name: 'Mercado',
            kind: 'expense',
            parent_id: null,
            color: '#f97316',
            sort_order: 0,
            archived: 0,
            created_at: now,
            client_updated_at: now,
            deleted_at: null,
          },
        ],
        transactions: [
          {
            id: txInc,
            type: 'income',
            amount_cents: 450000,
            occurred_on: '2026-12-01',
            category_id: null,
            payment_method_id: null,
            description: 'Salário',
            notes: null,
            created_at: now,
            client_updated_at: now,
            deleted_at: null,
          },
          {
            id: txExp,
            type: 'expense',
            amount_cents: 12345,
            occurred_on: '2026-12-10',
            category_id: catId,
            payment_method_id: pmId,
            description: 'Compra Mobile',
            notes: null,
            created_at: now,
            client_updated_at: now,
            deleted_at: null,
          },
        ],
      },
    },
    tokenMobile
  );
  assert.equal(syncRes.status, 200);
  assert.equal(syncRes.data.push_result.transactions.applied.length, 2);

  const stMonthly = await callHttp('stats/monthly', 'GET', null, tokenMobile, { month: '2026-12' });
  assert.equal(stMonthly.status, 200);
  assert.equal(stMonthly.data.income_cents, 450000);
  assert.equal(stMonthly.data.expense_cents, 12345);
  assert.equal(stMonthly.data.balance_cents, 437655);

  const stYearly = await callHttp('stats/yearly', 'GET', null, tokenMobile, { year: '2026' });
  assert.equal(stYearly.status, 200);
  assert.equal(stYearly.data.total_balance_cents, 437655);
});

await test('Integracao: auth/refresh rotaciona token e account/delete limpa conta de teste', async () => {
  const ref = await callHttp('auth/refresh', 'POST', { device_label: 'Bytea Finance Mobile (android)' }, tokenMobile);
  assert.equal(ref.status, 200);
  const newToken = ref.data.token;
  assert.notEqual(newToken, tokenMobile);

  const oldCheck = await callHttp('auth/me', 'GET', null, tokenMobile);
  assert.equal(oldCheck.status, 401);

  const del = await callHttp('account/delete', 'POST', { password: pass }, newToken);
  assert.equal(del.status, 200);
});

console.log(`\nResumo Mobile (unitarios + integracao real): ${passed} passaram.`);
