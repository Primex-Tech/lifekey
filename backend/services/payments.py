from models import PaymentRequest, Transaction, iso


def serialize_payment_request(row: PaymentRequest) -> dict:
    return {
        "request_id": row.request_id,
        "wallet_id": row.wallet_id,
        "merchant_name": row.merchant_name,
        "merchant_address": row.merchant_address,
        "amount": row.amount,
        "asset": row.asset,
        "memo": row.memo,
        "status": row.status,
        "created_at": iso(row.created_at),
    }


def serialize_transaction(row: Transaction) -> dict:
    return {
        "id": row.id,
        "wallet_id": row.wallet_id,
        "transaction_hash": row.transaction_hash,
        "amount": row.amount,
        "asset": row.asset,
        "direction": row.direction,
        "counterparty": row.counterparty,
        "status": row.status,
        "memo": row.memo,
        "created_at": iso(row.created_at),
    }
