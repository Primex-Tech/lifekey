import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { api } from '../lib/api';
import { decryptWallet } from '../lib/backup';
import {
  checkNetworkStatus,
  fetchActivity,
  getAccountInfo,
} from '../lib/stellar';
import type {
  AccountInfo,
  ActivityItem,
  BackupState,
  DeviceRecord,
  Wallet,
} from '../lib/types';

const STORAGE_KEY = 'lifekey.state.v1';

interface PersistedState {
  wallet: Wallet | null;
  backup: BackupState | null;
  devices: DeviceRecord[];
  localTransactions: ActivityItem[];
}

const DEFAULT_STATE: PersistedState = {
  wallet: null,
  backup: null,
  devices: [],
  localTransactions: [],
};

function loadState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw);
    return {
      wallet: parsed.wallet ?? null,
      backup: parsed.backup ?? null,
      devices: Array.isArray(parsed.devices) ? parsed.devices : [],
      localTransactions: Array.isArray(parsed.localTransactions) ? parsed.localTransactions : [],
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export function detectDeviceName(): string {
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /Chrome\//.test(ua) && !/Edg\//.test(ua)
      ? 'Chrome'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Safari\//.test(ua)
          ? 'Safari'
          : 'Browser';
  const os = /Windows/.test(ua) ? 'Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : 'Device';
  return `${browser} on ${os}`;
}

function mergeActivity(remote: ActivityItem[], local: ActivityItem[]): ActivityItem[] {
  const seen = new Set(remote.map((t) => t.hash));
  const merged = [...remote, ...local.filter((t) => !seen.has(t.hash))];
  return merged.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

interface WalletContextValue {
  wallet: Wallet | null;
  account: AccountInfo | null;
  accountLoading: boolean;
  accountError: string | null;
  refreshAccount: () => Promise<void>;
  transactions: ActivityItem[];
  txLoading: boolean;
  refreshTransactions: () => Promise<void>;
  devices: DeviceRecord[];
  backup: BackupState | null;
  networkOnline: boolean | null;
  backendOnline: boolean | null;
  setWallet: (wallet: Wallet) => void;
  updateWallet: (patch: Partial<Wallet>) => void;
  clearWallet: () => void;
  addDevice: (device: DeviceRecord) => void;
  revokeDevice: (id: string) => Promise<void>;
  recordLocalTransaction: (tx: ActivityItem) => void;
  setBackup: (backup: BackupState) => void;
  verifyBackup: (recoveryCode: string) => Promise<boolean>;
  refreshNetwork: () => Promise<void>;
}

const WalletContext = createContext<WalletContextValue | null>(null);

export function WalletProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<PersistedState>(() => (typeof window === 'undefined' ? DEFAULT_STATE : loadState()));
  const [account, setAccount] = useState<AccountInfo | null>(null);
  const [accountLoading, setAccountLoading] = useState(false);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [remoteActivity, setRemoteActivity] = useState<ActivityItem[]>([]);
  const [txLoading, setTxLoading] = useState(false);
  const [networkOnline, setNetworkOnline] = useState<boolean | null>(null);
  const [backendOnline, setBackendOnline] = useState<boolean | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage may be unavailable in private browsing modes.
    }
  }, [state]);

  useEffect(() => {
    let cancelled = false;
    api
      .health()
      .then(() => !cancelled && setBackendOnline(true))
      .catch(() => !cancelled && setBackendOnline(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const refreshNetwork = useCallback(async () => {
    const online = await checkNetworkStatus();
    setNetworkOnline(online);
  }, []);

  useEffect(() => {
    refreshNetwork();
    const timer = setInterval(refreshNetwork, 30000);
    return () => clearInterval(timer);
  }, [refreshNetwork]);

  const refreshAccount = useCallback(async () => {
    const w = stateRef.current.wallet;
    if (!w) return;
    setAccountLoading(true);
    setAccountError(null);
    try {
      const info = await getAccountInfo(w.address);
      setAccount(info);
    } catch (err: any) {
      setAccountError(err?.message ?? 'Could not load account from Stellar Testnet.');
    } finally {
      setAccountLoading(false);
    }
  }, []);

  const refreshTransactions = useCallback(async () => {
    const w = stateRef.current.wallet;
    if (!w) return;
    setTxLoading(true);
    try {
      const items = await fetchActivity(w.address);
      setRemoteActivity(items);
    } catch {
      // Keep local activity visible when Horizon is unreachable.
    } finally {
      setTxLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!state.wallet) {
      setAccount(null);
      setRemoteActivity([]);
      return;
    }
    refreshAccount();
    refreshTransactions();
  }, [state.wallet?.address, refreshAccount, refreshTransactions]);

  const setWallet = useCallback((wallet: Wallet) => {
    setState((prev) => {
      const currentDevice: DeviceRecord = {
        id: wallet.deviceId ?? `local-device-${Date.now()}`,
        name: wallet.deviceName ?? detectDeviceName(),
        kind: 'this-device',
        addedAt: new Date().toISOString(),
        lastSeen: new Date().toISOString(),
        status: 'active',
        current: true,
      };
      const sameWallet = prev.wallet?.address === wallet.address;
      if (!sameWallet) {
        return {
          wallet,
          backup: null,
          devices: [currentDevice],
          localTransactions: [],
        };
      }
      const hasCurrent = prev.devices.some((d) => d.current);
      return {
        ...prev,
        wallet,
        devices: hasCurrent ? prev.devices : [currentDevice, ...prev.devices],
      };
    });
  }, []);

  const updateWallet = useCallback((patch: Partial<Wallet>) => {
    setState((prev) => (prev.wallet ? { ...prev, wallet: { ...prev.wallet, ...patch } } : prev));
  }, []);

  const clearWallet = useCallback(() => {
    setState(DEFAULT_STATE);
    setRemoteActivity([]);
    setAccount(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const addDevice = useCallback((device: DeviceRecord) => {
    setState((prev) => {
      const exists = prev.devices.some((d) => d.id === device.id);
      return {
        ...prev,
        devices: exists ? prev.devices.map((d) => (d.id === device.id ? device : d)) : [...prev.devices, device],
      };
    });
  }, []);

  const revokeDevice = useCallback(async (id: string) => {
    const w = stateRef.current.wallet;
    if (w?.walletId && !id.startsWith('local-')) {
      try {
        await api.revokeDevice(id);
      } catch {
        // Local state still reflects revocation; backend will reconcile when available.
      }
    }
    setState((prev) => ({
      ...prev,
      devices: prev.devices.map((d) => (d.id === id ? { ...d, status: 'revoked' } : d)),
    }));
  }, []);

  const recordLocalTransaction = useCallback((tx: ActivityItem) => {
    setState((prev) => ({
      ...prev,
      localTransactions: [tx, ...prev.localTransactions.filter((t) => t.hash !== tx.hash)].slice(0, 50),
    }));
  }, []);

  const setBackup = useCallback((backup: BackupState) => {
    setState((prev) => ({
      ...prev,
      backup,
      wallet: prev.wallet ? { ...prev.wallet, backupAt: backup.updatedAt } : prev.wallet,
    }));
  }, []);

  const verifyBackup = useCallback(async (recoveryCode: string) => {
    const { backup, wallet } = stateRef.current;
    if (!backup || !wallet) throw new Error('No backup is available to verify.');
    const payload = await decryptWallet(backup.encrypted, recoveryCode);
    if (payload.address !== wallet.address || payload.secret !== wallet.secret) {
      throw new Error('Recovery code does not match this wallet.');
    }
    setState((prev) =>
      prev.backup ? { ...prev, backup: { ...prev.backup, verifiedAt: new Date().toISOString() } } : prev,
    );
    return true;
  }, []);

  const transactions = useMemo(
    () => mergeActivity(remoteActivity, state.localTransactions),
    [remoteActivity, state.localTransactions],
  );

  const value: WalletContextValue = {
    wallet: state.wallet,
    account,
    accountLoading,
    accountError,
    refreshAccount,
    transactions,
    txLoading,
    refreshTransactions,
    devices: state.devices,
    backup: state.backup,
    networkOnline,
    backendOnline,
    setWallet,
    updateWallet,
    clearWallet,
    addDevice,
    revokeDevice,
    recordLocalTransaction,
    setBackup,
    verifyBackup,
    refreshNetwork,
  };

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet(): WalletContextValue {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error('useWallet must be used inside WalletProvider');
  return ctx;
}
