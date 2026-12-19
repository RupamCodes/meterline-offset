-- Phase 4B: Full lead fields, rolling 24h concurrency-safe deduplication,
-- and durable transactional email delivery tracking & quotas.
-- Forward-only migration (006).

-- ============================================================
-- 1. Extend leads table with optional fields & email tracking
-- ============================================================

ALTER TABLE leads
    ADD COLUMN IF NOT EXISTS company TEXT,
    ADD COLUMN IF NOT EXISTS role TEXT,
    ADD COLUMN IF NOT EXISTS monthly_spend_band TEXT,
    ADD COLUMN IF NOT EXISTS conversion_intent TEXT NOT NULL DEFAULT 'report_email',
    ADD COLUMN IF NOT EXISTS email_status TEXT NOT NULL DEFAULT 'not_requested',
    ADD COLUMN IF NOT EXISTS email_provider_id TEXT,
    ADD COLUMN IF NOT EXISTS email_error TEXT,
    ADD COLUMN IF NOT EXISTS email_attempted_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- Drop the UTC calendar-day unique index in favor of true rolling 24h
-- advisory-locked deduplication inside lead_create_v2.
DROP INDEX IF EXISTS leads_unique_email_report_day_idx;

-- Supporting index for fast rolling 24h duplicate lookups
CREATE INDEX IF NOT EXISTS leads_email_report_created_idx
    ON leads (lower(email), report_id, created_at DESC);

-- ============================================================
-- 2. Durable email quota tables (below Resend free tier limits)
-- ============================================================

CREATE TABLE IF NOT EXISTS email_quota_daily (
    day DATE PRIMARY KEY,
    count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS rate_limit_email_ip_hour (
    ip_hash TEXT NOT NULL,
    window_start TIMESTAMPTZ NOT NULL,
    count INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (ip_hash, window_start)
);

ALTER TABLE email_quota_daily ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_limit_email_ip_hour ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role full access" ON email_quota_daily;
CREATE POLICY "Service role full access" ON email_quota_daily
    FOR ALL USING (auth.role() = 'service_role');

DROP POLICY IF EXISTS "Service role full access" ON rate_limit_email_ip_hour;
CREATE POLICY "Service role full access" ON rate_limit_email_ip_hour
    FOR ALL USING (auth.role() = 'service_role');

REVOKE ALL ON email_quota_daily FROM anon, authenticated, PUBLIC;
REVOKE ALL ON rate_limit_email_ip_hour FROM anon, authenticated, PUBLIC;

-- ============================================================
-- 3. Concurrency-safe lead_create_v2 with rolling 24h window
-- ============================================================

CREATE OR REPLACE FUNCTION lead_create_v2(
    p_email TEXT,
    p_source TEXT,
    p_report_id UUID DEFAULT NULL,
    p_company TEXT DEFAULT NULL,
    p_role TEXT DEFAULT NULL,
    p_monthly_spend_band TEXT DEFAULT NULL,
    p_conversion_intent TEXT DEFAULT 'report_email',
    p_initial_email_status TEXT DEFAULT 'not_requested'
)
RETURNS JSONB
SET search_path = public, pg_temp
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_email TEXT;
    v_lock_key BIGINT;
    v_existing RECORD;
    v_lead_id UUID;
    v_created_at TIMESTAMPTZ;
BEGIN
    v_email := lower(trim(COALESCE(p_email, '')));
    IF v_email = '' OR length(v_email) > 254 OR v_email !~ '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' THEN
        RAISE EXCEPTION 'Invalid email address';
    END IF;

    IF p_company IS NOT NULL AND length(p_company) > 100 THEN
        RAISE EXCEPTION 'Company name too long';
    END IF;

    IF p_role IS NOT NULL AND length(p_role) > 50 THEN
        RAISE EXCEPTION 'Role too long';
    END IF;

    IF p_monthly_spend_band IS NOT NULL AND length(p_monthly_spend_band) > 50 THEN
        RAISE EXCEPTION 'Monthly spend band too long';
    END IF;

    IF p_conversion_intent NOT IN ('committed_capacity', 'price_alerts', 'report_email') THEN
        RAISE EXCEPTION 'Invalid conversion intent';
    END IF;

    IF p_initial_email_status NOT IN (
        'not_requested', 'pending', 'provider_accepted', 'failed',
        'skipped_unconfigured', 'quota_exceeded', 'duplicate_suppressed'
    ) THEN
        RAISE EXCEPTION 'Invalid email status';
    END IF;

    IF p_report_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM reports WHERE id = p_report_id) THEN
        RAISE EXCEPTION 'Referenced report not found';
    END IF;

    -- Acquire transaction-scoped advisory lock per (normalized email, report_id)
    -- Guarantees true rolling 24-hour deduplication across UTC midnight under concurrency.
    v_lock_key := hashtextextended(v_email || ':' || COALESCE(p_report_id::text, 'none'), 0);
    PERFORM pg_advisory_xact_lock(v_lock_key);

    SELECT id, created_at INTO v_existing
    FROM leads
    WHERE lower(email) = v_email
      AND report_id IS NOT DISTINCT FROM p_report_id
      AND created_at >= NOW() - INTERVAL '24 hours'
    ORDER BY created_at DESC
    LIMIT 1;

    IF FOUND THEN
        RETURN jsonb_build_object(
            'id', v_existing.id,
            'created_at', v_existing.created_at,
            'duplicate', TRUE
        );
    END IF;

    INSERT INTO leads (
        email,
        source,
        report_id,
        company,
        role,
        monthly_spend_band,
        conversion_intent,
        email_status
    )
    VALUES (
        v_email,
        COALESCE(NULLIF(trim(p_source), ''), 'results-page'),
        p_report_id,
        NULLIF(trim(p_company), ''),
        NULLIF(trim(p_role), ''),
        NULLIF(trim(p_monthly_spend_band), ''),
        p_conversion_intent,
        p_initial_email_status
    )
    RETURNING id, created_at INTO v_lead_id, v_created_at;

    RETURN jsonb_build_object(
        'id', v_lead_id,
        'created_at', v_created_at,
        'duplicate', FALSE
    );
