-- Consolidated atomic rate limiting with budget reservation
-- Version: 1
-- Description: Single RPC call for all rate limit checks and budget reservation
-- Requires: 001_rate_limits.sql (tables and basic functions)

-- ============================================================
-- Consolidated RPC function for intake rate limiting
-- ============================================================

CREATE OR REPLACE FUNCTION intake_rate_limit_check_and_reserve(
    p_ip_hash TEXT,
    p_ip_limit INTEGER DEFAULT 5,
    p_global_minute_limit INTEGER DEFAULT 5,
    p_global_day_limit INTEGER DEFAULT 40,
    p_budget_amount NUMERIC DEFAULT 0.10,
    p_budget_daily_limit NUMERIC DEFAULT 5.00
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_window_start_hour TIMESTAMPTZ;
    v_window_start_minute TIMESTAMPTZ;
    v_window_start_day DATE;
    v_ip_count INTEGER;
    v_global_min_count INTEGER;
    v_global_day_count INTEGER;
    v_budget_spent_cents INTEGER;
    v_budget_amount_cents INTEGER;
    v_budget_limit_cents INTEGER;
    v_ip_allowed BOOLEAN := FALSE;
    v_global_min_allowed BOOLEAN := FALSE;
    v_global_day_allowed BOOLEAN := FALSE;
    v_budget_allowed BOOLEAN := FALSE;
    v_reset_at TIMESTAMPTZ;
BEGIN
    -- Validate inputs
    IF p_ip_hash IS NULL OR length(p_ip_hash) <> 16 THEN
        RETURN jsonb_build_object(
            'allowed', FALSE,
            'reason', 'Invalid IP hash format',
            'retry_after', 3600
        );
    END IF;

    IF p_budget_amount <= 0 OR p_budget_amount > p_budget_daily_limit THEN
        RETURN jsonb_build_object(
            'allowed', FALSE,
            'reason', 'Invalid budget amount',
            'retry_after', 86400
        );
    END IF;

    v_window_start_hour := date_trunc('hour', NOW());
    v_window_start_minute := date_trunc('minute', NOW());
    v_window_start_day := CURRENT_DATE;
    v_reset_at := v_window_start_hour + INTERVAL '1 hour';
    v_budget_amount_cents := ROUND(p_budget_amount * 100);
    v_budget_limit_cents := ROUND(p_budget_daily_limit * 100);

    -- ============================================================
    -- IP HOURLY LIMIT (atomic check and increment)
    -- ============================================================
    UPDATE rate_limit_ip_hour
    SET count = count + 1
    WHERE ip_hash = p_ip_hash
      AND window_start = v_window_start_hour
      AND count < p_ip_limit
    RETURNING count INTO v_ip_count;

    IF FOUND THEN
        v_ip_allowed := TRUE;
    ELSE
        -- Check current count
        SELECT count INTO v_ip_count
        FROM rate_limit_ip_hour
        WHERE ip_hash = p_ip_hash AND window_start = v_window_start_hour;

        IF v_ip_count IS NULL THEN
            -- Try to insert
            BEGIN
                INSERT INTO rate_limit_ip_hour (ip_hash, window_start, count)
                VALUES (p_ip_hash, v_window_start_hour, 1);
                v_ip_allowed := TRUE;
            EXCEPTION WHEN unique_violation THEN
                SELECT count INTO v_ip_count
                FROM rate_limit_ip_hour
                WHERE ip_hash = p_ip_hash AND window_start = v_window_start_hour;
                IF v_ip_count < p_ip_limit THEN
                    UPDATE rate_limit_ip_hour
                    SET count = count + 1
                    WHERE ip_hash = p_ip_hash
                      AND window_start = v_window_start_hour
                      AND count < p_ip_limit
                    RETURNING count INTO v_ip_count;
                    IF FOUND THEN
                        v_ip_allowed := TRUE;
                    END IF;
                END IF;
            END;
        ELSIF v_ip_count < p_ip_limit THEN
            UPDATE rate_limit_ip_hour
            SET count = count + 1
            WHERE ip_hash = p_ip_hash
              AND window_start = v_window_start_hour
              AND count < p_ip_limit
            RETURNING count INTO v_ip_count;
            IF FOUND THEN
                v_ip_allowed := TRUE;
            END IF;
        END IF;
    END IF;

    IF NOT v_ip_allowed THEN
        RETURN jsonb_build_object(
            'allowed', FALSE,
            'reason', 'IP hourly rate limit exceeded',
            'retry_after', EXTRACT(EPOCH FROM v_reset_at)::INTEGER - EXTRACT(EPOCH FROM NOW())::INTEGER
        );
    END IF;

    -- ============================================================
    -- GLOBAL MINUTE LIMIT (atomic check and increment)
    -- ============================================================
    UPDATE rate_limit_global_minute
    SET count = count + 1
    WHERE window_start = v_window_start_minute
      AND count < p_global_minute_limit
    RETURNING count INTO v_global_min_count;

    IF FOUND THEN
        v_global_min_allowed := TRUE;
    ELSE
        SELECT count INTO v_global_min_count
        FROM rate_limit_global_minute
        WHERE window_start = v_window_start_minute;

        IF v_global_min_count IS NULL THEN
            BEGIN
                INSERT INTO rate_limit_global_minute (window_start, count)
                VALUES (v_window_start_minute, 1);
                v_global_min_allowed := TRUE;
            EXCEPTION WHEN unique_violation THEN
                SELECT count INTO v_global_min_count
                FROM rate_limit_global_minute
                WHERE window_start = v_window_start_minute;
                IF v_global_min_count < p_global_minute_limit THEN
                    UPDATE rate_limit_global_minute
                    SET count = count + 1
                    WHERE window_start = v_window_start_minute
                      AND count < p_global_minute_limit
                    RETURNING count INTO v_global_min_count;
                    IF FOUND THEN
                        v_global_min_allowed := TRUE;
                    END IF;
                END IF;
            END;
        ELSIF v_global_min_count < p_global_minute_limit THEN
            UPDATE rate_limit_global_minute
            SET count = count + 1
            WHERE window_start = v_window_start_minute
              AND count < p_global_minute_limit
            RETURNING count INTO v_global_min_count;
            IF FOUND THEN
                v_global_min_allowed := TRUE;
            END IF;
        END IF;
    END IF;

    IF NOT v_global_min_allowed THEN
        -- Rollback IP count since global limit exceeded
        UPDATE rate_limit_ip_hour
        SET count = count - 1
        WHERE ip_hash = p_ip_hash AND window_start = v_window_start_hour;
        
        RETURN jsonb_build_object(
            'allowed', FALSE,
            'reason', 'Global per-minute rate limit exceeded',
            'retry_after', 60
        );
    END IF;

    -- ============================================================
    -- GLOBAL DAILY LIMIT (atomic check and increment)
    -- ============================================================
    UPDATE rate_limit_global_day
    SET count = count + 1
    WHERE window_start = v_window_start_day
      AND count < p_global_day_limit
    RETURNING count INTO v_global_day_count;

    IF FOUND THEN
        v_global_day_allowed := TRUE;
    ELSE
        SELECT count INTO v_global_day_count
        FROM rate_limit_global_day
        WHERE window_start = v_window_start_day;

        IF v_global_day_count IS NULL THEN
            BEGIN
                INSERT INTO rate_limit_global_day (window_start, count)
                VALUES (v_window_start_day, 1);
                v_global_day_allowed := TRUE;
            EXCEPTION WHEN unique_violation THEN
                SELECT count INTO v_global_day_count
                FROM rate_limit_global_day
                WHERE window_start = v_window_start_day;
                IF v_global_day_count < p_global_day_limit THEN
                    UPDATE rate_limit_global_day
                    SET count = count + 1
                    WHERE window_start = v_window_start_day
                      AND count < p_global_day_limit
                    RETURNING count INTO v_global_day_count;
                    IF FOUND THEN
                        v_global_day_allowed := TRUE;
                    END IF;
                END IF;
            END;
        ELSIF v_global_day_count < p_global_day_limit THEN
            UPDATE rate_limit_global_day
            SET count = count + 1
            WHERE window_start = v_window_start_day
              AND count < p_global_day_limit
            RETURNING count INTO v_global_day_count;
            IF FOUND THEN
                v_global_day_allowed := TRUE;
            END IF;
        END IF;
    END IF;

    IF NOT v_global_day_allowed THEN
        -- Rollback IP and global minute counts
        UPDATE rate_limit_ip_hour
        SET count = count - 1
        WHERE ip_hash = p_ip_hash AND window_start = v_window_start_hour;
        UPDATE rate_limit_global_minute
        SET count = count - 1
        WHERE window_start = v_window_start_minute;
        
        RETURN jsonb_build_object(
            'allowed', FALSE,
            'reason', 'Global daily rate limit exceeded',
            'retry_after', 86400
        );
    END IF;

    -- ============================================================
    -- BUDGET RESERVATION (atomic)
    -- ============================================================
    UPDATE budget_daily
    SET spent_cents = spent_cents + v_budget_amount_cents
    WHERE day = v_window_start_day
      AND spent_cents + v_budget_amount_cents <= v_budget_limit_cents
    RETURNING spent_cents INTO v_budget_spent_cents;

    IF FOUND THEN
        v_budget_allowed := TRUE;
    ELSE
        SELECT spent_cents INTO v_budget_spent_cents
        FROM budget_daily
        WHERE day = v_window_start_day;

        IF v_budget_spent_cents IS NULL THEN
            IF v_budget_amount_cents <= v_budget_limit_cents THEN
                BEGIN
                    INSERT INTO budget_daily (day, spent_cents)
                    VALUES (v_window_start_day, v_budget_amount_cents);
                    v_budget_allowed := TRUE;
                    v_budget_spent_cents := v_budget_amount_cents;
                EXCEPTION WHEN unique_violation THEN
                    SELECT spent_cents INTO v_budget_spent_cents
                    FROM budget_daily
                    WHERE day = v_window_start_day;
                    IF v_budget_spent_cents + v_budget_amount_cents <= v_budget_limit_cents THEN
                        UPDATE budget_daily
                        SET spent_cents = spent_cents + v_budget_amount_cents
                        WHERE day = v_window_start_day
                          AND spent_cents + v_budget_amount_cents <= v_budget_limit_cents
                        RETURNING spent_cents INTO v_budget_spent_cents;
                        IF FOUND THEN
                            v_budget_allowed := TRUE;
                        END IF;
                    END IF;
                END;
            END IF;
        ELSIF v_budget_spent_cents + v_budget_amount_cents <= v_budget_limit_cents THEN
            UPDATE budget_daily
            SET spent_cents = spent_cents + v_budget_amount_cents
            WHERE day = v_window_start_day
              AND spent_cents + v_budget_amount_cents <= v_budget_limit_cents
            RETURNING spent_cents INTO v_budget_spent_cents;
            IF FOUND THEN
                v_budget_allowed := TRUE;
            END IF;
        END IF;
    END IF;

    IF NOT v_budget_allowed THEN
        -- Rollback all rate limit counts
        UPDATE rate_limit_ip_hour
        SET count = count - 1
        WHERE ip_hash = p_ip_hash AND window_start = v_window_start_hour;
        UPDATE rate_limit_global_minute
        SET count = count - 1
        WHERE window_start = v_window_start_minute;
        UPDATE rate_limit_global_day
        SET count = count - 1
        WHERE window_start = v_window_start_day;
        
        RETURN jsonb_build_object(
            'allowed', FALSE,
            'reason', 'Daily AI budget exhausted',
            'retry_after', 86400,
            'budget_spent', COALESCE(v_budget_spent_cents, 0) / 100.0
        );
    END IF;

    -- All checks passed
    RETURN jsonb_build_object(
        'allowed', TRUE,
        'budget_spent', v_budget_spent_cents / 100.0,
        'budget_remaining', (v_budget_limit_cents - v_budget_spent_cents) / 100.0
    );

EXCEPTION WHEN OTHERS THEN
    -- Fail closed on any unexpected error
    RETURN jsonb_build_object(
        'allowed', FALSE,
        'reason', 'Rate limit check failed: ' || SQLERRM,
        'retry_after', 60
    );
END;
$$;

-- Grant execute to service_role only
GRANT EXECUTE ON FUNCTION intake_rate_limit_check_and_reserve TO service_role;
REVOKE EXECUTE ON FUNCTION intake_rate_limit_check_and_reserve FROM anon, authenticated, PUBLIC;

-- ============================================================
-- Also add a release function for budget rollback on failure
-- ============================================================

CREATE OR REPLACE FUNCTION intake_budget_release(
    p_day_key DATE,
    p_amount_cents INTEGER
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    UPDATE budget_daily
    SET spent_cents = GREATEST(0, spent_cents - p_amount_cents)
    WHERE day = p_day_key;
END;
$$;

GRANT EXECUTE ON FUNCTION intake_budget_release TO service_role;
REVOKE EXECUTE ON FUNCTION intake_budget_release FROM anon, authenticated, PUBLIC;