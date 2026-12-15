import base64
import json
import time
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session as DbSession
from webauthn import (
    base64url_to_bytes,
    generate_authentication_options,
    generate_registration_options,
    options_to_json,
    verify_authentication_response,
    verify_registration_response,
)
from webauthn.helpers.structs import (
    AuthenticatorSelectionCriteria,
    PublicKeyCredentialDescriptor,
    ResidentKeyRequirement,
    UserVerificationRequirement,
)

from config import settings
from models import Credential, Device, Wallet, utcnow
from services.sessions import create_device, create_session

# Short-lived ceremony challenges, keyed by wallet_id.
_REGISTRATION_CHALLENGES: dict[str, tuple[bytes, float]] = {}
_LOGIN_CHALLENGES: dict[str, tuple[bytes, float]] = {}
CHALLENGE_TTL_SECONDS = 300


def _b64url(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode("ascii")


def _store(target: dict[str, tuple[bytes, float]], wallet_id: str, challenge: bytes) -> None:
    now = time.time()
    for key in [k for k, (_, exp) in target.items() if exp < now]:
        target.pop(key, None)
    target[wallet_id] = (challenge, now + CHALLENGE_TTL_SECONDS)


def _pop(target: dict[str, tuple[bytes, float]], wallet_id: str) -> bytes | None:
    entry = target.pop(wallet_id, None)
    if not entry:
        return None
    challenge, expires = entry
    if expires < time.time():
        return None
    return challenge


def begin_registration(db: DbSession, wallet: Wallet, device_name: str) -> dict[str, Any]:
    existing = db.scalars(
        select(Credential).where(Credential.wallet_id == wallet.wallet_id, Credential.status == "active")
    ).all()
    exclude = []
    for credential in existing:
        try:
            exclude.append(PublicKeyCredentialDescriptor(id=base64url_to_bytes(credential.credential_id)))
        except Exception:
            continue

    options = generate_registration_options(
        rp_id=settings.rp_id,
        rp_name=settings.rp_name,
        user_id=wallet.wallet_id.encode("utf-8"),
        user_name=f"lifekey-{wallet.stellar_address[:10]}",
        user_display_name="LIFEKEY Wallet",
        timeout=60000,
        authenticator_selection=AuthenticatorSelectionCriteria(
            resident_key=ResidentKeyRequirement.PREFERRED,
            user_verification=UserVerificationRequirement.PREFERRED,
        ),
        exclude_credentials=exclude or None,
    )
    _store(_REGISTRATION_CHALLENGES, wallet.wallet_id, options.challenge)
    return json.loads(options_to_json(options))


def finish_registration(
    db: DbSession, wallet: Wallet, credential: dict[str, Any], device_name: str
) -> tuple[Credential, Device, str]:
    challenge = _pop(_REGISTRATION_CHALLENGES, wallet.wallet_id)
    if not challenge:
        raise ValueError("Registration ceremony expired or was not started. Request new options and try again.")

    try:
        verified = verify_registration_response(
            credential=credential,
            expected_challenge=challenge,
            expected_rp_id=settings.rp_id,
            expected_origin=settings.webauthn_origins,
            require_user_verification=False,
        )
    except Exception as exc:  # noqa: BLE001
        raise ValueError(f"Passkey registration could not be verified: {exc}") from exc

    credential_id = credential.get("id") or _b64url(verified.credential_id)
    transports = credential.get("response", {}).get("transports") or credential.get("transports")

    row = db.get(Credential, credential_id)
    if row is None:
        row = Credential(
            credential_id=credential_id,
            wallet_id=wallet.wallet_id,
            public_key=_b64url(verified.credential_public_key),
            sign_count=verified.sign_count,
            transports=",".join(transports) if isinstance(transports, list) else transports,
            status="active",
        )
        db.add(row)
    else:
        row.public_key = _b64url(verified.credential_public_key)
        row.sign_count = verified.sign_count
        row.status = "active"
    db.commit()
    db.refresh(row)

    device = create_device(db, wallet.wallet_id, device_name or "This device")
    session, token = create_session(db, wallet.wallet_id, device.device_id, scope="full")
    return row, device, token


def begin_authentication(db: DbSession, wallet: Wallet) -> dict[str, Any]:
    credentials = db.scalars(
        select(Credential).where(Credential.wallet_id == wallet.wallet_id, Credential.status == "active")
    ).all()
    if not credentials:
        raise ValueError("No passkey is registered for this wallet yet.")

    allow_credentials = []
    for credential in credentials:
        try:
            allow_credentials.append(PublicKeyCredentialDescriptor(id=base64url_to_bytes(credential.credential_id)))
        except Exception:
            continue

    options = generate_authentication_options(
        rp_id=settings.rp_id,
        timeout=60000,
        allow_credentials=allow_credentials or None,
        user_verification=UserVerificationRequirement.PREFERRED,
    )
    _store(_LOGIN_CHALLENGES, wallet.wallet_id, options.challenge)
    return json.loads(options_to_json(options))


def finish_authentication(
    db: DbSession, wallet: Wallet, credential: dict[str, Any]
) -> tuple[str, str]:
    challenge = _pop(_LOGIN_CHALLENGES, wallet.wallet_id)
    if not challenge:
        raise ValueError("Authentication ceremony expired or was not started. Request new options and try again.")

    credential_id = credential.get("id", "")
    row = db.get(Credential, credential_id)
    if row is None or row.wallet_id != wallet.wallet_id or row.status != "active":
        raise ValueError("Credential is not registered for this wallet.")

    try:
        verified = verify_authentication_response(
            credential=credential,
            expected_challenge=challenge,
            expected_rp_id=settings.rp_id,
            expected_origin=settings.webauthn_origins,
            credential_public_key=base64url_to_bytes(row.public_key),
            credential_current_sign_count=row.sign_count,
            require_user_verification=False,
        )
    except Exception as exc:  # noqa: BLE001
        raise ValueError(f"Passkey assertion could not be verified: {exc}") from exc

    row.sign_count = verified.new_sign_count
    db.commit()

    device = db.scalar(
        select(Device).where(Device.wallet_id == wallet.wallet_id, Device.status == "active").order_by(Device.created_at.asc())
    )
    if device is None:
        device = create_device(db, wallet.wallet_id, "Passkey device")
    device.last_seen_at = utcnow()
    db.commit()

    session, token = create_session(db, wallet.wallet_id, device.device_id, scope="full")
    return device.device_id, token
