"""account names may repeat

Two people can share a name. Accounts are told apart by email, which stays
unique.

Revision ID: d1e5b7f3a920
Revises: c7e2a9d4f1b3
Create Date: 2026-12-28

"""
from typing import Sequence, Union

from alembic import op


# revision identifiers, used by Alembic.
revision: str = 'd1e5b7f3a920'
down_revision: Union[str, Sequence[str], None] = 'c7e2a9d4f1b3'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    op.drop_constraint('admins_name_key', 'admins', type_='unique')


def downgrade() -> None:
    """Downgrade schema. Fails while two accounts share a name."""
    op.create_unique_constraint('admins_name_key', 'admins', ['name'])
