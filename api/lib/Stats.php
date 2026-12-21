<?php
declare(strict_types=1);

// Calculos financeiros no servidor (sempre em centavos inteiros, nunca float em somas).
class Stats
{
    public static function handleMonthly(PDO $pdo, array $auth, ?string $month, int $nowMs): void
    {
        $userId = (int) $auth['user']['id'];
        $targetMonth = ($month !== null && $month !== '') ? trim($month) : gmdate('Y-m', (int) floor($nowMs / 1000));

        if (!preg_match('/^(\d{4})-(0[1-9]|1[0-2])$/', $targetMonth, $m)) {
            Response::error('invalid_month', 'Parâmetro month deve estar no formato YYYY-MM.', 400);
        }

        $year = (int) $m[1];
        $mon = (int) $m[2];
        $prevTs = gmmktime(12, 0, 0, $mon - 1, 1, $year);
        $prevMonth = gmdate('Y-m', $prevTs);

        $daysCur = (int) gmdate('t', gmmktime(12, 0, 0, $mon, 1, $year));
        $daysPrev = (int) gmdate('t', $prevTs);

        // Busca categorias, metodos, metas e transacoes dos 2 meses (atual e anterior) do usuario
        $catStmt = $pdo->prepare('SELECT id, name, kind, color FROM categories WHERE user_id = ? AND deleted_at IS NULL');
        $catStmt->execute([$userId]);
        $catMap = [];
        foreach ($catStmt->fetchAll() as $row) {
            $catMap[(string) $row['id']] = $row;
        }

        $pmStmt = $pdo->prepare('SELECT id, name, type, color FROM payment_methods WHERE user_id = ? AND deleted_at IS NULL');
        $pmStmt->execute([$userId]);
        $pmMap = [];
        foreach ($pmStmt->fetchAll() as $row) {
            $pmMap[(string) $row['id']] = $row;
        }

        $startDate = $prevMonth . '-01';
        $endDate = $targetMonth . '-' . str_pad((string) $daysCur, 2, '0', STR_PAD_LEFT);
        $txStmt = $pdo->prepare(
            'SELECT id, type, amount_cents, occurred_on, category_id, payment_method_id, description
             FROM transactions
             WHERE user_id = ? AND deleted_at IS NULL AND occurred_on >= ? AND occurred_on <= ?'
        );
        $txStmt->execute([$userId, $startDate, $endDate]);
        $txs = $txStmt->fetchAll();

        $incomeCents = 0;
        $expenseCents = 0;
        $prevIncomeCents = 0;
        $prevExpenseCents = 0;
        $txCount = 0;
        $largestExpense = null;
        $byCat = [];
        $byPm = [];
        $dailyCur = array_fill(0, $daysCur, 0);
        $dailyPrev = array_fill(0, $daysPrev, 0);

        foreach ($txs as $tx) {
            $occ = (string) $tx['occurred_on'];
            $txMonth = substr($occ, 0, 7);
            $amount = (int) $tx['amount_cents'];
            $type = (string) $tx['type'];
            $day = (int) substr($occ, 8, 2);

            if ($txMonth === $targetMonth) {
                $txCount++;
                if ($type === 'income') {
                    $incomeCents += $amount;
                } else {
                    $expenseCents += $amount;
                    if ($largestExpense === null || $amount > (int) $largestExpense['amount_cents']) {
                        $largestExpense = [
                            'id' => (string) $tx['id'],
                            'amount_cents' => $amount,
                            'occurred_on' => $occ,
                            'description' => (string) $tx['description'],
                        ];
                    }
                    if ($day >= 1 && $day <= $daysCur) {
                        $dailyCur[$day - 1] += $amount;
                    }

                    $catId = $tx['category_id'] !== null ? (string) $tx['category_id'] : '__uncategorized__';
                    if (!isset($byCat[$catId])) {
                        $c = $catMap[$catId] ?? null;
                        $byCat[$catId] = [
                            'id' => $tx['category_id'] !== null ? $catId : null,
                            'name' => $c ? (string) $c['name'] : 'Sem categoria',
                            'color' => ($c && !empty($c['color'])) ? (string) $c['color'] : '#94a3b8',
                            'amount_cents' => 0,
                            'count' => 0,
                        ];
                    }
                    $byCat[$catId]['amount_cents'] += $amount;
                    $byCat[$catId]['count']++;

                    $pmId = $tx['payment_method_id'] !== null ? (string) $tx['payment_method_id'] : '__none__';
                    if (!isset($byPm[$pmId])) {
                        $pm = $pmMap[$pmId] ?? null;
                        $byPm[$pmId] = [
                            'id' => $tx['payment_method_id'] !== null ? $pmId : null,
                            'name' => $pm ? (string) $pm['name'] : 'Sem método',
                            'color' => ($pm && !empty($pm['color'])) ? (string) $pm['color'] : '#6e46ff',
                            'amount_cents' => 0,
                            'count' => 0,
                        ];
                    }
                    $byPm[$pmId]['amount_cents'] += $amount;
                    $byPm[$pmId]['count']++;
                }
            } elseif ($txMonth === $prevMonth) {
                if ($type === 'income') {
                    $prevIncomeCents += $amount;
                } else {
                    $prevExpenseCents += $amount;
                    if ($day >= 1 && $day <= $daysPrev) {
                        $dailyPrev[$day - 1] += $amount;
                    }
                }
            }
        }

        // Acumulado diario
        $maxDays = max($daysCur, $daysPrev);
        $cumCur = [];
        $cumPrev = [];
        $accCur = 0;
        $accPrev = 0;
        for ($i = 0; $i < $maxDays; $i++) {
            if ($i < $daysCur) {
                $accCur += $dailyCur[$i];
                $cumCur[] = $accCur;
            } else {
                $cumCur[] = null;
            }
            if ($i < $daysPrev) {
                $accPrev += $dailyPrev[$i];
                $cumPrev[] = $accPrev;
            } else {
                $cumPrev[] = null;
            }
        }

        usort($byCat, fn ($a, $b) => $b['amount_cents'] <=> $a['amount_cents']);
        foreach ($byCat as &$cItem) {
            $cItem['percent'] = $expenseCents > 0 ? round(($cItem['amount_cents'] / $expenseCents) * 100, 2) : 0.0;
        }
        unset($cItem);

        usort($byPm, fn ($a, $b) => $b['amount_cents'] <=> $a['amount_cents']);
        foreach ($byPm as &$mItem) {
            $mItem['percent'] = $expenseCents > 0 ? round(($mItem['amount_cents'] / $expenseCents) * 100, 2) : 0.0;
        }
        unset($mItem);

        // Metas efetivas: especifico do mes vence padrao; maior client_updated_at desempata
        $bStmt = $pdo->prepare(
            'SELECT id, category_id, month, amount_cents, client_updated_at
             FROM budgets
             WHERE user_id = ? AND deleted_at IS NULL AND (month IS NULL OR month = ?)'
        );
        $bStmt->execute([$userId, $targetMonth]);
        $defaultBudgets = [];
        $specificBudgets = [];
        foreach ($bStmt->fetchAll() as $b) {
            $cid = (string) $b['category_id'];
            $ts = (int) $b['client_updated_at'];
            if ($b['month'] === $targetMonth) {
                if (!isset($specificBudgets[$cid]) || $ts >= (int) $specificBudgets[$cid]['client_updated_at']) {
                    $specificBudgets[$cid] = $b;
                }
            } else {
                if (!isset($defaultBudgets[$cid]) || $ts >= (int) $defaultBudgets[$cid]['client_updated_at']) {
                    $defaultBudgets[$cid] = $b;
                }
            }
        }
        $effectiveBudgets = array_merge($defaultBudgets, $specificBudgets);

        $spentByCat = [];
        foreach ($byCat as $cItem) {
            if ($cItem['id'] !== null) {
                $spentByCat[$cItem['id']] = $cItem['amount_cents'];
            }
        }

        $budgetProgress = [];
        foreach ($effectiveBudgets as $cid => $b) {
            $limit = (int) $b['amount_cents'];
            $spent = (int) ($spentByCat[$cid] ?? 0);
            $pct = $limit > 0 ? round(($spent / $limit) * 100, 2) : 0.0;
            $c = $catMap[$cid] ?? null;
            $budgetProgress[] = [
                'id' => (string) $b['id'],
                'category_id' => $cid,
                'category_name' => $c ? (string) $c['name'] : 'Categoria',
                'color' => ($c && !empty($c['color'])) ? (string) $c['color'] : '#6e46ff',
                'month' => $b['month'] !== null ? (string) $b['month'] : null,
                'limit_cents' => $limit,
                'spent_cents' => $spent,
                'percent' => $pct,
                'status' => $pct >= 100 ? 'danger' : ($pct >= 80 ? 'warn' : 'ok'),
            ];
        }
        usort($budgetProgress, fn ($a, $b) => $b['percent'] <=> $a['percent']);

        $todayStr = gmdate('Y-m-d', (int) floor($nowMs / 1000));
        $divisor = $daysCur;
        if ($targetMonth === substr($todayStr, 0, 7)) {
            $divisor = max(1, min($daysCur, (int) substr($todayStr, 8, 2)));
        }

        $deltaExp = $expenseCents - $prevExpenseCents;
        $deltaPct = $prevExpenseCents > 0 ? round(($deltaExp / $prevExpenseCents) * 100, 2) : null;

        Response::ok([
            'server_time' => $nowMs,
            'month' => $targetMonth,
            'prev_month' => $prevMonth,
            'income_cents' => $incomeCents,
            'expense_cents' => $expenseCents,
            'balance_cents' => $incomeCents - $expenseCents,
            'daily_avg_expense_cents' => (int) round($expenseCents / $divisor),
            'transaction_count' => $txCount,
            'largest_expense' => $largestExpense,
            'prev_income_cents' => $prevIncomeCents,
            'prev_expense_cents' => $prevExpenseCents,
            'delta_expense_cents' => $deltaExp,
            'delta_expense_percent' => $deltaPct,
            'by_category' => $byCat,
            'by_method' => $byPm,
            'daily_labels' => array_map('strval', range(1, $maxDays)),
            'cumulative_current' => $cumCur,
            'cumulative_prev' => $cumPrev,
            'budget_progress' => $budgetProgress,
        ]);
    }

