<?php
declare(strict_types=1);

class ApiHaltedException extends RuntimeException
{
    public int $status;
    public array $payload;

    public function __construct(int $status, array $payload)
    {
        parent::__construct('API_HALTED');
        $this->status = $status;
        $this->payload = $payload;
    }
}

class Response
{
    public static bool $testMode = false;

    public static function ok(array $data = [], int $status = 200): void
    {
        self::send(array_merge(['ok' => true], $data), $status);
    }

    public static function error(string $code, string $message, int $status = 400, array $extra = []): void
    {
        $payload = array_merge([
            'ok' => false,
            'error' => $code,
            'message' => $message,
        ], $extra);
        self::send($payload, $status);
    }

    private static function send(array $payload, int $status): void
    {
        if (self::$testMode) {
            throw new ApiHaltedException($status, $payload);
        }

        http_response_code($status);
        header('Content-Type: application/json; charset=utf-8');
        header('Cache-Control: no-store, no-cache, must-revalidate');
        echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        exit;
    }
}
