<?php
declare(strict_types=1);

class Auth
{
    public static function nowMs(): int
    {
        return (int) round(microtime(true) * 1000);
    }

    public static function getAuthToken(): ?string
    {
        if (!empty($_SERVER['HTTP_X_AUTH_TOKEN'])) {
            return trim((string) $_SERVER['HTTP_X_AUTH_TOKEN']);
        }
        if (!empty($_SERVER['HTTP_AUTHORIZATION']) && preg_match('/^Bearer\s+(.+)$/i', trim((string) $_SERVER['HTTP_AUTHORIZATION']), $m)) {
            return trim($m[1]);
        }
        if (function_exists('getallheaders')) {
            $headers = getallheaders();
            if (is_array($headers)) {
                foreach ($headers as $k => $v) {
                    if (strcasecmp((string) $k, 'X-Auth-Token') === 0 && trim((string) $v) !== '') {
                        return trim((string) $v);
                    }
                    if (strcasecmp((string) $k, 'Authorization') === 0 && preg_match('/^Bearer\s+(.+)$/i', trim((string) $v), $m)) {
                        return trim($m[1]);
                    }
                }
            }
        }
        return null;
    }

    public static function getClientIp(): string
    {
        return isset($_SERVER['REMOTE_ADDR']) ? (string) $_SERVER['REMOTE_ADDR'] : '0.0.0.0';
    }