    public static function handleYearly(PDO $pdo, array $auth, ?string $year, int $nowMs): void
    {
        $userId = (int) $auth['user']['id'];
        $targetYear = ($year !== null && $year !== '') ? trim($year) : gmdate('Y', (int) floor($nowMs / 1000));

        if (!preg_match('/^\d{4}$/', $targetYear)) {
            Response::error('invalid_year', 'Parâmetro year deve estar no formato YYYY.', 400);
        }

        $catStmt = $pdo->prepare('SELECT id, name, color FROM categories WHERE user_id = ? AND deleted_at IS NULL');
        $catStmt->execute([$userId]);
        $catMap = [];
        foreach ($catStmt->fetchAll() as $row) {
            $catMap[(string) $row['id']] = $row;
        }

        $txStmt = $pdo->prepare(
            'SELECT type, amount_cents, occurred_on, category_id
             FROM transactions
             WHERE user_id = ? AND deleted_at IS NULL AND occurred_on >= ? AND occurred_on <= ?'
        );
        $txStmt->execute([$userId, $targetYear . '-01-01', $targetYear . '-12-31']);

        $months = [];
        for ($i = 1; $i <= 12; $i++) {
            $months[] = [
                'month' => $targetYear . '-' . str_pad((string) $i, 2, '0', STR_PAD_LEFT),
                'month_number' => $i,
                'income_cents' => 0,
                'expense_cents' => 0,
                'balance_cents' => 0,
                'count' => 0,
            ];
        }

        $totalInc = 0;
        $totalExp = 0;
        $totalCount = 0;
        $byCat = [];

        foreach ($txStmt->fetchAll() as $tx) {
            $mIdx = (int) substr((string) $tx['occurred_on'], 5, 2) - 1;
            if ($mIdx < 0 || $mIdx > 11) {
                continue;
            }
            $amount = (int) $tx['amount_cents'];
            $months[$mIdx]['count']++;
            $totalCount++;

            if ($tx['type'] === 'income') {
                $months[$mIdx]['income_cents'] += $amount;
                $totalInc += $amount;
            } else {
                $months[$mIdx]['expense_cents'] += $amount;
                $totalExp += $amount;

                $cid = $tx['category_id'] !== null ? (string) $tx['category_id'] : '__uncategorized__';
                if (!isset($byCat[$cid])) {
                    $c = $catMap[$cid] ?? null;
                    $byCat[$cid] = [
                        'id' => $tx['category_id'] !== null ? $cid : null,
                        'name' => $c ? (string) $c['name'] : 'Sem categoria',
                        'color' => ($c && !empty($c['color'])) ? (string) $c['color'] : '#94a3b8',
                        'amount_cents' => 0,
                        'count' => 0,
                    ];
                }
                $byCat[$cid]['amount_cents'] += $amount;
                $byCat[$cid]['count']++;
            }
        }

        $peakMonth = null;
        foreach ($months as &$mRow) {
            $mRow['balance_cents'] = $mRow['income_cents'] - $mRow['expense_cents'];
            if ($mRow['expense_cents'] > 0 && ($peakMonth === null || $mRow['expense_cents'] > $peakMonth['expense_cents'])) {
                $peakMonth = $mRow;
            }
        }
        unset($mRow);

        usort($byCat, fn ($a, $b) => $b['amount_cents'] <=> $a['amount_cents']);
        foreach ($byCat as &$cItem) {
            $cItem['percent'] = $totalExp > 0 ? round(($cItem['amount_cents'] / $totalExp) * 100, 2) : 0.0;
        }
        unset($cItem);

        Response::ok([
            'server_time' => $nowMs,
            'year' => (int) $targetYear,
            'months' => $months,
            'total_income_cents' => $totalInc,
            'total_expense_cents' => $totalExp,
            'total_balance_cents' => $totalInc - $totalExp,
            'total_count' => $totalCount,
            'avg_monthly_expense_cents' => (int) round($totalExp / 12),
            'peak_expense_month' => $peakMonth,
            'top_category' => $byCat[0] ?? null,
            'by_category' => $byCat,
        ]);
    }
}
