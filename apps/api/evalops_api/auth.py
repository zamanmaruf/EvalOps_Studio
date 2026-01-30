from datetime import datetime, timedelta, timezone
from typing import Optional

from argon2 import PasswordHasher
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from pydantic import BaseModel
from sqlalchemy.orm import Session

from .config import get_settings
from .db import get_db
from .models import User


oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/v1/auth/login")
ph = PasswordHasher()
settings = get_settings()


class TokenPair(BaseModel):
  access_token: str
  refresh_token: str
  token_type: str = "bearer"


class TokenPayload(BaseModel):
  sub: str
  type: str
  exp: int


def hash_password(password: str) -> str:
  return ph.hash(password)


def verify_password(password: str, hashed: str) -> bool:
  try:
    ph.verify(hashed, password)
    return True
  except Exception:
    return False


def _create_token(sub: str, token_type: str, expires_delta: timedelta) -> str:
  expire = datetime.now(timezone.utc) + expires_delta
  to_encode = {"sub": sub, "type": token_type, "exp": int(expire.timestamp())}
  return jwt.encode(to_encode, settings.jwt_secret, algorithm=settings.jwt_algorithm)


def create_token_pair(user: User) -> TokenPair:
  access = _create_token(
    sub=str(user.id),
    token_type="access",
    expires_delta=timedelta(minutes=settings.access_token_expires_min),
  )
  refresh = _create_token(
    sub=str(user.id),
    token_type="refresh",
    expires_delta=timedelta(days=settings.refresh_token_expires_days),
  )
  return TokenPair(access_token=access, refresh_token=refresh)


def decode_token(token: str, expected_type: Optional[str] = None) -> TokenPayload:
  try:
    payload = jwt.decode(token, settings.jwt_secret, algorithms=[settings.jwt_algorithm])
    data = TokenPayload(**payload)
  except JWTError:
    raise HTTPException(
      status_code=status.HTTP_401_UNAUTHORIZED,
      detail="Could not validate credentials",
    )
  if expected_type and data.type != expected_type:
    raise HTTPException(
      status_code=status.HTTP_401_UNAUTHORIZED,
      detail="Invalid token type",
    )
  return data


def get_current_user(
  token: str = Depends(oauth2_scheme), db: Session = Depends(get_db)
) -> User:
  payload = decode_token(token, expected_type="access")
  user = db.query(User).filter(User.id == int(payload.sub)).first()
  if not user or not user.is_active:
    raise HTTPException(
      status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found or inactive"
    )
  return user

