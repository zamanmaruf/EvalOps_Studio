"""initial

Revision ID: 57a8df672da1
Revises:
Create Date: 2026-01-29 14:04:10.072673

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

from evalops_api.db import Base
from evalops_api.models import (
    ApiKey,
    AuditLog,
    Dataset,
    DatasetVersion,
    Diff,
    Environment,
    EvalResult,
    EvalRun,
    Membership,
    Org,
    PiiRule,
    Project,
    RedteamFinding,
    RedteamRun,
    RedteamTemplate,
    Replay,
    RetentionPolicy,
    Span,
    Suite,
    Trace,
    User,
)

# revision identifiers, used by Alembic.
revision: str = "57a8df672da1"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    Base.metadata.create_all(bind=bind)


def downgrade() -> None:
    bind = op.get_bind()
    Base.metadata.drop_all(bind=bind)
