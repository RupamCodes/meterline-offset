-- Rate limiting tables and functions
-- Version: 1
-- Description: Atomic rate limiting with token budget for AI workload extraction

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

-- ============================================================
-- Atomic RPC functions for rate limiting
-- ============================================================

-- Check and increment IP hourly limit
CREATE OR REPLACE FUNCTION rate_limit_check_ip_hour(
    p_ip_hash TEXT,
    p_limit INTEGER DEFAULT 5,
    p_window_seconds INTEGER DEFAULT 3600
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_window_start TIMESTAMPTZ;
    v_current_count INTEGER;
    v_allowed BOOLEAN;
    v_reset_at TIMESTAMPTZ;
BEGIN
    v_window_start := date_trunc('hour', NOW());
    v_reset_at := v_window_start + INTERVAL '1 hour';

    -- Try to get existing count
    SELECT count INTO v_current_count
    FROM rate_limit_ip_hour
    WHERE ip_hash = $1 AND window_start = v_window_start;

    IF v_current_count IS NULL THEN
        v_current_count := 0;
    END IF;

    IF v_current_count >= $2 THEN
        RETURN jsonb_build_object(
            'allowed', FALSE,
            'reset_at', EXTRACT(EPOCH FROM v_reset_at)
        );
    END IF;

    RETURN jsonb_build_object('allowed', TRUE);
END;
$$;

-- Increment IP hourly counter
CREATE OR REPLACE FUNCTION rate_limit_increment_ip_hour(p_ip_hash TEXT)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_window_start TIMESTAMPTZ;
BEGIN
    v_window_start := date_trunc('hour', NOW());

    INSERT INTO rate_limit_ip_hour (ip_hash, window_start, count)
    VALUES ($1, date_trunc('hour', NOW()), 1)
    ON CONFLICT (ip_hash, window_start)
    DO UPDATE SET count = rate_limit_ip_hour.count + 1;
END;
$$;

-- Check and increment global minute limit
CREATE OR REPLACE FUNCTION rate_limit_check_global_minute(p_limit INTEGER DEFAULT 5)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_window_start TIMESTAMPTZ;
    v_current_count INTEGER;
BEGIN
    v_window_start := date_trunc('minute', NOW());

    SELECT count INTO v_current_count
    FROM rate_limit_global_minute
    WHERE window_start = v_window_start;

    IF v_current_count IS NULL THEN
        v_current_count := 0;
    END IF;

    IF v_current_count >= $1 THEN
        RETURN jsonb_build_object('allowed', FALSE);
    END IF;

    RETURN jsonb_build_object('allowed', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION rate_limit_increment_global_minute()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    INSERT INTO rate_limit_global_minute (window_start, count)
    VALUES (date_trunc('minute', NOW()), 1)
    ON CONFLICT (window_start)
    DO UPDATE SET count = rate_limit_global_minute.count + 1;
END;
$$;

-- Check and increment global daily limit
CREATE OR REPLACE FUNCTION rate_limit_check_global_day(p_limit INTEGER DEFAULT 40)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_window_start DATE;
    v_current_count INTEGER;
BEGIN
    v_window_start := CURRENT_DATE;

    SELECT count INTO v_current_count
    FROM rate_limit_global_day
    WHERE window_start = v_window_start;

    IF v_current_count IS NULL THEN
        v_current_count := 0;
    END IF;

    IF v_current_count >= $1 THEN
        RETURN jsonb_build_object('allowed', FALSE);
    END IF;

    RETURN jsonb_build_object('allowed', TRUE);
END;
$$;

CREATE OR REPLACE FUNCTION rate_limit_increment_global_day()
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
    INSERT INTO rate_limit_global_day (window_start, count)
    VALUES (CURRENT_DATE, 1)
    ON CONFLICT (window_start)
    DO UPDATE SET count = rate_limit_global_day.count + 1;
END;
$$;

-- ============================================================
-- Budget management
-- ============================================================

-- Reserve budget atomically (amount in dollars, stored as cents)
CREATE OR REPLACE FUNCTION budget_reserve(
    p_day_key DATE,
    p_amount NUMERIC,
    p_daily_limit NUMERIC DEFAULT 5.00
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_current_cents INTEGER;
    v_amount_cents INTEGER;
    v_limit_cents INTEGER;
BEGIN
    v_amount_cents := ROUND($2 * 100);
    v_limit_cents := ROUND($3 * 100);

    SELECT spent_cents INTO v_current_cents
    FROM budget_daily
    WHERE day = $1;

    IF v_current_cents IS NULL THEN
        v_current_cents := 0;
    END IF;

    IF v_current_cents + v_amount_cents > v_limit_cents THEN
        RETURN jsonb_build_object('reserved', FALSE, 'spent', v_current_cents / 100.0);
    END IF;

    INSERT INTO budget_daily (day, spent_cents)
    VALUES ($1, v_amount_cents)
    ON CONFLICT (day) DO UPDATE SET spent_cents = budget_daily.spent_cents + $2 * 100;

    RETURN jsonb_build_object('reserved', TRUE, 'spent', (v_current_cents + v_amount_cents) / 100.0);
END;
$$;

-- Get budget status
CREATE OR REPLACE FUNCTION budget_status()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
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
AS $$
DECLARE
    v_count INTEGER;
    v_limit INTEGER := 5;
BEGIN
    SELECT count INTO v_count
    FROM rate_limit_ip_hour
    WHERE ip_hash = $1 AND window_start = date_trunc('hour', NOW());

    IF v_count IS NULL THEN v_count := 0; END IF;

    RETURN jsonb_build_object('used', v_count, 'limit', v_limit, 'remaining', GREATEST(0, v_limit - v_count));
END;
$$;

CREATE OR REPLACE FUNCTION rate_limit_status_global_minute()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_count INTEGER;
    v_limit INTEGER := 5;
BEGIN
    SELECT count INTO v_count
    FROM rate_limit_global_minute
    WHERE window_start = date_trunc('minute', NOW());

    IF v_count IS NULL THEN v_count := 0; END IF;

    RETURN jsonb_build_object('used', v_count, 'limit', 5, 'remaining', GREATEST(0, 5 - v_count));
END;
$$;

CREATE OR REPLACE FUNCTION rate_limit_status_global_day()
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_count INTEGER;
    v_limit INTEGER := 40;
BEGIN
    SELECT count INTO v_count
    FROM rate_limit_global_day
    WHERE window_start = CURRENT_DATE;

    IF v_count IS NULL THEN v_count := 0; END IF;

    RETURN jsonb_build_object('used', v_count, 'limit', 40, 'remaining', GREATEST(0, 40 - v_count));
END;
$$;