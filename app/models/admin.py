from sqlalchemy import Boolean, DateTime, Enum, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column
from datetime import datetime
import enum

from app.database import Base
from app.tenancy import OwnedByCollege

class AdminRole(str, enum.Enum):
    """Role-based access control levels (DD-021).

    ``admin`` — full access (create users, edit everything, publish).
    ``hod``   — head of department; manage their department's data + generate.
    ``teacher`` — read their own schedule and exports.
    ``student`` — read their group's published timetable.
    """
    ADMIN = "admin"
    HOD = "hod"
    TEACHER = "teacher"
    STUDENT = "student"

class Admin(OwnedByCollege, Base):
    __tablename__ = "admins"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(100), unique=True)
    password: Mapped[str] = mapped_column(String(255))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    # values_callable stores the lowercase enum VALUE ('admin', 'hod', ...)
    # rather than the member NAME ('ADMIN'), matching the migration's
    # server_default and the role strings written elsewhere.
    role: Mapped[AdminRole] = mapped_column(
        Enum(AdminRole, values_callable=lambda e: [m.value for m in e]),
        default=AdminRole.ADMIN)
    email_confirmed_at: Mapped[datetime | None] = mapped_column(DateTime)
    # The class a student belongs to, chosen by the student.
    student_group_id: Mapped[int | None] = mapped_column(
        ForeignKey("student_groups.id", ondelete="SET NULL",
                   name="fk_admins_student_group"))
