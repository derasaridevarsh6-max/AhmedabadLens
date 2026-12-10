"""add private complaint photos

Revision ID: 4f8f52dd1c09
Revises: 3a20e10d2d84
"""
from alembic import op
import sqlalchemy as sa

revision = "4f8f52dd1c09"
down_revision = "3a20e10d2d84"
branch_labels = None
depends_on = None

def upgrade() -> None:
    op.create_table(
        "complaint_photos",
        sa.Column("complaint_id", sa.Uuid(), nullable=False),
        sa.Column("content_type", sa.String(length=20), nullable=False),
        sa.Column("image_data", sa.LargeBinary(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("now()"), nullable=False),
        sa.ForeignKeyConstraint(["complaint_id"], ["complaints.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("complaint_id"),
    )

def downgrade() -> None:
    op.drop_table("complaint_photos")
