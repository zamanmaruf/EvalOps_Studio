from typing import List

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from .audit import log_audit_event
from .auth import get_current_user
from .db import get_db
from .dependencies import get_current_org, require_org_role, RoleRequirement
from .models import Org, OrgRole, Membership, User

router = APIRouter(prefix="/v1", tags=["orgs"])


class OrgResponse(BaseModel):
    id: int
    name: str
    created_at: str

    class Config:
        from_attributes = True


class OrgCreateRequest(BaseModel):
    name: str


class OrgUpdateRequest(BaseModel):
    name: str


class MemberResponse(BaseModel):
    id: int
    user_id: int
    user_email: str
    user_name: str
    role: str

    class Config:
        from_attributes = True


class MemberAddRequest(BaseModel):
    user_email: str
    role: str  # OWNER, ADMIN, MEMBER, VIEWER


@router.get("/orgs", response_model=List[OrgResponse])
def list_orgs(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """List all orgs the current user is a member of."""
    memberships = (
        db.query(Membership)
        .filter(Membership.user_id == current_user.id)
        .all()
    )
    orgs = [m.org for m in memberships]
    return [
        OrgResponse(
            id=org.id,
            name=org.name,
            created_at=org.created_at.isoformat(),
        )
        for org in orgs
    ]


@router.post("/orgs", response_model=OrgResponse, status_code=status.HTTP_201_CREATED)
def create_org(
    payload: OrgCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Create a new org and add the current user as OWNER."""
    # Check if org name already exists
    existing = db.query(Org).filter(Org.name == payload.name).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Organization name already exists",
        )

    org = Org(name=payload.name)
    db.add(org)
    db.flush()

    membership = Membership(
        org_id=org.id,
        user_id=current_user.id,
        role=OrgRole.OWNER,
    )
    db.add(membership)
    db.commit()
    db.refresh(org)

    log_audit_event(
        db=db,
        user_id=current_user.id,
        action="create",
        resource_type="org",
        resource_id=org.id,
        metadata={"name": org.name},
    )

    return OrgResponse(
        id=org.id,
        name=org.name,
        created_at=org.created_at.isoformat(),
    )


@router.get("/orgs/{org_id}", response_model=OrgResponse)
def get_org(
    org_id: int,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    """Get org details."""
    return OrgResponse(
        id=org.id,
        name=org.name,
        created_at=org.created_at.isoformat(),
    )


@router.patch("/orgs/{org_id}", response_model=OrgResponse)
def update_org(
    org_id: int,
    payload: OrgUpdateRequest,
    org: Org = Depends(require_org_role(RoleRequirement.ADMIN)),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update org name (requires ADMIN or OWNER role)."""
    existing = db.query(Org).filter(Org.name == payload.name, Org.id != org.id).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Organization name already exists",
        )

    org.name = payload.name
    db.commit()
    db.refresh(org)

    log_audit_event(
        db=db,
        user_id=current_user.id,
        action="update",
        resource_type="org",
        resource_id=org.id,
        metadata={"name": org.name},
    )

    return OrgResponse(
        id=org.id,
        name=org.name,
        created_at=org.created_at.isoformat(),
    )


@router.get("/orgs/{org_id}/members", response_model=List[MemberResponse])
def list_members(
    org_id: int,
    org: Org = Depends(get_current_org),
    db: Session = Depends(get_db),
):
    """List all members of an org."""
    memberships = (
        db.query(Membership)
        .join(User)
        .filter(Membership.org_id == org.id)
        .all()
    )
    return [
        MemberResponse(
            id=m.id,
            user_id=m.user_id,
            user_email=m.user.email,
            user_name=m.user.full_name,
            role=m.role.value,
        )
        for m in memberships
    ]


@router.post("/orgs/{org_id}/members", response_model=MemberResponse, status_code=status.HTTP_201_CREATED)
def add_member(
    org_id: int,
    payload: MemberAddRequest,
    org: Org = Depends(require_org_role(RoleRequirement.ADMIN)),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Add a member to an org (requires ADMIN or OWNER role)."""
    # Find user by email
    user = db.query(User).filter(User.email == payload.user_email).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found",
        )

    # Check if already a member
    existing = (
        db.query(Membership)
        .filter(Membership.org_id == org.id, Membership.user_id == user.id)
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User is already a member of this organization",
        )

    try:
        role = OrgRole[payload.role]
    except KeyError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid role: {payload.role}",
        )

    membership = Membership(
        org_id=org.id,
        user_id=user.id,
        role=role,
    )
    db.add(membership)
    db.commit()
    db.refresh(membership)

    log_audit_event(
        db=db,
        user_id=current_user.id,
        action="create",
        resource_type="membership",
        resource_id=membership.id,
        metadata={"org_id": org.id, "user_id": user.id, "role": role.value},
    )

    return MemberResponse(
        id=membership.id,
        user_id=user.id,
        user_email=user.email,
        user_name=user.full_name,
        role=role.value,
    )


@router.delete("/orgs/{org_id}/members/{membership_id}", status_code=status.HTTP_204_NO_CONTENT)
def remove_member(
    org_id: int,
    membership_id: int,
    org: Org = Depends(require_org_role(RoleRequirement.ADMIN)),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Remove a member from an org (requires ADMIN or OWNER role)."""
    membership = (
        db.query(Membership)
        .filter(Membership.id == membership_id, Membership.org_id == org.id)
        .first()
    )
    if not membership:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Membership not found",
        )

    # Prevent removing the last OWNER
    if membership.role == OrgRole.OWNER:
        owner_count = (
            db.query(Membership)
            .filter(Membership.org_id == org.id, Membership.role == OrgRole.OWNER)
            .count()
        )
        if owner_count <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot remove the last owner of an organization",
            )

    log_audit_event(
        db=db,
        user_id=current_user.id,
        action="delete",
        resource_type="membership",
        resource_id=membership.id,
        metadata={"org_id": org.id, "user_id": membership.user_id},
    )

    db.delete(membership)
    db.commit()
