/**
 * Supabase database types generated from the schema.
 * These types match the database schema defined in supabase/migrations/.
 */

import type { WorkloadLine } from "@/domain/workload/schema";

export interface Database {
  public: {
    Tables: {
      reports: {
        Row: {
          id: string;
          created_at: string;
          catalog_version: string;
          catalog_verified_at: string;
          workload: WorkloadLine[];
          analysis: Record<string, unknown>;
          totals: Record<string, unknown>;
        };
        Insert: {
          catalog_version: string;
          catalog_verified_at: string;
          workload: WorkloadLine[];
          analysis: Record<string, unknown>;
          totals: Record<string, unknown>;
        };
        Update: {
          catalog_version?: string;
          catalog_verified_at?: string;
          workload?: WorkloadLine[];
          analysis?: Record<string, unknown>;
          totals?: Record<string, unknown>;
        };
      };
      rate_limit_ip_hour: {
        Row: {
          ip_hash: string;
          window_start: string;
          count: number;
        };
        Insert: {
          ip_hash: string;
          window_start: string;
          count: number;
        };
        Update: {
          count?: number;
        };
      };
      rate_limit_global_minute: {
        Row: {
          window_start: string;
          count: number;
        };
        Insert: {
          window_start: string;
          count: number;
        };
        Update: {
          count?: number;
        };
      };
      rate_limit_global_day: {
        Row: {
          window_start: string;
          count: number;
        };
        Insert: {
          window_start: string;
          count: number;
        };
        Update: {
          count?: number;
        };
      };
      budget_daily: {
        Row: {
          day: string;
          spent_cents: number;
        };
        Insert: {
          day: string;
          spent_cents: number;
        };
        Update: {
          spent_cents?: number;
        };
      };
      leads: {
        Row: {
          id: string;
          email: string;
          report_id: string | null;
          source: string | null;
          created_at: string;
        };
        Insert: {
          email: string;
          report_id?: string | null;
          source?: string | null;
        };
        Update: {
          report_id?: string | null;
          source?: string | null;
        };
      };
    };
    Views: Record<string, never>;
    Functions: {
      rate_limit_check_and_increment_ip_hour: {
        Args: { p_ip_hash: string; p_limit: number };
        Returns: { allowed: boolean; reset_at?: number };
      };
      rate_limit_check_and_increment_global_minute: {
        Args: { p_limit: number };
        Returns: { allowed: boolean };
      };
      rate_limit_check_and_increment_global_day: {
        Args: { p_limit: number };
        Returns: { allowed: boolean };
      };
      budget_reserve: {
        Args: { p_day_key: string; p_amount: number; p_daily_limit: number };
        Returns: { reserved: boolean; spent?: number; error?: string };
      };
      budget_status: {
        Args: Record<string, never>;
        Returns: { spent: number };
      };
      rate_limit_status_ip_hour: {
        Args: { p_ip_hash: string };
        Returns: { used: number; limit: number; remaining: number };
      };
      rate_limit_status_global_minute: {
        Args: Record<string, never>;
        Returns: { used: number; limit: number; remaining: number };
      };
      rate_limit_status_global_day: {
        Args: Record<string, never>;
        Returns: { used: number; limit: number; remaining: number };
      };
      rate_limit_report_create: {
        Args: { p_ip_hash: string };
        Returns: { allowed: boolean };
      };
      report_create: {
        Args: { p_workload: WorkloadLine[]; p_catalog_version: string; p_catalog_verified_at: string; p_analysis: Record<string, unknown>; p_totals: Record<string, unknown> };
        Returns: { id: string; created_at: string };
      };
      report_get: {
        Args: { p_id: string };
        Returns: {
          id: string;
          version: number;
          catalog_version: string;
          catalog_verified_at: string;
          workload: WorkloadLine[];
          analysis: Record<string, unknown>;
          totals: Record<string, unknown>;
          created_at: string;
        } | null;
      };
      lead_create: {
        Args: { p_email: string; p_source: string; p_report_id?: string | null };
        Returns: { id: string; created_at: string };
      };
      lead_create_v2: {
        Args: {
          p_email: string;
          p_source: string;
          p_report_id?: string | null;
          p_company?: string | null;
          p_role?: string | null;
          p_monthly_spend_band?: string | null;
          p_conversion_intent?: "committed_capacity" | "price_alerts" | "report_email";
          p_initial_email_status?:
            | "not_requested"
            | "pending"
            | "provider_accepted"
            | "failed"
            | "skipped_unconfigured"
            | "quota_exceeded"
            | "duplicate_suppressed";
        };
        Returns: { id: string; created_at: string; duplicate: boolean };
      };
      lead_update_email_status: {
        Args: {
          p_lead_id: string;
          p_status:
            | "not_requested"
            | "pending"
            | "provider_accepted"
            | "failed"
            | "skipped_unconfigured"
            | "quota_exceeded"
            | "duplicate_suppressed";
          p_provider_id?: string | null;
          p_error?: string | null;
        };
        Returns: { id: string; email_status: string } | null;
      };
      email_quota_reserve: {
        Args: {
          p_ip_hash: string;
          p_daily_limit?: number;
          p_ip_hour_limit?: number;
        };
        Returns: {
          allowed: boolean;
          reason?: string;
          daily_used?: number;
          daily_remaining?: number;
        };
      };
      rate_limit_lead_create: {
        Args: { p_ip_hash: string };
        Returns: { allowed: boolean };
      };
      intake_rate_limit_check_and_reserve: {
        Args: {
          p_ip_hash: string;
          p_ip_limit: number;
          p_global_minute_limit: number;
          p_global_day_limit: number;
          p_budget_amount: number;
          p_budget_daily_limit: number;
        };
        Returns: {
          allowed: boolean;
          reason?: string;
          retry_after?: number;
          budget_spent?: number;
          budget_remaining?: number;
        };
      };
      intake_budget_release: {
        Args: { p_day_key: string; p_amount_cents: number };
        Returns: void;
      };
      lead_duplicate_check: {
        Args: { p_email: string; p_report_id: string; p_since: string };
        Returns: { id: string; created_at: string } | null;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}