<?php
declare(strict_types=1);

class Sync
{
    private const TABLES = ['payment_methods', 'categories', 'budgets', 'transactions'];
    private const PM_TYPES = ['credit', 'debit', 'pix', 'voucher', 'cash', 'other'];
    private const KINDS = ['expense', 'income'];

    public static function handle(PDO $pdo, array $auth, array $body, array $config, int $nowMs): void
    {
        $userId = (int) $auth['user']['id'];

        // Rate limit: 60 syncs/min por usuario
        if (!RateLimit::check($pdo, 'sync:' . $userId, 60, 60, $nowMs)) {
            Response::error('rate_limited', 'Muitas sincronizações em sequência. Aguarde um instante.', 429);
        }

        $maxBatch = (int) ($config['max_sync_batch'] ?? 500);
        $maxAmount = (int) ($config['max_amount_cents'] ?? 99999999999);

        $push = isset($body['push']) && is_array($body['push']) ? $body['push'] : [];
        $cursors = isset($body['cursors']) && is_array($body['cursors']) ? $body['cursors'] : [];

        foreach (self::TABLES as $table) {
            if (isset($push[$table])) {
                if (!is_array($push[$table])) {
                    Response::error('invalid_payload', "Formato inválido em push.$table.", 400);
                }
                if (count($push[$table]) > $maxBatch) {
                    Response::error('batch_too_large', "Lote acima do limite de $maxBatch registros em $table.", 413);
                }
            }
        }

        $pushResult = [];
        $pullResult = [];

        $pdo->beginTransaction();
        try {
            // 1. Push em ordem fixa: payment_methods -> categories -> budgets -> transactions
            foreach (self::TABLES as $table) {
                $records = isset($push[$table]) && is_array($push[$table]) ? $push[$table] : [];
                $pushResult[$table] = self::applyPushTable($pdo, $table, $userId, $records, $maxAmount, $nowMs);
            }

            // 2. Pull por tabela usando cursor composto (updated_at, id)
            foreach (self::TABLES as $table) {
                $cursor = isset($cursors[$table]) && is_array($cursors[$table]) ? $cursors[$table] : [];
                $pullResult[$table] = self::pullTable($pdo, $table, $userId, $cursor, $maxBatch);
            }

            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        Response::ok([
            'server_time' => $nowMs,
            'push_result' => $pushResult,
            'pull' => $pullResult,
        ]);
    }

    private static function applyPushTable(PDO $pdo, string $table, int $userId, array $records, int $maxAmount, int $nowMs): array
    {
        $applied = [];
        $ignored = [];
        $invalid = [];

        foreach ($records as $rec) {
            if (!is_array($rec)) {
                $invalid[] = ['id' => '', 'error' => 'registro_invalido'];
                continue;
            }

            $id = $rec['id'] ?? '';
            if (!Validator::isUuid($id)) {
                $invalid[] = ['id' => is_string($id) ? $id : '', 'error' => 'id_invalido'];
                continue;
            }

            $validationError = self::validateRecord($pdo, $table, $userId, $rec, $maxAmount);
            if ($validationError !== null) {
                $invalid[] = ['id' => $id, 'error' => $validationError];
                continue;
            }

            // Verifica existencia e isolamento de usuario (protege contra forja de UUID de outro usuario)
            $stmt = $pdo->prepare("SELECT user_id, client_updated_at FROM `$table` WHERE id = ? LIMIT 1");
            $stmt->execute([$id]);
            $existing = $stmt->fetch();

            if ($existing !== false) {
                if ((int) $existing['user_id'] !== $userId) {
                    $invalid[] = ['id' => $id, 'error' => 'id_indisponivel'];
                    continue;
                }
                if ((int) $rec['client_updated_at'] < (int) $existing['client_updated_at']) {
                    $ignored[] = $id;
                    continue;
                }
                self::updateRecord($pdo, $table, $userId, $rec, $nowMs);
                $applied[] = $id;
            } else {
                self::insertRecord($pdo, $table, $userId, $rec, $nowMs);
                $applied[] = $id;
            }
        }

        return [
            'applied' => $applied,
            'ignored' => $ignored,
            'invalid' => $invalid,
        ];
    }

    private static function validateRecord(PDO $pdo, string $table, int $userId, array $rec, int $maxAmount): ?string
    {
        if (!Validator::isValidTimestampMs($rec['client_updated_at'] ?? null)) {
            return 'client_updated_at_invalido';
        }
        if (!Validator::isOptionalTimestampMs($rec['deleted_at'] ?? null)) {
            return 'deleted_at_invalido';
        }
        if (isset($rec['created_at']) && !Validator::isValidTimestampMs($rec['created_at'])) {
            return 'created_at_invalido';
        }

        if ($table === 'payment_methods') {
            if (!Validator::isValidString($rec['name'] ?? null, 1, 60)) {
                return 'nome_invalido';
            }
            if (!Validator::isEnum($rec['type'] ?? null, self::PM_TYPES)) {
                return 'tipo_invalido';
            }
            if (!Validator::isValidColor($rec['color'] ?? null)) {
                return 'cor_invalida';
            }
            if (isset($rec['sort_order']) && !is_int($rec['sort_order'])) {
                return 'sort_order_invalido';
            }
            if (isset($rec['archived']) && !Validator::isIntFlag($rec['archived'])) {
                return 'archived_invalido';
            }
            return null;
        }

        if ($table === 'categories') {
            if (!Validator::isValidString($rec['name'] ?? null, 1, 60)) {
                return 'nome_invalido';
            }
            if (!Validator::isEnum($rec['kind'] ?? null, self::KINDS)) {
                return 'kind_invalido';
            }
            if (!Validator::isValidColor($rec['color'] ?? null)) {
                return 'cor_invalida';
            }
            if (isset($rec['sort_order']) && !is_int($rec['sort_order'])) {
                return 'sort_order_invalido';
            }
            if (isset($rec['archived']) && !Validator::isIntFlag($rec['archived'])) {
                return 'archived_invalido';
            }
            $parentId = $rec['parent_id'] ?? null;
            if ($parentId !== null && $parentId !== '') {
                if (!Validator::isUuid($parentId) || $parentId === $rec['id']) {
                    return 'parent_id_invalido';
                }
                $stmt = $pdo->prepare('SELECT parent_id, kind FROM categories WHERE id = ? AND user_id = ? LIMIT 1');
                $stmt->execute([$parentId, $userId]);
                $parent = $stmt->fetch();
                if (!$parent) {
                    return 'categoria_pai_inexistente';
                }
                if ($parent['parent_id'] !== null) {
                    return 'subcategoria_profunda_nao_permitida';
                }
                if ($parent['kind'] !== $rec['kind']) {
                    return 'categoria_pai_tipo_diferente';
                }
            }
            return null;
        }

        if ($table === 'budgets') {
            $categoryId = $rec['category_id'] ?? null;
            if (!Validator::isUuid($categoryId)) {
                return 'categoria_invalida';
            }
            if (!self::recordBelongsToUser($pdo, 'categories', $categoryId, $userId)) {
                return 'categoria_inexistente';
            }
            if (!Validator::isValidMonth($rec['month'] ?? null)) {
                return 'mes_invalido';
            }
            if (!Validator::isValidAmountCents($rec['amount_cents'] ?? null, $maxAmount)) {
                return 'valor_invalido';
            }
            return null;
        }

        if ($table === 'transactions') {
            $type = $rec['type'] ?? null;
            if (!Validator::isEnum($type, self::KINDS)) {
                return 'tipo_invalido';
            }
            if (!Validator::isValidAmountCents($rec['amount_cents'] ?? null, $maxAmount)) {
                return 'valor_invalido';
            }
            if (!Validator::isValidDate($rec['occurred_on'] ?? null)) {
                return 'data_invalida';
            }
            if (!Validator::isOptionalString($rec['description'] ?? '', 255)) {
                return 'descricao_invalida';
            }
            if (!Validator::isOptionalString($rec['notes'] ?? null, 5000)) {
                return 'notas_invalidas';
            }

            $categoryId = $rec['category_id'] ?? null;
            if ($categoryId !== null && $categoryId !== '') {
                if (!Validator::isUuid($categoryId) || !self::recordBelongsToUser($pdo, 'categories', $categoryId, $userId)) {
                    return 'categoria_inexistente';
                }
            }

            $pmId = $rec['payment_method_id'] ?? null;
            $isDeleted = isset($rec['deleted_at']) && $rec['deleted_at'] !== null;
            if ($type === 'expense' && !$isDeleted && ($pmId === null || $pmId === '')) {
                return 'metodo_obrigatorio';
            }
            if ($pmId !== null && $pmId !== '') {
                if (!Validator::isUuid($pmId) || !self::recordBelongsToUser($pdo, 'payment_methods', $pmId, $userId)) {
                    return 'metodo_inexistente';
                }
            }
            return null;
        }

        return 'tabela_desconhecida';
    }

    private static function recordBelongsToUser(PDO $pdo, string $table, string $id, int $userId): bool
    {
        $stmt = $pdo->prepare("SELECT 1 FROM `$table` WHERE id = ? AND user_id = ? LIMIT 1");
        $stmt->execute([$id, $userId]);
        return $stmt->fetchColumn() !== false;
    }

    private static function insertRecord(PDO $pdo, string $table, int $userId, array $rec, int $nowMs): void
    {
        $createdAt = isset($rec['created_at']) ? (int) $rec['created_at'] : $nowMs;
        $clientUpdatedAt = (int) $rec['client_updated_at'];
        $deletedAt = isset($rec['deleted_at']) && $rec['deleted_at'] !== null ? (int) $rec['deleted_at'] : null;

        if ($table === 'payment_methods') {
            $stmt = $pdo->prepare(
                'INSERT INTO payment_methods (id, user_id, name, type, color, sort_order, archived, created_at, updated_at, client_updated_at, deleted_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $stmt->execute([
                $rec['id'],
                $userId,
                trim((string) $rec['name']),
                $rec['type'],
                (!empty($rec['color']) ? (string) $rec['color'] : null),
                (int) ($rec['sort_order'] ?? 0),
                !empty($rec['archived']) ? 1 : 0,
                $createdAt,
                $nowMs,
                $clientUpdatedAt,
                $deletedAt,
            ]);
            return;
        }

        if ($table === 'categories') {
            $stmt = $pdo->prepare(
                'INSERT INTO categories (id, user_id, name, kind, parent_id, color, sort_order, archived, created_at, updated_at, client_updated_at, deleted_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $stmt->execute([
                $rec['id'],
                $userId,
                trim((string) $rec['name']),
                $rec['kind'],
                (!empty($rec['parent_id']) ? (string) $rec['parent_id'] : null),
                (!empty($rec['color']) ? (string) $rec['color'] : null),
                (int) ($rec['sort_order'] ?? 0),
                !empty($rec['archived']) ? 1 : 0,
                $createdAt,
                $nowMs,
                $clientUpdatedAt,
                $deletedAt,
            ]);
            return;
        }

