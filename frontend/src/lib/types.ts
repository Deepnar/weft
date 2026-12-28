/** Response shapes mirroring the backend Pydantic schemas. */

export interface Room {
  id: number;
  name: string;
  room_code: string;
  room_type: string;
  capacity: number;
  building: string | null;
  floor: number | null;
  has_projector: boolean;
  has_ac: boolean;
  equipment_json: string[] | null;
  is_active: boolean;
}

export interface Faculty {
  id: number;
  name: string;
  email: string;
  department: string;
  max_hours_per_week: number;
  max_hours_per_day: number;
  is_active: boolean;
}

export interface StudentGroup {
  id: number;
  name: string;
  group_type: string;
  department: string;
  year: number | null;
  semester: number | null;
  strength: number;
  is_active: boolean;
  incharge_email: string | null;
}

export interface Subject {
  id: number;
  name: string;
  subject_code: string;
  department: string;
  semester: number;
  hours_per_week: number;
  requires_lab: boolean;
  requirements_json: Record<string, unknown> | null;
  is_active: boolean;
}

export interface Generation {
  id: number;
  profile_id: number | null;
  combination_id: number | null;
  academic_year: string;
  semester: number | null;
  timetable_type: string;
  generation_status: string;
  algorithm_used: string;
  variation: string;
  instances_requested: number;
  instances_produced: number;
  score_best_instance: number | null;
  run_duration_ms: number | null;
  triggered_at: string;
  completed_at: string | null;
  error_log: string | null;
  placement_warning: string | null;
  feasibility_report: {
    feasible: boolean;
    summary: string;
    weekly_slots: number;
    per_group: { group_id: number; name: string; demand_sessions: number; capacity_sessions: number; ok: boolean }[];
    per_room_type: { room_type: string; demand_sessions: number; capacity_sessions: number; ok: boolean }[];
    per_faculty: { faculty_id: number; name: string; demand_hours: number; max_hours_per_week: number | null; ok: boolean }[];
  } | null;
}

export interface Instance {
  id: number;
  generation_id: number;
  instance_number: number;
  label: string | null;
  class_label: string | null;
  soft_score: number | null;
  /** Null on instances generated before review data was stored. */
  score_breakdown: ScoreItem[] | null;
  unplaced_sessions: UnplacedSession[] | null;
  quality: Quality | null;
  hard_violations: number;
  status: string;
  selected_at: string | null;
  published_at: string | null;
  notes: string | null;
}

export interface ScoreItem {
  rule: string;
  weight: number;
  satisfaction: number;
}

export interface UnplacedSession {
  subject_code: string | null;
  subject_name: string | null;
  group_name: string | null;
  faculty_name: string | null;
  session_type: string;
  batches: number[];
  hours: number;
  reasons: { rule: string; message: string; blocked: number; total: number }[];
}

export interface GridRow {
  kind: "slot" | "break";
  /** Null for a break that is a gap between two numbered slots. */
  slot: number | null;
  start: string;
  end: string;
}

/** The days and rows to draw a timetable on, from its profile's real grid. */
export interface GridLayout {
  days: number[];
  rows: GridRow[];
}

export interface Slot {
  id: number;
  instance_id: number;
  slot_date: string | null;
  day_of_week: number | null;
  slot_number: number;
  start_time: string;
  end_time: string;
  subject_id: number | null;
  faculty_id: number | null;
  room_id: number | null;
  student_group_id: number | null;
  batch_number: number | null;
  batch_list: number[] | null;
  session_type: string;
  is_manual_override: boolean;
  override_reason: string | null;
  external_speaker: string | null;
  notes: string | null;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
}

export interface AdminResponse {
  id: number;
  name: string;
  email: string;
  is_active: boolean;
  role: string;
}

export interface Me {
  id: number;
  name: string;
  email: string;
  role: string;
  college: string;
  email_confirmed: boolean;
}

export interface Profile {
  id: number;
  name: string;
  description: string | null;
  scope_type: string;
  academic_year: string;
  semester: number | null;
  department: string | null;
  is_active: boolean;
  is_archived: boolean;
  created_at: string;
}

export interface SubjectAssignment {
  id: number;
  subject_id: number;
  faculty_id: number | null;
  group_id: number;
  weekly_hours: number;
  /** The lab batch this row is for; null when the whole class is taught. */
  batch_number: number | null;
  load_share: number;
  /** Demand provenance: GRID | SCHEME | AUTOFILL, null for hand-made rows. */
  source: string | null;
}

export interface ProfileResource {
  id: number;
  profile_id: number;
  resource_type: string;
  resource_id: number;
}

export interface ProfileParameter {
  id: number;
  profile_id: number;
  param_key: string;
  param_value: string;
  param_type: string;
  description: string | null;
}

export interface HardConstraint {
  id: number;
  profile_id: number | null;
  constraint_type: string;
  config_json: Record<string, unknown> | null;
  description: string | null;
  is_active: boolean;
}

