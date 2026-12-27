export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      alerts: {
        Row: {
          created_at: string
          event: string
          id: string
          impact_chain: Json | null
          news_id: string | null
          sent_at: string | null
          ticker: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event: string
          id?: string
          impact_chain?: Json | null
          news_id?: string | null
          sent_at?: string | null
          ticker: string
        }
        Update: {
          created_at?: string
          event?: string
          id?: string
          impact_chain?: Json | null
          news_id?: string | null
          sent_at?: string | null
          ticker?: string
        }
        Relationships: [
          {
            foreignKeyName: "alerts_news_id_fkey"
            columns: ["news_id"]
            isOneToOne: false
            referencedRelation: "news"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "alerts_ticker_fkey"
            columns: ["ticker"]
            isOneToOne: false
            referencedRelation: "stocks"
            referencedColumns: ["ticker"]
          },
        ]
      }
      api_hits: {
        Row: {
          hits: number
          minute: string
          route: string
          visitor: string
        }
        ComputedFields: never
        Insert: {
          hits?: number
          minute: string
          route: string
          visitor: string
        }
        Update: {
          hits?: number
          minute?: string
          route?: string
          visitor?: string
        }
        Relationships: []
      }
      bank_metrics: {
        Row: {
          advances_growth_yoy_pct: number | null
          capital_adequacy_pct: number | null
          casa_basis: string
          casa_ratio_pct: number | null
          deposits_growth_yoy_pct: number | null
          gross_npa_pct: number | null
          id: string
          imported_at: string
          net_npa_pct: number | null
          nim_basis: string
          nim_pct: number | null
          notes: string
          period: string
          period_end: string
          source_url: string
          ticker: string
        }
        ComputedFields: never
        Insert: {
          advances_growth_yoy_pct?: number | null
          capital_adequacy_pct?: number | null
          casa_basis?: string
          casa_ratio_pct?: number | null
          deposits_growth_yoy_pct?: number | null
          gross_npa_pct?: number | null
          id?: string
          imported_at?: string
          net_npa_pct?: number | null
          nim_basis?: string
          nim_pct?: number | null
          notes?: string
          period: string
          period_end: string
          source_url: string
          ticker: string
        }
        Update: {
          advances_growth_yoy_pct?: number | null
          capital_adequacy_pct?: number | null
          casa_basis?: string
          casa_ratio_pct?: number | null
          deposits_growth_yoy_pct?: number | null
          gross_npa_pct?: number | null
          id?: string
          imported_at?: string
          net_npa_pct?: number | null
          nim_basis?: string
          nim_pct?: number | null
          notes?: string
          period?: string
          period_end?: string
          source_url?: string
          ticker?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_metrics_ticker_fkey"
            columns: ["ticker"]
            isOneToOne: false
            referencedRelation: "stocks"
            referencedColumns: ["ticker"]
          },
        ]
      }
      live_runs: {
        Row: {
          counts: boolean
          created_at: string
          finished_at: string | null
          id: string
          report_id: string | null
          status: string
          ticker: string
        }
        ComputedFields: never
        Insert: {
          counts?: boolean
          created_at?: string
          finished_at?: string | null
          id?: string
          report_id?: string | null
          status?: string
          ticker: string
        }
        Update: {
          counts?: boolean
          created_at?: string
          finished_at?: string | null
          id?: string
          report_id?: string | null
          status?: string
          ticker?: string
        }
        Relationships: [
          {
            foreignKeyName: "live_runs_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: false
            referencedRelation: "reports"
            referencedColumns: ["id"]
          },
        ]
      }
      news: {
        Row: {
          fetched_at: string
          headline: string
          id: string
          published_at: string
          source: string
          sources_count: number
          ticker: string
          title_hash: string
          url: string
        }
        ComputedFields: never
        Insert: {
          fetched_at?: string
          headline: string
          id?: string
          published_at: string
          source: string
          sources_count?: number
          ticker: string
          title_hash: string
          url: string
        }
        Update: {
          fetched_at?: string
          headline?: string
          id?: string
          published_at?: string
          source?: string
          sources_count?: number
          ticker?: string
          title_hash?: string
          url?: string
        }
        Relationships: [
          {
            foreignKeyName: "news_ticker_fkey"
            columns: ["ticker"]
            isOneToOne: false
            referencedRelation: "stocks"
            referencedColumns: ["ticker"]
          },
        ]
      }
      price_history: {
        Row: {
          close: number
          date: string
          ticker: string
        }
        ComputedFields: never
        Insert: {
          close: number
          date: string
          ticker: string
        }
        Update: {
          close?: number
          date?: string
          ticker?: string
        }
        Relationships: [
          {
            foreignKeyName: "price_history_ticker_fkey"
            columns: ["ticker"]
            isOneToOne: false
            referencedRelation: "stocks"
            referencedColumns: ["ticker"]
          },
        ]
      }
      report_events: {
        Row: {
          created_at: string
          event: NonNullable<Json>
          run_id: string
          seq: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event: NonNullable<Json>
          run_id: string
          seq: number
        }
        Update: {
          created_at?: string
          event?: NonNullable<Json>
          run_id?: string
          seq?: number
        }
        Relationships: [
          {
            foreignKeyName: "report_events_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "live_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      reports: {
        Row: {
          as_of: string | null
          bear: Json | null
          bull: Json | null
          created_at: string
          data_pack: Json | null
          duration_ms: number | null
          id: string
          judge: Json | null
          model_info: Json | null
          status: string
          ticker: string
          usage: Json | null
          verification: Json | null
        }
        ComputedFields: never
        Insert: {
          as_of?: string | null
          bear?: Json | null
          bull?: Json | null
          created_at?: string
          data_pack?: Json | null
          duration_ms?: number | null
          id?: string
          judge?: Json | null
          model_info?: Json | null
          status?: string
          ticker: string
          usage?: Json | null
          verification?: Json | null
        }
        Update: {
          as_of?: string | null
          bear?: Json | null
          bull?: Json | null
          created_at?: string
          data_pack?: Json | null
          duration_ms?: number | null
          id?: string
          judge?: Json | null
          model_info?: Json | null
          status?: string
          ticker?: string
          usage?: Json | null
          verification?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "reports_ticker_fkey"
            columns: ["ticker"]
            isOneToOne: false
            referencedRelation: "stocks"
            referencedColumns: ["ticker"]
          },
        ]
      }
      run_quota: {
        Row: {
          day: string
          run_id: string
          visitor: string
        }
        ComputedFields: never
        Insert: {
          day: string
          run_id: string
          visitor: string
        }
        Update: {
          day?: string
          run_id?: string
          visitor?: string
        }
        Relationships: [
          {
            foreignKeyName: "run_quota_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: true
            referencedRelation: "live_runs"
            referencedColumns: ["id"]
          },
        ]
      }
      snapshots: {
        Row: {
          as_of: string
          created_at: string
          current_ratio: number | null
          day_change_pct: number | null
          debt_to_equity: number | null
          dividend_yield: number | null
          dma_200: number | null
          dma_50: number | null
          earnings_growth_annual: number | null
          earnings_growth_yoy: number | null
          ev_ebitda: number | null
          fiscal_year: string | null
          id: string
          market_cap: number | null
          max_drawdown_1y: number | null
          net_margin: number | null
          operating_margin: number | null
          pb: number | null
          pe: number | null
          pos_in_52w_range: number | null
          prev_close: number | null
          price: number | null
          quality_flags: NonNullable<Json>
          raw: Json | null
          return_1m: number | null
          return_1y: number | null
          return_6m: number | null
          revenue_growth_annual: number | null
          revenue_growth_yoy: number | null
          roce: number | null
          roe: number | null
          ticker: string
          updated_at: string
          volatility_1y: number | null
          week52_high: number | null
          week52_low: number | null
        }
        ComputedFields: never
        Insert: {
          as_of: string
          created_at?: string
          current_ratio?: number | null
          day_change_pct?: number | null
          debt_to_equity?: number | null
          dividend_yield?: number | null
          dma_200?: number | null
          dma_50?: number | null
          earnings_growth_annual?: number | null
          earnings_growth_yoy?: number | null
          ev_ebitda?: number | null
          fiscal_year?: string | null
          id?: string
          market_cap?: number | null
          max_drawdown_1y?: number | null
          net_margin?: number | null
          operating_margin?: number | null
          pb?: number | null
          pe?: number | null
          pos_in_52w_range?: number | null
          prev_close?: number | null
          price?: number | null
          quality_flags?: NonNullable<Json>
          raw?: Json | null
          return_1m?: number | null
          return_1y?: number | null
          return_6m?: number | null
          revenue_growth_annual?: number | null
          revenue_growth_yoy?: number | null
          roce?: number | null
          roe?: number | null
          ticker: string
          updated_at?: string
          volatility_1y?: number | null
          week52_high?: number | null
          week52_low?: number | null
        }
        Update: {
          as_of?: string
          created_at?: string
          current_ratio?: number | null
          day_change_pct?: number | null
          debt_to_equity?: number | null
          dividend_yield?: number | null
          dma_200?: number | null
          dma_50?: number | null
          earnings_growth_annual?: number | null
          earnings_growth_yoy?: number | null
          ev_ebitda?: number | null
          fiscal_year?: string | null
          id?: string
          market_cap?: number | null
          max_drawdown_1y?: number | null
          net_margin?: number | null
          operating_margin?: number | null
          pb?: number | null
          pe?: number | null
          pos_in_52w_range?: number | null
          prev_close?: number | null
          price?: number | null
          quality_flags?: NonNullable<Json>
          raw?: Json | null
          return_1m?: number | null
          return_1y?: number | null
          return_6m?: number | null
          revenue_growth_annual?: number | null
          revenue_growth_yoy?: number | null
          roce?: number | null
          roe?: number | null
          ticker?: string
          updated_at?: string
          volatility_1y?: number | null
          week52_high?: number | null
          week52_low?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "snapshots_ticker_fkey"
            columns: ["ticker"]
            isOneToOne: false
            referencedRelation: "stocks"
            referencedColumns: ["ticker"]
          },
        ]
      }
      stocks: {
        Row: {
          created_at: string
          industry: string | null
          is_financial: boolean
          is_showcase: boolean
          name: string
          sector: string | null
          symbol: string
          ticker: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          industry?: string | null
          is_financial?: boolean
          is_showcase?: boolean
          name: string
          sector?: string | null
          symbol: string
          ticker: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          industry?: string | null
          is_financial?: boolean
          is_showcase?: boolean
          name?: string
          sector?: string | null
          symbol?: string
          ticker?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      allow_request: {
        Args: {
          p_per_visitor: number
          p_route: string
          p_total: number
          p_visitor: string
        }
        Returns: boolean
      }
      claim_live_run: {
        Args: {
          p_per_day: number
          p_per_visitor: number
          p_ticker: string
          p_visitor: string
        }
        Returns: {
          outcome: string
          run_id: string
          run_ticker: string
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
