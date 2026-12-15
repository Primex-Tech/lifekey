from contextlib import asynccontextmanager
from datetime import timedelta
import re
import uuid

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, update
from sqlalchemy.orm import Session as DbSession

from config import settings
from database import get_db, init_db
from models import (
    Backup,
    Credential,
    Device,
    PaymentRequest,
    Session,
    Transaction,
    Wallet,
    iso,
    utcnow,
)
from schemas import (
    BackupIn,
    BackupOut,
    DeviceOut,
    PasskeyLoginOptionsIn,
    PasskeyLoginVerifyIn,
    PasskeyRegisterOptionsIn,
    PasskeyRegisterVerifyIn,
    PaymentRequestIn,
    PaymentRequestOut,
    QrSessionApprove,
    QrSessionCreate,
    QrSessionOut,
    TransactionIn,
    TransactionOut,
    WalletCreate,
    WalletOut,
)
from services import passkeys, stellar
from services.payments import serialize_payment_request, serialize_transaction
from services.sessions import (
    approve_qr_session,
    create_qr_session,
    get_session_by_token,
    is_session_valid,
    qr_payload,
    refresh_qr_status,
)

ADDRESS_RE = re.compile(r"^G[A-Z2-7]{55}$")


@asynccontextmanager
async def lifespan(_: FastAPI):
    init_db()
    yield


app = FastAPI(
    title=settings.app_name,
    version="0.1.0",
    description="Coordination backend for LIFEKEY. It never receives raw private signing keys.",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def wallet_out(wallet: Wallet) -> dict:
    return {
        "wallet_id": wallet.wallet_id,
        "stellar_address": wallet.stellar_address,
        "created_at": iso(wallet.created_at),
    }


def device_out(device: Device) -> dict:
    return {
        "device_id": device.device_id,
        "wallet_id": device.wallet_id,
        "device_name": device.device_name,
        "status": device.status,
        "created_at": iso(device.created_at),
        "last_seen_at": iso(device.last_seen_at),
    }


def backup_out(row: Backup) -> dict:
    return {
        "backup_id": row.backup_id,
        "wallet_id": row.wallet_id,
        "encrypted_blob": row.encrypted_blob,
        "version": row.version,
        "created_at": iso(row.created_at),
        "updated_at": iso(row.updated_at),
    }


def qr_out(session: Session) -> dict:
    return {
        "session_id": session.session_id,
        "wallet_id": session.wallet_id,
        "code": session.code or "",
        "status": session.status,
        "expires_at": iso(session.expires_at),
        "device_name": session.device_name,
        "qr_payload": qr_payload(session),
        "scope": session.scope,
        "session_token": session.token_plain if session.status == "approved" else None,
    }


def require_wallet(db: DbSession, wallet_id: str) -> Wallet:
    wallet = db.get(Wallet, wallet_id)
    if wallet is None:
        raise HTTPException(status_code=404, detail="Wallet not found.")
    return wallet


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "service": settings.app_name, "environment": settings.environment}


# ---------------------------------------------------------------------------
# Wallets
# ---------------------------------------------------------------------------
@app.post("/api/wallets", response_model=WalletOut)
def create_wallet(payload: WalletCreate, db: DbSession = Depends(get_db)) -> dict:
    existing = db.scalar(select(Wallet).where(Wallet.stellar_address == payload.stellar_address))
    if existing:
        return wallet_out(existing)

    wallet = Wallet(wallet_id=f"wal_{uuid.uuid4().hex[:24]}", stellar_address=payload.stellar_address)
    db.add(wallet)
    db.commit()
    db.refresh(wallet)
    return wallet_out(wallet)


@app.get("/api/wallets/{wallet_id}", response_model=WalletOut)
def get_wallet(wallet_id: str, db: DbSession = Depends(get_db)) -> dict:
    return wallet_out(require_wallet(db, wallet_id))


# ---------------------------------------------------------------------------
# Passkeys / WebAuthn
# ---------------------------------------------------------------------------
@app.post("/api/passkeys/register/options")
def passkey_register_options(payload: PasskeyRegisterOptionsIn, db: DbSession = Depends(get_db)) -> dict:
    wallet = require_wallet(db, payload.wallet_id)
    try:
        options = passkeys.begin_registration(db, wallet, payload.device_name)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"options": options}


