"""every row belongs to a college

An installation that already holds data becomes one college, called "My
college", which an administrator can rename. An empty one starts with none.

Revision ID: f3b8d1c6a745
Revises: e4a7c2d9b651
Create Date: 2026-12-28

"""
import secrets
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'f3b8d1c6a745'
down_revision: Union[str, Sequence[str], None] = 'e4a7c2d9b651'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

OWNED = (
    'admins', 'app_notifications', 'audit_logs', 'college_settings', 'faculty',
    'faculty_availability', 'faculty_subject_competency', 'hard_constraints',
    'profile_combination_members', 'profile_combinations', 'profile_parameters',
    'profile_resources', 'room_blackouts', 'rooms', 'soft_constraints',
    'student_groups', 'subject_assignments', 'subjects', 'timetable_batches',
    'timetable_generations', 'timetable_history', 'timetable_instances',
    'timetable_overrides', 'timetable_profiles', 'timetable_reset_log',
    'timetable_slots',
)
# Unique in the whole database before, now unique within a college.
CODES = (('rooms', 'room_code'), ('subjects', 'subject_code'), ('faculty', 'email'))
# Who did something. The account may go; what they did stays.
AUTHORS = (
    ('audit_logs', 'admin_id'), ('profile_combinations', 'created_by'),
    ('timetable_batches', 'triggered_by'), ('timetable_generations', 'triggered_by'),
    ('timetable_history', 'archived_by'), ('timetable_instances', 'selected_by'),
    ('timetable_overrides', 'created_by'), ('timetable_profiles', 'created_by'),
    ('timetable_reset_log', 'reset_by'),
)
ALWAYS_NULLABLE = {('audit_logs', 'admin_id'), ('timetable_instances', 'selected_by'),
                   ('timetable_overrides', 'created_by')}


def upgrade() -> None:
    op.create_table(
        'colleges',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('name', sa.String(120), nullable=False),
        sa.Column('join_code', sa.String(20), nullable=False, unique=True),
        sa.Column('created_at', sa.DateTime(), nullable=False),
    )
    db = op.get_bind()
    in_use = any(db.scalar(sa.text(f'SELECT EXISTS (SELECT 1 FROM {t})'))
                 for t in ('admins', 'faculty', 'rooms', 'student_groups', 'subjects'))
    college = None
    if in_use:
        code = ''.join(secrets.choice('ABCDEFGHJKMNPQRSTUVWXYZ23456789') for _ in range(10))
        college = db.scalar(
            sa.text("INSERT INTO colleges (name, join_code, created_at) "
                    "VALUES ('My college', :code, now()) RETURNING id"), {'code': code})
    else:
        # Only defaults that startup and earlier migrations put there.
        for table in ('hard_constraints', 'college_settings', 'audit_logs'):
            op.execute(f'DELETE FROM {table}')
    for table in OWNED:
        op.add_column(table, sa.Column('college_id', sa.Integer(), nullable=True))
        if college is not None:
            db.execute(sa.text(f'UPDATE {table} SET college_id = :c'), {'c': college})
        op.alter_column(table, 'college_id', nullable=False)
        op.create_foreign_key(f'{table}_college_id_fkey', table, 'colleges',
                              ['college_id'], ['id'], ondelete='CASCADE')
        op.create_index(f'ix_{table}_college_id', table, ['college_id'])
    for table, column in CODES:
        op.drop_constraint(f'{table}_{column}_key', table, type_='unique')
        op.create_unique_constraint(f'{table}_college_id_{column}_key', table,
                                    ['college_id', column])
    op.create_unique_constraint('college_settings_college_id_key', 'college_settings',
                                ['college_id'])
    for table, column in AUTHORS:
        op.alter_column(table, column, nullable=True)
        op.drop_constraint(f'{table}_{column}_fkey', table, type_='foreignkey')
        op.create_foreign_key(f'{table}_{column}_fkey', table, 'admins',
                              [column], ['id'], ondelete='SET NULL')
    op.add_column('admins', sa.Column('email_confirmed_at', sa.DateTime(), nullable=True))


def downgrade() -> None:
    db = op.get_bind()
    if db.scalar(sa.text('SELECT count(*) FROM colleges')) > 1:
        raise RuntimeError('There is more than one college, and the older schema '
                           'cannot keep them apart.')
    op.drop_column('admins', 'email_confirmed_at')
    for table, column in AUTHORS:
        op.drop_constraint(f'{table}_{column}_fkey', table, type_='foreignkey')
        op.create_foreign_key(f'{table}_{column}_fkey', table, 'admins', [column], ['id'])
        if (table, column) not in ALWAYS_NULLABLE:
            op.alter_column(table, column, nullable=False)
    for table, column in CODES:
        op.drop_constraint(f'{table}_college_id_{column}_key', table, type_='unique')
        op.create_unique_constraint(f'{table}_{column}_key', table, [column])
    for table in OWNED:
        op.drop_column(table, 'college_id')
    op.drop_table('colleges')
