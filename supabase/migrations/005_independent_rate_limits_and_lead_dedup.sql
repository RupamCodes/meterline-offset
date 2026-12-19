-- Independent rate-limit buckets for reports and leads + concurrency-safe lead deduplication
-- Forward-only migration (005)

-- ============================================================
-- Dedicated rate-limit tables (isolated from AI intake bucket)
-- ============================================================

CREATE TABLE IF NOT EXISTS rate_limit_report_ip_hour (
    ip_hash TEXT NOT NULL,
    window_start TIMESTAMPTZ NOT NULL,
    count INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (ip_hash, window_start)
);

CREATE TABLE IF NOT EXISTS rate_limit_lead_ip_hour (
    ip_hash TEXT NOT NULL,
    window_start TIMESTAMPTZ NOT NULL,
    count INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (ip_hash, window_start)
);

ALTER TABLE rate_limit_report_ip_hour ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_limit_lead_ip_hour ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Service role full access" ON rate_limit_report_ip_hour;
CREATE POLICY "Service role full access" ON rate_limit_report_ip_hour
    FOR ALL USING (auth.role() = 'service_role');

DROP POLICY IF EXISTS "Service role full access" ON rate_limit_lead_ip_hour;
CREATE POLICY "Service role full access" ON rate_limit_lead_ip_hour
    FOR ALL USING (auth.role() = 'service_role');

REVOKE ALL ON rate_limit_report_ip_hour FROM anon, authenticated, PUBLIC;
REVOKE ALL ON rate_limit_lead_ip_hour FROM anon, authenticated, PUBLIC;

-- ============================================================
-- Independent report creation rate limit (10 per hour per IP)
-- ============================================================

CREATE OR REPLACE FUNCTION rate_limit_report_create(p_ip_hash TEXT)
RETURNS JSONB
SET search_path = public, pg_temp
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_window_start TIMESTAMPTZ;
    v_current_count INTEGER;
    v_limit INTEGER := 10;
BEGIN
    IF p_ip_hash IS NULL OR length(p_ip_hash) <> 16 THEN
        RETURN jsonb_build_object('allowed', FALSE);
    END IF;

    v_window_start := date_trunc('hour', NOW());

    INSERT INTO rate_limit_report_ip_hour (ip_hash, window_start, count)
    VALUES (p_ip_hash, v_window_start, 1)
    ON CONFLICT (ip_hash, window_start)
    DO UPDATE SET count = rate_limit_report_ip_hour.count + 1
    WHERE rate_limit_report_ip_hour.count < v_limit
    RETURNING count INTO v_current_count;

    IF FOUND THEN
        RETURN jsonb_build_object('allowed', TRUE);
    END IF;

    RETURN jsonb_build_object('allowed', FALSE);
END;
$$;

-- ============================================================
-- Independent lead creation rate limit (5 per hour per IP)
-- ============================================================

CREATE OR REPLACE FUNCTION rate_limit_lead_create(p_ip_hash TEXT)
RETURNS JSONB
SET search_path = public, pg_temp
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_window_start TIMESTAMPTZ;
    v_current_count INTEGER;
    v_limit INTEGER := 5;
BEGIN
    IF p_ip_hash IS NULL OR length(p_ip_hash) <> 16 THEN
        RETURN jsonb_build_object('allowed', FALSE);
    END IF;

    v_window_start := date_trunc('hour', NOW());

    INSERT INTO rate_limit_lead_ip_hour (ip_hash, window_start, count)
    VALUES (p_ip_hash, v_window_start, 1)
    ON CONFLICT (ip_hash, window_start)
    DO UPDATE SET count = rate_limit_lead_ip_hour.count + 1
    WHERE rate_limit_lead_ip_hour.count < v_limit
    RETURNING count INTO v_current_count;

    IF FOUND THEN
        RETURN jsonb_build_object('allowed', TRUE);
    END IF;

    RETURN jsonb_build_object('allowed', FALSE);
END;
$$;

-- ============================================================
-- Concurrency-safe lead deduplication
-- ============================================================

CREATE UNIQUE INDEX IF NOT EXISTS leads_unique_email_report_day_idx
    ON leads (lower(email), report_id, ((created_at AT TIME ZONE 'UTC')::date))
    WHERE report_id IS NOT NULL;

CREATE OR REPLACE FUNCTION lead_duplicate_check(
    p_email TEXT,
    p_report_id UUID,
    p_since TIMESTAMPTZ
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_lead RECORD;
BEGIN
    SELECT id, created_at INTO v_lead
    FROM leads
    WHERE lower(email) = lower(p_email)
      AND report_id = p_report_id
      AND created_at >= p_since
    LIMIT 1;

    IF FOUND THEN
        RETURN jsonb_build_object('id', v_lead.id, 'created_at', v_lead.created_at);
    END IF;

    RETURN NULL;
END;
$$;

-- ============================================================
-- Restrict RPC execution strictly to service_role
-- ============================================================

GRANT EXECUTE ON FUNCTION rate_limit_report_create(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION rate_limit_lead_create(TEXT) TO service_role;
GRANT EXECUTE ON FUNCTION lead_duplicate_check(TEXT, UUID, TIMESTAMPTZ) TO service_role;

REVOKE EXECUTE ON FUNCTION rate_limit_report_create(TEXT) FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION rate_limit_lead_create(TEXT) FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION lead_duplicate_check(TEXT, UUID, TIMESTAMPTZ) FROM anon, authenticated, PUBLIC;