@app.post("/api/passkeys/register/verify")
def passkey_register_verify(payload: PasskeyRegisterVerifyIn, db: DbSession = Depends(get_db)) -> dict:
    wallet = require_wallet(db, payload.wallet_id)
    try:
        credential, device, token = passkeys.finish_registration(
            db, wallet, payload.credential, payload.device_name
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {
        "credential_id": credential.credential_id,
        "device_id": device.device_id,
        "session_token": token,
    }


@app.post("/api/passkeys/login/options")
def passkey_login_options(payload: PasskeyLoginOptionsIn, db: DbSession = Depends(get_db)) -> dict:
    wallet = require_wallet(db, payload.wallet_id)
    try:
        options = passkeys.begin_authentication(db, wallet)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"options": options}


@app.post("/api/passkeys/login/verify")
def passkey_login_verify(payload: PasskeyLoginVerifyIn, db: DbSession = Depends(get_db)) -> dict:
    wallet = require_wallet(db, payload.wallet_id)
    try:
        device_id, token = passkeys.finish_authentication(db, wallet, payload.credential)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return {"device_id": device_id, "session_token": token}


# ---------------------------------------------------------------------------
# Devices
# ---------------------------------------------------------------------------
@app.get("/api/wallets/{wallet_id}/devices", response_model=list[DeviceOut])
def list_devices(wallet_id: str, db: DbSession = Depends(get_db)) -> list[dict]:
    require_wallet(db, wallet_id)
    devices = db.scalars(
        select(Device).where(Device.wallet_id == wallet_id).order_by(Device.created_at.desc())
    ).all()
    return [device_out(d) for d in devices]


@app.delete("/api/devices/{device_id}")
def revoke_device(device_id: str, db: DbSession = Depends(get_db)) -> dict:
    device = db.get(Device, device_id)
    if device is None:
        raise HTTPException(status_code=404, detail="Device not found.")
    device.status = "revoked"
    db.execute(
        update(Session)
        .where(Session.device_id == device_id, Session.status.in_(["active", "approved", "pending"]))
        .values(status="revoked")
    )
    db.commit()
    return {"ok": True, "device_id": device_id, "status": "revoked"}


# ---------------------------------------------------------------------------
# Sessions / QR cross-device access
# ---------------------------------------------------------------------------
@app.get("/api/sessions/me")
def session_me(authorization: str | None = Header(default=None), db: DbSession = Depends(get_db)) -> dict:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing bearer session token.")
    token = authorization.split(" ", 1)[1].strip()
    session = get_session_by_token(db, token)
    if session is None or not is_session_valid(session):
        raise HTTPException(status_code=401, detail="Session is invalid or expired.")
    return {
        "session_id": session.session_id,
        "wallet_id": session.wallet_id,
        "device_id": session.device_id,
        "scope": session.scope,
        "expires_at": iso(session.expires_at),
    }


@app.post("/api/sessions/qr", response_model=QrSessionOut)
def create_qr(payload: QrSessionCreate, db: DbSession = Depends(get_db)) -> dict:
    require_wallet(db, payload.wallet_id)
    session = create_qr_session(db, payload.wallet_id, payload.device_name)
    return qr_out(session)


@app.get("/api/sessions/qr/{session_id}", response_model=QrSessionOut)
def get_qr(session_id: str, db: DbSession = Depends(get_db)) -> dict:
    session = db.get(Session, session_id)
    if session is None or session.code is None:
        raise HTTPException(status_code=404, detail="QR session not found.")
    refresh_qr_status(db, session)
    return qr_out(session)


