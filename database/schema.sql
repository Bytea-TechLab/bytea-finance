-- Schema inicial — App de Finanças Pessoais (MariaDB / MySQL, utf8mb4, InnoDB)
-- Importável diretamente pelo phpMyAdmin em banco vazio.

SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE IF NOT EXISTS users (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  email         VARCHAR(190) NOT NULL UNIQUE,
  name          VARCHAR(80)  NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at    BIGINT UNSIGNED NOT NULL,
  last_login_at BIGINT UNSIGNED NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS api_tokens (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id      INT UNSIGNED NOT NULL,
  token_hash   CHAR(64) NOT NULL UNIQUE,
  device_label VARCHAR(80) NULL,
  created_at   BIGINT UNSIGNED NOT NULL,
  last_used_at BIGINT UNSIGNED NOT NULL,
  expires_at   BIGINT UNSIGNED NOT NULL,
  revoked_at   BIGINT UNSIGNED NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS payment_methods (
  id                CHAR(36) PRIMARY KEY,
  user_id           INT UNSIGNED NOT NULL,
  name              VARCHAR(60) NOT NULL,
  type              ENUM('credit','debit','pix','voucher','cash','other') NOT NULL,
  color             CHAR(7) NULL,
  sort_order        INT NOT NULL DEFAULT 0,
  archived          TINYINT(1) NOT NULL DEFAULT 0,
  created_at        BIGINT UNSIGNED NOT NULL,
  updated_at        BIGINT UNSIGNED NOT NULL,
  client_updated_at BIGINT UNSIGNED NOT NULL,
  deleted_at        BIGINT UNSIGNED NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_sync (user_id, updated_at, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS categories (
  id                CHAR(36) PRIMARY KEY,
  user_id           INT UNSIGNED NOT NULL,
  name              VARCHAR(60) NOT NULL,
  kind              ENUM('expense','income') NOT NULL,
  parent_id         CHAR(36) NULL,
  color             CHAR(7) NULL,
  sort_order        INT NOT NULL DEFAULT 0,
  archived          TINYINT(1) NOT NULL DEFAULT 0,
  created_at        BIGINT UNSIGNED NOT NULL,
  updated_at        BIGINT UNSIGNED NOT NULL,
  client_updated_at BIGINT UNSIGNED NOT NULL,
  deleted_at        BIGINT UNSIGNED NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_sync (user_id, updated_at, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS transactions (
  id                CHAR(36) PRIMARY KEY,
  user_id           INT UNSIGNED NOT NULL,
  type              ENUM('expense','income') NOT NULL,
  amount_cents      BIGINT UNSIGNED NOT NULL,
  occurred_on       DATE NOT NULL,
  category_id       CHAR(36) NULL,
  payment_method_id CHAR(36) NULL,
  description       VARCHAR(255) NOT NULL DEFAULT '',
  notes             TEXT NULL,
  created_at        BIGINT UNSIGNED NOT NULL,
  updated_at        BIGINT UNSIGNED NOT NULL,
  client_updated_at BIGINT UNSIGNED NOT NULL,
  deleted_at        BIGINT UNSIGNED NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_sync (user_id, updated_at, id),
  INDEX idx_date (user_id, occurred_on)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS budgets (
  id                CHAR(36) PRIMARY KEY,
  user_id           INT UNSIGNED NOT NULL,
  category_id       CHAR(36) NOT NULL,
  month             CHAR(7) NULL,
  amount_cents      BIGINT UNSIGNED NOT NULL,
  created_at        BIGINT UNSIGNED NOT NULL,
  updated_at        BIGINT UNSIGNED NOT NULL,
  client_updated_at BIGINT UNSIGNED NOT NULL,
  deleted_at        BIGINT UNSIGNED NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_sync (user_id, updated_at, id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rate_limits (
  key_hash     CHAR(64) NOT NULL,
  window_start BIGINT UNSIGNED NOT NULL,
  hits         INT UNSIGNED NOT NULL,
  PRIMARY KEY (key_hash, window_start)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
