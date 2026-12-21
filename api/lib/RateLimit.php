<?php
declare(strict_types=1);

class RateLimit
{
    public static function check(PDO $pdo, string $bucketKey, int $limit, int $windowSeconds, int $nowMs): bool
    {
        $windowMs = $windowSeconds * 1000;
        $windowStart = (int) (floor($nowMs / $windowMs) * $windowMs);
        $keyHash = hash('sha256', $bucketKey);

        $stmt = $pdo->prepare(
            'INSERT INTO rate_limits (key_hash, window_start, hits) VALUES (?, ?, 1)
             ON DUPLICATE KEY UPDATE hits = hits + 1'
        );
        $stmt->execute([$keyHash, $windowStart]);

        $stmt = $pdo->prepare('SELECT hits FROM rate_limits WHERE key_hash = ? AND window_start = ?');
        $stmt->execute([$keyHash, $windowStart]);
        $hits = (int) $stmt->fetchColumn();

        // Limpeza oportunista de janelas antigas (> 24h)
        if ($hits === 1) {
            $cutoff = $nowMs - 86400000;
            $clean = $pdo->prepare('DELETE FROM rate_limits WHERE window_start < ? LIMIT 100');
            $clean->execute([$cutoff]);
        }

        return $hits <= $limit;
    }
}
