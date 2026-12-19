-- Rate limiting tables and functions
-- Version: 4
-- Description: Atomic rate limiting with token budget for AI workload extraction
-- Requires: pgcrypto extension

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- IP hourly rate limit
CREATE TABLE IF NOT EXISTS rate_limit_ip_hour (
    ip_hash TEXT NOT NULL,
    window_start TIMESTAMPTZ NOT NULL DEFAULT date_trunc('hour', NOW()),
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (ip_hash, window_start)
);

CREATE INDEX IF NOT EXISTS idx_rate_limit_ip_hour_window
    ON rate_limit_ip_hour (window_start);

-- Global minute rate limit
CREATE TABLE IF NOT EXISTS rate_limit_global_minute (
    window_start TIMESTAMPTZ NOT NULL DEFAULT date_trunc('minute', NOW()),
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (window_start)
);

-- Global daily rate limit
CREATE TABLE IF NOT EXISTS rate_limit_global_day (
    window_start DATE NOT NULL DEFAULT CURRENT_DATE,
    count INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (window_start)
);

-- Daily budget tracking (stored in cents to avoid floating point)
CREATE TABLE IF NOT EXISTS budget_daily (
    day DATE NOT NULL DEFAULT CURRENT_DATE,
    spent_cents INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day)
);

-- Enable RLS on all tables
ALTER TABLE rate_limit_ip_hour ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_limit_global_minute ENABLE ROW LEVEL SECURITY;
ALTER TABLE rate_limit_global_day ENABLE ROW LEVEL SECURITY;
ALTER TABLE budget_daily ENABLE ROW LEVEL SECURITY;

-- Service role can do everything
CREATE POLICY "Service role full access" ON rate_limit_ip_hour
    FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "Service role full access" ON rate_limit_global_minute
    FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "Service role full access" ON rate_limit_global_day
    FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "Service role full access" ON budget_daily
    FOR ALL USING (auth.role() = 'service_role');

-- Deny all other access (no policies for anon/authenticated = deny)
REVOKE ALL ON rate_limit_ip_hour FROM anon, authenticated, PUBLIC;
REVOKE ALL ON rate_limit_global_minute FROM anon, authenticated, PUBLIC;
REVOKE ALL ON rate_limit_global_day FROM anon, authenticated, PUBLIC;
REVOKE ALL ON budget_daily FROM anon, authenticated, PUBLIC;

-- ============================================================
-- Atomic RPC functions for rate limiting
-- ============================================================