@app.post("/api/sessions/qr/{session_id}/approve", response_model=QrSessionOut)
def approve_qr(session_id: str, payload: QrSessionApprove, db: DbSession = Depends(get_db)) -> dict:
    session = db.get(Session, session_id)
    if session is None or session.code is None:
        raise HTTPException(status_code=404, detail="QR session not found.")
    try:
        approve_qr_session(
            db,
            session,
            approver_device=payload.approver_device,
            device_name=payload.device_name,
            code=payload.code,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return qr_out(session)


# ---------------------------------------------------------------------------
# Encrypted backups
# ---------------------------------------------------------------------------
@app.put("/api/wallets/{wallet_id}/backup", response_model=BackupOut)
def save_backup(wallet_id: str, payload: BackupIn, db: DbSession = Depends(get_db)) -> dict:
    require_wallet(db, wallet_id)
    row = Backup(
        backup_id=f"bkp_{uuid.uuid4().hex[:24]}",
        wallet_id=wallet_id,
        encrypted_blob=payload.encrypted_blob,
        version=payload.version,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return backup_out(row)


@app.get("/api/wallets/{wallet_id}/backup", response_model=BackupOut)
def get_backup(wallet_id: str, db: DbSession = Depends(get_db)) -> dict:
    require_wallet(db, wallet_id)
    row = db.scalar(
        select(Backup).where(Backup.wallet_id == wallet_id).order_by(Backup.created_at.desc()).limit(1)
    )
    if row is None:
        raise HTTPException(status_code=404, detail="No backup found for this wallet.")
    return backup_out(row)


# ---------------------------------------------------------------------------
# Payment requests
# ---------------------------------------------------------------------------
@app.post("/api/payment-requests", response_model=PaymentRequestOut)
def create_payment_request(payload: PaymentRequestIn, db: DbSession = Depends(get_db)) -> dict:
    if payload.wallet_id:
        require_wallet(db, payload.wallet_id)
    row = PaymentRequest(
        request_id=f"req_{uuid.uuid4().hex[:20]}",
        wallet_id=payload.wallet_id,
        merchant_name=payload.merchant_name,
        merchant_address=payload.merchant_address,
        amount=payload.amount,
        asset=payload.asset,
        memo=payload.memo,
        status="open",
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return serialize_payment_request(row)


@app.get("/api/payment-requests/{request_id}", response_model=PaymentRequestOut)
def get_payment_request(request_id: str, db: DbSession = Depends(get_db)) -> dict:
    row = db.get(PaymentRequest, request_id)
    if row is None:
        raise HTTPException(status_code=404, detail="Payment request not found.")
    return serialize_payment_request(row)


# ---------------------------------------------------------------------------
# Transactions
# ---------------------------------------------------------------------------
@app.post("/api/transactions", response_model=TransactionOut)
def save_transaction(payload: TransactionIn, db: DbSession = Depends(get_db)) -> dict:
    require_wallet(db, payload.wallet_id)
    existing = db.scalar(
        select(Transaction).where(
            Transaction.wallet_id == payload.wallet_id,
            Transaction.transaction_hash == payload.transaction_hash,
        )
    )
    if existing:
        return serialize_transaction(existing)
    row = Transaction(
        id=f"tx_{uuid.uuid4().hex[:24]}",
        wallet_id=payload.wallet_id,
        transaction_hash=payload.transaction_hash,
        amount=payload.amount,
        asset=payload.asset,
        direction=payload.direction,
        counterparty=payload.counterparty,
        status=payload.status,
        memo=payload.memo,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return serialize_transaction(row)


@app.get("/api/wallets/{wallet_id}/transactions", response_model=list[TransactionOut])
def list_transactions(wallet_id: str, db: DbSession = Depends(get_db)) -> list[dict]:
    require_wallet(db, wallet_id)
    rows = db.scalars(
        select(Transaction)
        .where(Transaction.wallet_id == wallet_id)
        .order_by(Transaction.created_at.desc())
        .limit(100)
    ).all()
    return [serialize_transaction(r) for r in rows]


# ---------------------------------------------------------------------------
# Stellar read-only proxy
# ---------------------------------------------------------------------------
@app.get("/api/stellar/account/{address}")
async def stellar_account(address: str) -> dict:
    if not ADDRESS_RE.match(address):
        raise HTTPException(status_code=400, detail="Invalid Stellar address.")
    try:
        return await stellar.horizon_get(f"/accounts/{address}")
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code == 404:
            raise HTTPException(status_code=404, detail="Account not found on Stellar Testnet.") from exc
        raise HTTPException(status_code=502, detail="Stellar Horizon returned an error.") from exc
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Stellar Horizon is unreachable.") from exc


@app.get("/api/stellar/transaction/{tx_hash}")
async def stellar_transaction(tx_hash: str) -> dict:
    if not re.match(r"^[a-fA-F0-9]{64}$", tx_hash):
        raise HTTPException(status_code=400, detail="Invalid transaction hash.")
    try:
        return await stellar.horizon_get(f"/transactions/{tx_hash}")
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code == 404:
            raise HTTPException(status_code=404, detail="Transaction not found.") from exc
        raise HTTPException(status_code=502, detail="Stellar Horizon returned an error.") from exc
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=503, detail="Stellar Horizon is unreachable.") from exc
