import {
  Asset,
  BASE_FEE,
  Horizon,
  Keypair,
  Memo,
  Networks,
  Operation,
  StrKey,
  TransactionBuilder,
} from '@stellar/stellar-sdk';
import type { AccountInfo, ActivityItem, AssetCode, Balance } from './types';

export const HORIZON_URL = 'https://horizon-testnet.stellar.org';
export const FRIENDBOT_URL = 'https://friendbot.stellar.org';
export const NETWORK_PASSPHRASE = Networks.TESTNET;

// Circle testnet USDC issuer. Kept as a single small asset list for the MVP.
export const USDC_ISSUER = 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5';

export interface AssetMeta {
  code: AssetCode;
  name: string;
  issuer?: string;
  color: string;
  glyph: string;
  description: string;
}

export const ASSETS: AssetMeta[] = [
  {
    code: 'XLM',
    name: 'Stellar',
    color: '#c6ff4a',
    glyph: '✦',
    description: 'Native Stellar network asset for fast, low-cost global payments.',
  },
  {
    code: 'USDC',
    name: 'USD Coin',
    issuer: USDC_ISSUER,
    color: '#6ef2c0',
    glyph: '$',
    description: 'Testnet-issued stablecoin for dollar-denominated payments.',
  },
];

export const server = new Horizon.Server(HORIZON_URL);

export function explorerTxUrl(hash: string): string {
  return `https://stellar.expert/explorer/testnet/tx/${hash}`;
}

export function explorerAccountUrl(address: string): string {
  return `https://stellar.expert/explorer/testnet/account/${address}`;
}

export function isValidAddress(address: string): boolean {
  try {
    return StrKey.isValidEd25519PublicKey(address.trim());
  } catch {
    return false;
  }
}

export function isValidSecret(secret: string): boolean {
  try {
    Keypair.fromSecret(secret.trim());
    return true;
  } catch {
    return false;
  }
}

export function assetFromCode(code: string): Asset {
  if (code === 'XLM') return Asset.native();
  const meta = ASSETS.find((a) => a.code === code);
  if (!meta?.issuer) throw new Error(`Unsupported asset: ${code}`);
  return new Asset(meta.code, meta.issuer);
}

export function assetMeta(code: string): AssetMeta {
  return (
    ASSETS.find((a) => a.code === code) ?? {
      code: code as AssetCode,
      name: code,
      color: '#94a3b8',
      glyph: code.slice(0, 1),
      description: 'Stellar asset',
    }
  );
}

export function generateWallet(): { address: string; secret: string } {
  const pair = Keypair.random();
  return { address: pair.publicKey(), secret: pair.secret() };
}

export function walletFromSecret(secret: string): { address: string; secret: string } {
  const pair = Keypair.fromSecret(secret.trim());
  return { address: pair.publicKey(), secret: pair.secret() };
}

export async function fundWithFriendbot(address: string): Promise<void> {
  const res = await fetch(`${FRIENDBOT_URL}?addr=${encodeURIComponent(address)}`);
  if (res.ok) return;
  const text = await res.text().catch(() => '');
  if (/already funded|op_already_exists|create_account_already_exists/i.test(text)) return;
  throw new Error('Friendbot could not fund this testnet account. Please try again shortly.');
}

function mapBalance(raw: any): Balance {
  if (raw.asset_type === 'native') {
    return { asset: 'XLM', code: 'XLM', amount: raw.balance };
  }
  return {
    asset: raw.asset_code,
    code: raw.asset_code,
    issuer: raw.asset_issuer,
    amount: raw.balance,
  };
}

export async function getAccountInfo(address: string): Promise<AccountInfo> {
  try {
    const account: any = await server.loadAccount(address);
    const balances = (account.balances ?? []).map(mapBalance);
    return {
      funded: true,
      balances,
      sequence: account.sequence,
      subentryCount: account.subentry_count,
      thresholds: account.thresholds,
    };
  } catch (err: any) {
    if (err?.response?.status === 404 || err?.status === 404) {
      return { funded: false, balances: [] };
    }
    throw err;
  }
}

export function balanceOf(account: AccountInfo | null, code: string): string {
  if (!account) return '0';
  const found = account.balances.find((b) => b.code === code || b.asset === code);
  return found?.amount ?? '0';
}

export async function checkNetworkStatus(): Promise<boolean> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(HORIZON_URL, { signal: controller.signal });
    clearTimeout(timer);
    return res.ok;
  } catch {
    return false;
  }
}

export interface PaymentInput {
  secret: string;
  destination: string;
  asset: string;
  amount: string;
  memo?: string;
}