-- Check and increment IP hourly limit atomically
-- Uses conditional UPDATE with WHERE to prevent race conditions
CREATE OR REPLACE FUNCTION rate_limit_check_and_increment_ip_hour(
    p_ip_hash TEXT,
    p_limit INTEGER DEFAULT 5
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_window_start TIMESTAMPTZ;
    v_current_count INTEGER;
    v_allowed BOOLEAN;
    v_reset_at TIMESTAMPTZ;
BEGIN
    v_window_start := date_trunc('hour', NOW());
    v_reset_at := v_window_start + INTERVAL '1 hour';

    -- Try to increment atomically, only if under limit
    UPDATE rate_limit_ip_hour
    SET count = count + 1
    WHERE ip_hash = p_ip_hash
      AND window_start = v_window_start
      AND count < p_limit
    RETURNING count INTO v_current_count;

    IF FOUND THEN
        RETURN jsonb_build_object('allowed', TRUE);
    END IF;

    -- Check if we're at or over limit
    SELECT count INTO v_current_count
    FROM rate_limit_ip_hour
    WHERE ip_hash = p_ip_hash AND window_start = v_window_start;

    IF v_current_count IS NULL THEN
        -- No record yet, try to insert with count=1
        BEGIN
            INSERT INTO rate_limit_ip_hour (ip_hash, window_start, count)
            VALUES (p_ip_hash, v_window_start, 1);
            RETURN jsonb_build_object('allowed', TRUE);
        EXCEPTION WHEN unique_violation THEN
            -- Another transaction beat us, re-check
            SELECT count INTO v_current_count
            FROM rate_limit_ip_hour
            WHERE ip_hash = p_ip_hash AND window_start = v_window_start;
            IF v_current_count >= p_limit THEN
                RETURN jsonb_build_object(
                    'allowed', FALSE,
                    'reset_at', EXTRACT(EPOCH FROM v_reset_at)
                );
            END IF;
            -- Still under limit, try increment again
            UPDATE rate_limit_ip_hour
            SET count = count + 1
            WHERE ip_hash = p_ip_hash
              AND window_start = v_window_start
              AND count < p_limit
            RETURNING count INTO v_current_count;
            IF FOUND THEN
                RETURN jsonb_build_object('allowed', TRUE);
            END IF;
        END;
    END IF;

    -- At or over limit
    RETURN jsonb_build_object(
        'allowed', FALSE,
        'reset_at', EXTRACT(EPOCH FROM v_reset_at)
    );
END;
$$;

-- Check and increment global minute limit atomically
CREATE OR REPLACE FUNCTION rate_limit_check_and_increment_global_minute(p_limit INTEGER DEFAULT 5)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_window_start TIMESTAMPTZ;
    v_current_count INTEGER;
BEGIN
    v_window_start := date_trunc('minute', NOW());

    -- Try to increment atomically, only if under limit
    UPDATE rate_limit_global_minute
    SET count = count + 1
    WHERE window_start = v_window_start
      AND count < p_limit
    RETURNING count INTO v_current_count;

    IF FOUND THEN
        RETURN jsonb_build_object('allowed', TRUE);
    END IF;

    -- Check if at or over limit
    SELECT count INTO v_current_count
    FROM rate_limit_global_minute
    WHERE window_start = v_window_start;

    IF v_current_count IS NULL THEN
        BEGIN
            INSERT INTO rate_limit_global_minute (window_start, count)
            VALUES (v_window_start, 1);
            RETURN jsonb_build_object('allowed', TRUE);
        EXCEPTION WHEN unique_violation THEN
            SELECT count INTO v_current_count
            FROM rate_limit_global_minute
            WHERE window_start = v_window_start;
            IF v_current_count >= p_limit THEN
                RETURN jsonb_build_object('allowed', FALSE);
            END IF;
            UPDATE rate_limit_global_minute
            SET count = count + 1
            WHERE window_start = v_window_start
              AND count < p_limit
            RETURNING count INTO v_current_count;
            IF FOUND THEN
                RETURN jsonb_build_object('allowed', TRUE);
            END IF;
        END;
    END IF;

    RETURN jsonb_build_object('allowed', FALSE);
END;
$$;

-- Check and increment global daily limit atomically
CREATE OR REPLACE FUNCTION rate_limit_check_and_increment_global_day(p_limit INTEGER DEFAULT 40)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_window_start DATE;
    v_current_count INTEGER;
BEGIN
    v_window_start := CURRENT_DATE;

    -- Try to increment atomically, only if under limit
    UPDATE rate_limit_global_day
    SET count = count + 1
    WHERE window_start = v_window_start
      AND count < p_limit
    RETURNING count INTO v_current_count;

    IF FOUND THEN
        RETURN jsonb_build_object('allowed', TRUE);
    END IF;

    -- Check if at or over limit
    SELECT count INTO v_current_count
    FROM rate_limit_global_day
    WHERE window_start = v_window_start;

    IF v_current_count IS NULL THEN
        BEGIN
            INSERT INTO rate_limit_global_day (window_start, count)
            VALUES (v_window_start, 1);
            RETURN jsonb_build_object('allowed', TRUE);
        EXCEPTION WHEN unique_violation THEN
            SELECT count INTO v_current_count
            FROM rate_limit_global_day
            WHERE window_start = v_window_start;
            IF v_current_count >= p_limit THEN
                RETURN jsonb_build_object('allowed', FALSE);
            END IF;
            UPDATE rate_limit_global_day
            SET count = count + 1
            WHERE window_start = v_window_start
              AND count < p_limit
            RETURNING count INTO v_current_count;
            IF FOUND THEN
                RETURN jsonb_build_object('allowed', TRUE);
            END IF;
        END;
    END IF;

    RETURN jsonb_build_object('allowed', FALSE);
END;
$$;

-- ============================================================
-- Budget management
-- ============================================================

-- Reserve budget atomically (amount in dollars, stored as cents)
-- Uses conditional UPDATE to prevent overspending
CREATE OR REPLACE FUNCTION budget_reserve(
    p_day_key DATE,
    p_amount NUMERIC,
    p_daily_limit NUMERIC DEFAULT 5.00
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_current_cents INTEGER;
    v_amount_cents INTEGER;
    v_limit_cents INTEGER;
    v_new_total_cents INTEGER;
BEGIN
    -- Validate inputs
    IF p_amount <= 0 OR p_amount > p_daily_limit THEN
        RETURN jsonb_build_object('reserved', FALSE, 'error', 'Invalid reservation amount');
    END IF;

    v_amount_cents := ROUND(p_amount * 100);
    v_limit_cents := ROUND(p_daily_limit * 100);

    -- Try to reserve atomically using conditional update
    UPDATE budget_daily
    SET spent_cents = spent_cents + v_amount_cents
    WHERE day = p_day_key
      AND spent_cents + v_amount_cents <= v_limit_cents
    RETURNING spent_cents INTO v_new_total_cents;

    IF FOUND THEN
        RETURN jsonb_build_object('reserved', TRUE, 'spent', v_new_total_cents / 100.0);
    END IF;

    -- Check current spend
    SELECT spent_cents INTO v_current_cents
    FROM budget_daily
    WHERE day = p_day_key;

    IF v_current_cents IS NULL THEN
        -- No record yet, try to insert if within limit
        IF v_amount_cents <= v_limit_cents THEN
            BEGIN
                INSERT INTO budget_daily (day, spent_cents)
                VALUES (p_day_key, v_amount_cents);
                RETURN jsonb_build_object('reserved', TRUE, 'spent', v_amount_cents / 100.0);
            EXCEPTION WHEN unique_violation THEN
                -- Another transaction beat us, re-check
                SELECT spent_cents INTO v_current_cents
                FROM budget_daily
                WHERE day = p_day_key;
            END;
        END IF;
    END IF;

    -- Over limit or failed
    IF v_current_cents IS NOT NULL THEN
        RETURN jsonb_build_object('reserved', FALSE, 'spent', v_current_cents / 100.0);
    END IF;

    RETURN jsonb_build_object('reserved', FALSE, 'error', 'Budget check failed');
END;
$$;

-- Get budget status
CREATE OR REPLACE FUNCTION budget_status()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_spent_cents INTEGER;
BEGIN
    SELECT spent_cents INTO v_spent_cents
    FROM budget_daily
    WHERE day = CURRENT_DATE;

    IF v_spent_cents IS NULL THEN
        v_spent_cents := 0;
    END IF;

    RETURN jsonb_build_object('spent', v_spent_cents / 100.0);
END;
$$;

-- ============================================================
-- Status functions
-- ============================================================

CREATE OR REPLACE FUNCTION rate_limit_status_ip_hour(p_ip_hash TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_count INTEGER;
    v_limit INTEGER := 5;
BEGIN
    SELECT count INTO v_count
    FROM rate_limit_ip_hour
    WHERE ip_hash = p_ip_hash AND window_start = date_trunc('hour', NOW());

    IF v_count IS NULL THEN v_count := 0; END IF;

    RETURN jsonb_build_object('used', v_count, 'limit', v_limit, 'remaining', GREATEST(0, v_limit - v_count));
END;
$$;

CREATE OR REPLACE FUNCTION rate_limit_status_global_minute()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_count INTEGER;
    v_limit INTEGER := 5;
BEGIN
    SELECT count INTO v_count
    FROM rate_limit_global_minute
    WHERE window_start = date_trunc('minute', NOW());

    IF v_count IS NULL THEN v_count := 0; END IF;

    RETURN jsonb_build_object('used', v_count, 'limit', v_limit, 'remaining', GREATEST(0, v_limit - v_count));
END;
$$;

CREATE OR REPLACE FUNCTION rate_limit_status_global_day()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_count INTEGER;
    v_limit INTEGER := 40;
BEGIN
    SELECT count INTO v_count
    FROM rate_limit_global_day
    WHERE window_start = CURRENT_DATE;

    IF v_count IS NULL THEN v_count := 0; END IF;

    RETURN jsonb_build_object('used', v_count, 'limit', v_limit, 'remaining', GREATEST(0, v_limit - v_count));
END;
$$;

-- ============================================================
-- Cleanup function (optional, for maintenance)
-- ============================================================

CREATE OR REPLACE FUNCTION rate_limit_cleanup_old_windows()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    -- Clean up IP hourly records older than 2 hours
    DELETE FROM rate_limit_ip_hour
    WHERE window_start < date_trunc('hour', NOW()) - INTERVAL '2 hours';

    -- Clean up global minute records older than 10 minutes
    DELETE FROM rate_limit_global_minute
    WHERE window_start < date_trunc('minute', NOW()) - INTERVAL '10 minutes';

    -- Clean up global day records older than 30 days
    DELETE FROM rate_limit_global_day
    WHERE window_start < CURRENT_DATE - INTERVAL '30 days';

    -- Clean up budget records older than 30 days
    DELETE FROM budget_daily
    WHERE day < CURRENT_DATE - INTERVAL '30 days';
END;
$$;

-- ============================================================
-- GRANT/REVOKE - Must come AFTER function definitions
-- ============================================================

-- Explicitly grant execute on RPC functions to service_role only
GRANT EXECUTE ON FUNCTION rate_limit_check_and_increment_ip_hour TO service_role;
GRANT EXECUTE ON FUNCTION rate_limit_check_and_increment_global_minute TO service_role;
GRANT EXECUTE ON FUNCTION rate_limit_check_and_increment_global_day TO service_role;
GRANT EXECUTE ON FUNCTION budget_reserve TO service_role;
GRANT EXECUTE ON FUNCTION budget_status TO service_role;
GRANT EXECUTE ON FUNCTION rate_limit_status_ip_hour TO service_role;
GRANT EXECUTE ON FUNCTION rate_limit_status_global_minute TO service_role;
GRANT EXECUTE ON FUNCTION rate_limit_status_global_day TO service_role;
GRANT EXECUTE ON FUNCTION rate_limit_cleanup_old_windows TO service_role;

REVOKE EXECUTE ON FUNCTION rate_limit_check_and_increment_ip_hour FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION rate_limit_check_and_increment_global_minute FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION rate_limit_check_and_increment_global_day FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION budget_reserve FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION budget_status FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION rate_limit_status_ip_hour FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION rate_limit_status_global_minute FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION rate_limit_status_global_day FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION rate_limit_cleanup_old_windows FROM anon, authenticated, PUBLIC;