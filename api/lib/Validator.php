<?php
declare(strict_types=1);

class Validator
{
    private const UUID_REGEX = '/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i';
    private const COLOR_REGEX = '/^#[0-9a-fA-F]{6}$/';
    private const DATE_REGEX = '/^(\d{4})-(\d{2})-(\d{2})$/';
    private const MONTH_REGEX = '/^(\d{4})-(0[1-9]|1[0-2])$/';

    public static function isUuid($val): bool
    {
        return is_string($val) && preg_match(self::UUID_REGEX, $val) === 1;
    }

    public static function isValidEmail($val): bool
    {
        if (!is_string($val)) {
            return false;
        }
        $trimmed = trim($val);
        if (strlen($trimmed) === 0 || strlen($trimmed) > 190) {
            return false;
        }
        return filter_var($trimmed, FILTER_VALIDATE_EMAIL) !== false;
    }

    public static function isValidString($val, int $minLen, int $maxLen): bool
    {
        if (!is_string($val)) {
            return false;
        }
        $len = mb_strlen(trim($val), 'UTF-8');
        return $len >= $minLen && $len <= $maxLen;
    }

    public static function isOptionalString($val, int $maxLen): bool
    {
        if ($val === null) {
            return true;
        }
        if (!is_string($val)) {
            return false;
        }
        return mb_strlen($val, 'UTF-8') <= $maxLen;
    }

    public static function isEnum($val, array $allowed): bool
    {
        return is_string($val) && in_array($val, $allowed, true);
    }

    public static function isValidColor($val): bool
    {
        if ($val === null || $val === '') {
            return true;
        }
        return is_string($val) && preg_match(self::COLOR_REGEX, $val) === 1;
    }

    public static function isValidDate($val): bool
    {
        if (!is_string($val) || preg_match(self::DATE_REGEX, $val, $m) !== 1) {
            return false;
        }
        return checkdate((int) $m[2], (int) $m[3], (int) $m[1]);
    }

    public static function isValidMonth($val): bool
    {
        if ($val === null || $val === '') {
            return true;
        }
        return is_string($val) && preg_match(self::MONTH_REGEX, $val) === 1;
    }

    public static function isValidAmountCents($val, int $maxAmountCents): bool
    {
        if (!is_int($val)) {
            return false;
        }
        return $val >= 0 && $val <= $maxAmountCents;
    }

    public static function isValidTimestampMs($val): bool
    {
        return is_int($val) && $val >= 0;
    }

    public static function isOptionalTimestampMs($val): bool
    {
        if ($val === null) {
            return true;
        }
        return is_int($val) && $val >= 0;
    }

    public static function isIntFlag($val): bool
    {
        return $val === 0 || $val === 1 || $val === true || $val === false;
    }
}