    public static function issueToken(PDO $pdo, int $userId, ?string $deviceLabel, array $config, int $nowMs): string
    {
        $rawToken = bin2hex(random_bytes(32));
        $tokenHash = hash('sha256', $rawToken);
        $ttlDays = (int) ($config['token_ttl_days'] ?? 90);
        $expiresAt = $nowMs + ($ttlDays * 86400 * 1000);
        $label = $deviceLabel !== null ? mb_substr(trim($deviceLabel), 0, 80, 'UTF-8') : null;
        if ($label === '') {
            $label = null;
        }

        $stmt = $pdo->prepare(
            'INSERT INTO api_tokens (user_id, token_hash, device_label, created_at, last_used_at, expires_at)
             VALUES (?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([$userId, $tokenHash, $label, $nowMs, $nowMs, $expiresAt]);

        // Limite de tokens ativos por usuario (revoga os mais antigos)
        $maxTokens = (int) ($config['max_tokens_per_user'] ?? 10);
        $stmt = $pdo->prepare(
            'SELECT id FROM api_tokens
             WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?
             ORDER BY last_used_at DESC, id DESC'
        );
        $stmt->execute([$userId, $nowMs]);
        $activeIds = $stmt->fetchAll(PDO::FETCH_COLUMN);

        if (count($activeIds) > $maxTokens) {
            $toRevoke = array_slice($activeIds, $maxTokens);
            $placeholders = implode(',', array_fill(0, count($toRevoke), '?'));
            $rev = $pdo->prepare("UPDATE api_tokens SET revoked_at = ? WHERE id IN ($placeholders)");
            $rev->execute(array_merge([$nowMs], $toRevoke));
        }

        return $rawToken;
    }

    public static function requireAuth(PDO $pdo, array $config, int $nowMs): array
    {
        $rawToken = self::getAuthToken();
        if ($rawToken === null || strlen($rawToken) < 16 || strlen($rawToken) > 128) {
            Response::error('unauthorized', 'Sessão inválida ou expirada.', 401);
        }

        $tokenHash = hash('sha256', $rawToken);
        $stmt = $pdo->prepare(
            'SELECT t.id AS token_id, t.expires_at, t.revoked_at, u.id AS user_id, u.email, u.name, u.created_at
             FROM api_tokens t
             INNER JOIN users u ON u.id = t.user_id
             WHERE t.token_hash = ?
             LIMIT 1'
        );
        $stmt->execute([$tokenHash]);
        $row = $stmt->fetch();

        if (!$row || $row['revoked_at'] !== null || (int) $row['expires_at'] <= $nowMs) {
            Response::error('unauthorized', 'Sessão inválida ou expirada.', 401);
        }

        // Renovacao deslizante de 90 dias
        $ttlDays = (int) ($config['token_ttl_days'] ?? 90);
        $newExpires = $nowMs + ($ttlDays * 86400 * 1000);
        $upd = $pdo->prepare('UPDATE api_tokens SET last_used_at = ?, expires_at = ? WHERE id = ?');
        $upd->execute([$nowMs, $newExpires, (int) $row['token_id']]);

        return [
            'token_id' => (int) $row['token_id'],
            'user' => [
                'id' => (int) $row['user_id'],
                'email' => (string) $row['email'],
                'name' => (string) $row['name'],
                'created_at' => (int) $row['created_at'],
            ],
        ];
    }

    public static function handleRegister(PDO $pdo, array $body, array $config, int $nowMs): void
    {
        if (empty($config['registration_open'])) {
            Response::error('registration_closed', 'O cadastro de novas contas está fechado no momento.', 403);
        }

        $ip = self::getClientIp();
        if (!RateLimit::check($pdo, 'register:' . $ip, 5, 3600, $nowMs)) {
            Response::error('rate_limited', 'Muitas tentativas de cadastro. Tente novamente mais tarde.', 429);
        }

        $name = $body['name'] ?? null;
        $email = $body['email'] ?? null;
        $password = $body['password'] ?? null;
        $deviceLabel = isset($body['device_label']) && is_string($body['device_label']) ? $body['device_label'] : null;

        if (!Validator::isValidString($name, 1, 80)) {
            Response::error('invalid_name', 'Informe um nome válido (até 80 caracteres).', 400);
        }
        if (!Validator::isValidEmail($email)) {
            Response::error('invalid_email', 'Informe um e-mail válido.', 400);
        }
        if (!is_string($password) || mb_strlen($password, 'UTF-8') < 8 || mb_strlen($password, 'UTF-8') > 128) {
            Response::error('invalid_password', 'A senha deve ter entre 8 e 128 caracteres.', 400);
        }

        $normalizedEmail = mb_strtolower(trim($email), 'UTF-8');
        $cleanName = trim($name);

        $check = $pdo->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
        $check->execute([$normalizedEmail]);
        if ($check->fetch()) {
            Response::error('email_exists', 'Já existe uma conta cadastrada com este e-mail.', 409);
        }

        $hash = password_hash($password, PASSWORD_DEFAULT);
        $stmt = $pdo->prepare(
            'INSERT INTO users (email, name, password_hash, created_at, last_login_at)
             VALUES (?, ?, ?, ?, ?)'
        );
        $stmt->execute([$normalizedEmail, $cleanName, $hash, $nowMs, $nowMs]);
        $userId = (int) $pdo->lastInsertId();

        $token = self::issueToken($pdo, $userId, $deviceLabel, $config, $nowMs);

        Response::ok([
            'token' => $token,
            'user' => [
                'id' => $userId,
                'email' => $normalizedEmail,
                'name' => $cleanName,
                'created_at' => $nowMs,
            ],
            'server_time' => $nowMs,
        ], 201);
    }

    public static function handleLogin(PDO $pdo, array $body, array $config, int $nowMs): void
    {
        $email = $body['email'] ?? null;
        $password = $body['password'] ?? null;
        $deviceLabel = isset($body['device_label']) && is_string($body['device_label']) ? $body['device_label'] : null;

        if (!Validator::isValidEmail($email) || !is_string($password) || $password === '') {
            Response::error('invalid_credentials', 'E-mail ou senha incorretos.', 401);
        }

        $normalizedEmail = mb_strtolower(trim($email), 'UTF-8');
        $ip = self::getClientIp();

        // 5 tentativas por 15 minutos por (email + IP)
        if (!RateLimit::check($pdo, 'login:' . $normalizedEmail . '|' . $ip, 5, 900, $nowMs)) {
            Response::error('rate_limited', 'Muitas tentativas de login. Aguarde alguns minutos e tente novamente.', 429);
        }

        $stmt = $pdo->prepare('SELECT id, email, name, password_hash, created_at FROM users WHERE email = ? LIMIT 1');
        $stmt->execute([$normalizedEmail]);
        $user = $stmt->fetch();

        if (!$user || !password_verify($password, (string) $user['password_hash'])) {
            Response::error('invalid_credentials', 'E-mail ou senha incorretos.', 401);
        }

        $upd = $pdo->prepare('UPDATE users SET last_login_at = ? WHERE id = ?');
        $upd->execute([$nowMs, (int) $user['id']]);

        $token = self::issueToken($pdo, (int) $user['id'], $deviceLabel, $config, $nowMs);

        Response::ok([
            'token' => $token,
            'user' => [
                'id' => (int) $user['id'],
                'email' => (string) $user['email'],
                'name' => (string) $user['name'],
                'created_at' => (int) $user['created_at'],
            ],
            'server_time' => $nowMs,
        ]);
    }

    public static function handleLogout(PDO $pdo, array $auth, int $nowMs): void
    {
        $stmt = $pdo->prepare('UPDATE api_tokens SET revoked_at = ? WHERE id = ?');
        $stmt->execute([$nowMs, $auth['token_id']]);
        Response::ok(['server_time' => $nowMs]);
    }

    public static function handleLogoutAll(PDO $pdo, array $auth, int $nowMs): void
    {
        $stmt = $pdo->prepare('UPDATE api_tokens SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL');
        $stmt->execute([$nowMs, $auth['user']['id']]);
        Response::ok(['server_time' => $nowMs]);
    }

    public static function handleMe(array $auth, int $nowMs): void
    {
        Response::ok([
            'user' => $auth['user'],
            'server_time' => $nowMs,
        ]);
    }

    public static function handleRefresh(PDO $pdo, array $auth, array $body, array $config, int $nowMs): void
    {
        $deviceLabel = isset($body['device_label']) && is_string($body['device_label']) ? $body['device_label'] : null;

        $pdo->beginTransaction();
        try {
            $newToken = self::issueToken($pdo, (int) $auth['user']['id'], $deviceLabel, $config, $nowMs);
            $rev = $pdo->prepare('UPDATE api_tokens SET revoked_at = ? WHERE id = ?');
            $rev->execute([$nowMs, $auth['token_id']]);
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        Response::ok([
            'token' => $newToken,
            'user' => $auth['user'],
            'server_time' => $nowMs,
        ]);
    }

    public static function handleChangePassword(PDO $pdo, array $auth, array $body, int $nowMs): void
    {
        $current = $body['current_password'] ?? null;
        $newPass = $body['new_password'] ?? null;

        if (!is_string($current) || $current === '') {
            Response::error('invalid_password', 'Informe a senha atual.', 400);
        }
        if (!is_string($newPass) || mb_strlen($newPass, 'UTF-8') < 8 || mb_strlen($newPass, 'UTF-8') > 128) {
            Response::error('invalid_new_password', 'A nova senha deve ter entre 8 e 128 caracteres.', 400);
        }

        $stmt = $pdo->prepare('SELECT password_hash FROM users WHERE id = ? LIMIT 1');
        $stmt->execute([$auth['user']['id']]);
        $hash = $stmt->fetchColumn();

        if (!is_string($hash) || !password_verify($current, $hash)) {
            Response::error('wrong_password', 'Senha atual incorreta.', 403);
        }

        $newHash = password_hash($newPass, PASSWORD_DEFAULT);
        $pdo->beginTransaction();
        try {
            $upd = $pdo->prepare('UPDATE users SET password_hash = ? WHERE id = ?');
            $upd->execute([$newHash, $auth['user']['id']]);

            // Revoga todos os outros tokens ativos do usuario
            $rev = $pdo->prepare(
                'UPDATE api_tokens SET revoked_at = ? WHERE user_id = ? AND id <> ? AND revoked_at IS NULL'
            );
            $rev->execute([$nowMs, $auth['user']['id'], $auth['token_id']]);
            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        Response::ok(['server_time' => $nowMs]);
    }

    public static function handleDeleteAccount(PDO $pdo, array $auth, array $body, int $nowMs): void
    {
        $password = $body['password'] ?? null;
        if (!is_string($password) || $password === '') {
            Response::error('invalid_password', 'Informe sua senha para confirmar a exclusão.', 400);
        }

        $stmt = $pdo->prepare('SELECT password_hash FROM users WHERE id = ? LIMIT 1');
        $stmt->execute([$auth['user']['id']]);
        $hash = $stmt->fetchColumn();

        if (!is_string($hash) || !password_verify($password, $hash)) {
            Response::error('wrong_password', 'Senha incorreta.', 403);
        }

        $del = $pdo->prepare('DELETE FROM users WHERE id = ?');
        $del->execute([$auth['user']['id']]);

        Response::ok(['deleted' => true, 'server_time' => $nowMs]);
    }
}
