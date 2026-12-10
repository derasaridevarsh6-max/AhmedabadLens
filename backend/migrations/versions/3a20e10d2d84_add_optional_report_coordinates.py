"""add optional report coordinates

Revision ID: 3a20e10d2d84
Revises: 1b51b9c1ae0a
"""
from alembic import op
import sqlalchemy as sa

revision = "3a20e10d2d84"
down_revision = "1b51b9c1ae0a"
branch_labels = None
depends_on = None

def upgrade() -> None:
    op.add_column("complaints", sa.Column("latitude", sa.Float(), nullable=True))
    op.add_column("complaints", sa.Column("longitude", sa.Float(), nullable=True))

def downgrade() -> None:
    op.drop_column("complaints", "longitude")
    op.drop_column("complaints", "latitude")
