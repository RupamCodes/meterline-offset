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
      Functions: Record<string, never>;
      Enums: Record<string, never>;
      CompositeTypes: Record<string, never>;
  };
}
