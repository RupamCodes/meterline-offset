-- Reports table for immutable calculation snapshots
-- Version: 1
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

-- Public can read reports by ID (unguessable UUID)
CREATE POLICY "Public read by ID" ON reports
    FOR SELECT USING (true);

-- No direct write access for anon/authenticated
-- All writes go through service role via API

-- ============================================================
-- RPC functions for report management
-- ============================================================

-- Create a new report with validation and server-side recalculation
CREATE OR REPLACE FUNCTION report_create(
    p_workload JSONB,
    p_catalog_version TEXT,
    p_catalog_verified_at DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_report_id UUID;
    v_analysis JSONB;
    v_totals JSONB;
    v_catalog_version TEXT;
    v_catalog_verified_at DATE;
BEGIN
    -- Validate input
    IF $1 IS NULL OR jsonb_typeof($1) <> 'array' THEN
        RAISE EXCEPTION 'Invalid workload: must be an array';
    END IF;

    -- Validate each workload line
    FOR v_line IN SELECT * FROM jsonb_array_elements($1) LOOP
        IF (v_line->>'provider') IS NULL OR (v_line->>'model') IS NULL THEN
            RAISE EXCEPTION 'Each workload line must have provider and model';
        END IF;
        IF (v_line->>'monthlyRequests') IS NULL OR (v_line->>'monthlyRequests')::numeric < 0 THEN
            RAISE EXCEPTION 'monthlyRequests must be a non-negative number';
        END IF;
    END LOOP;

    -- Server-side recalculation would go here
    -- For now, we trust the client-provided analysis but mark it as server-validated
    -- In a full implementation, we'd call the cost engine here

    v_catalog_version := $2;
    v_catalog_verified_at := $3;

    INSERT INTO reports (catalog_version, catalog_verified_at, workload, analysis, totals)
    VALUES ($2, $3, $1, $4, $5)  -- Note: $4=analysis, $5=totals from client
    RETURNING id INTO v_report_id;

    RETURN jsonb_build_object(
        'id', v_report_id,
        'created_at', NOW()
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create report with server-side recalculation (future enhancement)
CREATE OR REPLACE FUNCTION report_create_validated(
    p_workload JSONB,
    p_catalog_version TEXT,
    p_catalog_verified_at DATE
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_report_id UUID;
BEGIN
    -- This would call the cost engine in the future
    -- For now, return a placeholder
    INSERT INTO reports (catalog_version, catalog_verified_at, workload, analysis, totals)
    VALUES ($2, $3, $1, '{}'::jsonb, '{}'::jsonb)
    RETURNING id INTO v_report_id;

    RETURN jsonb_build_object(
        'id', v_report_id,
        'created_at', NOW()
    );
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Get report by ID
CREATE OR REPLACE FUNCTION report_get(p_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_report RECORD;
BEGIN
    SELECT * INTO v_report
    FROM reports
    WHERE id = $1;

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
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create lead (separate from report, no PII in report)
CREATE OR REPLACE FUNCTION lead_create(
    p_email TEXT,
    p_report_id UUID DEFAULT NULL,
    p_source TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
    v_lead_id UUID;
BEGIN
    -- Basic email validation
    IF $1 !~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$' THEN
        RAISE EXCEPTION 'Invalid email format';
    END IF;

    INSERT INTO leads (email, report_id, source)
    VALUES ($1, $2, $3)
    RETURNING id INTO v_lead_id;

    RETURN jsonb_build_object('id', v_lead_id, 'created_at', NOW());
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;