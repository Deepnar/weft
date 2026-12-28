from sqlalchemy import String, Boolean, Enum, Text, DateTime, ForeignKey, Integer, Date, Time, JSON
from sqlalchemy.orm import Mapped, mapped_column
from app.database import Base
from app.tenancy import OwnedByCollege
from datetime import datetime, date, time
import enum

class GenerationStatus(str, enum.Enum):
    PENDING = "PENDING"
    RUNNING = "RUNNING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"

class TimetableType(str, enum.Enum):
    CLASS = "CLASS"
    FACULTY = "FACULTY"
    ROOM = "ROOM"
    EVENT = "EVENT"
    EXAM = "EXAM"
    IP = "IP"
    CUSTOM = "CUSTOM"

class InstanceStatus(str, enum.Enum):
    DRAFT = "DRAFT"
    SELECTED = "SELECTED"
    PUBLISHED = "PUBLISHED"
    ARCHIVED = "ARCHIVED"

class SessionType(str, enum.Enum):
    LECTURE = "LECTURE"
    LAB = "LAB"
    TUTORIAL = "TUTORIAL"
    SEMINAR = "SEMINAR"
    EVENT = "EVENT"
    EXAM = "EXAM"
    IP = "IP"
    FREE = "FREE"
    CUSTOM = "CUSTOM"

class AlgorithmType(str, enum.Enum):
    GREEDY = "GREEDY"
    OR_TOOLS = "OR_TOOLS"

class VariationMode(str, enum.Enum):
    RANDOM = "random"
    BEST = "best"
    MINIMIZE_TEACHER_GAPS = "minimize-teacher-gaps"
    MINIMIZE_STUDENT_GAPS = "minimize-student-gaps"

class TimetableBatch(OwnedByCollege, Base):
    """Many profiles planned against each other in one go.

    Each profile keeps its own generation run (``batch_id``); instance number
    *k* of every run belongs to option *k*.
    """
    __tablename__ = "timetable_batches"

    id: Mapped[int] = mapped_column(primary_key=True)
    academic_year: Mapped[str] = mapped_column(String(10))
    # A GenerationStatus value.
    status: Mapped[str] = mapped_column(String(12))
    options_requested: Mapped[int] = mapped_column(default=1)
    variation: Mapped[str] = mapped_column(String(30))
    progress: Mapped[float] = mapped_column(default=0.0)  # 0..1
    # What the planner is doing, while it runs (schemas.batches.BatchLive).
    live: Mapped[dict | None] = mapped_column(JSON(none_as_null=True))
    error_log: Mapped[str | None] = mapped_column(Text)
    run_duration_ms: Mapped[int | None]
    triggered_by: Mapped[int | None] = mapped_column(
        ForeignKey("admins.id", ondelete="SET NULL"))
    triggered_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime)


class TimetableGeneration(OwnedByCollege, Base):
    __tablename__ = "timetable_generations"

    id: Mapped[int] = mapped_column(primary_key=True)
    profile_id: Mapped[int | None] = mapped_column(
        ForeignKey("timetable_profiles.id"))
    combination_id: Mapped[int | None] = mapped_column(
        ForeignKey("profile_combinations.id"))
    academic_year: Mapped[str] = mapped_column(String(10))
    semester: Mapped[int | None]
    timetable_type: Mapped[TimetableType] = mapped_column(Enum(TimetableType))
    generation_status: Mapped[GenerationStatus] = mapped_column(
        Enum(GenerationStatus), default=GenerationStatus.PENDING)
    algorithm_used: Mapped[AlgorithmType] = mapped_column(
        Enum(AlgorithmType), default=AlgorithmType.GREEDY)
    variation: Mapped[VariationMode] = mapped_column(
        Enum(VariationMode), default=VariationMode.RANDOM)
    instances_requested: Mapped[int] = mapped_column(default=3)
    instances_produced: Mapped[int] = mapped_column(default=0)
    score_best_instance: Mapped[float | None]
    run_duration_ms: Mapped[int | None]
    triggered_by: Mapped[int | None] = mapped_column(
        ForeignKey("admins.id", ondelete="SET NULL"))
    triggered_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime)
    error_log: Mapped[str | None] = mapped_column(Text)
    # Set when a run completes but could not place every requested session
    # (oversubscribed profile, no matching room, etc.). Nullable so a fully
    # placed run stays NULL; the API surfaces it so clients see a COMPLETED
    # run that still dropped sessions.
    placement_warning: Mapped[str | None] = mapped_column(Text)
    # Pre-solve demand-vs-capacity report (A4): computed before the solver
    # runs and stored so the UI can show why a run is expected to leave
    # sessions unplaced, or why it failed before solving. JSON:
    #   {"feasible": bool, "per_group": {...}, "per_room_type": {...},
    #    "per_faculty": {...}}
    feasibility_report: Mapped[dict | None] = mapped_column(JSON)
    # Set when the run was planned together with others.
    batch_id: Mapped[int | None] = mapped_column(
        ForeignKey("timetable_batches.id"), index=True)

