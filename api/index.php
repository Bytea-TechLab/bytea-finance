<?php
declare(strict_types=1);

ini_set('display_errors', '0');

require_once __DIR__ . '/bootstrap.php';

try {
    $config = loadAppConfig();

    // CORS apenas em ambiente de desenvolvimento (Expo Web / dev client em outra porta)
    if (($config['env'] ?? 'production') === 'development' && !empty($_SERVER['HTTP_ORIGIN'])) {
        $origin = (string) $_SERVER['HTTP_ORIGIN'];
        if (preg_match('/^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/', $origin)) {
            header('Access-Control-Allow-Origin: ' . $origin);
            header('Vary: Origin');
            header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
            header('Access-Control-Allow-Headers: Content-Type, X-Auth-Token, Authorization');
        }
        if (strtoupper((string) ($_SERVER['REQUEST_METHOD'] ?? 'GET')) === 'OPTIONS') {
            http_response_code(204);
            exit;
        }
    }

    $pdo = Db::connect($config['db']);

    $route = isset($_GET['r']) ? trim((string) $_GET['r'], '/') : '';
    $method = isset($_SERVER['REQUEST_METHOD']) ? strtoupper((string) $_SERVER['REQUEST_METHOD']) : 'GET';

    // Verifica Content-Length antes de ler todo o corpo em memoria
    $maxBytes = (int) ($config['max_body_bytes'] ?? 1048576);
    if (isset($_SERVER['CONTENT_LENGTH']) && (int) $_SERVER['CONTENT_LENGTH'] > $maxBytes) {
        Response::error('payload_too_large', 'Corpo da requisição excede o limite de 1 MB.', 413);
    }

    $rawBody = $method === 'POST' ? (string) file_get_contents('php://input') : '';
    $contentType = isset($_SERVER['CONTENT_TYPE']) ? (string) $_SERVER['CONTENT_TYPE'] : null;

    dispatchApiRequest($route, $method, $rawBody, $contentType, $pdo, $config, null, $_GET);
} catch (Throwable $e) {
    logSafeError('api_uncaught', $e);
    Response::error('internal_error', 'Erro interno do servidor.', 500);
}
