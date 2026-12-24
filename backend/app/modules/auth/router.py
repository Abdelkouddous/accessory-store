from fastapi import APIRouter, HTTPException, Request, status
from sqlalchemy import select

from app.core.config import get_settings
from app.core.ratelimit import RateLimiter, client_key
from app.core.security import create_access_token, verify_password
from app.modules.auth.deps import AdminDep, DbDep
from app.modules.auth.models import AdminUser
from app.modules.auth.schemas import AdminOut, LoginRequest, TokenResponse

router = APIRouter(prefix="/auth", tags=["Auth"])
login_limiter = RateLimiter(get_settings().login_attempts_per_15_min, 15 * 60)


@router.post(
    "/login",
    response_model=TokenResponse,
    summary="Admin login",
    responses={429: {"description": "Too many failed attempts; see Retry-After"}},
)
def login(body: LoginRequest, request: Request, db: DbDep) -> TokenResponse:
    """Exchange the admin email and password for a bearer token (used by the dashboard)."""
    key = client_key(request)
    login_limiter.hit(key)  # counted before the check, so parallel guesses can't slip through
    admin = db.scalar(select(AdminUser).where(AdminUser.email == body.email.lower()))
    # Same error for unknown email and wrong password, so emails can't be probed.
    if admin is None or not verify_password(body.password, admin.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid email or password")
    login_limiter.reset(key)
    token, expires_in = create_access_token(str(admin.id))
    return TokenResponse(access_token=token, expires_in=expires_in)


@router.get("/me", response_model=AdminOut, summary="Current admin")
def me(admin: AdminDep) -> AdminUser:
    return admin
