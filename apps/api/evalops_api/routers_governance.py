from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from .audit import log_audit_event
from .auth import get_current_user
from .db import get_db
from .dependencies import get_current_org
from .models import AuditLog, Org, PiiRule, PiiRuleType, Project, RetentionPolicy, User

router = APIRouter(prefix="/v1", tags=["governance"])


# ---- Audit log ----
class AuditLogEntryResponse(BaseModel):
    id: int
    user_id: int | None
    action: str
    resource_type: str
    resource_id: int | None
    metadata: dict | None
    timestamp: str

    class Config:
        from_attributes = True


# ---- Retention policies ----
class RetentionPolicyResponse(BaseModel):
    id: int
    project_id: int
    environment: str
    retention_days: int
    enable_pii_redaction: bool
    created_at: str
    updated_at: str

    class Config:
        from_attributes = True


class RetentionPolicyCreateRequest(BaseModel):
    environment: str
    retention_days: int = 90
    enable_pii_redaction: bool = True


class RetentionPolicyUpdateRequest(BaseModel):
    retention_days: int | None = None
    enable_pii_redaction: bool | None = None


# ---- PII rules ----
class PiiRuleResponse(BaseModel):
    id: int
    project_id: int
    rule_type: str
    pattern: str | None
    key_path: str | None
    replacement: str
    enabled: bool
    created_at: str

    class Config:
        from_attributes = True


class PiiRuleCreateRequest(BaseModel):
    rule_type: str  # "regex" | "key_based"
    pattern: str | None = None
    key_path: str | None = None
    replacement: str = "[redacted]"
    enabled: bool = True


class PiiRuleUpdateRequest(BaseModel):
    pattern: str | None = None
    key_path: str | None = None
    replacement: str | None = None
    enabled: bool | None = None


def _project_in_org(db: Session, project_id: int, org_id: int) -> Project | None:
    return db.query(Project).filter(Project.id == project_id, Project.org_id == org_id).first()


