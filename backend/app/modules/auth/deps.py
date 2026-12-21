"""`require_admin` dependency: protects every /admin route."""
import uuid
from typing import Annotated

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.security import decode_access_token
from app.modules.auth.models import AdminUser

# HTTPBearer makes Scalar show a "Bearer token" field for authenticated requests.
bearer = HTTPBearer(auto_error=False, description="Paste the access_token from POST /api/v1/auth/login")

_UNAUTHORIZED = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Not authenticated",
    headers={"WWW-Authenticate": "Bearer"},
)


def require_admin(
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
    db: Annotated[Session, Depends(get_db)],
) -> AdminUser:
    if credentials is None:
        raise _UNAUTHORIZED
    try:
        payload = decode_access_token(credentials.credentials)
        admin_id = uuid.UUID(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise _UNAUTHORIZED from None
    if payload.get("scope") != "admin":
        raise _UNAUTHORIZED
    admin = db.get(AdminUser, admin_id)
    if admin is None:
        raise _UNAUTHORIZED
    return admin


AdminDep = Annotated[AdminUser, Depends(require_admin)]
DbDep = Annotated[Session, Depends(get_db)]
