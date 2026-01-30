from enum import Enum

from fastapi import Depends, HTTPException, status
from sqlalchemy.orm import Session

from .db import get_db
from .models import Membership, OrgRole, Org, User
from .auth import get_current_user


class RoleRequirement(str, Enum):
    OWNER = "OWNER"
    ADMIN = "ADMIN"
    MEMBER = "MEMBER"
    VIEWER = "VIEWER"


ROLE_ORDER = {
    OrgRole.OWNER: 4,
    OrgRole.ADMIN: 3,
    OrgRole.MEMBER: 2,
    OrgRole.VIEWER: 1,
}


def get_current_org(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
) -> Org:
    membership = (
        db.query(Membership)
        .filter(Membership.user_id == current_user.id)
        .order_by(Membership.id.asc())
        .first()
    )
    if not membership:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User is not a member of any organization",
        )
    return membership.org


def require_org_role(
    min_role: RoleRequirement,
):
    def dependency(
        org: Org = Depends(get_current_org),
        current_user: User = Depends(get_current_user),
        db: Session = Depends(get_db),
    ) -> Org:
        membership = (
            db.query(Membership)
            .filter(
                Membership.org_id == org.id,
                Membership.user_id == current_user.id,
            )
            .first()
        )
        if not membership:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not a member of this organization",
            )
        if ROLE_ORDER[membership.role] < ROLE_ORDER[OrgRole[min_role.value]]:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient role"
            )
        return org

    return dependency

