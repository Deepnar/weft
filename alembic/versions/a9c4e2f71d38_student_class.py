"""a student account knows its class

Revision ID: a9c4e2f71d38
Revises: f3b8d1c6a745
Create Date: 2026-12-28

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a9c4e2f71d38'
down_revision: Union[str, Sequence[str], None] = 'f3b8d1c6a745'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('admins', sa.Column('student_group_id', sa.Integer(), nullable=True))
    op.create_foreign_key('fk_admins_student_group', 'admins', 'student_groups',
                          ['student_group_id'], ['id'], ondelete='SET NULL')


def downgrade() -> None:
    op.drop_constraint('fk_admins_student_group', 'admins', type_='foreignkey')
    op.drop_column('admins', 'student_group_id')