# ---------- Audit log ----------
@router.get("/audit-log", response_model=List[AuditLogEntryResponse])
def list_audit_log(
    limit: int = 100,
    user_id: int | None = None,
    resource_type: str | None = None,
    org: Org = Depends(get_current_org),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List audit log entries. By default returns entries for the current user."""
    query = db.query(AuditLog)
    if user_id is not None:
        query = query.filter(AuditLog.user_id == user_id)
    else:
        query = query.filter(AuditLog.user_id == current_user.id)
    if resource_type:
        query = query.filter(AuditLog.resource_type == resource_type)
    entries = query.order_by(AuditLog.timestamp.desc()).limit(limit).all()
    return [
        AuditLogEntryResponse(
            id=e.id,
            user_id=e.user_id,
            action=e.action,
            resource_type=e.resource_type,
            resource_id=e.resource_id,
            metadata=e.audit_metadata,
            timestamp=e.timestamp.isoformat(),
        )
        for e in entries
    ]


# ---------- Retention policies ----------
@router.get(
    "/projects/{project_id}/retention-policies",
    response_model=List[RetentionPolicyResponse],
)
def list_retention_policies(
    project_id: int,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    """List retention policies for a project."""
    project = _project_in_org(db, project_id, org.id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    policies = (
        db.query(RetentionPolicy)
        .filter(RetentionPolicy.project_id == project_id)
        .order_by(RetentionPolicy.environment)
        .all()
    )
    return [
        RetentionPolicyResponse(
            id=p.id,
            project_id=p.project_id,
            environment=p.environment,
            retention_days=p.retention_days,
            enable_pii_redaction=p.enable_pii_redaction,
            created_at=p.created_at.isoformat(),
            updated_at=p.updated_at.isoformat(),
        )
        for p in policies
    ]


@router.post(
    "/projects/{project_id}/retention-policies",
    response_model=RetentionPolicyResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_retention_policy(
    project_id: int,
    payload: RetentionPolicyCreateRequest,
    org: Org = Depends(get_current_org),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a retention policy for a project/environment."""
    project = _project_in_org(db, project_id, org.id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    existing = (
        db.query(RetentionPolicy)
        .filter(
            RetentionPolicy.project_id == project_id,
            RetentionPolicy.environment == payload.environment,
        )
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Retention policy already exists for this project and environment",
        )
    policy = RetentionPolicy(
        project_id=project_id,
        environment=payload.environment,
        retention_days=payload.retention_days,
        enable_pii_redaction=payload.enable_pii_redaction,
    )
    db.add(policy)
    db.commit()
    db.refresh(policy)
    log_audit_event(
        db=db,
        user_id=current_user.id,
        action="create",
        resource_type="retention_policy",
        resource_id=policy.id,
        metadata={"project_id": project_id, "environment": payload.environment},
    )
    db.commit()
    return RetentionPolicyResponse(
        id=policy.id,
        project_id=policy.project_id,
        environment=policy.environment,
        retention_days=policy.retention_days,
        enable_pii_redaction=policy.enable_pii_redaction,
        created_at=policy.created_at.isoformat(),
        updated_at=policy.updated_at.isoformat(),
    )


@router.patch(
    "/projects/{project_id}/retention-policies/{policy_id}",
    response_model=RetentionPolicyResponse,
)
def update_retention_policy(
    project_id: int,
    policy_id: int,
    payload: RetentionPolicyUpdateRequest,
    org: Org = Depends(get_current_org),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update a retention policy."""
    project = _project_in_org(db, project_id, org.id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    policy = (
        db.query(RetentionPolicy)
        .filter(
            RetentionPolicy.id == policy_id,
            RetentionPolicy.project_id == project_id,
        )
        .first()
    )
    if not policy:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Policy not found")
    if payload.retention_days is not None:
        policy.retention_days = payload.retention_days
    if payload.enable_pii_redaction is not None:
        policy.enable_pii_redaction = payload.enable_pii_redaction
    db.commit()
    db.refresh(policy)
    log_audit_event(
        db=db,
        user_id=current_user.id,
        action="update",
        resource_type="retention_policy",
        resource_id=policy.id,
        metadata={"project_id": project_id},
    )
    db.commit()
    return RetentionPolicyResponse(
        id=policy.id,
        project_id=policy.project_id,
        environment=policy.environment,
        retention_days=policy.retention_days,
        enable_pii_redaction=policy.enable_pii_redaction,
        created_at=policy.created_at.isoformat(),
        updated_at=policy.updated_at.isoformat(),
    )


@router.delete(
    "/projects/{project_id}/retention-policies/{policy_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_retention_policy(
    project_id: int,
    policy_id: int,
    org: Org = Depends(get_current_org),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a retention policy."""
    project = _project_in_org(db, project_id, org.id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    policy = (
        db.query(RetentionPolicy)
        .filter(
            RetentionPolicy.id == policy_id,
            RetentionPolicy.project_id == project_id,
        )
        .first()
    )
    if not policy:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Policy not found")
    db.delete(policy)
    log_audit_event(
        db=db,
        user_id=current_user.id,
        action="delete",
        resource_type="retention_policy",
        resource_id=policy_id,
        metadata={"project_id": project_id},
    )
    db.commit()


# ---------- PII rules ----------
@router.get(
    "/projects/{project_id}/pii-rules",
    response_model=List[PiiRuleResponse],
)
def list_pii_rules(
    project_id: int,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    """List PII rules for a project."""
    project = _project_in_org(db, project_id, org.id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    rules = (
        db.query(PiiRule)
        .filter(PiiRule.project_id == project_id)
        .order_by(PiiRule.id)
        .all()
    )
    return [
        PiiRuleResponse(
            id=r.id,
            project_id=r.project_id,
            rule_type=r.rule_type.value,
            pattern=r.pattern,
            key_path=r.key_path,
            replacement=r.replacement,
            enabled=r.enabled,
            created_at=r.created_at.isoformat(),
        )
        for r in rules
    ]


@router.post(
    "/projects/{project_id}/pii-rules",
    response_model=PiiRuleResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_pii_rule(
    project_id: int,
    payload: PiiRuleCreateRequest,
    org: Org = Depends(get_current_org),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a PII redaction rule for a project."""
    project = _project_in_org(db, project_id, org.id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    try:
        rule_type = PiiRuleType(payload.rule_type)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="rule_type must be 'regex' or 'key_based'",
        )
    if rule_type == PiiRuleType.REGEX and not payload.pattern:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="pattern required for regex rule",
        )
    if rule_type == PiiRuleType.KEY_BASED and not payload.key_path:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="key_path required for key_based rule",
        )
    rule = PiiRule(
        project_id=project_id,
        rule_type=rule_type,
        pattern=payload.pattern,
        key_path=payload.key_path,
        replacement=payload.replacement,
        enabled=payload.enabled,
    )
    db.add(rule)
    db.commit()
    db.refresh(rule)
    log_audit_event(
        db=db,
        user_id=current_user.id,
        action="create",
        resource_type="pii_rule",
        resource_id=rule.id,
        metadata={"project_id": project_id, "rule_type": payload.rule_type},
    )
    db.commit()
    return PiiRuleResponse(
        id=rule.id,
        project_id=rule.project_id,
        rule_type=rule.rule_type.value,
        pattern=rule.pattern,
        key_path=rule.key_path,
        replacement=rule.replacement,
        enabled=rule.enabled,
        created_at=rule.created_at.isoformat(),
    )


@router.patch(
    "/projects/{project_id}/pii-rules/{rule_id}",
    response_model=PiiRuleResponse,
)
def update_pii_rule(
    project_id: int,
    rule_id: int,
    payload: PiiRuleUpdateRequest,
    org: Org = Depends(get_current_org),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update a PII rule."""
    project = _project_in_org(db, project_id, org.id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    rule = (
        db.query(PiiRule)
        .filter(PiiRule.id == rule_id, PiiRule.project_id == project_id)
        .first()
    )
    if not rule:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="PII rule not found")
    if payload.pattern is not None:
        rule.pattern = payload.pattern
    if payload.key_path is not None:
        rule.key_path = payload.key_path
    if payload.replacement is not None:
        rule.replacement = payload.replacement
    if payload.enabled is not None:
        rule.enabled = payload.enabled
    db.commit()
    db.refresh(rule)
    log_audit_event(
        db=db,
        user_id=current_user.id,
        action="update",
        resource_type="pii_rule",
        resource_id=rule.id,
        metadata={"project_id": project_id},
    )
    db.commit()
    return PiiRuleResponse(
        id=rule.id,
        project_id=rule.project_id,
        rule_type=rule.rule_type.value,
        pattern=rule.pattern,
        key_path=rule.key_path,
        replacement=rule.replacement,
        enabled=rule.enabled,
        created_at=rule.created_at.isoformat(),
    )


@router.delete(
    "/projects/{project_id}/pii-rules/{rule_id}",
    status_code=status.HTTP_204_NO_CONTENT,
)
def delete_pii_rule(
    project_id: int,
    rule_id: int,
    org: Org = Depends(get_current_org),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Delete a PII rule."""
    project = _project_in_org(db, project_id, org.id)
    if not project:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Project not found")
    rule = (
        db.query(PiiRule)
        .filter(PiiRule.id == rule_id, PiiRule.project_id == project_id)
        .first()
    )
    if not rule:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="PII rule not found")
    db.delete(rule)
    log_audit_event(
        db=db,
        user_id=current_user.id,
        action="delete",
        resource_type="pii_rule",
        resource_id=rule_id,
        metadata={"project_id": project_id},
    )
    db.commit()