        if ($table === 'budgets') {
            $stmt = $pdo->prepare(
                'INSERT INTO budgets (id, user_id, category_id, month, amount_cents, created_at, updated_at, client_updated_at, deleted_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $stmt->execute([
                $rec['id'],
                $userId,
                $rec['category_id'],
                (!empty($rec['month']) ? (string) $rec['month'] : null),
                (int) $rec['amount_cents'],
                $createdAt,
                $nowMs,
                $clientUpdatedAt,
                $deletedAt,
            ]);
            return;
        }

        if ($table === 'transactions') {
            $stmt = $pdo->prepare(
                'INSERT INTO transactions (id, user_id, type, amount_cents, occurred_on, category_id, payment_method_id, description, notes, created_at, updated_at, client_updated_at, deleted_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );
            $stmt->execute([
                $rec['id'],
                $userId,
                $rec['type'],
                (int) $rec['amount_cents'],
                $rec['occurred_on'],
                (!empty($rec['category_id']) ? (string) $rec['category_id'] : null),
                (!empty($rec['payment_method_id']) ? (string) $rec['payment_method_id'] : null),
                isset($rec['description']) ? (string) $rec['description'] : '',
                isset($rec['notes']) && $rec['notes'] !== '' ? (string) $rec['notes'] : null,
                $createdAt,
                $nowMs,
                $clientUpdatedAt,
                $deletedAt,
            ]);
        }
    }

    private static function updateRecord(PDO $pdo, string $table, int $userId, array $rec, int $nowMs): void
    {
        $clientUpdatedAt = (int) $rec['client_updated_at'];
        $deletedAt = isset($rec['deleted_at']) && $rec['deleted_at'] !== null ? (int) $rec['deleted_at'] : null;

        if ($table === 'payment_methods') {
            $stmt = $pdo->prepare(
                'UPDATE payment_methods
                 SET name = ?, type = ?, color = ?, sort_order = ?, archived = ?, updated_at = ?, client_updated_at = ?, deleted_at = ?
                 WHERE id = ? AND user_id = ?'
            );
            $stmt->execute([
                trim((string) $rec['name']),
                $rec['type'],
                (!empty($rec['color']) ? (string) $rec['color'] : null),
                (int) ($rec['sort_order'] ?? 0),
                !empty($rec['archived']) ? 1 : 0,
                $nowMs,
                $clientUpdatedAt,
                $deletedAt,
                $rec['id'],
                $userId,
            ]);
            return;
        }

        if ($table === 'categories') {
            $stmt = $pdo->prepare(
                'UPDATE categories
                 SET name = ?, kind = ?, parent_id = ?, color = ?, sort_order = ?, archived = ?, updated_at = ?, client_updated_at = ?, deleted_at = ?
                 WHERE id = ? AND user_id = ?'
            );
            $stmt->execute([
                trim((string) $rec['name']),
                $rec['kind'],
                (!empty($rec['parent_id']) ? (string) $rec['parent_id'] : null),
                (!empty($rec['color']) ? (string) $rec['color'] : null),
                (int) ($rec['sort_order'] ?? 0),
                !empty($rec['archived']) ? 1 : 0,
                $nowMs,
                $clientUpdatedAt,
                $deletedAt,
                $rec['id'],
                $userId,
            ]);
            return;
        }

        if ($table === 'budgets') {
            $stmt = $pdo->prepare(
                'UPDATE budgets
                 SET category_id = ?, month = ?, amount_cents = ?, updated_at = ?, client_updated_at = ?, deleted_at = ?
                 WHERE id = ? AND user_id = ?'
            );
            $stmt->execute([
                $rec['category_id'],
                (!empty($rec['month']) ? (string) $rec['month'] : null),
                (int) $rec['amount_cents'],
                $nowMs,
                $clientUpdatedAt,
                $deletedAt,
                $rec['id'],
                $userId,
            ]);
            return;
        }

        if ($table === 'transactions') {
            $stmt = $pdo->prepare(
                'UPDATE transactions
                 SET type = ?, amount_cents = ?, occurred_on = ?, category_id = ?, payment_method_id = ?, description = ?, notes = ?, updated_at = ?, client_updated_at = ?, deleted_at = ?
                 WHERE id = ? AND user_id = ?'
            );
            $stmt->execute([
                $rec['type'],
                (int) $rec['amount_cents'],
                $rec['occurred_on'],
                (!empty($rec['category_id']) ? (string) $rec['category_id'] : null),
                (!empty($rec['payment_method_id']) ? (string) $rec['payment_method_id'] : null),
                isset($rec['description']) ? (string) $rec['description'] : '',
                isset($rec['notes']) && $rec['notes'] !== '' ? (string) $rec['notes'] : null,
                $nowMs,
                $clientUpdatedAt,
                $deletedAt,
                $rec['id'],
                $userId,
            ]);
        }
    }

    private static function pullTable(PDO $pdo, string $table, int $userId, array $cursor, int $limit): array
    {
        $cursorT = isset($cursor['t']) && is_int($cursor['t']) && $cursor['t'] >= 0 ? $cursor['t'] : 0;
        $cursorId = isset($cursor['id']) && is_string($cursor['id']) ? $cursor['id'] : '';

        $fetchLimit = $limit + 1;
        $stmt = $pdo->prepare(
            "SELECT * FROM `$table`
             WHERE user_id = ? AND (updated_at > ? OR (updated_at = ? AND id > ?))
             ORDER BY updated_at ASC, id ASC
             LIMIT $fetchLimit"
        );
        $stmt->execute([$userId, $cursorT, $cursorT, $cursorId]);
        $rows = $stmt->fetchAll();

        $hasMore = count($rows) > $limit;
        if ($hasMore) {
            $rows = array_slice($rows, 0, $limit);
        }

        $nextCursor = ['t' => $cursorT, 'id' => $cursorId];
        $records = [];
        foreach ($rows as $row) {
            $typed = self::castRow($table, $row);
            $records[] = $typed;
            $nextCursor = [
                't' => (int) $typed['updated_at'],
                'id' => (string) $typed['id'],
            ];
        }

        return [
            'records' => $records,
            'next_cursor' => $nextCursor,
            'has_more' => $hasMore,
        ];
    }

    private static function castRow(string $table, array $row): array
    {
        $base = [
            'id' => (string) $row['id'],
            'created_at' => (int) $row['created_at'],
            'updated_at' => (int) $row['updated_at'],
            'client_updated_at' => (int) $row['client_updated_at'],
            'deleted_at' => $row['deleted_at'] !== null ? (int) $row['deleted_at'] : null,
        ];

        if ($table === 'payment_methods') {
            return array_merge($base, [
                'name' => (string) $row['name'],
                'type' => (string) $row['type'],
                'color' => $row['color'] !== null ? (string) $row['color'] : null,
                'sort_order' => (int) $row['sort_order'],
                'archived' => (int) $row['archived'],
            ]);
        }

        if ($table === 'categories') {
            return array_merge($base, [
                'name' => (string) $row['name'],
                'kind' => (string) $row['kind'],
                'parent_id' => $row['parent_id'] !== null ? (string) $row['parent_id'] : null,
                'color' => $row['color'] !== null ? (string) $row['color'] : null,
                'sort_order' => (int) $row['sort_order'],
                'archived' => (int) $row['archived'],
            ]);
        }

        if ($table === 'budgets') {
            return array_merge($base, [
                'category_id' => (string) $row['category_id'],
                'month' => $row['month'] !== null ? (string) $row['month'] : null,
                'amount_cents' => (int) $row['amount_cents'],
            ]);
        }

        return array_merge($base, [
            'type' => (string) $row['type'],
            'amount_cents' => (int) $row['amount_cents'],
            'occurred_on' => (string) $row['occurred_on'],
            'category_id' => $row['category_id'] !== null ? (string) $row['category_id'] : null,
            'payment_method_id' => $row['payment_method_id'] !== null ? (string) $row['payment_method_id'] : null,
            'description' => (string) $row['description'],
            'notes' => $row['notes'] !== null ? (string) $row['notes'] : null,
        ]);
    }
}