export interface SoftConstraint {
  id: number;
  profile_id: number | null;
  constraint_type: string;
  config_json: Record<string, unknown> | null;
  weight: number;
  description: string | null;
  is_active: boolean;
}

export interface ConstraintKind {
  type: string;
  tier: "INVARIANT" | "INSTITUTIONAL" | "OPTIONAL" | "PREFERENCE";
}

export interface ConstraintTypes {
  hard: ConstraintKind[];
  soft: ConstraintKind[];
}

export interface OverrideDetail {
  id: number;
  instance_id: number;
  slot_id: number | null;
  override_type: string;
  new_faculty_id: number | null;
  new_room_id: number | null;
  swap_with_slot_id: number | null;
  date_from: string | null;
  date_to: string | null;
  reason: string | null;
  created_by: number | null;
  resolved_at: string | null;
  created_at: string;
  slot_day: number | null;
  slot_number: number | null;
  subject_code: string | null;
  subject_name: string | null;
  group_name: string | null;
  old_faculty_name: string | null;
  new_faculty_name: string | null;
  old_room_code: string | null;
  new_room_code: string | null;
}

export interface AvailableFaculty {
  id: number;
  name: string;
  email: string | null;
  department: string;
}

export interface MyFaculty {
  id: number;
  name: string;
  email: string;
  department: string;
}

export interface MyGroup {
  id: number;
  name: string;
  department: string;
  year: number | null;
  semester: number | null;
}

export interface MySlot {
  id: number;
  day_of_week: number | null;
  slot_number: number;
  start_time: string;
  end_time: string;
  subject_id: number | null;
  faculty_id: number | null;
  room_id: number | null;
  group_id: number | null;
  subject_code: string | null;
  subject_name: string | null;
  room_code: string | null;
  group_name: string | null;
  faculty_name: string | null;
  session_type: string;
  batches: number[];
  is_manual_override: boolean;
}

export interface MyScheduleResponse {
  faculty: MyFaculty | null;
  slots: MySlot[];
  grid: GridLayout | null;
  published_instance_ids: number[];
}

export interface MyTimetableResponse {
  group: MyGroup | null;
  slots: MySlot[];
  grid: GridLayout | null;
  published_instance_ids: number[];
}

export interface MyTodayResponse {
  faculty: MyFaculty | null;
  group: MyGroup | null;
  day_of_week: number;
  slots: MySlot[];
}

export interface AppNotification {
  id: number;
  kind: string;
  title: string;
  body: string | null;
  instance_id: number | null;
  override_id: number | null;
  is_read: boolean;
  created_at: string;
}

/** How good a timetable is to live with, measured on its own grid. */
export interface Quality {
  score: number;
  items: { key: string; value: number | string | null; satisfaction: number }[];
}

export interface InstanceView {
  instance: Instance;
  batch_id: number | null;
  grid: GridLayout;
  sessions: MySlot[];
  options: { id: number; instance_number: number; status: string; quality: Quality | null }[];
}

export interface Overview {
  rooms: number;
  faculty: number;
  classes: number;
  subjects: number;
  plannable_classes: number;
  assignments_without_teacher: number;
  departments: string[];
  buildings: string[];
  published: {
    instance_id: number;
    name: string;
    published_at: string | null;
    quality: Quality | null;
    week: (number | null)[][];
  }[];
}

/** Per day, the subject taught in each hour; null is an hour without a lesson. */
export type Week = (number | null)[][];

export interface Batch {
  id: number;
  academic_year: string;
  status: "PENDING" | "RUNNING" | "COMPLETED" | "FAILED";
  progress: number;
  options_requested: number;
  division_count: number;
  error_log: string | null;
  run_duration_ms: number | null;
  triggered_at: string;
}

export interface BatchOption {
  number: number;
  score: number | null;
  unplaced: number;
  published: boolean;
  divisions: {
    profile_id: number;
    name: string;
    instance_id: number | null;
    status: string | null;
    unplaced: number;
    hard_violations: number;
    quality: Quality | null;
    error: string | null;
    week: (number | null)[][];
  }[];
}

/** The plan in the middle of a run; null before the first class and once it is done. */
export interface BatchLive {
  option: number;
  phase: "placing" | "improving";
  working: number[];
  gains: number;
  weeks: Record<number, Week>;
}

export interface BatchDetail extends Batch {
  live: BatchLive | null;
  options: BatchOption[];
}

export interface CollegeSettings {
  enable_lab_batches: boolean;
  allow_cross_dept_subjects: boolean;
  enable_soft_constraint_scoring: boolean;
  config_json: Record<string, unknown> | null;
}

/** GET /auth/options. A limit of 0 is no limit. */
export interface SiteOptions {
  sign_up: boolean;
  email: boolean;
  plans_per_day: number;
  max_records: number;
}

export interface College {
  id: number;
  name: string;
  join_code: string;
  created_at: string;
}