class TimetableInstance(OwnedByCollege, Base):
    __tablename__ = "timetable_instances"

    id: Mapped[int] = mapped_column(primary_key=True)
    generation_id: Mapped[int] = mapped_column(
        ForeignKey("timetable_generations.id"))
    instance_number: Mapped[int]
    label: Mapped[str | None] = mapped_column(String(100))
    soft_score: Mapped[float | None]
    hard_violations: Mapped[int] = mapped_column(default=0)
    # Review data for the generate screen (DD-047): each soft rule's
    # satisfaction, and every session the solver could not place with the rules
    # that blocked it. NULL on instances generated before the columns existed.
    score_breakdown: Mapped[list | None] = mapped_column(JSON)
    unplaced_sessions: Mapped[list | None] = mapped_column(JSON)
    # Plain measurements of the finished week (app/engine/quality.py).
    quality: Mapped[dict | None] = mapped_column(JSON)
    status: Mapped[InstanceStatus] = mapped_column(
        Enum(InstanceStatus), default=InstanceStatus.DRAFT)
    selected_by: Mapped[int | None] = mapped_column(
        ForeignKey("admins.id", ondelete="SET NULL"))
    selected_at: Mapped[datetime | None] = mapped_column(DateTime)
    published_at: Mapped[datetime | None] = mapped_column(DateTime)
    notes: Mapped[str | None] = mapped_column(Text)

class TimetableSlot(OwnedByCollege, Base):
    __tablename__ = "timetable_slots"

    id: Mapped[int] = mapped_column(primary_key=True)
    instance_id: Mapped[int] = mapped_column(
        ForeignKey("timetable_instances.id", ondelete="CASCADE"))
    slot_date: Mapped[date | None] = mapped_column(Date)
    day_of_week: Mapped[int | None]
    slot_number: Mapped[int]
    start_time: Mapped[time] = mapped_column(Time)
    end_time: Mapped[time] = mapped_column(Time)
    subject_id: Mapped[int | None] = mapped_column(ForeignKey("subjects.id"))
    faculty_id: Mapped[int | None] = mapped_column(ForeignKey("faculty.id"))
    room_id: Mapped[int | None] = mapped_column(ForeignKey("rooms.id"))
    student_group_id: Mapped[int | None] = mapped_column(
        ForeignKey("student_groups.id"))
    # For parallel practicals (DD-024): which lab batch this slot belongs to
    # (1..N). A class is split into batches (3 for FE, 2 lab groups SE+), and
    # each batch's practical runs at the same time in a different room. NULL
    # means a whole-division / non-batched session.
    batch_number: Mapped[int | None] = mapped_column(nullable=True)
    # Window identity (A1): which lab window this batch slot belongs to. A
    # window is (group_id, period_number) and its members — different batches,
    # possibly different subjects — all share this key. NULL for non-window
    # sessions. Lets the checker recognise siblings of the same window without
    # requiring the same subject.
    window_key: Mapped[str | None] = mapped_column(String(64), nullable=True)
    # Every batch this session covers. One teacher running a merged pair
    # (DD-044) places a single slot whose ``batch_number`` is the pair's lowest
    # batch; this keeps the whole pair ([1, 2]). NULL for non-batched sessions.
    batch_list: Mapped[list | None] = mapped_column(JSON, nullable=True)
    session_type: Mapped[SessionType] = mapped_column(Enum(SessionType))
    is_manual_override: Mapped[bool] = mapped_column(Boolean, default=False)
    override_reason: Mapped[str | None] = mapped_column(String(300))
    external_speaker: Mapped[str | None] = mapped_column(String(200))
    notes: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow)