END;
$$;

-- ============================================================
-- 4. Email delivery status update RPC
-- ============================================================

CREATE OR REPLACE FUNCTION lead_update_email_status(
    p_lead_id UUID,
    p_status TEXT,
    p_provider_id TEXT DEFAULT NULL,
    p_error TEXT DEFAULT NULL
)
RETURNS JSONB
SET search_path = public, pg_temp
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    IF p_status NOT IN (
        'not_requested', 'pending', 'provider_accepted', 'failed',
        'skipped_unconfigured', 'quota_exceeded', 'duplicate_suppressed'
    ) THEN
        RAISE EXCEPTION 'Invalid email status';
    END IF;

    UPDATE leads
    SET email_status = p_status,
        email_provider_id = p_provider_id,
        email_error = CASE WHEN p_error IS NOT NULL THEN left(p_error, 300) ELSE NULL END,
        email_attempted_at = NOW(),
        updated_at = NOW()
    WHERE id = p_lead_id;

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    RETURN jsonb_build_object('id', p_lead_id, 'email_status', p_status);
END;
$$;

-- ============================================================
-- 5. Atomic daily + per-IP hourly email quota reservation
-- ============================================================

CREATE OR REPLACE FUNCTION email_quota_reserve(
    p_ip_hash TEXT,
    p_daily_limit INTEGER DEFAULT 50,
    p_ip_hour_limit INTEGER DEFAULT 3
)
RETURNS JSONB
SET search_path = public, pg_temp
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_day DATE := (NOW() AT TIME ZONE 'UTC')::date;
    v_window TIMESTAMPTZ := date_trunc('hour', NOW());
    v_ip_count INTEGER;
    v_day_count INTEGER;
BEGIN
    IF p_ip_hash IS NULL OR length(p_ip_hash) <> 16 THEN
        RETURN jsonb_build_object('allowed', FALSE, 'reason', 'invalid_ip_hash');
    END IF;

    -- Check and increment per-IP hourly email quota first
    INSERT INTO rate_limit_email_ip_hour (ip_hash, window_start, count)
    VALUES (p_ip_hash, v_window, 1)
    ON CONFLICT (ip_hash, window_start)
    DO UPDATE SET count = rate_limit_email_ip_hour.count + 1
    WHERE rate_limit_email_ip_hour.count < p_ip_hour_limit
    RETURNING count INTO v_ip_count;

    IF NOT FOUND THEN
        RETURN jsonb_build_object('allowed', FALSE, 'reason', 'ip_hour_quota_exceeded');
    END IF;

    -- Check and increment global daily email quota (default 50/day, well below Resend's 100/day free limit)
    INSERT INTO email_quota_daily (day, count)
    VALUES (v_day, 1)
    ON CONFLICT (day)
    DO UPDATE SET count = email_quota_daily.count + 1
    WHERE email_quota_daily.count < p_daily_limit
    RETURNING count INTO v_day_count;

    IF NOT FOUND THEN
        -- Roll back IP count so user's hourly slot isn't burned by global exhaustion
        UPDATE rate_limit_email_ip_hour
        SET count = GREATEST(0, count - 1)
        WHERE ip_hash = p_ip_hash AND window_start = v_window;

        RETURN jsonb_build_object('allowed', FALSE, 'reason', 'daily_quota_exceeded');
    END IF;

    RETURN jsonb_build_object(
        'allowed', TRUE,
        'daily_used', v_day_count,
        'daily_remaining', GREATEST(0, p_daily_limit - v_day_count)
    );
END;
$$;

-- ============================================================
-- 6. Strict service_role-only permissions
-- ============================================================

GRANT EXECUTE ON FUNCTION lead_create_v2(TEXT, TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION lead_update_email_status(UUID, TEXT, TEXT, TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION email_quota_reserve(TEXT, INTEGER, INTEGER) TO service_role;

REVOKE EXECUTE ON FUNCTION lead_create_v2(TEXT, TEXT, UUID, TEXT, TEXT, TEXT, TEXT, TEXT) FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION lead_update_email_status(UUID, TEXT, TEXT, TEXT) FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION email_quota_reserve(TEXT, INTEGER, INTEGER) FROM anon, authenticated, PUBLIC;
