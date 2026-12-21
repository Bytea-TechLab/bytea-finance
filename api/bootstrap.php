<?php
declare(strict_types=1);

require_once __DIR__ . '/lib/Response.php';
require_once __DIR__ . '/lib/Db.php';
require_once __DIR__ . '/lib/RateLimit.php';
require_once __DIR__ . '/lib/Validator.php';
require_once __DIR__ . '/lib/Auth.php';
require_once __DIR__ . '/lib/Sync.php';
require_once __DIR__ . '/lib/Stats.php';

function loadAppConfig(): array
{
    $localPath = dirname(__DIR__) . '/config/config.local.php';
    if (!is_file($localPath)) {
        Response::error('config_missing', 'Configuração do servidor ausente.', 500);
    }
    $cfg = require $localPath;
    if (!is_array($cfg)) {
        Response::error('config_invalid', 'Configuração do servidor inválida.', 500);
    }
    return $cfg;
}

function logSafeError(string $context, Throwable $e): void
{
    $logDir = dirname(__DIR__) . '/logs';
    if (!is_dir($logDir)) {
        @mkdir($logDir, 0755, true);
    }
    // Nunca registrar senhas, tokens ou valores financeiros
    $line = sprintf(
        "[%s] %s: %s (%s:%d)\n",
        gmdate('Y-m-d H:i:s\Z'),
        $context,
        get_class($e),
        basename($e->getFile()),
        $e->getLine()
    );
    @file_put_contents($logDir . '/app.log', $line, FILE_APPEND | LOCK_EX);
}

function dispatchApiRequest(
    string $route,
    string $method,
    string $rawBody,
    ?string $contentType,
    PDO $pdo,
    array $config,
    ?int $nowMs = null,
    array $query = []
): void {
    $now = $nowMs ?? Auth::nowMs();
    $maxBytes = (int) ($config['max_body_bytes'] ?? 1048576);

    if (strlen($rawBody) > $maxBytes) {
        Response::error('payload_too_large', 'Corpo da requisição excede o limite de 1 MB.', 413);
    }

    $body = [];
    if ($method === 'POST') {
        $ct = $contentType !== null ? strtolower(trim($contentType)) : '';
        if ($rawBody !== '' && strpos($ct, 'application/json') === false) {
            Response::error('invalid_content_type', 'Content-Type deve ser application/json.', 400);
        }
        if ($rawBody !== '') {
            $decoded = json_decode($rawBody, true);
            if (json_last_error() !== JSON_ERROR_NONE || !is_array($decoded)) {
                Response::error('invalid_json', 'JSON inválido no corpo da requisição.', 400);
            }
            $body = $decoded;
        }
    }

    if ($route === 'auth/register' && $method === 'POST') {
        Auth::handleRegister($pdo, $body, $config, $now);
    }
    if ($route === 'auth/login' && $method === 'POST') {
        Auth::handleLogin($pdo, $body, $config, $now);
    }
    if ($route === 'auth/logout' && $method === 'POST') {
        $auth = Auth::requireAuth($pdo, $config, $now);
        Auth::handleLogout($pdo, $auth, $now);
    }
    if ($route === 'auth/logout_all' && $method === 'POST') {
        $auth = Auth::requireAuth($pdo, $config, $now);
        Auth::handleLogoutAll($pdo, $auth, $now);
    }
    if ($route === 'auth/me' && $method === 'GET') {
        $auth = Auth::requireAuth($pdo, $config, $now);
        Auth::handleMe($auth, $now);
    }
    if ($route === 'auth/refresh' && $method === 'POST') {
        $auth = Auth::requireAuth($pdo, $config, $now);
        Auth::handleRefresh($pdo, $auth, $body, $config, $now);
    }
    if ($route === 'auth/change_password' && $method === 'POST') {
        $auth = Auth::requireAuth($pdo, $config, $now);
        Auth::handleChangePassword($pdo, $auth, $body, $now);
    }
    if ($route === 'sync' && $method === 'POST') {
        $auth = Auth::requireAuth($pdo, $config, $now);
        Sync::handle($pdo, $auth, $body, $config, $now);
    }
    if ($route === 'stats/monthly' && $method === 'GET') {
        $auth = Auth::requireAuth($pdo, $config, $now);
        $monthParam = isset($query['month']) ? (string) $query['month'] : null;
        Stats::handleMonthly($pdo, $auth, $monthParam, $now);
    }
    if ($route === 'stats/yearly' && $method === 'GET') {
        $auth = Auth::requireAuth($pdo, $config, $now);
        $yearParam = isset($query['year']) ? (string) $query['year'] : null;
        Stats::handleYearly($pdo, $auth, $yearParam, $now);
    }
    if ($route === 'account/delete' && $method === 'POST') {
        $auth = Auth::requireAuth($pdo, $config, $now);
        Auth::handleDeleteAccount($pdo, $auth, $body, $now);
    }

    Response::error('not_found', 'Rota não encontrada.', 404);
}
