<?php
declare(strict_types=1);

// Suite de testes da Etapa F1 (PHP CLI, sem Composer).
// Usa um banco dedicado (bytea_finance_test) recriado do zero a cada execucao.

require_once dirname(__DIR__, 2) . '/api/bootstrap.php';

Response::$testMode = true;

$testDbName = 'bytea_finance_test';
$config = [
    'env' => 'development',
    'db' => [
        'host' => '127.0.0.1',
        'port' => 3306,
        'name' => $testDbName,
        'user' => 'root',
        'pass' => '',
    ],
    'registration_open' => true,
    'max_amount_cents' => 99999999999,
    'max_body_bytes' => 1048576,
    'max_sync_batch' => 500,
    'token_ttl_days' => 90,
    'max_tokens_per_user' => 10,
];

// Cria banco de teste limpo e importa schema.sql
$adminPdo = new PDO('mysql:host=127.0.0.1;port=3306;charset=utf8mb4', 'root', '', [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
]);
$adminPdo->exec("DROP DATABASE IF EXISTS `$testDbName`");
$adminPdo->exec("CREATE DATABASE `$testDbName` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
$adminPdo = null;

$pdo = new PDO("mysql:host=127.0.0.1;port=3306;dbname=$testDbName;charset=utf8mb4", 'root', '', [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES => false,
]);

$schemaSql = file_get_contents(dirname(__DIR__, 2) . '/database/schema.sql');
$pdo->exec($schemaSql);

$passed = 0;
$failed = 0;

function assertTrue(bool $cond, string $label): void
{
    global $passed, $failed;
    if ($cond) {
        $passed++;
        echo "[PASS] $label\n";
    } else {
        $failed++;
        echo "[FAIL] $label\n";
    }
}

function uuid4(): string
{
    $data = random_bytes(16);
    $data[6] = chr((ord($data[6]) & 0x0f) | 0x40);
    $data[8] = chr((ord($data[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($data), 4));
}

function callApi(string $route, string $method, ?array $body, ?string $token = null, ?int $nowMs = null, ?string $rawOverride = null, array $query = [], bool $useBearer = false): array
{
    global $pdo, $config;
    $_SERVER['REMOTE_ADDR'] = '127.0.0.1';
    unset($_SERVER['HTTP_X_AUTH_TOKEN'], $_SERVER['HTTP_AUTHORIZATION']);
    if ($token !== null) {
        if ($useBearer) {
            $_SERVER['HTTP_AUTHORIZATION'] = 'Bearer ' . $token;
        } else {
            $_SERVER['HTTP_X_AUTH_TOKEN'] = $token;
        }
    }

    $raw = $rawOverride !== null ? $rawOverride : ($body !== null ? json_encode($body) : '');
    $ct = $method === 'POST' ? 'application/json' : null;

    try {
        dispatchApiRequest($route, $method, $raw, $ct, $pdo, $config, $nowMs, $query);
        return ['status' => 500, 'body' => ['ok' => false, 'error' => 'no_response']];
    } catch (ApiHaltedException $e) {
        return ['status' => $e->status, 'body' => $e->payload];
    }
}

$t0 = 1760000000000;

// 1. Cadastro, login, me, logout, token revogado falha
$regA = callApi('auth/register', 'POST', [
    'name' => 'Usuario A',
    'email' => 'a@teste.local',
    'password' => 'senhaSegura123',
    'device_label' => 'CLI A',
], null, $t0);
assertTrue($regA['status'] === 201 && !empty($regA['body']['token']), '1.1 Cadastro usuario A');
$tokenA = $regA['body']['token'];

$meA = callApi('auth/me', 'GET', null, $tokenA, $t0 + 100);
assertTrue($meA['status'] === 200 && $meA['body']['user']['email'] === 'a@teste.local', '1.2 auth/me com token valido');

$logoutA = callApi('auth/logout', 'POST', [], $tokenA, $t0 + 200);
assertTrue($logoutA['status'] === 200, '1.3 auth/logout');

$meAfterLogout = callApi('auth/me', 'GET', null, $tokenA, $t0 + 300);
assertTrue($meAfterLogout['status'] === 401, '1.4 Token revogado falha com 401');

$loginA = callApi('auth/login', 'POST', [
    'email' => 'a@teste.local',
    'password' => 'senhaSegura123',
], null, $t0 + 400);
assertTrue($loginA['status'] === 200 && !empty($loginA['body']['token']), '1.5 Login usuario A');
$tokenA = $loginA['body']['token'];

// Segunda sessao para testar change_password revogando outros tokens
$loginA2 = callApi('auth/login', 'POST', [
    'email' => 'a@teste.local',
    'password' => 'senhaSegura123',
], null, $t0 + 450);
$tokenA2 = $loginA2['body']['token'];

$chg = callApi('auth/change_password', 'POST', [
    'current_password' => 'senhaSegura123',
    'new_password' => 'novaSenha456',
], $tokenA, $t0 + 500);
assertTrue($chg['status'] === 200, '1.6 Alterar senha');
assertTrue(callApi('auth/me', 'GET', null, $tokenA2, $t0 + 550)['status'] === 401, '1.7 Alterar senha revoga outros tokens');
assertTrue(callApi('auth/me', 'GET', null, $tokenA, $t0 + 550)['status'] === 200, '1.8 Token atual permanece valido apos alterar senha');

// 2. Usuario B + isolamento total (inclusive forjando UUID de B)
$regB = callApi('auth/register', 'POST', [
    'name' => 'Usuario B',
    'email' => 'b@teste.local',
    'password' => 'senhaSeguraB123',
], null, $t0 + 600);
assertTrue($regB['status'] === 201, '2.1 Cadastro usuario B');
$tokenB = $regB['body']['token'];

$pmB = uuid4();
$catB = uuid4();
$txB = uuid4();
$syncB = callApi('sync', 'POST', [
    'device_id' => uuid4(),
    'cursors' => [],
    'push' => [
        'payment_methods' => [[
            'id' => $pmB, 'name' => 'Pix B', 'type' => 'pix', 'color' => '#22c55e',
            'sort_order' => 0, 'archived' => 0, 'created_at' => $t0 + 610, 'client_updated_at' => $t0 + 610, 'deleted_at' => null,
        ]],
        'categories' => [[
            'id' => $catB, 'name' => 'Mercado B', 'kind' => 'expense', 'parent_id' => null, 'color' => '#38bdf8',
            'sort_order' => 0, 'archived' => 0, 'created_at' => $t0 + 610, 'client_updated_at' => $t0 + 610, 'deleted_at' => null,
        ]],
        'transactions' => [[
            'id' => $txB, 'type' => 'expense', 'amount_cents' => 5000, 'occurred_on' => '2026-10-10',
            'category_id' => $catB, 'payment_method_id' => $pmB, 'description' => 'Segredo B', 'notes' => null,
            'created_at' => $t0 + 610, 'client_updated_at' => $t0 + 610, 'deleted_at' => null,
        ]],
    ],
], $tokenB, $t0 + 620);
assertTrue(
    $syncB['status'] === 200 &&
    count($syncB['body']['push_result']['transactions']['applied']) === 1,
    '2.2 Push inicial do usuario B'
);

// Usuario A tenta ler e tenta sobrescrever UUID de B + referenciar categoria/metodo de B
$syncAForge = callApi('sync', 'POST', [
    'device_id' => uuid4(),
    'cursors' => [],
    'push' => [
        'payment_methods' => [[
            'id' => $pmB, 'name' => 'Hackeado por A', 'type' => 'pix', 'color' => '#000000',
            'sort_order' => 0, 'archived' => 0, 'created_at' => $t0 + 700, 'client_updated_at' => $t0 + 99999, 'deleted_at' => null,
        ]],
        'transactions' => [[
            'id' => uuid4(), 'type' => 'expense', 'amount_cents' => 100, 'occurred_on' => '2026-10-10',
            'category_id' => $catB, 'payment_method_id' => $pmB, 'description' => 'Ref cruzada', 'notes' => null,
            'created_at' => $t0 + 700, 'client_updated_at' => $t0 + 700, 'deleted_at' => null,
        ]],
    ],
], $tokenA, $t0 + 710);
assertTrue(
    $syncAForge['status'] === 200 &&
    count($syncAForge['body']['pull']['transactions']['records']) === 0 &&
    count($syncAForge['body']['push_result']['payment_methods']['invalid']) === 1 &&
    count($syncAForge['body']['push_result']['transactions']['invalid']) === 1,
    '2.3 Isolamento: A nao le dados de B, nao sobrescreve UUID de B e nao referencia categoria/metodo de B'
);

// 3. Idempotencia e LWW (edicao antiga ignorada, exclusao mais nova vence)
$pmA = uuid4();
$catA = uuid4();
$txA = uuid4();
$batchA = [
    'device_id' => uuid4(),
    'cursors' => [],
    'push' => [
        'payment_methods' => [[
            'id' => $pmA, 'name' => 'Debito A', 'type' => 'debit', 'color' => '#38bdf8',
            'sort_order' => 0, 'archived' => 0, 'created_at' => $t0 + 1000, 'client_updated_at' => $t0 + 1000, 'deleted_at' => null,
        ]],
        'categories' => [[
            'id' => $catA, 'name' => 'Alimentacao', 'kind' => 'expense', 'parent_id' => null, 'color' => '#f59e0b',
            'sort_order' => 0, 'archived' => 0, 'created_at' => $t0 + 1000, 'client_updated_at' => $t0 + 1000, 'deleted_at' => null,
        ]],
        'transactions' => [[
            'id' => $txA, 'type' => 'expense', 'amount_cents' => 2500, 'occurred_on' => '2026-10-12',
            'category_id' => $catA, 'payment_method_id' => $pmA, 'description' => 'Almoco', 'notes' => null,
            'created_at' => $t0 + 1000, 'client_updated_at' => $t0 + 2000, 'deleted_at' => null,
        ]],
    ],
];
$s1 = callApi('sync', 'POST', $batchA, $tokenA, $t0 + 2100);
$s2 = callApi('sync', 'POST', $batchA, $tokenA, $t0 + 2200);
assertTrue(
    $s1['status'] === 200 && $s2['status'] === 200 &&
    count($s2['body']['pull']['transactions']['records']) === 1 &&
    $s2['body']['pull']['transactions']['records'][0]['amount_cents'] === 2500,
    '3.1 Sync idempotente (mesmo lote 2x)'
);

// Edicao antiga (client_updated_at menor) deve ser ignorada
$sOld = callApi('sync', 'POST', [
    'device_id' => uuid4(),
    'cursors' => [],
    'push' => [
        'transactions' => [[
            'id' => $txA, 'type' => 'expense', 'amount_cents' => 9999, 'occurred_on' => '2026-10-12',
            'category_id' => $catA, 'payment_method_id' => $pmA, 'description' => 'Versao velha', 'notes' => null,
            'created_at' => $t0 + 1000, 'client_updated_at' => $t0 + 1500, 'deleted_at' => null,
        ]],
    ],
], $tokenA, $t0 + 2300);
assertTrue(
    $sOld['body']['push_result']['transactions']['ignored'] === [$txA] &&
    $sOld['body']['pull']['transactions']['records'][0]['amount_cents'] === 2500,
    '3.2 LWW: edicao antiga nao sobrescreve nova'
);

// Exclusao mais nova vence
$sDel = callApi('sync', 'POST', [
    'device_id' => uuid4(),
    'cursors' => [],
    'push' => [
        'transactions' => [[
            'id' => $txA, 'type' => 'expense', 'amount_cents' => 2500, 'occurred_on' => '2026-10-12',
            'category_id' => $catA, 'payment_method_id' => $pmA, 'description' => 'Almoco', 'notes' => null,
            'created_at' => $t0 + 1000, 'client_updated_at' => $t0 + 3000, 'deleted_at' => $t0 + 3000,
        ]],
    ],
], $tokenA, $t0 + 3100);
assertTrue(
    $sDel['body']['push_result']['transactions']['applied'] === [$txA] &&
    $sDel['body']['pull']['transactions']['records'][0]['deleted_at'] === $t0 + 3000,
    '3.3 LWW: exclusao mais nova vence'
);

// 4. Paginacao do pull com >500 registros no MESMO updated_at
$userAId = (int) $regA['body']['user']['id'];
$sameUpdatedAt = $t0 + 5000;
$ins = $pdo->prepare(
    'INSERT INTO transactions (id, user_id, type, amount_cents, occurred_on, category_id, payment_method_id, description, notes, created_at, updated_at, client_updated_at, deleted_at)
     VALUES (?, ?, "expense", 100, "2026-10-15", ?, ?, "Paginacao", NULL, ?, ?, ?, NULL)'
);
$pdo->beginTransaction();
for ($i = 0; $i < 520; $i++) {
    $ins->execute([uuid4(), $userAId, $catA, $pmA, $sameUpdatedAt, $sameUpdatedAt, $sameUpdatedAt]);
}
$pdo->commit();

$collected = [];
$cursor = ['t' => 0, 'id' => ''];
$pages = 0;
do {
    $res = callApi('sync', 'POST', [
        'device_id' => uuid4(),
        'cursors' => ['transactions' => $cursor],
        'push' => [],
    ], $tokenA, $t0 + 6000 + $pages);
    $pullTx = $res['body']['pull']['transactions'];
    foreach ($pullTx['records'] as $r) {
        $collected[$r['id']] = true;
    }
    $cursor = $pullTx['next_cursor'];
    $hasMore = $pullTx['has_more'];
    $pages++;
} while ($hasMore && $pages < 5);

assertTrue($pages === 2 && count($collected) === 521, '4.1 Paginacao pull com 520 registros no mesmo updated_at sem pulo ou duplicacao');

// 5. Lote acima de 500 registros -> 413 e corpo > 1MB -> 413
$tooMany = [];
for ($i = 0; $i < 501; $i++) {
    $tooMany[] = ['id' => uuid4()];
}
$res501 = callApi('sync', 'POST', ['push' => ['transactions' => $tooMany]], $tokenA, $t0 + 7000);
assertTrue($res501['status'] === 413, '5.1 Lote > 500 registros retorna 413');

$bigRaw = str_repeat('a', 1048577);
$resBig = callApi('sync', 'POST', null, $tokenA, $t0 + 7010, $bigRaw);
assertTrue($resBig['status'] === 413, '5.2 Corpo > 1 MB retorna 413');

// 6. Referencia invalida + SQL injection / campos malformados
$validTxId = uuid4();
$invalidTxId = uuid4();
$resMixed = callApi('sync', 'POST', [
    'push' => [
        'transactions' => [
            [
                'id' => $invalidTxId, 'type' => 'expense', 'amount_cents' => 1000, 'occurred_on' => '2026-10-15',
                'category_id' => uuid4(), 'payment_method_id' => $pmA, 'description' => 'Cat inexistente',
                'created_at' => $t0 + 7100, 'client_updated_at' => $t0 + 7100, 'deleted_at' => null,
            ],
            [
                'id' => "'; DROP TABLE users; --", 'type' => 'expense', 'amount_cents' => -50, 'occurred_on' => '2026-02-31',
                'category_id' => null, 'payment_method_id' => null, 'description' => "Robert'); DROP TABLE transactions;--",
                'created_at' => $t0 + 7100, 'client_updated_at' => $t0 + 7100, 'deleted_at' => null,
            ],
            [
                'id' => $validTxId, 'type' => 'income', 'amount_cents' => 150000, 'occurred_on' => '2026-10-15',
                'category_id' => null, 'payment_method_id' => null, 'description' => "Salario ' OR '1'='1",
                'created_at' => $t0 + 7100, 'client_updated_at' => $t0 + 7100, 'deleted_at' => null,
            ],
        ],
    ],
], $tokenA, $t0 + 7110);
assertTrue(
    $resMixed['status'] === 200 &&
    $resMixed['body']['push_result']['transactions']['applied'] === [$validTxId] &&
    count($resMixed['body']['push_result']['transactions']['invalid']) === 2,
    '6.1 Referencia invalida e SQL injection rejeitados sem derrubar registro valido do lote'
);

// 7. Rate limit de login (5/15min por email+IP -> 6a retorna 429)
$rlTime = $t0 + 90000;
for ($i = 1; $i <= 5; $i++) {
    $r = callApi('auth/login', 'POST', ['email' => 'rl@teste.local', 'password' => 'errada123'], null, $rlTime + $i);
    assertTrue($r['status'] === 401, "7.$i Tentativa de login invalido $i/5 retorna 401 generico");
}
$r6 = callApi('auth/login', 'POST', ['email' => 'rl@teste.local', 'password' => 'errada123'], null, $rlTime + 10);
assertTrue($r6['status'] === 429, '7.6 Sexta tentativa em 15min retorna 429');

// 8. Excluir conta (senha errada falha; senha certa apaga usuario e CASCADE apaga dados)
$delWrong = callApi('account/delete', 'POST', ['password' => 'errada'], $tokenB, $t0 + 95000);
assertTrue($delWrong['status'] === 403, '8.1 Excluir conta com senha errada retorna 403');

$delOk = callApi('account/delete', 'POST', ['password' => 'senhaSeguraB123'], $tokenB, $t0 + 95100);
assertTrue($delOk['status'] === 200, '8.2 Excluir conta B com senha certa');

$cntB = (int) $pdo->query("SELECT COUNT(*) FROM transactions WHERE id = '$txB'")->fetchColumn();
assertTrue($cntB === 0, '8.3 CASCADE removeu transacoes do usuario B');

// 9. Autenticacao unificada avancada: Unicode/acentos/emojis/espacos, Bearer, refresh, expiracao, multi-dispositivo
$uniPass = "Sênha Com Espaço! @#$% 🚀🔒";
$regUni = callApi('auth/register', 'POST', [
    'name' => 'João Ação 🚀',
    'email' => 'unicode@teste.local',
    'password' => $uniPass,
    'device_label' => 'Web Browser',
], null, $t0 + 96000);
assertTrue($regUni['status'] === 201 && $regUni['body']['user']['name'] === 'João Ação 🚀', '9.1 Cadastro com acentos, espacos, simbolos e emoji');

$loginMob = callApi('auth/login', 'POST', [
    'email' => 'unicode@teste.local',
    'password' => $uniPass,
    'device_label' => 'Mobile Expo Android',
], null, $t0 + 96100);
assertTrue($loginMob['status'] === 200 && !empty($loginMob['body']['token']), '9.2 Login mobile com mesma conta criada no site (senha Unicode/emoji)');

$tokWeb = $regUni['body']['token'];
$tokMob = $loginMob['body']['token'];
assertTrue(callApi('auth/me', 'GET', null, $tokMob, $t0 + 96200, null, [], true)['status'] === 200, '9.3 Autenticacao aceita Authorization: Bearer no mobile');
assertTrue(callApi('auth/me', 'GET', null, $tokWeb, $t0 + 96200)['status'] === 200, '9.4 Sessoes simultaneas web + mobile ativas ao mesmo tempo');

// Renovacao de token (auth/refresh) rotaciona e revoga token antigo
$ref = callApi('auth/refresh', 'POST', ['device_label' => 'Mobile Expo Android'], $tokMob, $t0 + 96300);
assertTrue($ref['status'] === 200 && !empty($ref['body']['token']) && $ref['body']['token'] !== $tokMob, '9.5 auth/refresh emite novo token');
$tokMobNew = $ref['body']['token'];
assertTrue(callApi('auth/me', 'GET', null, $tokMob, $t0 + 96400)['status'] === 401, '9.6 Token antigo revogado apos auth/refresh');
assertTrue(callApi('auth/me', 'GET', null, $tokMobNew, $t0 + 96400)['status'] === 200, '9.7 Novo token valido apos auth/refresh');

// Expiracao de sessao (> 90 dias)
$after91Days = $t0 + 96400 + (91 * 86400 * 1000);
assertTrue(callApi('auth/me', 'GET', null, $tokMobNew, $after91Days)['status'] === 401, '9.8 Token expirado (>90 dias) retorna 401');

// 10. Endpoints de calculo financeiro no servidor (stats/monthly e stats/yearly) + acesso sem auth
assertTrue(callApi('stats/monthly', 'GET', null, null, $t0 + 97000, null, ['month' => '2026-10'])['status'] === 401, '10.1 stats/monthly sem auth retorna 401');

$pmU = uuid4();
$catU = uuid4();
$budDef = uuid4();
$budSpec = uuid4();
$txU1 = uuid4();
$txU2 = uuid4();
$txU3 = uuid4();
callApi('sync', 'POST', [
    'push' => [
        'payment_methods' => [[
            'id' => $pmU, 'name' => 'Pix Uni', 'type' => 'pix', 'color' => '#14b8a6',
            'sort_order' => 0, 'archived' => 0, 'created_at' => $t0 + 97010, 'client_updated_at' => $t0 + 97010, 'deleted_at' => null,
        ]],
        'categories' => [[
            'id' => $catU, 'name' => 'Alimentação', 'kind' => 'expense', 'parent_id' => null, 'color' => '#f97316',
            'sort_order' => 0, 'archived' => 0, 'created_at' => $t0 + 97010, 'client_updated_at' => $t0 + 97010, 'deleted_at' => null,
        ]],
        'budgets' => [
            ['id' => $budDef, 'category_id' => $catU, 'month' => null, 'amount_cents' => 100000, 'created_at' => $t0 + 97010, 'client_updated_at' => $t0 + 97010, 'deleted_at' => null],
            ['id' => $budSpec, 'category_id' => $catU, 'month' => '2026-10', 'amount_cents' => 50000, 'created_at' => $t0 + 97010, 'client_updated_at' => $t0 + 97020, 'deleted_at' => null],
        ],
        'transactions' => [
            ['id' => $txU1, 'type' => 'income', 'amount_cents' => 300000, 'occurred_on' => '2026-10-01', 'category_id' => null, 'payment_method_id' => null, 'description' => 'Salário', 'created_at' => $t0 + 97010, 'client_updated_at' => $t0 + 97010, 'deleted_at' => null],
            ['id' => $txU2, 'type' => 'expense', 'amount_cents' => 60000, 'occurred_on' => '2026-10-05', 'category_id' => $catU, 'payment_method_id' => $pmU, 'description' => 'Mercado', 'created_at' => $t0 + 97010, 'client_updated_at' => $t0 + 97010, 'deleted_at' => null],
            ['id' => $txU3, 'type' => 'expense', 'amount_cents' => 99999, 'occurred_on' => '2026-10-06', 'category_id' => $catU, 'payment_method_id' => $pmU, 'description' => 'Excluido', 'created_at' => $t0 + 97010, 'client_updated_at' => $t0 + 97010, 'deleted_at' => $t0 + 97015],
        ],
    ],
], $tokWeb, $t0 + 97050);

$stMonthly = callApi('stats/monthly', 'GET', null, $tokWeb, $t0 + 97100, null, ['month' => '2026-10']);
assertTrue(
    $stMonthly['status'] === 200 &&
    $stMonthly['body']['income_cents'] === 300000 &&
    $stMonthly['body']['expense_cents'] === 60000 &&
    $stMonthly['body']['balance_cents'] === 240000 &&
    count($stMonthly['body']['budget_progress']) === 1 &&
    $stMonthly['body']['budget_progress'][0]['limit_cents'] === 50000 &&
    $stMonthly['body']['budget_progress'][0]['status'] === 'danger',
    '10.2 stats/monthly calcula centavos inteiros, ignora soft-delete e aplica meta especifica do mes'
);

$stYearly = callApi('stats/yearly', 'GET', null, $tokWeb, $t0 + 97200, null, ['year' => '2026']);
assertTrue(
    $stYearly['status'] === 200 &&
    $stYearly['body']['total_income_cents'] === 300000 &&
    $stYearly['body']['total_expense_cents'] === 60000 &&
    $stYearly['body']['total_balance_cents'] === 240000 &&
    count($stYearly['body']['months']) === 12,
    '10.3 stats/yearly retorna 12 meses consistentes com stats/monthly'
);

// Limpa banco de teste ao final
$pdo->exec("DROP DATABASE `$testDbName`");

echo "\nResumo F1: $passed passaram, $failed falharam.\n";
exit($failed > 0 ? 1 : 0);
