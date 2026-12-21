<?php
// Copie este arquivo para config/config.local.php e preencha com os valores reais.
// NUNCA versione config/config.local.php.

return [
    'env' => 'production', // 'development' | 'production'
    'db' => [
        'host' => '127.0.0.1',
        'port' => 3306,
        'name' => 'financas_exemplo',
        'user' => 'usuario_exemplo',
        'pass' => 'TROQUE_PELA_SENHA_REAL',
    ],
    'registration_open' => true,
    'max_amount_cents' => 99999999999, // R$ 999.999.999,99
    'max_body_bytes' => 1048576,       // 1 MB
    'max_sync_batch' => 500,           // maximo por tabela
    'token_ttl_days' => 90,
    'max_tokens_per_user' => 10,
];
