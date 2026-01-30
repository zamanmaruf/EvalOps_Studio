"""
Audit logging utility for EvalOps Studio.

Logs all create/update/delete operations and sensitive reads.
"""

from typing import Any, Dict, Optional
from sqlalchemy.orm import Session

from .models import AuditLog, User, ApiKey


def log_audit_event(
    db: Session,
    user_id: Optional[int] = None,
    api_key_id: Optional[int] = None,
    action: str = "",
    resource_type: str = "",
    resource_id: Optional[int] = None,
    metadata: Optional[Dict[str, Any]] = None,
) -> None:
    """
    Log an audit event to the database.
    
    Args:
        db: Database session
        user_id: User ID if action was performed by a user (optional)
        api_key_id: API key ID if action was performed via API key (optional)
        action: Action name (e.g., "create", "update", "delete", "read")
        resource_type: Resource type (e.g., "trace", "dataset", "suite")
        resource_id: Resource ID (optional)
        metadata: Additional metadata dictionary (optional)
    """
    audit_log = AuditLog(
        user_id=user_id,
        api_key_id=api_key_id,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        audit_metadata=metadata or {},
    )
    db.add(audit_log)
    db.commit()
