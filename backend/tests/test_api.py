import os

os.environ.setdefault("DATABASE_URL", "sqlite:///./test_lifekey.db")
os.environ.setdefault("RP_ID", "localhost")
os.environ.setdefault("EXPECTED_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173")

import pytest
from fastapi.testclient import TestClient

from database import Base, engine
from main import app

ADDRESS = "G" + "A" * 55
OTHER_ADDRESS = "G" + "B" * 55


@pytest.fixture()
def client():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    with TestClient(app) as test_client:
        yield test_client
    Base.metadata.drop_all(bind=engine)


def make_wallet(client: TestClient) -> dict:
    response = client.post("/api/wallets", json={"stellar_address": ADDRESS})
    assert response.status_code == 200, response.text
    return response.json()


def test_health(client: TestClient):
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_wallet_registration_is_idempotent(client: TestClient):
    first = make_wallet(client)
    second = client.post("/api/wallets", json={"stellar_address": ADDRESS}).json()
    assert first["wallet_id"] == second["wallet_id"]
    assert first["stellar_address"] == ADDRESS
    assert first["created_at"].endswith("Z")


def test_wallet_rejects_invalid_address(client: TestClient):
    response = client.post("/api/wallets", json={"stellar_address": "not-a-stellar-address"})
    assert response.status_code == 422


def test_passkey_registration_options(client: TestClient):
    wallet = make_wallet(client)
    response = client.post(
        "/api/passkeys/register/options",
        json={"wallet_id": wallet["wallet_id"], "device_name": "Test browser"},
    )
    assert response.status_code == 200, response.text
    options = response.json()["options"]
    assert options["rp"]["id"] == "localhost"
    assert options["challenge"]
    assert options["user"]["name"].startswith("lifekey-")

    login = client.post("/api/passkeys/login/options", json={"wallet_id": wallet["wallet_id"]})
    assert login.status_code == 400


def test_qr_session_approval_and_revocation(client: TestClient):
    wallet = make_wallet(client)
    created = client.post(
        "/api/sessions/qr",
        json={"wallet_id": wallet["wallet_id"], "device_name": "Firefox on Linux"},
    )
    assert created.status_code == 200, created.text
    session = created.json()
    assert session["status"] == "pending"
    assert len(session["code"]) == 6
    assert "mode=approve" in session["qr_payload"]
    assert session["session_token"] is None
    assert session["expires_at"].endswith("Z")

    wrong = client.post(f"/api/sessions/qr/{session['session_id']}/approve", json={"code": "WRONG1"})
    assert wrong.status_code == 400

    approved = client.post(
        f"/api/sessions/qr/{session['session_id']}/approve",
        json={"code": session["code"], "approver_device": "Test phone"},
    )
    assert approved.status_code == 200, approved.text
    approved_body = approved.json()
    assert approved_body["status"] == "approved"
    token = approved_body["session_token"]
    assert token

    polled = client.get(f"/api/sessions/qr/{session['session_id']}")
    assert polled.status_code == 200
    assert polled.json()["session_token"] == token

    me = client.get("/api/sessions/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["scope"] == "restricted"

    devices = client.get(f"/api/wallets/{wallet['wallet_id']}/devices").json()
    assert len(devices) == 1
    assert devices[0]["device_name"] == "Firefox on Linux"
    device_id = devices[0]["device_id"]

    revoked = client.delete(f"/api/devices/{device_id}")
    assert revoked.status_code == 200
    assert revoked.json()["ok"] is True

    me_after = client.get("/api/sessions/me", headers={"Authorization": f"Bearer {token}"})
    assert me_after.status_code == 401

    devices_after = client.get(f"/api/wallets/{wallet['wallet_id']}/devices").json()
    assert devices_after[0]["status"] == "revoked"


def test_encrypted_backup_roundtrip(client: TestClient):
    wallet = make_wallet(client)
    blob = {
        "version": 1,
        "kdf": "PBKDF2-SHA256",
        "iterations": 210000,
        "salt": "c2FsdA==",
        "iv": "aXY=",
        "ciphertext": "Y2lwaGVydGV4dA==",
        "createdAt": "2026-01-01T00:00:00.000Z",
        "address": ADDRESS,
    }
    saved = client.put(
        f"/api/wallets/{wallet['wallet_id']}/backup",
        json={"encrypted_blob": blob, "version": 1},
    )
    assert saved.status_code == 200, saved.text
    fetched = client.get(f"/api/wallets/{wallet['wallet_id']}/backup")
    assert fetched.status_code == 200
    assert fetched.json()["encrypted_blob"] == blob
    assert fetched.json()["version"] == 1


def test_payment_request_and_transaction_tracking(client: TestClient):
    wallet = make_wallet(client)
    request = client.post(
        "/api/payment-requests",
        json={
            "wallet_id": wallet["wallet_id"],
            "merchant_name": "Orbit Cafe",
            "merchant_address": OTHER_ADDRESS,
            "amount": 12.5,
            "asset": "XLM",
            "memo": "Order #1042",
        },
    )
    assert request.status_code == 200, request.text
    request_body = request.json()
    assert request_body["status"] == "open"
    assert request_body["request_id"].startswith("req_")

    fetched = client.get(f"/api/payment-requests/{request_body['request_id']}")
    assert fetched.status_code == 200
    assert fetched.json()["merchant_name"] == "Orbit Cafe"

    tx_payload = {
        "wallet_id": wallet["wallet_id"],
        "transaction_hash": "a" * 64,
        "amount": 12.5,
        "asset": "XLM",
        "direction": "out",
        "counterparty": OTHER_ADDRESS,
        "status": "confirmed",
        "memo": "Order #1042",
    }
    saved = client.post("/api/transactions", json=tx_payload)
    assert saved.status_code == 200, saved.text
    duplicate = client.post("/api/transactions", json=tx_payload)
    assert duplicate.status_code == 200
    assert duplicate.json()["id"] == saved.json()["id"]

    listed = client.get(f"/api/wallets/{wallet['wallet_id']}/transactions")
    assert listed.status_code == 200
    assert len(listed.json()) == 1
    assert listed.json()[0]["transaction_hash"] == "a" * 64


def test_unknown_wallet_returns_404(client: TestClient):
    response = client.get("/api/wallets/wal_missing/devices")
    assert response.status_code == 404
    backup = client.get("/api/wallets/wal_missing/backup")
    assert backup.status_code == 404
