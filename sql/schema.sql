CREATE DATABASE IF NOT EXISTS boxmint CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE boxmint;

CREATE TABLE IF NOT EXISTS code_batches (
    id CHAR(36) PRIMARY KEY,
    product_sku VARCHAR(40) NOT NULL,
    product_name VARCHAR(80) NOT NULL,
    points_value INT NOT NULL,
    quantity INT NOT NULL,
    expires_at DATETIME(6) NULL,
    created_at DATETIME(6) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS customers (
    id CHAR(36) PRIMARY KEY,
    contact_key VARCHAR(120) NOT NULL UNIQUE,
    display_name VARCHAR(60) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NULL,
    points_balance INT NOT NULL DEFAULT 0,
    lifetime_points INT NOT NULL DEFAULT 0,
    created_at DATETIME(6) NOT NULL,
    last_seen_at DATETIME(6) NOT NULL,
    INDEX idx_customers_name (display_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS claim_codes (
    id CHAR(36) PRIMARY KEY,
    batch_id CHAR(36) NOT NULL,
    code_hash CHAR(64) NOT NULL UNIQUE,
    code_hint CHAR(4) NOT NULL,
    status ENUM('unused', 'redeemed', 'revoked') NOT NULL DEFAULT 'unused',
    redeemed_by CHAR(36) NULL,
    redeemed_at DATETIME(6) NULL,
    INDEX idx_codes_batch (batch_id, status),
    CONSTRAINT fk_codes_batch FOREIGN KEY (batch_id) REFERENCES code_batches(id) ON DELETE CASCADE,
    CONSTRAINT fk_codes_customer FOREIGN KEY (redeemed_by) REFERENCES customers(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS point_ledger (
    id CHAR(36) PRIMARY KEY,
    customer_id CHAR(36) NOT NULL,
    delta INT NOT NULL,
    reason VARCHAR(32) NOT NULL,
    reference_id CHAR(36) NULL,
    note VARCHAR(255) NULL,
    created_at DATETIME(6) NOT NULL,
    INDEX idx_ledger_cust (customer_id, created_at),
    CONSTRAINT fk_ledger_cust FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS rewards (
    id CHAR(36) PRIMARY KEY,
    title VARCHAR(80) NOT NULL,
    description VARCHAR(240) NOT NULL,
    points_cost INT NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    created_at DATETIME(6) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS redemptions (
    id CHAR(36) PRIMARY KEY,
    customer_id CHAR(36) NOT NULL,
    reward_id CHAR(36) NOT NULL,
    points_spent INT NOT NULL,
    status ENUM('pending', 'fulfilled', 'rejected') NOT NULL DEFAULT 'pending',
    created_at DATETIME(6) NOT NULL,
    updated_at DATETIME(6) NOT NULL,
    CONSTRAINT fk_red_cust FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
    CONSTRAINT fk_red_reward FOREIGN KEY (reward_id) REFERENCES rewards(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS fraud_alerts (
    id CHAR(36) PRIMARY KEY,
    ip_hash CHAR(16) NOT NULL,
    contact_key VARCHAR(120) NULL,
    reason VARCHAR(160) NOT NULL,
    attempt_count INT NOT NULL DEFAULT 1,
    created_at DATETIME(6) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS product_ratings (
    id CHAR(36) PRIMARY KEY,
    customer_id CHAR(36) NOT NULL,
    product_sku VARCHAR(40) NOT NULL,
    stars TINYINT NOT NULL,
    review_text VARCHAR(200) NULL,
    created_at DATETIME(6) NOT NULL,
    UNIQUE KEY uniq_cust_sku_rating (customer_id, product_sku),
    CONSTRAINT fk_pr_cust FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO rewards (id, title, description, points_cost, is_active, created_at) VALUES
('11111111-1111-4111-8111-111111111101', 'Free Bonus Product Box', 'Redeem for any standard factory product box shipped free.', 300, 1, NOW(6)),
('11111111-1111-4111-8111-111111111102', '$10 Factory Store Voucher', 'Digital discount code valid on direct factory orders.', 500, 1, NOW(6)),
('11111111-1111-4111-8111-111111111103', 'Limited Edition Merch Kit', 'Factory-branded insulated bottle and tote bag.', 1000, 1, NOW(6));
