export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type EditorRole = "admin" | "editor";
export type EditionStatus = "draft" | "published"
  | "archived";
export type SourceRegion = "pakistan" | "global";
export type SourceKind = "news" | "official_blog" | "research" | "government";
export type StorySection = "pakistan" | "global" | "research" | "industry";
export type StoryStatus =
  "candidate" | "ready" | "approved" | "rejected" | "published";
export type ImageLicense =
  | "press_kit"
  | "wikimedia_cc"
  | "own"
  | "source_og_needs_review"
  | "source_courtesy";

export interface Database {
  public: {
    Tables: {
      sources: {
        Row: {
          id: string;
          name: string;
          feed_url: string;
          homepage: string;
          region: SourceRegion;
          kind: SourceKind;
          trust_weight: number;
          trusted: boolean;
          fetch_full_text: boolean;
          active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          name: string;
          feed_url: string;
          homepage: string;
          region: SourceRegion;
          kind: SourceKind;
          trust_weight?: number;
          trusted?: boolean;
          fetch_full_text?: boolean;
          active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          name?: string;
          feed_url?: string;
          homepage?: string;
          region?: SourceRegion;
          kind?: SourceKind;
          trust_weight?: number;
          trusted?: boolean;
          fetch_full_text?: boolean;
          active?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      stories: {
        Row: {
          id: string;
          headline: string;
          title_fingerprint: string;
          summary: string | null;
          key_facts: Json;
          section: StorySection | null;
          ai_importance: number | null;
          ai_pakistan_relevance: number | null;
          editorial_reason: string | null;
          deck: string | null;
          is_ai_related: boolean | null;
          final_score: number | null;
          status: StoryStatus;
          reject_reason: string | null;
          archived_reason: string | null;
          is_follow_up: boolean;
          follow_up_reason: string | null;
          follow_up_to: string | null;
          first_seen_at: string;
          last_updated_at: string;
          needs_reprocess: boolean;
          edition_id: string | null;
          verification: Json | null;
          embedding: string | null;
        };
        Insert: {
          id?: string;
          headline: string;
          title_fingerprint: string;
          summary?: string | null;
          key_facts?: Json;
          section?: StorySection | null;
          ai_importance?: number | null;
          ai_pakistan_relevance?: number | null;
          editorial_reason?: string | null;
          deck?: string | null;
          is_ai_related?: boolean | null;
          final_score?: number | null;
          status?: StoryStatus;
          reject_reason?: string | null;
          archived_reason?: string | null;
          is_follow_up?: boolean;
          follow_up_reason?: string | null;
          follow_up_to?: string | null;
          first_seen_at?: string;
          last_updated_at?: string;
          needs_reprocess?: boolean;
          edition_id?: string | null;
          verification?: Json | null;
          embedding?: string | null;
        };
        Update: {
          id?: string;
          headline?: string;
          title_fingerprint?: string;
          summary?: string | null;
          key_facts?: Json;
          section?: StorySection | null;
          ai_importance?: number | null;
          ai_pakistan_relevance?: number | null;
          editorial_reason?: string | null;
          deck?: string | null;
          is_ai_related?: boolean | null;
          final_score?: number | null;
          status?: StoryStatus;
          reject_reason?: string | null;
          archived_reason?: string | null;
          is_follow_up?: boolean;
          follow_up_reason?: string | null;
          follow_up_to?: string | null;
          first_seen_at?: string;
          last_updated_at?: string;
          needs_reprocess?: boolean;
          edition_id?: string | null;
          verification?: Json | null;
          embedding?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "stories_edition_id_fkey";
            columns: ["edition_id"];
            isOneToOne: false;
            referencedRelation: "editions";
            referencedColumns: ["id"];
          },
        ];
      };
      articles: {
        Row: {
          id: string;
          source_id: string;
          url: string;
          url_hash: string;
          title: string;
          published_at: string | null;
          fetched_at: string;
          content_text: string;
          content_origin: "rss" | "article_page" | "rss_fallback";
          og_image_url: string | null;
          story_id: string | null;
        };
        Insert: {
          id?: string;
          source_id: string;
          url: string;
          url_hash: string;
          title: string;
          published_at?: string | null;
          fetched_at?: string;
          content_text?: string;
          content_origin?: "rss" | "article_page" | "rss_fallback";
          og_image_url?: string | null;
          story_id?: string | null;
        };
        Update: {
          id?: string;
          source_id?: string;
          url?: string;
          url_hash?: string;
          title?: string;
          published_at?: string | null;
          fetched_at?: string;
          content_text?: string;
          content_origin?: "rss" | "article_page" | "rss_fallback";
          og_image_url?: string | null;
          story_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "articles_source_id_fkey";
            columns: ["source_id"];
            isOneToOne: false;
            referencedRelation: "sources";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "articles_story_id_fkey";
            columns: ["story_id"];
            isOneToOne: false;
            referencedRelation: "stories";
            referencedColumns: ["id"];
          },
        ];
      };
      images: {
        Row: {
          id: string;
          story_id: string | null;
          storage_path: string;
          credit: string;
          source_url: string | null;
          license: ImageLicense;
          approved: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          story_id?: string | null;
          storage_path: string;
          credit: string;
          source_url?: string | null;
          license: ImageLicense;
          approved?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          story_id?: string | null;
          storage_path?: string;
          credit?: string;
          source_url?: string | null;
          license?: ImageLicense;
          approved?: boolean;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "images_story_id_fkey";
            columns: ["story_id"];
            isOneToOne: false;
            referencedRelation: "stories";
            referencedColumns: ["id"];
          },
        ];
      };
      editors: {
        Row: {
          email: string;
          name: string;
          role: EditorRole;
          created_at: string;
        };
        Insert: {
          email: string;
          name: string;
          role?: EditorRole;
          created_at?: string;
        };
        Update: {
          email?: string;
          name?: string;
          role?: EditorRole;
          created_at?: string;
        };
        Relationships: [];
      };
      publication_email_settings: {
        Row: {
          id: boolean;
          recipients: string[];
          subject: string;
          body: string;
          faculty_approved_hash: string | null;
          consent_confirmed_hash: string | null;
          updated_at: string;
          updated_by: string | null;
        };
        Insert: {
          id?: boolean;
          recipients?: string[];
          subject?: string;
          body?: string;
          faculty_approved_hash?: string | null;
          consent_confirmed_hash?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          id?: boolean;
          recipients?: string[];
          subject?: string;
          body?: string;
          faculty_approved_hash?: string | null;
          consent_confirmed_hash?: string | null;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [];
      };
      publication_email_recipients: {
        Row: {
          email: string;
          unsubscribe_token: string;
          consented_at: string | null;
          unsubscribed_at: string | null;
          updated_at: string;
        };
        Insert: {
          email: string;
          unsubscribe_token: string;
          consented_at?: string | null;
          unsubscribed_at?: string | null;
          updated_at?: string;
        };
        Update: {
          email?: string;
          unsubscribe_token?: string;
          consented_at?: string | null;
          unsubscribed_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      publication_email_deliveries: {
        Row: {
          id: string;
          edition_id: string;
          recipient: string;
          subject: string;
          body: string;
          idempotency_key: string;
          status:
            "pending" | "sending" | "sent" | "failed" | "unknown" | "skipped";
          provider_id: string | null;
          last_error: string | null;
          approved_by: string;
          attempted_at: string | null;
          sent_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          edition_id: string;
          recipient: string;
          subject: string;
          body: string;
          idempotency_key: string;
          status?:
            "pending" | "sending" | "sent" | "failed" | "unknown" | "skipped";
          provider_id?: string | null;
          last_error?: string | null;
          approved_by: string;
          attempted_at?: string | null;
          sent_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          edition_id?: string;
          recipient?: string;
          subject?: string;
          body?: string;
          idempotency_key?: string;
          status?:
            "pending" | "sending" | "sent" | "failed" | "unknown" | "skipped";
          provider_id?: string | null;
          last_error?: string | null;
          approved_by?: string;
          attempted_at?: string | null;
          sent_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "publication_email_deliveries_edition_id_fkey";
            columns: ["edition_id"];
            isOneToOne: false;
            referencedRelation: "editions";
            referencedColumns: ["id"];
          },
        ];
      };
      editions: {
        Row: {
          id: string;
          issue_number: number | null;
          final_pdf_source: "generated" | "uploaded";
          slug: string;
          title: string | null;
          status: EditionStatus;
          window_start: string | null;
          publish_not_before: string | null;
          layout: Json;
          tex_path: string | null;
          tex_hash: string | null;
          pdf_path: string | null;
          pdf_tex_hash: string | null;
          pdf_page_count: number | null;
          cover_path: string | null;
          in_this_issue: string[];
          editor_note: string | null;
          editor_note_approved: boolean;
          draft_revision: number;
          created_at: string;
          published_at: string | null;
        };
        Insert: {
          id?: string;
          issue_number?: number | null;
          final_pdf_source?: "generated" | "uploaded";
          slug: string;
          title: string | null;
          status?: EditionStatus;
          window_start?: string | null;
          publish_not_before?: string | null;
          layout?: Json;
          tex_path?: string | null;
          tex_hash?: string | null;
          pdf_path?: string | null;
          pdf_tex_hash?: string | null;
          pdf_page_count?: number | null;
          cover_path?: string | null;
          in_this_issue?: string[];
          editor_note?: string | null;
          editor_note_approved?: boolean;
          draft_revision?: number;
          created_at?: string;
          published_at?: string | null;
        };
        Update: {
          id?: string;
          issue_number?: number | null;
          final_pdf_source?: "generated" | "uploaded";
          slug?: string;
          title?: string | null;
          status?: EditionStatus;
          window_start?: string | null;
          publish_not_before?: string | null;
          layout?: Json;
          tex_path?: string | null;
          tex_hash?: string | null;
          pdf_path?: string | null;
          pdf_tex_hash?: string | null;
          pdf_page_count?: number | null;
          cover_path?: string | null;
          in_this_issue?: string[];
          editor_note?: string | null;
          editor_note_approved?: boolean;
          draft_revision?: number;
          created_at?: string;
          published_at?: string | null;
        };
        Relationships: [];
      };
      runs: {
        Row: {
          id: string;
          kind: string;
          started_at: string;
          finished_at: string | null;
          ok: boolean | null;
          details: Json;
          new_articles: number;
          new_stories: number;
          errors: Json;
        };
        Insert: {
          id?: string;
          kind: string;
          started_at?: string;
          finished_at?: string | null;
          ok?: boolean | null;
          details?: Json;
          new_articles?: number;
          new_stories?: number;
          errors?: Json;
        };
        Update: {
          id?: string;
          kind?: string;
          started_at?: string;
          finished_at?: string | null;
          ok?: boolean | null;
          details?: Json;
          new_articles?: number;
          new_stories?: number;
          errors?: Json;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      is_editor: { Args: Record<PropertyKey, never>; Returns: boolean };
      publish_draft_edition: {
        Args: { p_edition_id: string };
        Returns: string;
      };
      invalidate_draft_edition_artifacts: {
        Args: { p_edition_id: string };
        Returns: number;
      };
      save_draft_edition_template: {
        Args: {
          p_edition_id: string;
          p_title: string;
          p_template: Json;
        };
        Returns: string;
      };
      save_draft_edition_editor_note: {
        Args: {
          p_edition_id: string;
          p_editor_note: string;
          p_approved: boolean;
        };
        Returns: string;
      };
      claim_publication_email_delivery: {
        Args: { p_delivery_id: string };
        Returns: Json;
      };
      finish_publication_email_delivery: {
        Args: {
          p_delivery_id: string;
          p_status: string;
          p_provider_id: string | null;
          p_error: string | null;
        };
        Returns: undefined;
      };
      record_publication_email_consent: {
        Args: { p_emails: string[]; p_tokens: string[] };
        Returns: undefined;
      };
      unsubscribe_publication_email: {
        Args: { p_token: string };
        Returns: boolean;
      };
      store_ingested_article: {
        Args: {
          p_source_id: string;
          p_url: string;
          p_url_hash: string;
          p_title: string;
          p_published_at: string | null;
          p_content_text: string;
          p_content_origin: "rss" | "article_page" | "rss_fallback";
          p_og_image_url: string | null;
          p_matching_story_id: string | null;
          p_title_fingerprint: string;
        };
        Returns: Json;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
