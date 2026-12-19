-- Reports table for immutable calculation snapshots
-- Version: 4
-- Description: Stores versioned workload analysis reports under unguessable identifiers

-- Enable required extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Reports table
CREATE TABLE IF NOT EXISTS reports (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    version INTEGER NOT NULL DEFAULT 1,
    catalog_version TEXT NOT NULL,
    catalog_verified_at DATE NOT NULL,
    workload JSONB NOT NULL,           -- Original workload lines
    analysis JSONB NOT NULL,           -- Full analysis results
    totals JSONB NOT NULL,             -- Aggregated totals
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ,            -- Optional TTL
    PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS idx_reports_created_at
    ON reports (created_at DESC);

-- Leads table (separate from reports, no PII in reports)
CREATE TABLE IF NOT EXISTS leads (
    id UUID NOT NULL DEFAULT gen_random_uuid(),
    email TEXT NOT NULL,
    report_id UUID REFERENCES reports(id) ON DELETE SET NULL,
    source TEXT,                        -- e.g., "results-page", "api"
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS idx_leads_email
    ON leads (email);

CREATE INDEX IF NOT EXISTS idx_leads_report_id
    ON leads (report_id);

-- Enable RLS
ALTER TABLE reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE leads ENABLE ROW LEVEL SECURITY;

-- Service role full access
CREATE POLICY "Service role full access" ON reports
    FOR ALL USING (auth.role() = 'service_role');

CREATE POLICY "Service role full access" ON leads
    FOR ALL USING (auth.role() = 'service_role');

-- NO PUBLIC READ POLICY - reports are accessed only via RPC with service role
-- This prevents unrestricted database queries

-- ============================================================
-- RPC functions for report management
-- ============================================================

-- Create a new report with validation and server-side recalculation
-- All fields allowlisted - no unknown properties can enter
-- Accepts pre-calculated analysis and totals from API layer
CREATE OR REPLACE FUNCTION report_create(
    p_workload JSONB,
    p_catalog_version TEXT,
    p_catalog_verified_at DATE,
    p_analysis JSONB,
    p_totals JSONB
)
RETURNS JSONB
SET search_path = public, pg_temp
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_report_id UUID;
    v_validated_workload JSONB;
    v_line JSONB;
    v_idx INTEGER := 0;
BEGIN
    -- Validate input is an array
    IF p_workload IS NULL OR jsonb_typeof(p_workload) <> 'array' THEN
        RAISE EXCEPTION 'Invalid workload: must be an array';
    END IF;

    -- Bound workload count
    IF jsonb_array_length(p_workload) > 20 THEN
        RAISE EXCEPTION 'Too many workload lines (max 20)';
    END IF;

    -- Validate analysis and totals are provided
    IF p_analysis IS NULL OR jsonb_typeof(p_analysis) <> 'object' THEN
        RAISE EXCEPTION 'Invalid analysis: must be an object';
    END IF;
    IF p_totals IS NULL OR jsonb_typeof(p_totals) <> 'object' THEN
        RAISE EXCEPTION 'Invalid totals: must be an object';
    END IF;

    -- Validate each workload line against canonical schema
    FOR v_idx IN 0 .. jsonb_array_length(p_workload) - 1 LOOP
        v_line := p_workload->v_idx;

        -- Check required fields exist and are correct types
        IF (v_line->>'provider') IS NULL OR (v_line->>'provider') !~ '^(openai|anthropic|google|mistral|deepseek|groq|together)$' THEN
            RAISE EXCEPTION 'Line %: invalid or missing provider', v_idx;
        END IF;

        IF (v_line->>'model') IS NULL OR (v_line->>'model') = '' THEN
            RAISE EXCEPTION 'Line %: model is required', v_idx;
        END IF;

        -- Validate provider/model combination
        IF NOT (
            (v_line->>'provider') = 'openai' AND (v_line->>'model') IN ('gpt-5.2', 'gpt-5.1', 'gpt-5.4-mini', 'gpt-5.4-nano', 'gpt-4o') OR
            (v_line->>'provider') = 'anthropic' AND (v_line->>'model') IN ('claude-fable-5-2', 'claude-opus-5-5', 'claude-sonnet-5-5', 'claude-haiku-5-5') OR
            (v_line->>'provider') = 'google' AND (v_line->>'model') IN ('gemini-4-carbon', 'gemini-4-neon', 'gemini-4-hydrogen', 'gemini-3.1-flash-lite', 'gemini-3.8-flash', 'gemini-2.5-flash-lite') OR
            (v_line->>'provider') = 'mistral' AND (v_line->>'model') IN ('mistral-large-4', 'mistral-5-flash', 'mistral-5-nano') OR
            (v_line->>'provider') = 'deepseek' AND (v_line->>'model') IN ('deepseek-flash', 'deepseek-v4-pro') OR
            (v_line->>'provider') = 'groq' AND (v_line->>'model') IN ('groq-gpt-oss-120b', 'groq-gpt-oss-20b', 'groq-qwen3.8-27b') OR
            (v_line->>'provider') = 'together' AND (v_line->>'model') IN ('together-deepseek-v4.1-flash-1214', 'together-kimi-k3', 'together-glm-5.3', 'together-qwen3.5-9b')
        ) THEN
            RAISE EXCEPTION 'Line %: invalid provider/model combination', v_idx;
        END IF;

        -- Validate numeric fields
        IF (v_line->>'monthlyRequests') IS NULL OR (v_line->>'monthlyRequests')::numeric < 0 OR (v_line->>'monthlyRequests')::numeric > 1000000000 THEN
            RAISE EXCEPTION 'Line %: monthlyRequests must be a non-negative number <= 1B', v_idx;
        END IF;

        IF (v_line->>'inputTokensPerRequest') IS NULL OR (v_line->>'inputTokensPerRequest')::numeric < 0 OR (v_line->>'inputTokensPerRequest')::numeric > 10000000 THEN
            RAISE EXCEPTION 'Line %: inputTokensPerRequest must be a non-negative number <= 10M', v_idx;
        END IF;

        IF (v_line->>'outputTokensPerRequest') IS NULL OR (v_line->>'outputTokensPerRequest')::numeric < 0 OR (v_line->>'outputTokensPerRequest')::numeric > 10000000 THEN
            RAISE EXCEPTION 'Line %: outputTokensPerRequest must be a non-negative number <= 10M', v_idx;
        END IF;

        IF (v_line->>'taskType') IS NULL OR (v_line->>'taskType') !~ '^(chat|classification_extraction|summarisation|code_generation|rag_qa|agentic_multi_step)$' THEN
            RAISE EXCEPTION 'Line %: invalid taskType', v_idx;
        END IF;

        IF (v_line->>'qualityRequirement') IS NULL OR (v_line->>'qualityRequirement') !~ '^(frontier_only|good_enough|cheapest_that_works)$' THEN
            RAISE EXCEPTION 'Line %: invalid qualityRequirement', v_idx;
        END IF;

        IF (v_line->>'repeatedInputPrefixPct') IS NULL OR (v_line->>'repeatedInputPrefixPct')::numeric < 0 OR (v_line->>'repeatedInputPrefixPct')::numeric > 100 THEN
            RAISE EXCEPTION 'Line %: repeatedInputPrefixPct must be 0-100', v_idx;
        END IF;

        IF (v_line->>'batchEligiblePct') IS NULL OR (v_line->>'batchEligiblePct')::numeric < 0 OR (v_line->>'batchEligiblePct')::numeric > 100 THEN
            RAISE EXCEPTION 'Line %: batchEligiblePct must be 0-100', v_idx;
        END IF;

        IF (v_line->>'id') IS NULL OR (v_line->>'id') !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
            RAISE EXCEPTION 'Line %: id must be a valid UUID', v_idx;
        END IF;
    END LOOP;

    -- Allowlist only the fields we expect from the workload
    SELECT jsonb_agg(
        jsonb_build_object(
            'id', line->>'id',
            'provider', line->>'provider',
            'model', line->>'model',
            'monthlyRequests', (line->>'monthlyRequests')::numeric,
            'inputTokensPerRequest', (line->>'inputTokensPerRequest')::numeric,
            'outputTokensPerRequest', (line->>'outputTokensPerRequest')::numeric,
            'taskType', line->>'taskType',
            'qualityRequirement', line->>'qualityRequirement',
            'repeatedInputPrefixPct', (line->>'repeatedInputPrefixPct')::numeric,
            'batchEligiblePct', (line->>'batchEligiblePct')::numeric
        )
    ) INTO v_validated_workload
    FROM jsonb_array_elements(p_workload) AS line;

    -- Store the server-recalculated analysis and totals (passed from API layer)
    INSERT INTO reports (catalog_version, catalog_verified_at, workload, analysis, totals)
    VALUES (p_catalog_version, p_catalog_verified_at, v_validated_workload, p_analysis, p_totals)
    RETURNING id INTO v_report_id;

    RETURN jsonb_build_object(
        'id', v_report_id,
        'created_at', NOW()
    );
END;
$$;

-- Get report by ID (service role only via RLS)
CREATE OR REPLACE FUNCTION report_get(p_id UUID)
RETURNS JSONB
SET search_path = public, pg_temp
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_report RECORD;
BEGIN
    SELECT * INTO v_report
    FROM reports
    WHERE id = p_id;

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    RETURN jsonb_build_object(
        'id', v_report.id,
        'version', v_report.version,
        'catalog_version', v_report.catalog_version,
        'catalog_verified_at', v_report.catalog_verified_at,
        'workload', v_report.workload,
        'analysis', v_report.analysis,
        'totals', v_report.totals,
        'created_at', v_report.created_at
    );
END;
$$;

-- Create lead (separate from report, no PII in report)
CREATE OR REPLACE FUNCTION lead_create(
    p_email TEXT,
    p_source TEXT,
    p_report_id UUID DEFAULT NULL
)
RETURNS JSONB
SET search_path = public, pg_temp
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_lead_id UUID;
BEGIN
    -- Basic email validation
    IF p_email !~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' THEN
        RAISE EXCEPTION 'Invalid email format';
    END IF;

    -- Bound source length
    IF p_source IS NOT NULL AND length(p_source) > 50 THEN
        RAISE EXCEPTION 'Source too long (max 50 chars)';
    END IF;

    INSERT INTO leads (email, report_id, source)
    VALUES (p_email, p_report_id, p_source)
    RETURNING id INTO v_lead_id;

    RETURN jsonb_build_object('id', v_lead_id, 'created_at', NOW());
END;
$$;

-- ============================================================
-- Rate limiting for report creation
-- ============================================================

-- Check rate limit for report creation (separate from AI intake)
CREATE OR REPLACE FUNCTION rate_limit_report_create(p_ip_hash TEXT)
RETURNS JSONB
SET search_path = public, pg_temp
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_window_start TIMESTAMPTZ;
    v_current_count INTEGER;
    v_limit INTEGER := 10; -- 10 reports per hour per IP
BEGIN
    v_window_start := date_trunc('hour', NOW());

    UPDATE rate_limit_ip_hour
    SET count = count + 1
    WHERE ip_hash = p_ip_hash AND window_start = v_window_start AND count < v_limit
    RETURNING count INTO v_current_count;

    IF FOUND THEN
        RETURN jsonb_build_object('allowed', TRUE);
    END IF;

    SELECT count INTO v_current_count
    FROM rate_limit_ip_hour
    WHERE ip_hash = p_ip_hash AND window_start = v_window_start;

    IF v_current_count IS NULL THEN
        BEGIN
            INSERT INTO rate_limit_ip_hour (ip_hash, window_start, count)
            VALUES (p_ip_hash, v_window_start, 1);
            RETURN jsonb_build_object('allowed', TRUE);
        EXCEPTION WHEN unique_violation THEN
            SELECT count INTO v_current_count
            FROM rate_limit_ip_hour
            WHERE ip_hash = p_ip_hash AND window_start = v_window_start;
            IF v_current_count >= v_limit THEN
                RETURN jsonb_build_object('allowed', FALSE);
            END IF;
            UPDATE rate_limit_ip_hour
            SET count = count + 1
            WHERE ip_hash = p_ip_hash AND window_start = v_window_start AND count < v_limit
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
-- Rate limiting for lead creation
-- ============================================================

-- Check rate limit for lead creation (separate from AI intake and reports)
CREATE OR REPLACE FUNCTION rate_limit_lead_create(p_ip_hash TEXT)
RETURNS JSONB
SET search_path = public, pg_temp
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_window_start TIMESTAMPTZ;
    v_current_count INTEGER;
    v_limit INTEGER := 5; -- 5 leads per hour per IP
BEGIN
    v_window_start := date_trunc('hour', NOW());

    UPDATE rate_limit_ip_hour
    SET count = count + 1
    WHERE ip_hash = p_ip_hash AND window_start = v_window_start AND count < v_limit
    RETURNING count INTO v_current_count;

    IF FOUND THEN
        RETURN jsonb_build_object('allowed', TRUE);
    END IF;

    SELECT count INTO v_current_count
    FROM rate_limit_ip_hour
    WHERE ip_hash = p_ip_hash AND window_start = v_window_start;

    IF v_current_count IS NULL THEN
        BEGIN
            INSERT INTO rate_limit_ip_hour (ip_hash, window_start, count)
            VALUES (p_ip_hash, v_window_start, 1);
            RETURN jsonb_build_object('allowed', TRUE);
        EXCEPTION WHEN unique_violation THEN
            SELECT count INTO v_current_count
            FROM rate_limit_ip_hour
            WHERE ip_hash = p_ip_hash AND window_start = v_window_start;
            IF v_current_count >= v_limit THEN
                RETURN jsonb_build_object('allowed', FALSE);
            END IF;
            UPDATE rate_limit_ip_hour
            SET count = count + 1
            WHERE ip_hash = p_ip_hash AND window_start = v_window_start AND count < v_limit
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
-- GRANT/REVOKE - Must come AFTER function definitions
-- ============================================================

-- Explicitly grant execute on RPC functions to service_role only
GRANT EXECUTE ON FUNCTION report_create TO service_role;
GRANT EXECUTE ON FUNCTION report_get TO service_role;
GRANT EXECUTE ON FUNCTION lead_create TO service_role;
GRANT EXECUTE ON FUNCTION rate_limit_report_create TO service_role;
GRANT EXECUTE ON FUNCTION rate_limit_lead_create TO service_role;

REVOKE EXECUTE ON FUNCTION report_create FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION report_get FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION lead_create FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION rate_limit_report_create FROM anon, authenticated, PUBLIC;
REVOKE EXECUTE ON FUNCTION rate_limit_lead_create FROM anon, authenticated, PUBLIC;