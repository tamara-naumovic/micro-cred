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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      application_comments: {
        Row: {
          application_id: string
          author_id: string | null
          author_name: string
          created_at: string
          id: string
          text: string
        }
        ComputedFields: never
        Insert: {
          application_id: string
          author_id?: string | null
          author_name: string
          created_at?: string
          id?: string
          text: string
        }
        Update: {
          application_id?: string
          author_id?: string | null
          author_name?: string
          created_at?: string
          id?: string
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_comments_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
        ]
      }
      application_timeline: {
        Row: {
          action: string
          actor_name: string
          application_id: string
          created_at: string
          detail: string | null
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_name: string
          application_id: string
          created_at?: string
          detail?: string | null
          id?: string
        }
        Update: {
          action?: string
          actor_name?: string
          application_id?: string
          created_at?: string
          detail?: string | null
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_timeline_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
        ]
      }
      applications: {
        Row: {
          created_at: string
          earner_id: string
          id: string
          issuer_id: string
          resulting_credential_id: string | null
          status: Database["public"]["Enums"]["request_status"]
          template_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          earner_id: string
          id?: string
          issuer_id: string
          resulting_credential_id?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          template_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          earner_id?: string
          id?: string
          issuer_id?: string
          resulting_credential_id?: string | null
          status?: Database["public"]["Enums"]["request_status"]
          template_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "applications_issuer_id_fkey"
            columns: ["issuer_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_resulting_cred_fk"
            columns: ["resulting_credential_id"]
            isOneToOne: false
            referencedRelation: "credentials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "templates"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string
          created_at: string
          id: string
          target: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_name: string
          created_at?: string
          id?: string
          target: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string
          created_at?: string
          id?: string
          target?: string
        }
        Relationships: []
      }
      chain_anchor_jobs: {
        Row: {
          attempts: number
          created_at: string
          credential_id: string | null
          entity_id: string | null
          entity_type: string
          id: string
          last_error: string | null
          next_attempt_at: string | null
          operation: string
          status: string
          transaction_hash: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          credential_id?: string | null
          entity_id?: string | null
          entity_type?: string
          id?: string
          last_error?: string | null
          next_attempt_at?: string | null
          operation?: string
          status?: string
          transaction_hash?: string | null
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          credential_id?: string | null
          entity_id?: string | null
          entity_type?: string
          id?: string
          last_error?: string | null
          next_attempt_at?: string | null
          operation?: string
          status?: string
          transaction_hash?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "chain_anchor_jobs_credential_id_fkey"
            columns: ["credential_id"]
            isOneToOne: false
            referencedRelation: "credentials"
            referencedColumns: ["id"]
          },
        ]
      }
      chain_worker_lock: {
        Row: {
          holder: string | null
          id: number
          locked_until: string | null
        }
        ComputedFields: never
        Insert: {
          holder?: string | null
          id: number
          locked_until?: string | null
        }
        Update: {
          holder?: string | null
          id?: number
          locked_until?: string | null
        }
        Relationships: []
      }
      credential_anchor_jobs: {
        Row: {
          attempts: number
          created_at: string
          credential_id: string
          id: string
          last_attempt_at: string | null
          last_error: string | null
          locked_at: string | null
          next_attempt_at: string | null
          operation: string
          status: string
          submitted_at: string | null
          transaction_hash: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          credential_id: string
          id?: string
          last_attempt_at?: string | null
          last_error?: string | null
          locked_at?: string | null
          next_attempt_at?: string | null
          operation?: string
          status?: string
          submitted_at?: string | null
          transaction_hash?: string | null
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          credential_id?: string
          id?: string
          last_attempt_at?: string | null
          last_error?: string | null
          locked_at?: string | null
          next_attempt_at?: string | null
          operation?: string
          status?: string
          submitted_at?: string | null
          transaction_hash?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "credential_anchor_jobs_credential_id_fkey"
            columns: ["credential_id"]
            isOneToOne: false
            referencedRelation: "credentials"
            referencedColumns: ["id"]
          },
        ]
      }
      credential_blockchain_records: {
        Row: {
          anchored_at: string | null
          attempt_count: number
          block_number: number | null
          blockchain_status: string
          chain_id: number
          contract_address: string
          contract_credential_id: string | null
          created_at: string
          credential_id: string
          document_hash: string
          id: string
          last_attempt_at: string | null
          last_error: string | null
          network: string
          transaction_hash: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          anchored_at?: string | null
          attempt_count?: number
          block_number?: number | null
          blockchain_status?: string
          chain_id?: number
          contract_address?: string
          contract_credential_id?: string | null
          created_at?: string
          credential_id: string
          document_hash: string
          id?: string
          last_attempt_at?: string | null
          last_error?: string | null
          network?: string
          transaction_hash?: string | null
          updated_at?: string
        }
        Update: {
          anchored_at?: string | null
          attempt_count?: number
          block_number?: number | null
          blockchain_status?: string
          chain_id?: number
          contract_address?: string
          contract_credential_id?: string | null
          created_at?: string
          credential_id?: string
          document_hash?: string
          id?: string
          last_attempt_at?: string | null
          last_error?: string | null
          network?: string
          transaction_hash?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "credential_blockchain_records_credential_id_fkey"
            columns: ["credential_id"]
            isOneToOne: false
            referencedRelation: "credentials"
            referencedColumns: ["id"]
          },
        ]
      }
      credential_renewals: {
        Row: {
          attempts: number
          completed_at: string | null
          created_at: string
          id: string
          issuer_id: string
          last_error: string | null
          new_expires_at: string | null
          original_credential_id: string
          replacement_anchored_at: string | null
          replacement_credential_id: string | null
          requested_at: string
          requested_by: string | null
          state: string
          supersede_block_number: number | null
          supersede_chain_status: string
          supersede_confirmed_at: string | null
          supersede_tx_hash: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          id?: string
          issuer_id: string
          last_error?: string | null
          new_expires_at?: string | null
          original_credential_id: string
          replacement_anchored_at?: string | null
          replacement_credential_id?: string | null
          requested_at?: string
          requested_by?: string | null
          state?: string
          supersede_block_number?: number | null
          supersede_chain_status?: string
          supersede_confirmed_at?: string | null
          supersede_tx_hash?: string | null
          updated_at?: string
        }
        Update: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          id?: string
          issuer_id?: string
          last_error?: string | null
          new_expires_at?: string | null
          original_credential_id?: string
          replacement_anchored_at?: string | null
          replacement_credential_id?: string | null
          requested_at?: string
          requested_by?: string | null
          state?: string
          supersede_block_number?: number | null
          supersede_chain_status?: string
          supersede_confirmed_at?: string | null
          supersede_tx_hash?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "credential_renewals_issuer_id_fkey"
            columns: ["issuer_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credential_renewals_original_credential_id_fkey"
            columns: ["original_credential_id"]
            isOneToOne: false
            referencedRelation: "credentials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credential_renewals_replacement_credential_id_fkey"
            columns: ["replacement_credential_id"]
            isOneToOne: false
            referencedRelation: "credentials"
            referencedColumns: ["id"]
          },
        ]
      }
      credential_secrets: {
        Row: {
          created_at: string
          credential_id: string
          secret: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credential_id: string
          secret: string
        }
        Update: {
          created_at?: string
          credential_id?: string
          secret?: string
        }
        Relationships: [
          {
            foreignKeyName: "credential_secrets_credential_id_fkey"
            columns: ["credential_id"]
            isOneToOne: true
            referencedRelation: "credentials"
            referencedColumns: ["id"]
          },
        ]
      }
      credentials: {
        Row: {
          accepted_at: string | null
          canonical_payload: Json | null
          chain_attempts: number
          chain_block_number: number | null
          chain_confirmed_at: string | null
          chain_contract_address: string | null
          chain_error: string | null
          chain_issuer_address: string | null
          chain_last_attempt_at: string | null
          chain_status: string
          chain_submitted_at: string | null
          chain_tx_hash: string | null
          created_at: string
          credential_hash: string | null
          credential_lifecycle: string
          earner_id: string
          earner_name: string
          ebsi_did: string | null
          ebsi_status: string
          ebsi_tx_hash: string | null
          ebsi_vc_id: string | null
          ects: number | null
          expires_at: string | null
          grade: string | null
          id: string
          issued_at: string
          issuer_id: string
          issuer_name: string
          issuer_name_snapshot: string | null
          learner_commitment: string | null
          level: Database["public"]["Enums"]["cred_level"]
          pdf_storage_path: string | null
          rejected_at: string | null
          rejection_reason: string | null
          renewed_from_id: string | null
          revocation_reason: string | null
          share_is_public: boolean
          share_show_expiry: boolean
          share_show_grade: boolean
          share_show_integration: boolean
          share_show_level: boolean
          share_show_prerequisites: boolean
          share_show_skills: boolean
          share_show_source: boolean
          share_show_supervision: boolean
          share_token: string
          skills: string[]
          source: Database["public"]["Enums"]["learning_source"]
          status: Database["public"]["Enums"]["credential_status"]
          subcategory:
            | Database["public"]["Enums"]["non_formal_subcategory"]
            | null
          superseded_by_id: string | null
          template_id: string
          template_ref: string | null
          template_version: string | null
          title: string
          vc_id: string | null
          vc_json: Json | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          canonical_payload?: Json | null
          chain_attempts?: number
          chain_block_number?: number | null
          chain_confirmed_at?: string | null
          chain_contract_address?: string | null
          chain_error?: string | null
          chain_issuer_address?: string | null
          chain_last_attempt_at?: string | null
          chain_status?: string
          chain_submitted_at?: string | null
          chain_tx_hash?: string | null
          created_at?: string
          credential_hash?: string | null
          credential_lifecycle?: string
          earner_id: string
          earner_name: string
          ebsi_did?: string | null
          ebsi_status?: string
          ebsi_tx_hash?: string | null
          ebsi_vc_id?: string | null
          ects?: number | null
          expires_at?: string | null
          grade?: string | null
          id?: string
          issued_at?: string
          issuer_id: string
          issuer_name: string
          issuer_name_snapshot?: string | null
          learner_commitment?: string | null
          level?: Database["public"]["Enums"]["cred_level"]
          pdf_storage_path?: string | null
          rejected_at?: string | null
          rejection_reason?: string | null
          renewed_from_id?: string | null
          revocation_reason?: string | null
          share_is_public?: boolean
          share_show_expiry?: boolean
          share_show_grade?: boolean
          share_show_integration?: boolean
          share_show_level?: boolean
          share_show_prerequisites?: boolean
          share_show_skills?: boolean
          share_show_source?: boolean
          share_show_supervision?: boolean
          share_token?: string
          skills?: string[]
          source: Database["public"]["Enums"]["learning_source"]
          status?: Database["public"]["Enums"]["credential_status"]
          subcategory?:
            | Database["public"]["Enums"]["non_formal_subcategory"]
            | null
          superseded_by_id?: string | null
          template_id: string
          template_ref?: string | null
          template_version?: string | null
          title: string
          vc_id?: string | null
          vc_json?: Json | null
        }
        Update: {
          accepted_at?: string | null
          canonical_payload?: Json | null
          chain_attempts?: number
          chain_block_number?: number | null
          chain_confirmed_at?: string | null
          chain_contract_address?: string | null
          chain_error?: string | null
          chain_issuer_address?: string | null
          chain_last_attempt_at?: string | null
          chain_status?: string
          chain_submitted_at?: string | null
          chain_tx_hash?: string | null
          created_at?: string
          credential_hash?: string | null
          credential_lifecycle?: string
          earner_id?: string
          earner_name?: string
          ebsi_did?: string | null
          ebsi_status?: string
          ebsi_tx_hash?: string | null
          ebsi_vc_id?: string | null
          ects?: number | null
          expires_at?: string | null
          grade?: string | null
          id?: string
          issued_at?: string
          issuer_id?: string
          issuer_name?: string
          issuer_name_snapshot?: string | null
          learner_commitment?: string | null
          level?: Database["public"]["Enums"]["cred_level"]
          pdf_storage_path?: string | null
          rejected_at?: string | null
          rejection_reason?: string | null
          renewed_from_id?: string | null
          revocation_reason?: string | null
          share_is_public?: boolean
          share_show_expiry?: boolean
          share_show_grade?: boolean
          share_show_integration?: boolean
          share_show_level?: boolean
          share_show_prerequisites?: boolean
          share_show_skills?: boolean
          share_show_source?: boolean
          share_show_supervision?: boolean
          share_token?: string
          skills?: string[]
          source?: Database["public"]["Enums"]["learning_source"]
          status?: Database["public"]["Enums"]["credential_status"]
          subcategory?:
            | Database["public"]["Enums"]["non_formal_subcategory"]
            | null
          superseded_by_id?: string | null
          template_id?: string
          template_ref?: string | null
          template_version?: string | null
          title?: string
          vc_id?: string | null
          vc_json?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "credentials_issuer_id_fkey"
            columns: ["issuer_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credentials_renewed_from_id_fkey"
            columns: ["renewed_from_id"]
            isOneToOne: false
            referencedRelation: "credentials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credentials_superseded_by_id_fkey"
            columns: ["superseded_by_id"]
            isOneToOne: false
            referencedRelation: "credentials"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credentials_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "templates"
            referencedColumns: ["id"]
          },
        ]
      }
      earner_institutions: {
        Row: {
          assigned_by: string | null
          created_at: string
          earner_id: string
          id: string
          organization_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          created_at?: string
          earner_id: string
          id?: string
          organization_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          earner_id?: string
          id?: string
          organization_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "earner_institutions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      evaluation_assignments: {
        Row: {
          anonymous_export_id: string
          campaign_id: string
          consent_status: string
          consented_at: string | null
          declined_at: string | null
          disabled_at: string | null
          enabled: boolean
          finished_at: string | null
          id: string
          invited_at: string
          last_activity_at: string | null
          postponed_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          anonymous_export_id?: string
          campaign_id: string
          consent_status?: string
          consented_at?: string | null
          declined_at?: string | null
          disabled_at?: string | null
          enabled?: boolean
          finished_at?: string | null
          id?: string
          invited_at?: string
          last_activity_at?: string | null
          postponed_at?: string | null
          user_id: string
        }
        Update: {
          anonymous_export_id?: string
          campaign_id?: string
          consent_status?: string
          consented_at?: string | null
          declined_at?: string | null
          disabled_at?: string | null
          enabled?: boolean
          finished_at?: string | null
          id?: string
          invited_at?: string
          last_activity_at?: string | null
          postponed_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "evaluation_assignments_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "evaluation_campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      evaluation_attempts: {
        Row: {
          active_duration_ms: number
          assignment_id: string
          attempt_number: number
          auto_score_details: Json | null
          ended_at: string | null
          error_count: number
          feedback_text: string | null
          help_count: number
          help_duration_ms: number
          help_started_at: string | null
          id: string
          instructor_help_count: number
          last_heartbeat_at: string | null
          last_resumed_at: string | null
          not_assessed_reason: string | null
          outcome: string
          outcome_source: string | null
          scenario_id: string
          session_id: string
          started_at: string
          status: string
          timer_definition_version: string
          timer_quality: string
          updated_at: string
          verification_rule: string | null
        }
        ComputedFields: never
        Insert: {
          active_duration_ms?: number
          assignment_id: string
          attempt_number?: number
          auto_score_details?: Json | null
          ended_at?: string | null
          error_count?: number
          feedback_text?: string | null
          help_count?: number
          help_duration_ms?: number
          help_started_at?: string | null
          id?: string
          instructor_help_count?: number
          last_heartbeat_at?: string | null
          last_resumed_at?: string | null
          not_assessed_reason?: string | null
          outcome?: string
          outcome_source?: string | null
          scenario_id: string
          session_id: string
          started_at?: string
          status?: string
          timer_definition_version?: string
          timer_quality?: string
          updated_at?: string
          verification_rule?: string | null
        }
        Update: {
          active_duration_ms?: number
          assignment_id?: string
          attempt_number?: number
          auto_score_details?: Json | null
          ended_at?: string | null
          error_count?: number
          feedback_text?: string | null
          help_count?: number
          help_duration_ms?: number
          help_started_at?: string | null
          id?: string
          instructor_help_count?: number
          last_heartbeat_at?: string | null
          last_resumed_at?: string | null
          not_assessed_reason?: string | null
          outcome?: string
          outcome_source?: string | null
          scenario_id?: string
          session_id?: string
          started_at?: string
          status?: string
          timer_definition_version?: string
          timer_quality?: string
          updated_at?: string
          verification_rule?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "evaluation_attempts_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "evaluation_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evaluation_attempts_scenario_id_fkey"
            columns: ["scenario_id"]
            isOneToOne: false
            referencedRelation: "evaluation_scenarios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evaluation_attempts_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "evaluation_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      evaluation_campaigns: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          ends_at: string | null
          evaluation_mode: string
          id: string
          name: string
          role_scope: string
          starts_at: string
          status: string
          use_questionnaire_url: string | null
          version: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          evaluation_mode?: string
          id?: string
          name: string
          role_scope?: string
          starts_at?: string
          status?: string
          use_questionnaire_url?: string | null
          version?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string | null
          evaluation_mode?: string
          id?: string
          name?: string
          role_scope?: string
          starts_at?: string
          status?: string
          use_questionnaire_url?: string | null
          version?: string
        }
        Relationships: []
      }
      evaluation_consent_audit: {
        Row: {
          action: string
          assignment_id: string
          id: string
          occurred_at: string
          policy_version: string
        }
        ComputedFields: never
        Insert: {
          action: string
          assignment_id: string
          id?: string
          occurred_at?: string
          policy_version?: string
        }
        Update: {
          action?: string
          assignment_id?: string
          id?: string
          occurred_at?: string
          policy_version?: string
        }
        Relationships: [
          {
            foreignKeyName: "evaluation_consent_audit_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "evaluation_assignments"
            referencedColumns: ["id"]
          },
        ]
      }
      evaluation_events: {
        Row: {
          assignment_id: string
          attempt_id: string | null
          client_event_id: string | null
          event_type: string
          id: string
          metadata: NonNullable<Json>
          occurred_at: string
          session_id: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          assignment_id: string
          attempt_id?: string | null
          client_event_id?: string | null
          event_type: string
          id?: string
          metadata?: NonNullable<Json>
          occurred_at?: string
          session_id?: string | null
          source?: string
        }
        Update: {
          assignment_id?: string
          attempt_id?: string | null
          client_event_id?: string | null
          event_type?: string
          id?: string
          metadata?: NonNullable<Json>
          occurred_at?: string
          session_id?: string | null
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "evaluation_events_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "evaluation_assignments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evaluation_events_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "evaluation_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "evaluation_events_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "evaluation_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      evaluation_scenarios: {
        Row: {
          branch_group: string | null
          code: string
          id: string
          role: string
          situation_en: string
          situation_sr: string
          sort_order: number
          start_path: string | null
          steps_en: string[]
          steps_sr: string[]
          success_en: string
          success_rule_key: string
          success_sr: string
          title_en: string
          title_sr: string
          version: string
        }
        ComputedFields: never
        Insert: {
          branch_group?: string | null
          code: string
          id?: string
          role?: string
          situation_en: string
          situation_sr: string
          sort_order?: number
          start_path?: string | null
          steps_en?: string[]
          steps_sr?: string[]
          success_en: string
          success_rule_key?: string
          success_sr: string
          title_en: string
          title_sr: string
          version?: string
        }
        Update: {
          branch_group?: string | null
          code?: string
          id?: string
          role?: string
          situation_en?: string
          situation_sr?: string
          sort_order?: number
          start_path?: string | null
          steps_en?: string[]
          steps_sr?: string[]
          success_en?: string
          success_rule_key?: string
          success_sr?: string
          title_en?: string
          title_sr?: string
          version?: string
        }
        Relationships: []
      }
      evaluation_sessions: {
        Row: {
          assignment_id: string
          device_category: string | null
          finished_at: string | null
          id: string
          platform_version: string | null
          started_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          assignment_id: string
          device_category?: string | null
          finished_at?: string | null
          id?: string
          platform_version?: string | null
          started_at?: string
          status?: string
        }
        Update: {
          assignment_id?: string
          device_category?: string | null
          finished_at?: string | null
          id?: string
          platform_version?: string | null
          started_at?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "evaluation_sessions_assignment_id_fkey"
            columns: ["assignment_id"]
            isOneToOne: false
            referencedRelation: "evaluation_assignments"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string
          body_key: string | null
          created_at: string
          for_org_id: string | null
          for_role: Database["public"]["Enums"]["app_role"] | null
          for_user_id: string | null
          id: string
          link: string | null
          params: Json | null
          read: boolean
          title: string
          title_key: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          body_key?: string | null
          created_at?: string
          for_org_id?: string | null
          for_role?: Database["public"]["Enums"]["app_role"] | null
          for_user_id?: string | null
          id?: string
          link?: string | null
          params?: Json | null
          read?: boolean
          title: string
          title_key?: string | null
        }
        Update: {
          body?: string
          body_key?: string | null
          created_at?: string
          for_org_id?: string | null
          for_role?: Database["public"]["Enums"]["app_role"] | null
          for_user_id?: string | null
          id?: string
          link?: string | null
          params?: Json | null
          read?: boolean
          title?: string
          title_key?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "notifications_for_org_id_fkey"
            columns: ["for_org_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      organizations: {
        Row: {
          about: string | null
          accreditation_document_url: string | null
          accreditations: string[]
          country: string
          created_at: string
          id: string
          name: string
          registered_at: string
          type: Database["public"]["Enums"]["organization_type"]
          website: string | null
        }
        ComputedFields: never
        Insert: {
          about?: string | null
          accreditation_document_url?: string | null
          accreditations?: string[]
          country: string
          created_at?: string
          id?: string
          name: string
          registered_at?: string
          type: Database["public"]["Enums"]["organization_type"]
          website?: string | null
        }
        Update: {
          about?: string | null
          accreditation_document_url?: string | null
          accreditations?: string[]
          country?: string
          created_at?: string
          id?: string
          name?: string
          registered_at?: string
          type?: Database["public"]["Enums"]["organization_type"]
          website?: string | null
        }
        Relationships: []
      }
      platform_events: {
        Row: {
          created_at: string
          description: string
          id: string
          type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description: string
          id?: string
          type: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          type?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          about: string | null
          avatar_url: string | null
          country: string | null
          created_at: string
          display_name: string
          email: string
          id: string
          language: string
          share_token: string | null
          student_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          about?: string | null
          avatar_url?: string | null
          country?: string | null
          created_at?: string
          display_name?: string
          email: string
          id: string
          language?: string
          share_token?: string | null
          student_id?: string | null
          updated_at?: string
        }
        Update: {
          about?: string | null
          avatar_url?: string | null
          country?: string | null
          created_at?: string
          display_name?: string
          email?: string
          id?: string
          language?: string
          share_token?: string | null
          student_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      registration_requests: {
        Row: {
          applicant_user_id: string | null
          contact_email: string
          contact_name: string
          country: string
          id: string
          message: string | null
          organization_name: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["registration_status"]
          submitted_at: string
          type: Database["public"]["Enums"]["organization_type"]
        }
        ComputedFields: never
        Insert: {
          applicant_user_id?: string | null
          contact_email: string
          contact_name: string
          country: string
          id?: string
          message?: string | null
          organization_name: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["registration_status"]
          submitted_at?: string
          type: Database["public"]["Enums"]["organization_type"]
        }
        Update: {
          applicant_user_id?: string | null
          contact_email?: string
          contact_name?: string
          country?: string
          id?: string
          message?: string | null
          organization_name?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["registration_status"]
          submitted_at?: string
          type?: Database["public"]["Enums"]["organization_type"]
        }
        Relationships: []
      }
      template_anchor_jobs: {
        Row: {
          attempts: number
          created_at: string
          id: string
          last_attempt_at: string | null
          last_error: string | null
          locked_at: string | null
          next_attempt_at: string | null
          operation: string
          status: string
          submitted_at: string | null
          template_id: string
          template_version: string
          transaction_hash: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          id?: string
          last_attempt_at?: string | null
          last_error?: string | null
          locked_at?: string | null
          next_attempt_at?: string | null
          operation?: string
          status?: string
          submitted_at?: string | null
          template_id: string
          template_version: string
          transaction_hash?: string | null
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          id?: string
          last_attempt_at?: string | null
          last_error?: string | null
          locked_at?: string | null
          next_attempt_at?: string | null
          operation?: string
          status?: string
          submitted_at?: string | null
          template_id?: string
          template_version?: string
          transaction_hash?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "template_anchor_jobs_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "templates"
            referencedColumns: ["id"]
          },
        ]
      }
      template_assignees: {
        Row: {
          assigned_by: string | null
          created_at: string
          id: string
          template_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          template_id: string
          user_id: string
        }
        Update: {
          assigned_by?: string | null
          created_at?: string
          id?: string
          template_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "template_assignees_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "templates"
            referencedColumns: ["id"]
          },
        ]
      }
      template_blockchain_records: {
        Row: {
          anchored_at: string | null
          attempt_count: number
          block_number: number | null
          blockchain_status: string
          chain_id: number
          contract_address: string
          created_at: string
          document_hash: string
          id: string
          last_attempt_at: string | null
          last_error: string | null
          network: string
          template_id: string
          template_ref: string
          template_version: string
          transaction_hash: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          anchored_at?: string | null
          attempt_count?: number
          block_number?: number | null
          blockchain_status?: string
          chain_id?: number
          contract_address?: string
          created_at?: string
          document_hash: string
          id?: string
          last_attempt_at?: string | null
          last_error?: string | null
          network?: string
          template_id: string
          template_ref: string
          template_version: string
          transaction_hash?: string | null
          updated_at?: string
        }
        Update: {
          anchored_at?: string | null
          attempt_count?: number
          block_number?: number | null
          blockchain_status?: string
          chain_id?: number
          contract_address?: string
          created_at?: string
          document_hash?: string
          id?: string
          last_attempt_at?: string | null
          last_error?: string | null
          network?: string
          template_id?: string
          template_ref?: string
          template_version?: string
          transaction_hash?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "template_blockchain_records_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "templates"
            referencedColumns: ["id"]
          },
        ]
      }
      template_versions: {
        Row: {
          canonical_payload: NonNullable<Json>
          created_at: string
          document_hash: string
          id: string
          issuer_name_snapshot: string
          published_at: string
          published_by: string | null
          template_id: string
          template_ref: string
          version: string
        }
        ComputedFields: never
        Insert: {
          canonical_payload: NonNullable<Json>
          created_at?: string
          document_hash: string
          id?: string
          issuer_name_snapshot: string
          published_at?: string
          published_by?: string | null
          template_id: string
          template_ref: string
          version: string
        }
        Update: {
          canonical_payload?: NonNullable<Json>
          created_at?: string
          document_hash?: string
          id?: string
          issuer_name_snapshot?: string
          published_at?: string
          published_by?: string | null
          template_id?: string
          template_ref?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "template_versions_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "templates"
            referencedColumns: ["id"]
          },
        ]
      }
      templates: {
        Row: {
          assessment: string
          blockchain_status: string
          canonical_payload: Json | null
          country: string
          created_at: string
          created_by: string | null
          description: string
          document_hash: string | null
          ects: number | null
          expiry_date: string | null
          expiry_mode: string
          expiry_rule: string | null
          further_info: string | null
          id: string
          issuer_id: string
          issuer_name_snapshot: string | null
          level: Database["public"]["Enums"]["cred_level"]
          outcomes: string[]
          participation: Database["public"]["Enums"]["participation"]
          prerequisites: string
          prerequisites_none: boolean
          published_at: string | null
          published_by: string | null
          qa_document_path: string | null
          qa_document_paths: string[]
          qa_type: string
          quality_assurance: string
          required_evidence: Database["public"]["Enums"]["evidence_type"][]
          skills: string[]
          source: Database["public"]["Enums"]["learning_source"]
          stackability: string
          stackability_type: string | null
          status: Database["public"]["Enums"]["template_status"]
          subcategory:
            | Database["public"]["Enums"]["non_formal_subcategory"]
            | null
          supervision: string
          supervision_type: string | null
          template_ref: string | null
          title: string
          updated_at: string
          version: string
        }
        ComputedFields: never
        Insert: {
          assessment?: string
          blockchain_status?: string
          canonical_payload?: Json | null
          country: string
          created_at?: string
          created_by?: string | null
          description?: string
          document_hash?: string | null
          ects?: number | null
          expiry_date?: string | null
          expiry_mode?: string
          expiry_rule?: string | null
          further_info?: string | null
          id?: string
          issuer_id: string
          issuer_name_snapshot?: string | null
          level?: Database["public"]["Enums"]["cred_level"]
          outcomes?: string[]
          participation?: Database["public"]["Enums"]["participation"]
          prerequisites?: string
          prerequisites_none?: boolean
          published_at?: string | null
          published_by?: string | null
          qa_document_path?: string | null
          qa_document_paths?: string[]
          qa_type?: string
          quality_assurance?: string
          required_evidence?: Database["public"]["Enums"]["evidence_type"][]
          skills?: string[]
          source: Database["public"]["Enums"]["learning_source"]
          stackability?: string
          stackability_type?: string | null
          status?: Database["public"]["Enums"]["template_status"]
          subcategory?:
            | Database["public"]["Enums"]["non_formal_subcategory"]
            | null
          supervision?: string
          supervision_type?: string | null
          template_ref?: string | null
          title: string
          updated_at?: string
          version?: string
        }
        Update: {
          assessment?: string
          blockchain_status?: string
          canonical_payload?: Json | null
          country?: string
          created_at?: string
          created_by?: string | null
          description?: string
          document_hash?: string | null
          ects?: number | null
          expiry_date?: string | null
          expiry_mode?: string
          expiry_rule?: string | null
          further_info?: string | null
          id?: string
          issuer_id?: string
          issuer_name_snapshot?: string | null
          level?: Database["public"]["Enums"]["cred_level"]
          outcomes?: string[]
          participation?: Database["public"]["Enums"]["participation"]
          prerequisites?: string
          prerequisites_none?: boolean
          published_at?: string | null
          published_by?: string | null
          qa_document_path?: string | null
          qa_document_paths?: string[]
          qa_type?: string
          quality_assurance?: string
          required_evidence?: Database["public"]["Enums"]["evidence_type"][]
          skills?: string[]
          source?: Database["public"]["Enums"]["learning_source"]
          stackability?: string
          stackability_type?: string | null
          status?: Database["public"]["Enums"]["template_status"]
          subcategory?:
            | Database["public"]["Enums"]["non_formal_subcategory"]
            | null
          supervision?: string
          supervision_type?: string | null
          template_ref?: string | null
          title?: string
          updated_at?: string
          version?: string
        }
        Relationships: [
          {
            foreignKeyName: "templates_issuer_id_fkey"
            columns: ["issuer_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          organization_id: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          organization_id?: string | null
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          organization_id?: string | null
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_roles_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_access_application: { Args: { _app_id: string }; Returns: boolean }
      can_read_accreditation_document: {
        Args: { _path: string }
        Returns: boolean
      }
      can_read_qa_document: { Args: { _path: string }; Returns: boolean }
      can_view_profile: { Args: { _profile_id: string }; Returns: boolean }
      chain_worker_try_lock: {
        Args: { _holder: string; _ttl_seconds: number }
        Returns: boolean
      }
      chain_worker_unlock: { Args: { _holder: string }; Returns: undefined }
      eval_finalize_attempt: { Args: { _attempt_id: string }; Returns: string }
      eval_finalize_attempt_v2: {
        Args: { _attempt_id: string }
        Returns: string
      }
      eval_owns_active_assignment: {
        Args: { _assignment_id: string }
        Returns: boolean
      }
      eval_owns_assignment: {
        Args: { _assignment_id: string }
        Returns: boolean
      }
      eval_record_logout: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      eval_record_share_visit: {
        Args: { _kind: string; _token: string }
        Returns: undefined
      }
      eval_record_verified: {
        Args: {
          _code: string
          _event: string
          _success: boolean
          _user_id: string
        }
        Returns: undefined
      }
      eval_set_consent: {
        Args: { _action: string; _assignment_id: string }
        Returns: undefined
      }
      eval_v2_record_business: {
        Args: {
          _code: string
          _details?: Json
          _entity_id?: string
          _event: string
          _user_id: string
        }
        Returns: undefined
      }
      eval_v2_record_interaction: {
        Args: {
          _attempt_id: string
          _duration_ms: number
          _entity_id?: string
          _input_modality: string
          _interaction: string
          _route_key: string
          _target_key: string
        }
        Returns: undefined
      }
      eval_v2_record_public_interaction: {
        Args: {
          _duration_ms: number
          _input_modality: string
          _interaction: string
          _target_key: string
          _token: string
        }
        Returns: undefined
      }
      eval_v2_record_public_verification: {
        Args: { _token: string }
        Returns: undefined
      }
      eval_v2_sync_progress: { Args: { _attempt_id: string }; Returns: Json }
      get_credential_visibility: {
        Args: { _share_token: string }
        Returns: {
          exists_flag: boolean
          is_public: boolean
        }[]
      }
      get_public_credential: {
        Args: { _share_token: string }
        Returns: {
          chain_block_number: number
          chain_contract_address: string
          chain_issuer_address: string
          chain_status: string
          chain_tx_hash: string
          credential_hash: string
          credential_lifecycle: string
          earner_name: string
          ebsi_status: string
          ects: number
          expires_at: string
          grade: string
          id: string
          issued_at: string
          issuer_name: string
          learner_commitment: string
          level: Database["public"]["Enums"]["cred_level"]
          outcomes: string[]
          prerequisites: string
          prerequisites_none: boolean
          qa_document_path: string
          qa_document_paths: string[]
          qa_type: string
          skills: string[]
          source: Database["public"]["Enums"]["learning_source"]
          stackability_type: string
          status: Database["public"]["Enums"]["credential_status"]
          supervision_type: string
          template_ref: string
          template_version: string
          title: string
          vc_id: string
        }[]
      }
      get_public_profile: {
        Args: { _share_token: string }
        Returns: {
          about: string
          avatar_url: string
          country: string
          credentials: Json
          display_name: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_role_in_org: {
        Args: {
          _org_id: string
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_org_member: {
        Args: { _org_id: string; _user_id: string }
        Returns: boolean
      }
      is_platform_admin: { Args: { _user_id: string }; Returns: boolean }
      is_template_assignee: {
        Args: { _template_id: string; _user_id: string }
        Returns: boolean
      }
      template_issuer_org: { Args: { _template_id: string }; Returns: string }
    }
    Enums: {
      app_role:
        | "platform_admin"
        | "issuer_admin"
        | "earner"
        | "verifier"
        | "issuer_staff"
      cred_level: "Foundation" | "Intermediate" | "Advanced" | "Expert" | "N/A"
      credential_status:
        | "active"
        | "pending"
        | "processing"
        | "expired"
        | "revoked"
        | "renewed"
      evidence_status: "pending" | "approved" | "rejected" | "changes_requested"
      evidence_type:
        | "file"
        | "url"
        | "text"
        | "lms_record"
        | "grade_record"
        | "repo"
        | "external_certificate"
        | "attendance"
        | "competition_result"
        | "supervisor_confirmation"
        | "portfolio"
      learning_source: "formal" | "non_formal"
      non_formal_subcategory:
        | "extracurricular"
        | "volunteering"
        | "workshop_bootcamp"
        | "competition_hackathon"
        | "project_based"
        | "professional_training"
        | "student_org"
        | "research_innovation"
        | "other"
      organization_type: "issuer" | "provider"
      participation: "online" | "onsite" | "hybrid" | "blended" | "self_paced"
      registration_status: "pending" | "approved" | "rejected"
      request_status:
        | "submitted"
        | "in_review"
        | "evidence_collected"
        | "verified_by_provider"
        | "issued"
        | "rejected"
      template_status: "draft" | "active" | "archived"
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
    Enums: {
      app_role: [
        "platform_admin",
        "issuer_admin",
        "earner",
        "verifier",
        "issuer_staff",
      ],
      cred_level: ["Foundation", "Intermediate", "Advanced", "Expert", "N/A"],
      credential_status: [
        "active",
        "pending",
        "processing",
        "expired",
        "revoked",
        "renewed",
      ],
      evidence_status: ["pending", "approved", "rejected", "changes_requested"],
      evidence_type: [
        "file",
        "url",
        "text",
        "lms_record",
        "grade_record",
        "repo",
        "external_certificate",
        "attendance",
        "competition_result",
        "supervisor_confirmation",
        "portfolio",
      ],
      learning_source: ["formal", "non_formal"],
      non_formal_subcategory: [
        "extracurricular",
        "volunteering",
        "workshop_bootcamp",
        "competition_hackathon",
        "project_based",
        "professional_training",
        "student_org",
        "research_innovation",
        "other",
      ],
      organization_type: ["issuer", "provider"],
      participation: ["online", "onsite", "hybrid", "blended", "self_paced"],
      registration_status: ["pending", "approved", "rejected"],
      request_status: [
        "submitted",
        "in_review",
        "evidence_collected",
        "verified_by_provider",
        "issued",
        "rejected",
      ],
      template_status: ["draft", "active", "archived"],
    },
  },
} as const
