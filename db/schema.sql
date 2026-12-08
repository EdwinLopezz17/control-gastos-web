CREATE TABLE IF NOT EXISTS users (
  id CHAR(36) NOT NULL PRIMARY KEY,
  email VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  name VARCHAR(100) NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS cards (
  id CHAR(36) NOT NULL PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  alias VARCHAR(60) NOT NULL,
  bank VARCHAR(60) NOT NULL DEFAULT '',
  last_digits VARCHAR(4) NOT NULL DEFAULT '',
  credit_limit DECIMAL(12,2) NOT NULL DEFAULT 0,
  statement_day TINYINT UNSIGNED NOT NULL,
  payment_due_day TINYINT UNSIGNED NOT NULL,
  requires_monthly_use BOOLEAN NOT NULL DEFAULT TRUE,
  reminder_days_before SMALLINT UNSIGNED NOT NULL DEFAULT 3,
  membership_month TINYINT UNSIGNED NULL,
  membership_day TINYINT UNSIGNED NULL,
  membership_reminder_days SMALLINT UNSIGNED NOT NULL DEFAULT 7,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  deleted_at BIGINT NULL,
  server_updated_at BIGINT NOT NULL,
  KEY idx_cards_user_sync (user_id, server_updated_at),
  CONSTRAINT fk_cards_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS expenses (
  id CHAR(36) NOT NULL PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  card_id CHAR(36) NULL,
  amount DECIMAL(12,2) NOT NULL,
  description VARCHAR(255) NOT NULL DEFAULT '',
  expense_date DATE NOT NULL,
  kind ENUM('NECESIDAD','GUSTO','OTRO') NOT NULL DEFAULT 'OTRO',
  category VARCHAR(60) NOT NULL DEFAULT '',
  subcategory VARCHAR(60) NOT NULL DEFAULT '',
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  deleted_at BIGINT NULL,
  server_updated_at BIGINT NOT NULL,
  KEY idx_expenses_user_date (user_id, expense_date),
  KEY idx_expenses_user_card (user_id, card_id),
  KEY idx_expenses_user_sync (user_id, server_updated_at),
  CONSTRAINT fk_expenses_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS incomes (
  id CHAR(36) NOT NULL PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  source VARCHAR(100) NOT NULL DEFAULT '',
  income_date DATE NOT NULL,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  deleted_at BIGINT NULL,
  server_updated_at BIGINT NOT NULL,
  KEY idx_incomes_user_date (user_id, income_date),
  KEY idx_incomes_user_sync (user_id, server_updated_at),
  CONSTRAINT fk_incomes_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS card_month_status (
  user_id CHAR(36) NOT NULL,
  card_id CHAR(36) NOT NULL,
  month_key CHAR(7) NOT NULL,
  marked_as_used BOOLEAN NOT NULL DEFAULT FALSE,
  paid BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at BIGINT NOT NULL,
  deleted_at BIGINT NULL,
  server_updated_at BIGINT NOT NULL,
  PRIMARY KEY (card_id, month_key),
  KEY idx_status_user_month (user_id, month_key),
  KEY idx_status_user_sync (user_id, server_updated_at),
  CONSTRAINT fk_status_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS custom_categories (
  user_id CHAR(36) NOT NULL,
  name VARCHAR(30) NOT NULL,
  updated_at BIGINT NOT NULL,
  deleted_at BIGINT NULL,
  server_updated_at BIGINT NOT NULL,
  PRIMARY KEY (user_id, name),
  KEY idx_categories_user_sync (user_id, server_updated_at),
  CONSTRAINT fk_categories_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
