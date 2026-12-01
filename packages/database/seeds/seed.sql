-- Seed data for development and testing
-- Semua statement di bawah idempoten: bisa dijalankan berkali-kali tanpa
-- memunculkan duplikat atau error unique-violation.

-- Users (passwords: admin123, buyer123)
INSERT INTO users (email, password_hash, full_name, role) VALUES
('admin@easaas.local', crypt('admin123', gen_salt('bf')), 'System Administrator', 'super_admin'),
('buyer@easaas.local', crypt('buyer123', gen_salt('bf')), 'Contoh Pembeli', 'user')
ON CONFLICT (email) DO NOTHING;

-- Broker referrals (tidak ada unique constraint pada name, jadi pakai guard)
INSERT INTO broker_referral (name, logo_url, website_url, referral_url, admin_rating, description)
SELECT v.name, v.logo_url, v.website_url, v.referral_url, v.admin_rating, v.description
FROM (VALUES
  ('Broker A', '/images/brokers/broker-a.png', 'https://broker-a.com', 'https://broker-a.com/go?ref=easaas', 4.5, 'ECN broker dengan spread rendah dan eksekusi cepat'),
  ('Broker B', '/images/brokers/broker-b.png', 'https://broker-b.com', 'https://broker-b.com/partner/easaas', 4.0, 'Support lokal 24 jam dan regulasi terpercaya')
) AS v(name, logo_url, website_url, referral_url, admin_rating, description)
WHERE NOT EXISTS (SELECT 1 FROM broker_referral e WHERE e.name = v.name);

-- Example EAs
-- Disajikan sebagai VALUES CTE supaya bisa disaring dengan guard slug.
INSERT INTO eas (seller_id, name, slug, description, short_description, version, price, currency, is_active, is_featured, ea_score, risk_grade, tags, tagging_reason)
SELECT v.seller_id, v.name, v.slug, v.description, v.short_description, v.version, v.price, v.currency, v.is_active, v.is_featured, v.ea_score, v.risk_grade, v.tags::jsonb, v.tagging_reason
FROM (VALUES
(NULL::uuid, 'Golden Scalper EA', 'golden-scalper-ea', 'Scalping EA profesional untuk XAUUSD pada timeframe M15 dengan sistem manajemen risiko canggih.', 'Scalping XAUUSD M15', '1.2.0', 99.00, 'USD', true, true, 88, 'A', '["scalping"]', 'Rata-rata durasi trade 8 menit, terdeteksi pola scalping dengan confidence 85%'),
(NULL::uuid, 'Trend Master Pro', 'trend-master-pro', 'Trend following EA dengan filter Moving Average internal untuk deteksi arah tren mercado.', 'Trend Following MA', '2.0.1', 149.00, 'USD', true, true, 72, 'B', '["trend_following"]', 'Parameter Moving Average terdeteksi, entry searah kemiringan harga'),
(NULL::uuid, 'Grid Recovery System', 'grid-recovery-system', 'Grid trading system dengan banyak posisi searah tanpa stop loss jelas.', 'Grid Trading', '3.0.0', 199.00, 'USD', true, false, 45, 'C', '["grid"]', 'Banyak posisi terbuka searah tanpa SL, jarak pips tetap terdeteksi'),
(NULL::uuid, 'Martingale Pro EA', 'martingale-pro-ea', 'Martingale system dengan lipat ganda lot setelah loss dan parameter MaxOrders.', 'Martingale System', '1.5.0', 249.00, 'USD', true, false, 38, 'D', '["martingale"]', 'Ditemukan parameter Step dan Multiplier, pola lot lipat ganda setelah loss')
) AS v(seller_id, name, slug, description, short_description, version, price, currency, is_active, is_featured, ea_score, risk_grade, tags, tagging_reason)
WHERE NOT EXISTS (SELECT 1 FROM eas e WHERE e.slug = v.slug);