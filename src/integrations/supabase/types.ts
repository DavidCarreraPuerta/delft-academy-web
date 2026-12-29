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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      bookings: {
        Row: {
          alternative_notes: string | null
          alternative_proposed_at: string | null
          completed_at: string | null
          created_at: string
          duration_minutes: number | null
          id: string
          language: string
          meeting_link: string | null
          notes: string | null
          scheduled_at: string
          session_type: string
          status: Database["public"]["Enums"]["booking_status"] | null
          student_feedback: string | null
          student_id: string
          student_rating: number | null
          subject: string
          tutor_id: string
          updated_at: string
        }
        Insert: {
          alternative_notes?: string | null
          alternative_proposed_at?: string | null
          completed_at?: string | null
          created_at?: string
          duration_minutes?: number | null
          id?: string
          language?: string
          meeting_link?: string | null
          notes?: string | null
          scheduled_at: string
          session_type?: string
          status?: Database["public"]["Enums"]["booking_status"] | null
          student_feedback?: string | null
          student_id: string
          student_rating?: number | null
          subject: string
          tutor_id: string
          updated_at?: string
        }
        Update: {
          alternative_notes?: string | null
          alternative_proposed_at?: string | null
          completed_at?: string | null
          created_at?: string
          duration_minutes?: number | null
          id?: string
          language?: string
          meeting_link?: string | null
          notes?: string | null
          scheduled_at?: string
          session_type?: string
          status?: Database["public"]["Enums"]["booking_status"] | null
          student_feedback?: string | null
          student_id?: string
          student_rating?: number | null
          subject?: string
          tutor_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "tutors"
            referencedColumns: ["id"]
          },
        ]
      }
      class_availability: {
        Row: {
          created_at: string
          end_time: string
          id: string
          start_time: string
          weekday: number
        }
        Insert: {
          created_at?: string
          end_time: string
          id?: string
          start_time: string
          weekday: number
        }
        Update: {
          created_at?: string
          end_time?: string
          id?: string
          start_time?: string
          weekday?: number
        }
        Relationships: []
      }
      class_email_status: {
        Row: {
          id: boolean
          last_error: string | null
          last_run_at: string | null
          last_success_at: string | null
        }
        Insert: {
          id?: boolean
          last_error?: string | null
          last_run_at?: string | null
          last_success_at?: string | null
        }
        Update: {
          id?: boolean
          last_error?: string | null
          last_run_at?: string | null
          last_success_at?: string | null
        }
        Relationships: []
      }
      class_time_off: {
        Row: {
          created_at: string
          ends_at: string
          id: string
          reason: string | null
          starts_at: string
        }
        Insert: {
          created_at?: string
          ends_at: string
          id?: string
          reason?: string | null
          starts_at: string
        }
        Update: {
          created_at?: string
          ends_at?: string
          id?: string
          reason?: string | null
          starts_at?: string
        }
        Relationships: []
      }
      classes: {
        Row: {
          cancelled_by: string | null
          charge_waived: boolean
          created_at: string
          ends_at: string
          id: string
          late_cancellation: boolean
          meeting_link: string | null
          notes: string | null
          reply: string | null
          starts_at: string
          status: string
          student_id: string
          topic: string
          updated_at: string
          waive_reason: string | null
        }
        Insert: {
          cancelled_by?: string | null
          charge_waived?: boolean
          created_at?: string
          ends_at: string
          id?: string
          late_cancellation?: boolean
          meeting_link?: string | null
          notes?: string | null
          reply?: string | null
          starts_at: string
          status?: string
          student_id: string
          topic: string
          updated_at?: string
          waive_reason?: string | null
        }
        Update: {
          cancelled_by?: string | null
          charge_waived?: boolean
          created_at?: string
          ends_at?: string
          id?: string
          late_cancellation?: boolean
          meeting_link?: string | null
          notes?: string | null
          reply?: string | null
          starts_at?: string
          status?: string
          student_id?: string
          topic?: string
          updated_at?: string
          waive_reason?: string | null
        }
        Relationships: []
      }
      google_sync_status: {
        Row: {
          id: boolean
          last_error: string | null
          last_run_at: string | null
          last_success_at: string | null
        }
        Insert: {
          id?: boolean
          last_error?: string | null
          last_run_at?: string | null
          last_success_at?: string | null
        }
        Update: {
          id?: boolean
          last_error?: string | null
          last_run_at?: string | null
          last_success_at?: string | null
        }
        Relationships: []
      }
      invoice_lines: {
        Row: {
          amount: number
          class_id: string | null
          description: string
          hourly_rate: number | null
          hours: number | null
          id: string
          invoice_id: string
          line_date: string
          position: number
        }
        Insert: {
          amount: number
          class_id?: string | null
          description: string
          hourly_rate?: number | null
          hours?: number | null
          id?: string
          invoice_id: string
          line_date: string
          position: number
        }
        Update: {
          amount?: number
          class_id?: string | null
          description?: string
          hourly_rate?: number | null
          hours?: number | null
          id?: string
          invoice_id?: string
          line_date?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoice_lines_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: true
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_lines_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_settings: {
        Row: {
          account_name: string
          bank_name: string
          contact_email: string
          iban: string
          id: boolean
          updated_at: string
        }
        Insert: {
          account_name: string
          bank_name: string
          contact_email: string
          iban: string
          id?: boolean
          updated_at?: string
        }
        Update: {
          account_name?: string
          bank_name?: string
          contact_email?: string
          iban?: string
          id?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      invoices: {
        Row: {
          account_name: string
          bank_name: string
          billing_month: string
          contact_email: string
          created_at: string
          currency: string
          iban: string
          id: string
          invoice_date: string
          number: string
          student_id: string | null
          student_name: string
          total: number
          voided_at: string | null
        }
        Insert: {
          account_name: string
          bank_name: string
          billing_month: string
          contact_email: string
          created_at?: string
          currency?: string
          iban: string
          id?: string
          invoice_date: string
          number: string
          student_id?: string | null
          student_name: string
          total: number
          voided_at?: string | null
        }
        Update: {
          account_name?: string
          bank_name?: string
          billing_month?: string
          contact_email?: string
          created_at?: string
          currency?: string
          iban?: string
          id?: string
          invoice_date?: string
          number?: string
          student_id?: string | null
          student_name?: string
          total?: number
          voided_at?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          country: string | null
          created_at: string
          email: string
          enrolled_program: string | null
          enrollment_status: string | null
          first_name: string | null
          id: string
          last_name: string | null
          phone: string | null
          target_programme: string | null
          unlocked_materials: string[] | null
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          country?: string | null
          created_at?: string
          email: string
          enrolled_program?: string | null
          enrollment_status?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          phone?: string | null
          target_programme?: string | null
          unlocked_materials?: string[] | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          country?: string | null
          created_at?: string
          email?: string
          enrolled_program?: string | null
          enrollment_status?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          phone?: string | null
          target_programme?: string | null
          unlocked_materials?: string[] | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      student_files: {
        Row: {
          class_code: string | null
          file_path: string
          id: string
          kind: string
          student_id: string
          title: string | null
          uploaded_at: string
        }
        Insert: {
          class_code?: string | null
          file_path: string
          id?: string
          kind: string
          student_id: string
          title?: string | null
          uploaded_at?: string
        }
        Update: {
          class_code?: string | null
          file_path?: string
          id?: string
          kind?: string
          student_id?: string
          title?: string | null
          uploaded_at?: string
        }
        Relationships: []
      }
      student_names: {
        Row: {
          display_name: string
          student_id: string
        }
        Insert: {
          display_name: string
          student_id: string
        }
        Update: {
          display_name?: string
          student_id?: string
        }
        Relationships: []
      }
      tutor_availability: {
        Row: {
          blackout_reason: string | null
          created_at: string
          day_of_week: number
          end_time: string
          id: string
          is_blackout: boolean | null
          start_time: string
          tutor_id: string
        }
        Insert: {
          blackout_reason?: string | null
          created_at?: string
          day_of_week: number
          end_time: string
          id?: string
          is_blackout?: boolean | null
          start_time: string
          tutor_id: string
        }
        Update: {
          blackout_reason?: string | null
          created_at?: string
          day_of_week?: number
          end_time?: string
          id?: string
          is_blackout?: boolean | null
          start_time?: string
          tutor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tutor_availability_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "tutors"
            referencedColumns: ["id"]
          },
        ]
      }
      tutor_earnings: {
        Row: {
          amount: number
          booking_id: string | null
          created_at: string
          description: string | null
          earning_type: string
          id: string
          is_paid: boolean | null
          paid_at: string | null
          tutor_id: string
        }
        Insert: {
          amount: number
          booking_id?: string | null
          created_at?: string
          description?: string | null
          earning_type: string
          id?: string
          is_paid?: boolean | null
          paid_at?: string | null
          tutor_id: string
        }
        Update: {
          amount?: number
          booking_id?: string | null
          created_at?: string
          description?: string | null
          earning_type?: string
          id?: string
          is_paid?: boolean | null
          paid_at?: string | null
          tutor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "tutor_earnings_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tutor_earnings_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: false
            referencedRelation: "tutors"
            referencedColumns: ["id"]
          },
        ]
      }
      tutor_metrics: {
        Row: {
          avg_rating: number | null
          converted_students: number | null
          free_consultations: number | null
          id: string
          student_success_rate: number | null
          students_with_5plus_sessions: number | null
          total_cancelled_sessions: number | null
          total_completed_sessions: number | null
          total_confirmed_sessions: number | null
          total_students: number | null
          tutor_id: string
          updated_at: string
        }
        Insert: {
          avg_rating?: number | null
          converted_students?: number | null
          free_consultations?: number | null
          id?: string
          student_success_rate?: number | null
          students_with_5plus_sessions?: number | null
          total_cancelled_sessions?: number | null
          total_completed_sessions?: number | null
          total_confirmed_sessions?: number | null
          total_students?: number | null
          tutor_id: string
          updated_at?: string
        }
        Update: {
          avg_rating?: number | null
          converted_students?: number | null
          free_consultations?: number | null
          id?: string
          student_success_rate?: number | null
          students_with_5plus_sessions?: number | null
          total_cancelled_sessions?: number | null
          total_completed_sessions?: number | null
          total_confirmed_sessions?: number | null
          total_students?: number | null
          tutor_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tutor_metrics_tutor_id_fkey"
            columns: ["tutor_id"]
            isOneToOne: true
            referencedRelation: "tutors"
            referencedColumns: ["id"]
          },
        ]
      }
      tutors: {
        Row: {
          admin_notes: string | null
          agreement_ip_address: string | null
          agreement_legal_name: string | null
          agreement_signed: boolean | null
          agreement_signed_at: string | null
          agreement_version: string | null
          buddy_rate: number | null
          created_at: string
          current_status: string
          faculty: string
          gpa: number
          grade_transcript_url: string | null
          hourly_rate: number | null
          id: string
          is_certified: boolean | null
          languages: string[]
          motivation: string | null
          quiz_passed_at: string | null
          quiz_score: number | null
          rating: number | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["tutor_status"] | null
          subjects: string[]
          teaching_demo_url: string | null
          total_reviews: number | null
          updated_at: string
          user_id: string
        }
        Insert: {
          admin_notes?: string | null
          agreement_ip_address?: string | null
          agreement_legal_name?: string | null
          agreement_signed?: boolean | null
          agreement_signed_at?: string | null
          agreement_version?: string | null
          buddy_rate?: number | null
          created_at?: string
          current_status: string
          faculty: string
          gpa: number
          grade_transcript_url?: string | null
          hourly_rate?: number | null
          id?: string
          is_certified?: boolean | null
          languages?: string[]
          motivation?: string | null
          quiz_passed_at?: string | null
          quiz_score?: number | null
          rating?: number | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["tutor_status"] | null
          subjects?: string[]
          teaching_demo_url?: string | null
          total_reviews?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          agreement_ip_address?: string | null
          agreement_legal_name?: string | null
          agreement_signed?: boolean | null
          agreement_signed_at?: string | null
          agreement_version?: string | null
          buddy_rate?: number | null
          created_at?: string
          current_status?: string
          faculty?: string
          gpa?: number
          grade_transcript_url?: string | null
          hourly_rate?: number | null
          id?: string
          is_certified?: boolean | null
          languages?: string[]
          motivation?: string | null
          quiz_passed_at?: string | null
          quiz_score?: number | null
          rating?: number | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["tutor_status"] | null
          subjects?: string[]
          teaching_demo_url?: string | null
          total_reviews?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      billable_classes: {
        Row: {
          billing_month: string | null
          charge_waived: boolean | null
          duration_minutes: number | null
          ends_at: string | null
          id: string | null
          kind: string | null
          starts_at: string | null
          student_id: string | null
          topic: string | null
          waive_reason: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      cancel_class: {
        Args: { _accept_charge?: boolean; _class_id: string }
        Returns: undefined
      }
      create_invoice: {
        Args: {
          _billing_month: string
          _class_ids: string[]
          _extra_lines?: Json
          _hourly_rate: number | null
          _invoice_date: string
          _number: string
          _student_id: string
          _student_name: string
        }
        Returns: string
      }
      get_open_times: {
        Args: { _from: string; _to: string }
        Returns: {
          ends_at: string
          starts_at: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_active_admission_student: { Args: never; Returns: boolean }
      list_homework: {
        Args: never
        Returns: {
          class_code: string
          email: string | null
          file_path: string
          first_name: string | null
          handed_in_at: string
          last_name: string | null
        }[]
      }
      next_invoice_number: { Args: { _billing_month: string }; Returns: string }
      request_class: {
        Args: {
          _duration_minutes: number
          _notes?: string
          _starts_at: string
          _topic: string
        }
        Returns: string
      }
      set_material_access: {
        Args: { _codes: string[]; _student_id: string; _unlocked: boolean }
        Returns: string[]
      }
      set_student_status: {
        Args: {
          _active: boolean
          _lock_materials?: boolean
          _programme?: string | null
          _student_id: string
        }
        Returns: undefined
      }
      void_invoice: { Args: { _invoice_id: string }; Returns: undefined }
    }
    Enums: {
      app_role: "admin" | "tutor" | "student"
      booking_status:
        | "pre_booked"
        | "confirmed"
        | "rejected"
        | "completed"
        | "cancelled"
      tutor_status:
        | "pending_agreement"
        | "pending_certification"
        | "pending_review"
        | "certified"
        | "rejected"
        | "suspended"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "tutor", "student"],
      booking_status: [
        "pre_booked",
        "confirmed",
        "rejected",
        "completed",
        "cancelled",
      ],
      tutor_status: [
        "pending_agreement",
        "pending_certification",
        "pending_review",
        "certified",
        "rejected",
        "suspended",
      ],
    },
  },
} as const
