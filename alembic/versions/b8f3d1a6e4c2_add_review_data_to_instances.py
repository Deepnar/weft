"""add review data to instances and full batch coverage to slots

The solver knew three things the database forgot: which batches a merged
single-teacher lab pair covers (only the lowest was stored), how each soft rule
contributed to an instance's score, and why a session could not be placed.

``timetable_slots.batch_list`` is backfilled for existing timetables from the
assignments their lab windows were built from. The two instance columns stay
NULL for old instances: that information was never recorded.

Revision ID: b8f3d1a6e4c2
Revises: d4e8f2a6c0b1
Create Date: 2026-12-27

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b8f3d1a6e4c2'
down_revision: Union[str, Sequence[str], None] = 'd4e8f2a6c0b1'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('timetable_slots',
                  sa.Column('batch_list', sa.JSON(), nullable=True))
    op.add_column('timetable_instances',
                  sa.Column('score_breakdown', sa.JSON(), nullable=True))
    op.add_column('timetable_instances',
                  sa.Column('unplaced_sessions', sa.JSON(), nullable=True))

    # A window key is "w<group_id>:<period_number>"; the batches one slot
    # covers are the window's assignments with the same subject and teacher.
    op.execute("""
        UPDATE timetable_slots AS s
        SET batch_list = a.batches
        FROM (
            SELECT group_id, COALESCE(period_number, 1) AS period,
                   subject_id, faculty_id,
                   MIN(batch_number) AS first_batch,
                   json_agg(DISTINCT batch_number) AS batches
            FROM subject_assignments
            WHERE batch_number IS NOT NULL
            GROUP BY 1, 2, 3, 4
        ) AS a
        WHERE s.window_key = 'w' || a.group_id || ':' || a.period
          AND s.subject_id = a.subject_id
          AND s.faculty_id = a.faculty_id
          AND s.batch_number = a.first_batch
    """)


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('timetable_instances', 'unplaced_sessions')
    op.drop_column('timetable_instances', 'score_breakdown')
    op.drop_column('timetable_slots', 'batch_list')
