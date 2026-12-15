import hashlib
import secrets
import uuid
from datetime import timedelta

from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession

from config import settings
from models import Device, Session, utcnow


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def create_session(
    db: DbSession,
    wallet_id: str,
    device_id: str | None,
    scope: str = "full",
    ttl_seconds: int | None = None,
) -> tuple[Session, str]:
    token = secrets.token_urlsafe(32)
    session = Session(
        session_id=f"sess_{uuid.uuid4().hex[:24]}",
        wallet_id=wallet_id,
        device_id=device_id,
        token_hash=hash_token(token),
        token_plain=None,
        scope=scope,
        status="active",
        expires_at=utcnow() + timedelta(seconds=ttl_seconds or settings.session_ttl_seconds),
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return session, token


def get_session_by_token(db: DbSession, token: str) -> Session | None:
    if not token:
        return None
    return db.scalar(select(Session).where(Session.token_hash == hash_token(token)))


def is_session_valid(session: Session) -> bool:
    return session.status in ("active", "approved") and session.expires_at > utcnow()


def create_device(db: DbSession, wallet_id: str, device_name: str) -> Device:
    device = Device(
        device_id=f"dev_{uuid.uuid4().hex[:24]}",
        wallet_id=wallet_id,
        device_name=device_name or "Authorized device",
        status="active",
    )
    db.add(device)
    db.commit()
    db.refresh(device)
    return device


def create_qr_session(db: DbSession, wallet_id: str, device_name: str) -> Session:
    alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    code = "".join(secrets.choice(alphabet) for _ in range(6))
    session = Session(
        session_id=f"qr_{uuid.uuid4().hex[:24]}",
        wallet_id=wallet_id,
        device_id=None,
        token_hash=None,
        token_plain=None,
        scope="restricted",
        status="pending",
        code=code,
        device_name=device_name or "New browser",
        expires_at=utcnow() + timedelta(seconds=settings.qr_session_ttl_seconds),
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


def refresh_qr_status(db: DbSession, session: Session) -> Session:
    if session.status == "pending" and session.expires_at <= utcnow():
        session.status = "expired"
        db.commit()
        db.refresh(session)
    return session


def qr_payload(session: Session) -> str:
    base = settings.cors_origins[0] if settings.cors_origins else "http://localhost:5173"
    return f"{base.rstrip('/')}/device-access?mode=approve&session={session.session_id}&code={session.code}"


def approve_qr_session(
    db: DbSession,
    session: Session,
    approver_device: str | None = None,
    device_name: str | None = None,
    code: str | None = None,
) -> Session:
    refresh_qr_status(db, session)
    if session.status != "pending":
        raise ValueError(f"Session is not pending (status: {session.status}).")
    if code and session.code and code.strip().upper() != session.code.upper():
        raise ValueError("One-time code does not match this request.")

    new_device = create_device(db, session.wallet_id, device_name or session.device_name or "New browser")
    token = secrets.token_urlsafe(32)
    session.device_id = new_device.device_id
    session.token_hash = hash_token(token)
    session.token_plain = token
    session.status = "approved"
    session.approver_device = approver_device
    db.commit()
    db.refresh(session)
    return session
