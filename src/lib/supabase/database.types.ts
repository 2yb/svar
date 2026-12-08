type Table<Row, Insert, Update> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type ProjectRow = {
  id: string;
  name: string;
  location: string;
  construction_type: string;
  created_by: string;
  created_at: string;
  updated_at: string;
};

type ContactRow = {
  id: string;
  project_id: string;
  name: string;
  kind: string;
  phone: string;
  whatsapp: string;
  notes: string;
  created_at: string;
  updated_at: string;
};

type PlaceRow = {
  id: string;
  project_id: string;
  name: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  category: string;
  created_at: string;
  updated_at: string;
};

type DocumentRow = {
  id: string;
  project_id: string;
  title: string;
  category: string;
  file_path: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  document_date: string;
  created_by: string;
  created_at: string;
};

type ExpenseRow = {
  id: string;
  project_id: string;
  title: string;
  amount: number;
  category: string;
  person: string;
  expense_date: string;
  description: string;
  document_id: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

type PaymentRow = {
  id: string;
  project_id: string;
  recipient: string;
  amount: number;
  payment_method: string;
  payment_date: string;
  transaction_reference: string;
  document_id: string | null;
  notes: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

type ProjectStateBackupRow = {
  project_id: string;
  payload: Json;
  revision: number;
  updated_by: string;
  updated_at: string;
};

type SharedProjectStateRow = {
  id: string;
  payload: Json;
  revision: number;
  updated_at: string;
};

type StageRow = {
  id: string;
  project_id: string;
  template_id: string | null;
  name: string;
  name_hi: string;
  description: string;
  description_hi: string;
  sequence: number;
  status: string;
  not_applicable_reason: string | null;
  weight: number | null;
  is_applicable: boolean;
  planned_start_date: string | null;
  actual_start_date: string | null;
  planned_end_date: string | null;
  actual_end_date: string | null;
  created_at: string;
  updated_at: string;
};

type ActivityRow = {
  id: string;
  project_id: string;
  stage_id: string;
  name: string;
  name_hi: string;
  description: string;
  description_hi: string;
  importance: string;
  status: string;
  not_applicable_reason: string | null;
  unit: string | null;
  planned_quantity: number | null;
  completed_quantity: number | null;
  weight: number | null;
  planned_start_date: string | null;
  actual_start_date: string | null;
  planned_end_date: string | null;
  actual_end_date: string | null;
  responsible_person: string | null;
  verified_by: string | null;
  verified_at: string | null;
  verification_status: string;
  quantity_revision_reason: string | null;
  notes: string;
  created_at: string;
  updated_at: string;
};

type ProgressUpdateRow = {
  id: string;
  project_id: string;
  activity_id: string;
  update_date: string;
  quantity_completed: number | null;
  status: string;
  description: string;
  reported_by: string;
  verification_status: string;
  verified_by: string | null;
  verified_at: string | null;
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      construction_projects: Table<
        ProjectRow,
        Omit<ProjectRow, "id" | "created_at" | "updated_at"> &
          Partial<Pick<ProjectRow, "id" | "created_at" | "updated_at">>,
        Partial<ProjectRow>
      >;
      project_contacts: Table<
        ContactRow,
        Omit<ContactRow, "id" | "created_at" | "updated_at" | "whatsapp" | "notes"> &
          Partial<Pick<ContactRow, "id" | "created_at" | "updated_at" | "whatsapp" | "notes">>,
        Partial<ContactRow>
      >;
      project_places: Table<
        PlaceRow,
        Omit<PlaceRow, "id" | "created_at" | "updated_at" | "address" | "category" | "latitude" | "longitude"> &
          Partial<Pick<PlaceRow, "id" | "created_at" | "updated_at" | "address" | "category" | "latitude" | "longitude">>,
        Partial<PlaceRow>
      >;
      project_documents: Table<
        DocumentRow,
        Omit<DocumentRow, "id" | "created_at"> &
          Partial<Pick<DocumentRow, "id" | "created_at">>,
        Partial<DocumentRow>
      >;
      project_expenses: Table<
        ExpenseRow,
        Omit<ExpenseRow, "id" | "created_at" | "updated_at" | "person" | "expense_date" | "description" | "document_id" | "created_by"> &
          Partial<Pick<ExpenseRow, "id" | "created_at" | "updated_at" | "person" | "expense_date" | "description" | "document_id" | "created_by">>,
        Partial<ExpenseRow>
      >;
      project_payments: Table<
        PaymentRow,
        Omit<PaymentRow, "id" | "created_at" | "updated_at" | "payment_date" | "transaction_reference" | "document_id" | "notes" | "created_by"> &
          Partial<Pick<PaymentRow, "id" | "created_at" | "updated_at" | "payment_date" | "transaction_reference" | "document_id" | "notes" | "created_by">>,
        Partial<PaymentRow>
      >;
      project_state_backups: Table<
        ProjectStateBackupRow,
        Omit<ProjectStateBackupRow, "updated_at"> &
          Partial<Pick<ProjectStateBackupRow, "updated_at">>,
        Partial<ProjectStateBackupRow>
      >;
      shared_project_state: Table<
        SharedProjectStateRow,
        Omit<SharedProjectStateRow, "updated_at"> &
          Partial<Pick<SharedProjectStateRow, "updated_at">>,
        Partial<SharedProjectStateRow>
      >;
      construction_stages: Table<
        StageRow,
        Omit<StageRow, "id" | "created_at" | "updated_at"> &
          Partial<Pick<StageRow, "id" | "created_at" | "updated_at">>,
        Partial<StageRow>
      >;
      construction_activities: Table<
        ActivityRow,
        Omit<ActivityRow, "id" | "created_at" | "updated_at"> &
          Partial<Pick<ActivityRow, "id" | "created_at" | "updated_at">>,
        Partial<ActivityRow>
      >;
      construction_progress_updates: Table<
        ProgressUpdateRow,
        Omit<ProgressUpdateRow, "id" | "created_at"> &
          Partial<Pick<ProgressUpdateRow, "id" | "created_at">>,
        Partial<ProgressUpdateRow>
      >;
    };
    Views: Record<string, never>;
    Functions: {
      has_project_role: {
        Args: { target_project_id: string; allowed_roles: string[] };
        Returns: boolean;
      };
      can_access_project_storage_object: {
        Args: { object_name: string; allowed_roles: string[] };
        Returns: boolean;
      };
      save_project_state_backup: {
        Args: {
          target_project_id: string;
          expected_revision: number;
          backup_payload: Json;
        };
        Returns: number;
      };
      save_shared_project_state: {
        Args: { expected_revision: number; new_payload: Json };
        Returns: number;
      };
      consume_shared_password_login_attempt: {
        Args: { p_attempt_key: string; p_password_matches: boolean };
        Returns: { allowed: boolean; retry_after_seconds: number }[];
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
