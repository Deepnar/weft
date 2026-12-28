"""plan many divisions in one batch, and store how good each timetable is

A ``timetable_batches`` row groups the generation runs that were solved against
each other. ``timetable_instances.quality`` keeps the plain measurements (idle
hours, uneven days, latest finish) the UI shows next to a timetable.

Revision ID: c7e2a9d4f1b3
Revises: b8f3d1a6e4c2
Create Date: 2026-12-28

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'c7e2a9d4f1b3'
down_revision: Union[str, Sequence[str], None] = 'b8f3d1a6e4c2'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.create_table(
        'timetable_batches',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('academic_year', sa.String(10), nullable=False),
        sa.Column('status', sa.String(12), nullable=False),
        sa.Column('options_requested', sa.Integer(), nullable=False),
        sa.Column('variation', sa.String(30), nullable=False),
        sa.Column('progress', sa.Float(), nullable=False),
        sa.Column('error_log', sa.Text(), nullable=True),
        sa.Column('run_duration_ms', sa.Integer(), nullable=True),
        sa.Column('triggered_by', sa.Integer(),
                  sa.ForeignKey('admins.id'), nullable=False),
        sa.Column('triggered_at', sa.DateTime(), nullable=False),
        sa.Column('completed_at', sa.DateTime(), nullable=True),
    )
    op.add_column('timetable_generations',
                  sa.Column('batch_id', sa.Integer(), nullable=True))
    op.create_foreign_key('fk_generation_batch', 'timetable_generations',
                          'timetable_batches', ['batch_id'], ['id'])
    op.create_index('ix_timetable_generations_batch_id',
                    'timetable_generations', ['batch_id'])
    op.add_column('timetable_instances',
                  sa.Column('quality', sa.JSON(), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('timetable_instances', 'quality')
    op.drop_index('ix_timetable_generations_batch_id', 'timetable_generations')
    op.drop_constraint('fk_generation_batch', 'timetable_generations', type_='foreignkey')
    op.drop_column('timetable_generations', 'batch_id')
    op.drop_table('timetable_batches')
