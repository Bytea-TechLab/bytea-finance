<?php
declare(strict_types=1);

// F0 - Endpoint de diagnostico de hospedagem (sem gravar logs com segredos)
ini_set('display_errors', '0');

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate');

function respond(array $payload, int $status = 200): void
{
    http_response_code($status);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function getHeaderCaseInsensitive(string $target): ?string
{
    $serverKey = 'HTTP_' . strtoupper(str_replace('-', '_', $target));
    if (isset($_SERVER[$serverKey]) && $_SERVER[$serverKey] !== '') {
        return (string) $_SERVER[$serverKey];
    }

    if (function_exists('getallheaders')) {
        $headers = getallheaders();
        if (is_array($headers)) {
            foreach ($headers as $name => $value) {
                if (strcasecmp((string) $name, $target) === 0 && $value !== '') {
                    return (string) $value;
                }
            }
        }
    }

    return null;
}

$action = isset($_GET['action']) ? (string) $_GET['action'] : 'env';
$serverTimeMs = (int) round(microtime(true) * 1000);

if ($action === 'env') {
    $httpsServer = (!empty($_SERVER['HTTPS']) && strtolower((string) $_SERVER['HTTPS']) !== 'off');
    $forwardedProto = isset($_SERVER['HTTP_X_FORWARDED_PROTO']) ? strtolower((string) $_SERVER['HTTP_X_FORWARDED_PROTO']) : null;
    $serverPort = isset($_SERVER['SERVER_PORT']) ? (int) $_SERVER['SERVER_PORT'] : null;

    respond([
        'ok' => true,
        'server_time' => $serverTimeMs,
        'php_version' => PHP_VERSION,
        'php_sapi' => PHP_SAPI,
        'extensions' => [
            'pdo' => extension_loaded('pdo'),
            'pdo_mysql' => extension_loaded('pdo_mysql'),
            'json' => extension_loaded('json'),
            'mbstring' => extension_loaded('mbstring'),
            'openssl' => extension_loaded('openssl'),
        ],
        'functions' => [
            'password_hash' => function_exists('password_hash'),
            'random_bytes' => function_exists('random_bytes'),
        ],
        'https' => [
            'server_https' => $httpsServer,
            'x_forwarded_proto' => $forwardedProto,
            'server_port' => $serverPort,
            'detected_https' => $httpsServer || $forwardedProto === 'https' || $serverPort === 443,
        ],
        'request_uri' => isset($_SERVER['REQUEST_URI']) ? (string) $_SERVER['REQUEST_URI'] : '',
    ]);
}

if ($action === 'echo') {
    $method = isset($_SERVER['REQUEST_METHOD']) ? strtoupper((string) $_SERVER['REQUEST_METHOD']) : 'GET';
    $rawBody = file_get_contents('php://input');
    $decoded = null;
    $jsonError = null;

    if ($rawBody !== false && $rawBody !== '') {
        $decoded = json_decode($rawBody, true);
        if (json_last_error() !== JSON_ERROR_NONE) {
            $jsonError = json_last_error_msg();
        }
    }

    $authToken = getHeaderCaseInsensitive('X-Auth-Token');
    $authorization = getHeaderCaseInsensitive('Authorization');
    $contentType = isset($_SERVER['CONTENT_TYPE']) ? (string) $_SERVER['CONTENT_TYPE'] : getHeaderCaseInsensitive('Content-Type');

    respond([
        'ok' => true,
        'server_time' => $serverTimeMs,
        'method' => $method,
        'content_type' => $contentType,
        'x_auth_token_received' => $authToken !== null,
        'x_auth_token_value' => $authToken,
        'authorization_received' => $authorization !== null,
        'json_valid' => ($jsonError === null && is_array($decoded)),
        'json_error' => $jsonError,
        'echo' => $decoded,
    ]);
}

if ($action === 'db') {
    $configPath = __DIR__ . '/secret/config.local.php';
    if (!is_file($configPath)) {
        respond([
            'ok' => false,
            'error' => 'config_missing',
            'message' => 'Arquivo secret/config.local.php nao encontrado. Copie secret/config.example.php e preencha as credenciais do banco.',
        ], 200);
    }

    $cfg = require $configPath;
    if (!is_array($cfg) || empty($cfg['db_host']) || empty($cfg['db_name']) || empty($cfg['db_user'])) {
        respond([
            'ok' => false,
            'error' => 'config_invalid',
            'message' => 'Configuracao de banco incompleta em secret/config.local.php.',
        ], 400);
    }

    if (!extension_loaded('pdo_mysql')) {
        respond([
            'ok' => false,
            'error' => 'pdo_mysql_missing',
            'message' => 'Extensao pdo_mysql nao esta habilitada no PHP.',
        ], 500);
    }

    $port = isset($cfg['db_port']) ? (int) $cfg['db_port'] : 3306;
    $dsn = sprintf(
        'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
        (string) $cfg['db_host'],
        $port,
        (string) $cfg['db_name']
    );

    try {
        $pdo = new PDO($dsn, (string) $cfg['db_user'], (string) ($cfg['db_pass'] ?? ''), [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::ATTR_TIMEOUT => 5,
        ]);

        $stmt = $pdo->query('SELECT VERSION() AS db_version');
        $row = $stmt ? $stmt->fetch(PDO::FETCH_ASSOC) : null;

        respond([
            'ok' => true,
            'server_time' => $serverTimeMs,
            'db_version' => is_array($row) && isset($row['db_version']) ? (string) $row['db_version'] : 'desconhecida',
            'charset' => 'utf8mb4',
        ]);
    } catch (Throwable $e) {
        respond([
            'ok' => false,
            'error' => 'db_connection_failed',
            'message' => 'Falha ao conectar no banco de dados (codigo SQL/PDO: ' . (string) $e->getCode() . '). Verifique host, banco, usuario e senha em secret/config.local.php.',
        ], 500);
    }
}

respond([
    'ok' => false,
    'error' => 'unknown_action',
    'message' => 'Acao invalida.',
], 404);
