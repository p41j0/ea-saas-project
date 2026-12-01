-- Enable extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Enum types
CREATE TYPE user_role AS ENUM ('admin', 'user', 'super_admin');
CREATE TYPE subscription_plan AS ENUM ('monthly', 'yearly', 'lifetime');
CREATE TYPE subscription_status AS ENUM ('pending', 'active', 'expired', 'cancelled', 'past_due');
CREATE TYPE payment_status AS ENUM ('pending', 'paid', 'failed', 'refunded');
CREATE TYPE notification_channel AS ENUM ('telegram', 'email', 'whatsapp');
CREATE TYPE notification_status AS ENUM ('pending', 'sent', 'failed');
CREATE TYPE backtest_status AS ENUM ('pending', 'parsing', 'parsed', 'failed');

-- Table: users
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(255),
    role user_role NOT NULL DEFAULT 'user',
    is_active BOOLEAN NOT NULL DEFAULT true,
    email_verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table: eas
CREATE TABLE eas (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    seller_id UUID REFERENCES users(id) ON DELETE SET NULL,
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(255) UNIQUE NOT NULL,
    description TEXT,
    short_description VARCHAR(500),
    version VARCHAR(50) NOT NULL DEFAULT '1.0.0',
    file_path VARCHAR(512),
    preview_image_url VARCHAR(512),
    price DECIMAL(12,2) NOT NULL DEFAULT 0,
    currency VARCHAR(3) NOT NULL DEFAULT 'USD',
    is_lifetime_available BOOLEAN NOT NULL DEFAULT true,
    is_active BOOLEAN NOT NULL DEFAULT true,
    is_featured BOOLEAN NOT NULL DEFAULT false,
    ea_score INTEGER CHECK (ea_score BETWEEN 0 AND 100) DEFAULT 0,
    risk_grade VARCHAR(1) CHECK (risk_grade IN ('A','B','C','D')) DEFAULT 'D',
    tags JSONB DEFAULT '[]'::jsonb,
    tagging_confidence JSONB DEFAULT '{}'::jsonb,
    tagging_reason TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table: backtest_data
CREATE TABLE backtest_data (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ea_id UUID NOT NULL REFERENCES eas(id) ON DELETE CASCADE,
    uploaded_by UUID REFERENCES users(id) ON DELETE SET NULL,
    file_name VARCHAR(255) NOT NULL,
    file_path VARCHAR(512) NOT NULL,
    file_hash VARCHAR(64),
    raw_html TEXT,
    parsed_data JSONB,
    status backtest_status NOT NULL DEFAULT 'pending',
    error_message TEXT,
    parsed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table: licenses
CREATE TABLE licenses (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    license_key VARCHAR(128) UNIQUE NOT NULL,
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ea_id UUID NOT NULL REFERENCES eas(id) ON DELETE CASCADE,
    max_accounts INTEGER NOT NULL DEFAULT 1,
    expires_at TIMESTAMPTZ,
    is_active BOOLEAN NOT NULL DEFAULT true,
    revoked_at TIMESTAMPTZ,
    revoked_reason VARCHAR(255),
    version VARCHAR(50),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table: license_accounts (account binding)
CREATE TABLE license_accounts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    license_id UUID NOT NULL REFERENCES licenses(id) ON DELETE CASCADE,
    account_number VARCHAR(64) NOT NULL,
    bound_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_validated_at TIMESTAMPTZ,
    ip_address VARCHAR(64),
    UNIQUE(license_id, account_number)
);

-- Table: payments
-- Dibuat sebelum subscriptions: subscriptions.payment_id FK ke payments,
-- sedangkan payments.subscription_id FK kembali ke subscriptions. FK yang ke arah
-- subscriptions ditambahkan lewat ALTER TABLE di bawah supaya urutannya sah.
CREATE TABLE payments (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ea_id UUID REFERENCES eas(id) ON DELETE SET NULL,
    subscription_id UUID,
    amount DECIMAL(12,2) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'USD',
    provider VARCHAR(64) NOT NULL,
    provider_payment_id VARCHAR(255),
    status payment_status NOT NULL DEFAULT 'pending',
    invoice_url VARCHAR(512),
    invoice_number VARCHAR(128),
    webhook_payload JSONB,
    paid_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table: subscriptions
CREATE TABLE subscriptions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    plan subscription_plan NOT NULL,
    status subscription_status NOT NULL DEFAULT 'pending',
    starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ends_at TIMESTAMPTZ,
    auto_renew BOOLEAN NOT NULL DEFAULT false,
    payment_id UUID REFERENCES payments(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE payments
    ADD CONSTRAINT payments_subscription_id_fkey
    FOREIGN KEY (subscription_id) REFERENCES subscriptions(id) ON DELETE SET NULL;

-- Table: broker_referral
CREATE TABLE broker_referral (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    logo_url VARCHAR(512),
    website_url VARCHAR(512),
    referral_url VARCHAR(1024) NOT NULL,
    admin_rating DECIMAL(2,1) CHECK (admin_rating BETWEEN 0 AND 5),
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT true,
    click_count INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table: referral_clicks
CREATE TABLE referral_clicks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    broker_id UUID NOT NULL REFERENCES broker_referral(id) ON DELETE CASCADE,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    ip_address VARCHAR(64),
    user_agent TEXT,
    clicked_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table: notifications
CREATE TABLE notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    type VARCHAR(64) NOT NULL,
    channel notification_channel NOT NULL,
    status notification_status NOT NULL DEFAULT 'pending',
    recipient VARCHAR(255),
    subject VARCHAR(255),
    payload JSONB,
    sent_at TIMESTAMPTZ,
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Table: audit_logs
CREATE TABLE audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    action VARCHAR(128) NOT NULL,
    entity_type VARCHAR(64),
    entity_id UUID,
    old_values JSONB,
    new_values JSONB,
    ip_address VARCHAR(64),
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_eas_seller ON eas(seller_id);
CREATE INDEX idx_eas_active_featured ON eas(is_active, is_featured);
CREATE INDEX idx_backtest_ea ON backtest_data(ea_id);
CREATE INDEX idx_backtest_status ON backtest_data(status);
CREATE INDEX idx_license_key ON licenses(license_key);
CREATE INDEX idx_license_user ON licenses(user_id);
CREATE INDEX idx_license_accounts_license ON license_accounts(license_id);
CREATE INDEX idx_subscription_user ON subscriptions(user_id);
CREATE INDEX idx_payment_user ON payments(user_id);
CREATE INDEX idx_notification_user ON notifications(user_id);
CREATE INDEX idx_notification_status ON notifications(status);
CREATE INDEX idx_audit_user ON audit_logs(user_id);
CREATE INDEX idx_audit_created ON audit_logs(created_at);
-- Webhook mencari pembayaran berdasarkan (provider, provider_payment_id)
CREATE INDEX idx_payment_provider_ref ON payments(provider, provider_payment_id);
CREATE INDEX idx_referral_clicks_broker ON referral_clicks(broker_id);

-- Trigger for updated_at
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Hanya tabel yang benar-benar memiliki kolom updated_at. license_accounts dan
-- notifications tidak punya kolom tersebut, sehingga trigger akan gagal saat UPDATE.
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOR tbl IN
        SELECT unnest(ARRAY[
            'users', 'eas', 'backtest_data', 'licenses',
            'subscriptions', 'payments', 'broker_referral'
        ])
    LOOP
        EXECUTE format(
            'CREATE TRIGGER update_%I_updated_at BEFORE UPDATE ON %I FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();',
            tbl, tbl
        );
    END LOOP;
END $$;