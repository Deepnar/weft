"""what a batch is doing while it runs

Revision ID: e4a7c2d9b651
Revises: d1e5b7f3a920
Create Date: 2026-12-28

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'e4a7c2d9b651'
down_revision: Union[str, Sequence[str], None] = 'd1e5b7f3a920'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.add_column('timetable_batches', sa.Column('live', sa.JSON(), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('timetable_batches', 'live')
