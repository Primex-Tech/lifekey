from typing import Any

from pydantic import BaseModel, Field


class WalletCreate(BaseModel):
    stellar_address: str = Field(min_length=56, max_length=56, pattern=r"^G[A-Z2-7]{55}$")


class WalletOut(BaseModel):
    wallet_id: str
    stellar_address: str
    created_at: str


class DeviceOut(BaseModel):
    device_id: str
    wallet_id: str
    device_name: str
    status: str
    created_at: str
    last_seen_at: str


class PasskeyRegisterOptionsIn(BaseModel):
    wallet_id: str
    device_name: str = "This device"


class PasskeyRegisterVerifyIn(BaseModel):
    wallet_id: str
    device_name: str = "This device"
    credential: dict[str, Any]


class PasskeyLoginOptionsIn(BaseModel):
    wallet_id: str


class PasskeyLoginVerifyIn(BaseModel):
    wallet_id: str
    credential: dict[str, Any]


class BackupIn(BaseModel):
    encrypted_blob: dict[str, Any]
    version: int = 1


class BackupOut(BaseModel):
    backup_id: str
    wallet_id: str
    encrypted_blob: dict[str, Any]
    version: int
    created_at: str
    updated_at: str


class QrSessionCreate(BaseModel):
    wallet_id: str
    device_name: str = "New browser"


class QrSessionApprove(BaseModel):
    approver_device: str | None = None
    device_name: str | None = None
    code: str | None = None


class QrSessionOut(BaseModel):
    session_id: str
    wallet_id: str
    code: str
    status: str
    expires_at: str
    device_name: str | None = None
    qr_payload: str
    scope: str = "restricted"
    session_token: str | None = None


class PaymentRequestIn(BaseModel):
    wallet_id: str | None = None
    merchant_name: str = Field(min_length=1, max_length=160)
    merchant_address: str = Field(min_length=56, max_length=56, pattern=r"^G[A-Z2-7]{55}$")
    amount: float = Field(gt=0)
    asset: str = Field(default="XLM", pattern=r"^[A-Z0-9]{1,12}$")
    memo: str | None = Field(default=None, max_length=64)


class PaymentRequestOut(BaseModel):
    request_id: str
    wallet_id: str | None
    merchant_name: str
    merchant_address: str
    amount: float
    asset: str
    memo: str | None
    status: str
    created_at: str


class TransactionIn(BaseModel):
    wallet_id: str
    transaction_hash: str = Field(min_length=8, max_length=128)
    amount: float = Field(ge=0)
    asset: str = Field(default="XLM", pattern=r"^[A-Z0-9]{1,12}$")
    direction: str = Field(default="out", pattern=r"^(in|out)$")
    counterparty: str | None = None
    status: str = Field(default="confirmed", pattern=r"^(pending|confirmed|failed)$")
    memo: str | None = Field(default=None, max_length=64)


class TransactionOut(BaseModel):
    id: str
    wallet_id: str
    transaction_hash: str
    amount: float
    asset: str
    direction: str
    counterparty: str | None
    status: str
    memo: str | None
    created_at: str
