// مولّد تلقائيًا من مشروع Supabase (kashfy) عبر mcp__Supabase__generate_typescript_types.
// لا تُعدَّل يدويًا — أعد توليده بعد أي migration جديد.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18";
  };
  public: {
    Tables: {
      audit_log: {
        Row: {
          action: string;
          after: Json | null;
          at: string;
          before: Json | null;
          center_id: string;
          entity: string;
          entity_id: string | null;
          id: string;
          user_id: string | null;
        };
        Insert: {
          action: string;
          after?: Json | null;
          at?: string;
          before?: Json | null;
          center_id: string;
          entity: string;
          entity_id?: string | null;
          id?: string;
          user_id?: string | null;
        };
        Update: {
          action?: string;
          after?: Json | null;
          at?: string;
          before?: Json | null;
          center_id?: string;
          entity?: string;
          entity_id?: string | null;
          id?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "audit_log_center_id_fkey";
            columns: ["center_id"];
            isOneToOne: false;
            referencedRelation: "centers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "audit_log_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      clinics: { Row: { id: string; name: string; center_id: string }; Insert: never; Update: never; Relationships: [] };
      centers: {
        Row: {
          map_url: string | null;
          slug: string | null;
          published: boolean;
          address: string;
          base_currency: Database["public"]["Enums"]["currency_code"];
          created_at: string;
          file_number_start: number;
          id: string;
          name: string;
          next_file_number: number;
          next_visit_no: number;
          phone: string;
        };
        Insert: {
          address?: string;
          base_currency?: Database["public"]["Enums"]["currency_code"];
          created_at?: string;
          file_number_start?: number;
          id?: string;
          name: string;
          next_file_number?: number;
          next_visit_no?: number;
          phone?: string;
        };
        Update: {
          map_url?: string | null;
          slug?: string | null;
          published?: boolean;
          address?: string;
          base_currency?: Database["public"]["Enums"]["currency_code"];
          created_at?: string;
          file_number_start?: number;
          id?: string;
          name?: string;
          next_file_number?: number;
          next_visit_no?: number;
          phone?: string;
        };
        Relationships: [];
      };
      doctors: {
        Row: {
          bio: string | null;
          visible: boolean;
          photo: string | null;
          center_id: string;
          id: string;
          is_active: boolean;
          name: string;
          specialty: string;
        };
        Insert: {
          bio?: string | null;
          visible?: boolean;
          photo?: string | null;
          center_id: string;
          id?: string;
          is_active?: boolean;
          name: string;
          specialty?: string;
        };
        Update: {
          bio?: string | null;
          visible?: boolean;
          photo?: string | null;
          center_id?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          specialty?: string;
        };
        Relationships: [
          {
            foreignKeyName: "doctors_center_id_fkey";
            columns: ["center_id"];
            isOneToOne: false;
            referencedRelation: "centers";
            referencedColumns: ["id"];
          },
        ];
      };
      opening_balances: {
        Row: {
          amount: number;
          center_id: string;
          created_at: string;
          created_by: string | null;
          currency: Database["public"]["Enums"]["currency_code"];
          id: string;
          is_cancelled: boolean;
          note: string | null;
          patient_id: string;
          source: Database["public"]["Enums"]["balance_source"];
        };
        Insert: {
          amount: number;
          center_id: string;
          created_at?: string;
          created_by?: string | null;
          currency: Database["public"]["Enums"]["currency_code"];
          id?: string;
          is_cancelled?: boolean;
          note?: string | null;
          patient_id: string;
          source?: Database["public"]["Enums"]["balance_source"];
        };
        Update: {
          amount?: number;
          center_id?: string;
          created_at?: string;
          created_by?: string | null;
          currency?: Database["public"]["Enums"]["currency_code"];
          id?: string;
          is_cancelled?: boolean;
          note?: string | null;
          patient_id?: string;
          source?: Database["public"]["Enums"]["balance_source"];
        };
        Relationships: [
          {
            foreignKeyName: "opening_balances_center_id_fkey";
            columns: ["center_id"];
            isOneToOne: false;
            referencedRelation: "centers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "opening_balances_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "opening_balances_patient_id_fkey";
            columns: ["patient_id"];
            isOneToOne: false;
            referencedRelation: "patient_last_activity";
            referencedColumns: ["patient_id"];
          },
          {
            foreignKeyName: "opening_balances_patient_id_fkey";
            columns: ["patient_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "opening_balances_patient_id_fkey";
            columns: ["patient_id"];
            isOneToOne: false;
            referencedRelation: "patients_overview";
            referencedColumns: ["id"];
          },
        ];
      };
      patients: {
        Row: {
          area: string | null;
          birth_year: number | null;
          center_id: string;
          created_at: string;
          created_by: string | null;
          file_number: number;
          full_name: string;
          gender: Database["public"]["Enums"]["gender_type"];
          id: string;
          notes: string | null;
          phone: string | null;
        };
        Insert: {
          area?: string | null;
          birth_year?: number | null;
          center_id: string;
          created_at?: string;
          created_by?: string | null;
          file_number: number;
          full_name: string;
          gender: Database["public"]["Enums"]["gender_type"];
          id?: string;
          notes?: string | null;
          phone?: string | null;
        };
        Update: {
          area?: string | null;
          birth_year?: number | null;
          center_id?: string;
          created_at?: string;
          created_by?: string | null;
          file_number?: number;
          full_name?: string;
          gender?: Database["public"]["Enums"]["gender_type"];
          id?: string;
          notes?: string | null;
          phone?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "patients_center_id_fkey";
            columns: ["center_id"];
            isOneToOne: false;
            referencedRelation: "centers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "patients_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      payment_methods: {
        Row: {
          center_id: string;
          id: string;
          is_active: boolean;
          name: string;
        };
        Insert: {
          center_id: string;
          id?: string;
          is_active?: boolean;
          name: string;
        };
        Update: {
          center_id?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payment_methods_center_id_fkey";
            columns: ["center_id"];
            isOneToOne: false;
            referencedRelation: "centers";
            referencedColumns: ["id"];
          },
        ];
      };
      payments: {
        Row: {
          amount: number;
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          center_id: string;
          created_at: string;
          created_by: string | null;
          currency: Database["public"]["Enums"]["currency_code"];
          edit_reason: string | null;
          id: string;
          is_cancelled: boolean;
          kind: Database["public"]["Enums"]["payment_kind"];
          method_id: string;
          note: string | null;
          patient_id: string;
          receipt_no: string | null;
          visit_id: string | null;
        };
        Insert: {
          amount: number;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          center_id: string;
          created_at?: string;
          created_by?: string | null;
          currency: Database["public"]["Enums"]["currency_code"];
          edit_reason?: string | null;
          id?: string;
          is_cancelled?: boolean;
          kind: Database["public"]["Enums"]["payment_kind"];
          method_id: string;
          note?: string | null;
          patient_id: string;
          receipt_no?: string | null;
          visit_id?: string | null;
        };
        Update: {
          amount?: number;
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          center_id?: string;
          created_at?: string;
          created_by?: string | null;
          currency?: Database["public"]["Enums"]["currency_code"];
          id?: string;
          is_cancelled?: boolean;
          kind?: Database["public"]["Enums"]["payment_kind"];
          method_id?: string;
          note?: string | null;
          patient_id?: string;
          receipt_no?: string | null;
          visit_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "payments_cancelled_by_fkey";
            columns: ["cancelled_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_center_id_fkey";
            columns: ["center_id"];
            isOneToOne: false;
            referencedRelation: "centers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_method_id_fkey";
            columns: ["method_id"];
            isOneToOne: false;
            referencedRelation: "payment_methods";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_patient_id_fkey";
            columns: ["patient_id"];
            isOneToOne: false;
            referencedRelation: "patient_last_activity";
            referencedColumns: ["patient_id"];
          },
          {
            foreignKeyName: "payments_patient_id_fkey";
            columns: ["patient_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_patient_id_fkey";
            columns: ["patient_id"];
            isOneToOne: false;
            referencedRelation: "patients_overview";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payments_visit_id_fkey";
            columns: ["visit_id"];
            isOneToOne: false;
            referencedRelation: "visit_totals";
            referencedColumns: ["visit_id"];
          },
          {
            foreignKeyName: "payments_visit_id_fkey";
            columns: ["visit_id"];
            isOneToOne: false;
            referencedRelation: "visits";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          center_id: string;
          created_at: string;
          full_name: string;
          id: string;
          is_active: boolean;
          role: Database["public"]["Enums"]["user_role"];
          username: string;
        };
        Insert: {
          center_id: string;
          created_at?: string;
          full_name: string;
          id: string;
          is_active?: boolean;
          role: Database["public"]["Enums"]["user_role"];
          username: string;
        };
        Update: {
          center_id?: string;
          created_at?: string;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          role?: Database["public"]["Enums"]["user_role"];
          username?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_center_id_fkey";
            columns: ["center_id"];
            isOneToOne: false;
            referencedRelation: "centers";
            referencedColumns: ["id"];
          },
        ];
      };
      services: {
        Row: {
          center_id: string;
          default_price: number;
          id: string;
          is_active: boolean;
          is_entry_fee: boolean;
          name: string;
        };
        Insert: {
          center_id: string;
          default_price: number;
          id?: string;
          is_active?: boolean;
          is_entry_fee?: boolean;
          name: string;
        };
        Update: {
          center_id?: string;
          default_price?: number;
          id?: string;
          is_active?: boolean;
          is_entry_fee?: boolean;
          name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "services_center_id_fkey";
            columns: ["center_id"];
            isOneToOne: false;
            referencedRelation: "centers";
            referencedColumns: ["id"];
          },
        ];
      };
      visit_services: {
        Row: {
          added_at: string;
          added_by: string | null;
          cancel_reason: string | null;
          cancelled_by: string | null;
          center_id: string;
          id: string;
          is_cancelled: boolean;
          name_snapshot: string;
          price: number;
          service_id: string;
          visit_id: string;
        };
        Insert: {
          added_at?: string;
          added_by?: string | null;
          cancel_reason?: string | null;
          cancelled_by?: string | null;
          center_id: string;
          id?: string;
          is_cancelled?: boolean;
          name_snapshot: string;
          price: number;
          service_id: string;
          visit_id: string;
        };
        Update: {
          added_at?: string;
          added_by?: string | null;
          cancel_reason?: string | null;
          cancelled_by?: string | null;
          center_id?: string;
          id?: string;
          is_cancelled?: boolean;
          name_snapshot?: string;
          price?: number;
          service_id?: string;
          visit_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "visit_services_added_by_fkey";
            columns: ["added_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "visit_services_cancelled_by_fkey";
            columns: ["cancelled_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "visit_services_center_id_fkey";
            columns: ["center_id"];
            isOneToOne: false;
            referencedRelation: "centers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "visit_services_service_id_fkey";
            columns: ["service_id"];
            isOneToOne: false;
            referencedRelation: "services";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "visit_services_visit_id_fkey";
            columns: ["visit_id"];
            isOneToOne: false;
            referencedRelation: "visit_totals";
            referencedColumns: ["visit_id"];
          },
          {
            foreignKeyName: "visit_services_visit_id_fkey";
            columns: ["visit_id"];
            isOneToOne: false;
            referencedRelation: "visits";
            referencedColumns: ["id"];
          },
        ];
      };
      visits: {
        Row: {
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          checked_in_at: string | null;
          center_id: string;
          closed_at: string | null;
          closed_by: string | null;
          created_at: string;
          created_by: string | null;
          currency: Database["public"]["Enums"]["currency_code"];
          edit_reason?: string | null;
          discount_amount: number;
          discount_by: string | null;
          clinic_id: string;
          doctor_id: string | null;
          id: string;
          patient_id: string;
          queue_position: number;
          status: Database["public"]["Enums"]["visit_status"];
          treatment_plan_id: string | null;
          visit_date: string;
          visit_no: number;
        };
        Insert: {
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          checked_in_at?: string | null;
          center_id: string;
          closed_at?: string | null;
          closed_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency: Database["public"]["Enums"]["currency_code"];
          discount_amount?: number;
          discount_by?: string | null;
          clinic_id: string;
          doctor_id: string | null;
          id?: string;
          patient_id: string;
          queue_position?: number;
          status?: Database["public"]["Enums"]["visit_status"];
          treatment_plan_id?: string | null;
          visit_date: string;
          visit_no: number;
        };
        Update: {
          cancel_reason?: string | null;
          cancelled_at?: string | null;
          cancelled_by?: string | null;
          checked_in_at?: string | null;
          center_id?: string;
          closed_at?: string | null;
          closed_by?: string | null;
          created_at?: string;
          created_by?: string | null;
          currency?: Database["public"]["Enums"]["currency_code"];
          discount_amount?: number;
          discount_by?: string | null;
          doctor_id?: string;
          id?: string;
          patient_id?: string;
          queue_position?: number;
          status?: Database["public"]["Enums"]["visit_status"];
          treatment_plan_id?: string | null;
          visit_date?: string;
          visit_no?: number;
        };
        Relationships: [
          {
            foreignKeyName: "visits_cancelled_by_fkey";
            columns: ["cancelled_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "visits_center_id_fkey";
            columns: ["center_id"];
            isOneToOne: false;
            referencedRelation: "centers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "visits_closed_by_fkey";
            columns: ["closed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "visits_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "visits_discount_by_fkey";
            columns: ["discount_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "visits_doctor_id_fkey";
            columns: ["doctor_id"];
            isOneToOne: false;
            referencedRelation: "doctors";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "visits_patient_id_fkey";
            columns: ["patient_id"];
            isOneToOne: false;
            referencedRelation: "patient_last_activity";
            referencedColumns: ["patient_id"];
          },
          {
            foreignKeyName: "visits_patient_id_fkey";
            columns: ["patient_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "visits_patient_id_fkey";
            columns: ["patient_id"];
            isOneToOne: false;
            referencedRelation: "patients_overview";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      patient_balances: {
        Row: {
          balance: number | null;
          center_id: string | null;
          currency: Database["public"]["Enums"]["currency_code"] | null;
          patient_id: string | null;
        };
        Relationships: [];
      };
      patient_last_activity: {
        Row: {
          center_id: string | null;
          last_payment: string | null;
          last_visit: string | null;
          patient_id: string | null;
        };
        Insert: {
          center_id?: string | null;
          last_payment?: never;
          last_visit?: never;
          patient_id?: string | null;
        };
        Update: {
          center_id?: string | null;
          last_payment?: never;
          last_visit?: never;
          patient_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "patients_center_id_fkey";
            columns: ["center_id"];
            isOneToOne: false;
            referencedRelation: "centers";
            referencedColumns: ["id"];
          },
        ];
      };
      patient_net_balance: {
        Row: {
          balance: number | null;
          center_id: string | null;
          patient_id: string | null;
        };
        Relationships: [];
      };
      patients_overview: {
        Row: {
          area: string | null;
          balance: number | null;
          birth_year: number | null;
          center_id: string | null;
          created_at: string | null;
          created_by: string | null;
          file_number: number | null;
          full_name: string | null;
          gender: Database["public"]["Enums"]["gender_type"] | null;
          id: string | null;
          indicator: string | null;
          last_payment: string | null;
          last_clinic: string | null;
          last_visit: string | null;
          notes: string | null;
          phone: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "patients_center_id_fkey";
            columns: ["center_id"];
            isOneToOne: false;
            referencedRelation: "centers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "patients_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      visit_totals: {
        Row: {
          center_id: string | null;
          currency: Database["public"]["Enums"]["currency_code"] | null;
          patient_id: string | null;
          services_total: number | null;
          status: Database["public"]["Enums"]["visit_status"] | null;
          total: number | null;
          visit_id: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "visits_center_id_fkey";
            columns: ["center_id"];
            isOneToOne: false;
            referencedRelation: "centers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "visits_patient_id_fkey";
            columns: ["patient_id"];
            isOneToOne: false;
            referencedRelation: "patient_last_activity";
            referencedColumns: ["patient_id"];
          },
          {
            foreignKeyName: "visits_patient_id_fkey";
            columns: ["patient_id"];
            isOneToOne: false;
            referencedRelation: "patients";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "visits_patient_id_fkey";
            columns: ["patient_id"];
            isOneToOne: false;
            referencedRelation: "patients_overview";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Functions: {
      add_opening_balance: {
        Args: { p_amount: number; p_note?: string; p_patient_id: string };
        Returns: string;
      };
      add_payment_once: {
        Args: {
          p_amount: number;
          p_method_id: string;
          p_note?: string;
          p_receipt_no?: string;
          p_request_id: string;
          p_visit_id: string;
        };
        Returns: string;
      };
      add_settlement_once: {
        Args: {
          p_amount: number;
          p_method_id: string;
          p_note?: string;
          p_patient_id: string;
          p_receipt_no?: string;
          p_request_id: string;
        };
        Returns: string;
      };
      correct_settlement: {
        Args: {
          p_amount: number;
          p_method_id: string;
          p_note?: string;
          p_payment_id: string;
          p_reason?: string;
          p_receipt_no?: string;
        };
        Returns: string;
      };
      add_payment: {
        Args: {
          p_amount: number;
          p_method_id: string;
          p_note?: string;
          p_receipt_no?: string;
          p_visit_id: string;
        };
        Returns: string;
      };
      add_settlement: {
        Args: {
          p_amount: number;
          p_method_id: string;
          p_note?: string;
          p_patient_id: string;
          p_receipt_no?: string;
        };
        Returns: string;
      };
      add_visit_service: {
        Args: { p_price: number; p_service_id: string; p_visit_id: string };
        Returns: {
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          checked_in_at: string | null;
          center_id: string;
          closed_at: string | null;
          closed_by: string | null;
          created_at: string;
          created_by: string | null;
          currency: Database["public"]["Enums"]["currency_code"];
          discount_amount: number;
          discount_by: string | null;
          clinic_id: string;
          doctor_id: string | null;
          id: string;
          patient_id: string;
          queue_position: number;
          status: Database["public"]["Enums"]["visit_status"];
          treatment_plan_id: string | null;
          visit_date: string;
          visit_no: number;
        };
        SetofOptions: {
          from: "*";
          to: "visits";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      cancel_payment: {
        Args: { p_payment_id: string; p_reason: string };
        Returns: {
          patient_id: string;
          visit_id: string;
        }[];
      };
      cancel_visit: {
        Args: { p_reason: string; p_visit_id: string };
        Returns: {
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          checked_in_at: string | null;
          center_id: string;
          closed_at: string | null;
          closed_by: string | null;
          created_at: string;
          created_by: string | null;
          currency: Database["public"]["Enums"]["currency_code"];
          discount_amount: number;
          discount_by: string | null;
          clinic_id: string;
          doctor_id: string | null;
          id: string;
          patient_id: string;
          queue_position: number;
          status: Database["public"]["Enums"]["visit_status"];
          treatment_plan_id: string | null;
          visit_date: string;
          visit_no: number;
        };
        SetofOptions: {
          from: "*";
          to: "visits";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      cancel_visit_service: {
        Args: { p_reason: string; p_row_id: string; p_visit_id: string };
        Returns: {
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          checked_in_at: string | null;
          center_id: string;
          closed_at: string | null;
          closed_by: string | null;
          created_at: string;
          created_by: string | null;
          currency: Database["public"]["Enums"]["currency_code"];
          discount_amount: number;
          discount_by: string | null;
          clinic_id: string;
          doctor_id: string | null;
          id: string;
          patient_id: string;
          queue_position: number;
          status: Database["public"]["Enums"]["visit_status"];
          treatment_plan_id: string | null;
          visit_date: string;
          visit_no: number;
        };
        SetofOptions: {
          from: "*";
          to: "visits";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      check_in_visit: {
        Args: { p_visit_id: string };
        Returns: {
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          checked_in_at: string | null;
          center_id: string;
          closed_at: string | null;
          closed_by: string | null;
          created_at: string;
          created_by: string | null;
          currency: Database["public"]["Enums"]["currency_code"];
          discount_amount: number;
          discount_by: string | null;
          clinic_id: string;
          doctor_id: string | null;
          id: string;
          patient_id: string;
          queue_position: number;
          status: Database["public"]["Enums"]["visit_status"];
          treatment_plan_id: string | null;
          visit_date: string;
          visit_no: number;
        };
        SetofOptions: {
          from: "*";
          to: "visits";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      close_visit: {
        Args: { p_visit_id: string };
        Returns: {
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          checked_in_at: string | null;
          center_id: string;
          closed_at: string | null;
          closed_by: string | null;
          created_at: string;
          created_by: string | null;
          currency: Database["public"]["Enums"]["currency_code"];
          discount_amount: number;
          discount_by: string | null;
          clinic_id: string;
          doctor_id: string | null;
          id: string;
          patient_id: string;
          queue_position: number;
          status: Database["public"]["Enums"]["visit_status"];
          treatment_plan_id: string | null;
          visit_date: string;
          visit_no: number;
        };
        SetofOptions: {
          from: "*";
          to: "visits";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_patient: {
        Args: {
          p_age?: number;
          p_area?: string;
          p_file_number?: number;
          p_full_name: string;
          p_gender: Database["public"]["Enums"]["gender_type"];
          p_notes?: string;
          p_phone?: string;
        };
        Returns: {
          area: string | null;
          birth_year: number | null;
          center_id: string;
          created_at: string;
          created_by: string | null;
          file_number: number;
          full_name: string;
          gender: Database["public"]["Enums"]["gender_type"];
          id: string;
          notes: string | null;
          phone: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "patients";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      register_visit_once: {
        Args: { p_input: Json; p_request_id: string };
        Returns: string;
      };
      create_visit: {
        Args: { p_date: string; p_clinic_id: string; p_doctor_id: string | null; p_patient_id: string };
        Returns: {
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          checked_in_at: string | null;
          center_id: string;
          closed_at: string | null;
          closed_by: string | null;
          created_at: string;
          created_by: string | null;
          currency: Database["public"]["Enums"]["currency_code"];
          discount_amount: number;
          discount_by: string | null;
          clinic_id: string;
          doctor_id: string | null;
          id: string;
          patient_id: string;
          queue_position: number;
          status: Database["public"]["Enums"]["visit_status"];
          treatment_plan_id: string | null;
          visit_date: string;
          visit_no: number;
        };
        SetofOptions: {
          from: "*";
          to: "visits";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      daily_closing: { Args: { p_clinic_id?: string; p_doctor_id?: string; p_date: string }; Returns: Json };
      dashboard: { Args: { p_date: string }; Returns: Json };
      edit_settlement_payment: {
        Args: {
          p_amount: number;
          p_method_id: string;
          p_note?: string;
          p_payment_id: string;
          p_receipt_no?: string;
        };
        Returns: string;
      };
      import_opening_balances: { Args: { p_rows: Json }; Returns: Json };
      move_visit: {
        Args: { p_direction: string; p_visit_id: string };
        Returns: undefined;
      };
      patient_ledger: {
        Args: { p_patient_id: string };
        Returns: {
          balance_after: number;
          cancel_reason: string;
          cancelled: boolean;
          credit: number;
          debit: number;
          details: string;
          doctor_name: string;
          entry_date: string;
          entry_type: string;
          id: string;
          visit_id: string;
        }[];
      };
      reorder_visit: {
        Args: {
          p_next_visit_id: string | null;
          p_prev_visit_id: string | null;
          p_visit_id: string;
        };
        Returns: undefined;
      };
      set_entry_fee: { Args: { p_service_id: string }; Returns: undefined };
      set_visit_discount: {
        Args: { p_type: string; p_value: number; p_visit_id: string };
        Returns: {
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          checked_in_at: string | null;
          center_id: string;
          closed_at: string | null;
          closed_by: string | null;
          created_at: string;
          created_by: string | null;
          currency: Database["public"]["Enums"]["currency_code"];
          discount_amount: number;
          discount_by: string | null;
          clinic_id: string;
          doctor_id: string | null;
          id: string;
          patient_id: string;
          queue_position: number;
          status: Database["public"]["Enums"]["visit_status"];
          treatment_plan_id: string | null;
          visit_date: string;
          visit_no: number;
        };
        SetofOptions: {
          from: "*";
          to: "visits";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      update_patient: {
        Args: {
          p_age?: number;
          p_area?: string;
          p_file_number?: number;
          p_full_name: string;
          p_gender: Database["public"]["Enums"]["gender_type"];
          p_notes?: string;
          p_patient_id: string;
          p_phone?: string;
        };
        Returns: {
          area: string | null;
          birth_year: number | null;
          center_id: string;
          created_at: string;
          created_by: string | null;
          file_number: number;
          full_name: string;
          gender: Database["public"]["Enums"]["gender_type"];
          id: string;
          notes: string | null;
          phone: string | null;
        };
        SetofOptions: {
          from: "*";
          to: "patients";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      update_visit_service_price: {
        Args: { p_price: number; p_row_id: string; p_visit_id: string };
        Returns: {
          cancel_reason: string | null;
          cancelled_at: string | null;
          cancelled_by: string | null;
          checked_in_at: string | null;
          center_id: string;
          closed_at: string | null;
          closed_by: string | null;
          created_at: string;
          created_by: string | null;
          currency: Database["public"]["Enums"]["currency_code"];
          discount_amount: number;
          discount_by: string | null;
          clinic_id: string;
          doctor_id: string | null;
          id: string;
          patient_id: string;
          queue_position: number;
          status: Database["public"]["Enums"]["visit_status"];
          treatment_plan_id: string | null;
          visit_date: string;
          visit_no: number;
        };
        SetofOptions: {
          from: "*";
          to: "visits";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
    };
    Enums: {
      balance_source: "manual" | "import";
      currency_code: "YER" | "SAR" | "USD";
      gender_type: "male" | "female";
      payment_kind: "visit_payment" | "settlement";
      user_role: "admin" | "receptionist";
      visit_status: "scheduled" | "open" | "completed" | "cancelled";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    keyof (DefaultSchema["Tables"] & DefaultSchema["Views"]) | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      balance_source: ["manual", "import"],
      currency_code: ["YER", "SAR", "USD"],
      gender_type: ["male", "female"],
      payment_kind: ["visit_payment", "settlement"],
      user_role: ["admin", "receptionist"],
      visit_status: ["scheduled", "open", "completed", "cancelled"],
    },
  },
} as const;
