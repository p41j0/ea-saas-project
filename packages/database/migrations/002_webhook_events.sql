-- =============================================================================
-- Migrasi: Webhook Events Idempotent Tracking
-- =============================================================================
-- Tabel untuk merekam webhook yang sudah diterima untuk mencegah proses
-- duplikat (idempotency). Setiap webhook diproses hanya sekali.
-- =============================================================================

-- Enum untuk status webhook
CREATE TYPE webhook_status AS ENUM ('pending', 'processed', 'failed', 'ignored');

-- Tabel webhook_events
CREATE TABLE webhook_events (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    provider VARCHAR(64) NOT NULL,                           -- 'stripe', 'midtrans', 'xendit'
    provider_event_id VARCHAR(255) NOT NULL,                 -- ID unik dari provider (mis: evt_123, transaction_id)
    provider_payment_id VARCHAR(255),                        -- Payment/Order ID yang dikaitkan
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMPTZ,
    status webhook_status NOT NULL DEFAULT 'pending',
    payload JSONB,                                           -- Payload lengkap webhook untuk audit
    error_message TEXT,                                      -- Pesan error jika proses gagal
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(provider, provider_event_id)                     -- Constraint untuk idempotency
);

-- Index untuk pencarian cepat berdasarkan provider_payment_id
CREATE INDEX idx_webhook_events_provider_payment ON webhook_events(provider_payment_id);
CREATE INDEX idx_webhook_events_status ON webhook_events(status);
CREATE INDEX idx_webhook_events_received_at ON webhook_events(received_at);

-- Trigger untuk updated_at
CREATE TRIGGER update_webhook_events_updated_at 
    BEFORE UPDATE ON webhook_events 
    FOR EACH ROW 
    EXECUTE FUNCTION update_updated_at_column();