export async function sendPayment(input: PaymentInput): Promise<{ hash: string; ledger?: number }> {
  const destination = input.destination.trim();
  if (!isValidAddress(destination)) throw new Error('Recipient is not a valid Stellar address.');
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) throw new Error('Enter a valid amount greater than zero.');

  const pair = Keypair.fromSecret(input.secret);
  const source = await server.loadAccount(pair.publicKey());
  const asset = assetFromCode(input.asset);

  const builder = new TransactionBuilder(source as any, {
    fee: BASE_FEE,
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(
      Operation.payment({
        destination,
        asset,
        amount: amount.toFixed(7).replace(/\.?0+$/, '') || '0',
      }),
    )
    .setTimeout(60);

  if (input.memo?.trim()) {
    builder.addMemo(Memo.text(input.memo.trim().slice(0, 28)));
  }

  const tx = builder.build();
  tx.sign(pair);

  try {
    const result: any = await server.submitTransaction(tx);
    return { hash: result.hash, ledger: result.ledger_attr ?? result.ledger };
  } catch (err: any) {
    const codes = err?.response?.data?.extras?.result_codes;
    const detail = codes?.operations?.join(', ') || codes?.transaction || err?.message || 'Transaction failed';
    throw new Error(`Stellar rejected the transaction: ${detail}`);
  }
}

function mapPaymentRecord(record: any, address: string): ActivityItem | null {
  if (record.type === 'create_account') {
    const isReceiver = record.account === address;
    return {
      id: record.id,
      hash: record.transaction_hash,
      kind: 'create',
      direction: isReceiver ? 'in' : 'out',
      amount: record.starting_balance ?? '0',
      asset: 'XLM',
      counterparty: isReceiver ? record.funder : record.account,
      createdAt: record.created_at,
      status: 'confirmed',
      source: 'horizon',
    };
  }

  if (record.type !== 'payment' && record.type !== 'path_payment_strict_send' && record.type !== 'path_payment_strict_receive') {
    return null;
  }

  const from = record.from ?? record.source_account;
  const to = record.to;
  const isOut = from === address;
  const assetCode = record.asset_type === 'native' ? 'XLM' : record.asset_code ?? 'ASSET';
  return {
    id: record.id,
    hash: record.transaction_hash,
    kind: isOut ? 'send' : 'receive',
    direction: isOut ? 'out' : 'in',
    amount: record.amount ?? '0',
    asset: assetCode,
    counterparty: isOut ? to : from,
    createdAt: record.created_at,
    status: 'confirmed',
    source: 'horizon',
  };
}

export async function fetchActivity(address: string): Promise<ActivityItem[]> {
  try {
    const page: any = await server.payments().forAccount(address).order('desc').limit(30).call();
    return (page.records ?? [])
      .map((r: any) => mapPaymentRecord(r, address))
      .filter((x: ActivityItem | null): x is ActivityItem => Boolean(x));
  } catch (err: any) {
    if (err?.response?.status === 404) return [];
    throw err;
  }
}

export interface TransactionDetails {
  hash: string;
  ledger?: number;
  createdAt: string;
  fee?: string;
  memo?: string;
  successful: boolean;
  sourceAccount: string;
  operations: ActivityItem[];
}

export async function fetchTransactionDetails(hash: string, address?: string): Promise<TransactionDetails | null> {
  try {
    const tx: any = await server.transactions().transaction(hash).call();
    let operations: ActivityItem[] = [];
    try {
      const ops: any = await server.operations().forTransaction(hash).limit(50).call();
      operations = (ops.records ?? [])
        .map((r: any) => {
          if (!address) return null;
          if (r.type === 'payment') {
            const isOut = r.from === address;
            return {
              id: r.id,
              hash,
              kind: isOut ? 'send' : 'receive',
              direction: isOut ? 'out' : 'in',
              amount: r.amount ?? '0',
              asset: r.asset_type === 'native' ? 'XLM' : r.asset_code ?? 'ASSET',
              counterparty: isOut ? r.to : r.from,
              createdAt: r.created_at ?? tx.created_at,
              status: 'confirmed',
              source: 'horizon',
            } as ActivityItem;
          }
          if (r.type === 'create_account' && address) {
            const isReceiver = r.account === address;
            return {
              id: r.id,
              hash,
              kind: 'create',
              direction: isReceiver ? 'in' : 'out',
              amount: r.starting_balance ?? '0',
              asset: 'XLM',
              counterparty: isReceiver ? r.funder : r.account,
              createdAt: r.created_at ?? tx.created_at,
              status: 'confirmed',
              source: 'horizon',
            } as ActivityItem;
          }
          return null;
        })
        .filter(Boolean);
    } catch {
      operations = [];
    }

    return {
      hash,
      ledger: tx.ledger_attr ?? tx.ledger,
      createdAt: tx.created_at,
      fee: tx.fee_charged ? String(Number(tx.fee_charged) / 1e7) : undefined,
      memo: tx.memo_type === 'text' ? tx.memo : undefined,
      successful: tx.successful !== false,
      sourceAccount: tx.source_account,
      operations,
    };
  } catch {
    return null;
  }
}

export function networkFeeXlm(): string {
  return '0.00001';
}
