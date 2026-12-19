-- Lead duplicate check function
-- Version: 1
-- Description: RPC function to check for duplicate lead submissions within 24 hours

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
    WHERE email = p_email
      AND report_id = p_report_id
      AND created_at >= p_since
    LIMIT 1;

    IF FOUND THEN
        RETURN jsonb_build_object('id', v_lead.id, 'created_at', v_lead.created_at);
    END IF;

    RETURN NULL;
END;
$$;

-- Grant execute to service_role only
GRANT EXECUTE ON FUNCTION lead_duplicate_check TO service_role;
REVOKE EXECUTE ON FUNCTION lead_duplicate_check FROM anon, authenticated, PUBLIC;