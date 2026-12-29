import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  Wallet,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Copy,
  Check,
  RefreshCw,
  LogOut,
  Search,
  ExternalLink,
  Smartphone,
  Info,
  XCircle,
  Clock,
  Activity,
  FileSearch,
  ArrowUpRight,
  ArrowDownLeft,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type {
  MeIdReadOnlyLookupResponse,
  MeNetworkStatus,
  MeNetworkTransaction,
  MeTransactionVerificationResponse,
  MeVerificationWorkflowState,
  MeWalletConnectionType,
  MeWalletSessionState,
} from '../types';
import {
  connectCosmosExtensionWallet,
  connectEvmExtensionWallet,
  connectViaMePassWebViewBridge,
  detectMeWalletProviders,
  disconnectMeWalletSession,
  fetchMeNetworkStatus,
  fetchMeWalletSession,
  fetchMeWalletTransactions,
  lookupMeIdReadOnly,
  requestEip6963ProviderDiscovery,
  subscribeToWalletProviderEvents,
  verifyMeTransaction,
  type CosmosProviderKind,
  type DetectedWalletProviders,
} from '../services/mePassWalletService';

interface MeIdentitySectionProps {
  compact?: boolean;
}

function truncateMiddle(value?: string | null, start = 10, end = 8): string {
  if (!value) return '—';
  if (value.length <= start + end + 3) return value;
  return `${value.slice(0, start)}...${value.slice(-end)}`;
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('en-NG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatWalletTypeLabel(walletType?: MeWalletConnectionType): string {
  switch (walletType) {
    case 'cosmos':
      return 'Cosmos Bech32 (me1...)';
    case 'evm':
      return 'EVM Hex (0x...) + Derived me1...';
    case 'mepass_bridge':
      return 'ME Pass In-App Bridge';
    default:
      return '—';
  }
}

function getMeIdBadgeInfo(session: MeWalletSessionState | null): {
  label: string;
  tone: 'emerald' | 'amber' | 'slate' | 'red';
  description: string;
} {
  if (!session?.connected) {
    return {
      label: 'Not Checked',
      tone: 'slate',
      description: 'Connect and verify wallet ownership first to check ME ID status.',
    };
  }
  switch (session.meIdStatus) {
    case 'me_id_found_active':
      return {
        label: 'ME ID Found · Active',
        tone: 'emerald',
        description: 'On-chain Meta Earth DID record verified as active on mechain_400-1.',
      };
    case 'me_id_found_inactive':
      return {
        label: 'ME ID Found · Inactive',
        tone: 'amber',
        description: 'On-chain DID exists for this wallet, but its status is not DID_STATUS_ACTIVE.',
      };
    case 'me_id_not_found':
      return {
        label: 'ME ID Not Found',
        tone: 'amber',
        description:
          'Wallet ownership is cryptographically verified, but no on-chain ME ID/DID is registered for this address on testnet.',
      };
    case 'lookup_failed':
      return {
        label: 'ME ID Check Failed',
        tone: 'red',
        description: session.meIdError || 'Unable to verify ME ID status on testnet right now.',
      };
    default:
      return {
        label: 'Pending Check',
        tone: 'slate',
        description: 'Awaiting ME ID status check.',
      };
  }
}

function TxStatusIndicator({ status }: { status: MeNetworkTransaction['status'] }) {
  if (status === 'successful') {
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 whitespace-nowrap">
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>Successful</span>
      </span>
    );
  }
  if (status === 'failed') {
    return (
      <span className="inline-flex items-center gap-1 font-semibold text-red-700 whitespace-nowrap">
        <XCircle className="w-3.5 h-3.5 shrink-0" />
        <span>Failed</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 font-semibold text-amber-700 whitespace-nowrap">
      <Clock className="w-3.5 h-3.5 shrink-0" />
      <span>Pending (Unconfirmed)</span>
    </span>
  );
}

export const MeIdentitySection: React.FC<MeIdentitySectionProps> = ({ compact = false }) => {
  const { isAuthenticated, currentUser, eduWallet, showToast } = useApp();

  const walletSelectorRef = useRef<HTMLDivElement | null>(null);

  const [providers, setProviders] = useState<DetectedWalletProviders>(() =>
    detectMeWalletProviders()
  );
  const [selectedEvmProviderId, setSelectedEvmProviderId] = useState<string>('');
  const [networkStatus, setNetworkStatus] = useState<MeNetworkStatus | null>(null);
  const [session, setSession] = useState<MeWalletSessionState | null>(null);
  const [loadingSession, setLoadingSession] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);

  const [workflowState, setWorkflowState] = useState<MeVerificationWorkflowState>('wallet_not_connected');
  const [pendingStepLabel, setPendingStepLabel] = useState<string | null>(null);
  const [workflowError, setWorkflowError] = useState<string | null>(null);
  const [selectorExpanded, setSelectorExpanded] = useState(true);
  const [selectorHighlighted, setSelectorHighlighted] = useState(false);

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Connected wallet transactions state
  const [transactions, setTransactions] = useState<MeNetworkTransaction[]>([]);
  const [loadingTxs, setLoadingTxs] = useState(false);
  const [txError, setTxError] = useState<string | null>(null);
  const [explorerAddressUrl, setExplorerAddressUrl] = useState<string | null>(null);

  // Separate Read-Only Lookup state (explicitly marked unverified for wallet ownership)
  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupQuery, setLookupQuery] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<MeIdReadOnlyLookupResponse | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  // Transaction Hash Verification tool state
  const [txVerifyOpen, setTxVerifyOpen] = useState(false);
  const [txVerifyHash, setTxVerifyHash] = useState('');
  const [txVerifyLoading, setTxVerifyLoading] = useState(false);
  const [txVerifyResult, setTxVerifyResult] = useState<MeTransactionVerificationResponse | null>(null);
  const [txVerifyError, setTxVerifyError] = useState<string | null>(null);

  const refreshDetectedProviders = useCallback(() => {
    requestEip6963ProviderDiscovery();
    const detected = detectMeWalletProviders();
    setProviders(detected);
    setSelectedEvmProviderId((prev) => {
      if (prev && detected.evmProviders.some((p) => p.id === prev)) {
        return prev;
      }
      return (
        detected.evmProviders.find((p) => p.isMetaMask)?.id ||
        detected.evmProviders[0]?.id ||
        ''
      );
    });
    return detected;
  }, []);

  useEffect(() => {
    refreshDetectedProviders();
    return subscribeToWalletProviderEvents(() => {
      refreshDetectedProviders();
    });
  }, [refreshDetectedProviders]);

  const loadWalletTransactions = useCallback(async () => {
    if (!isAuthenticated) {
      setTransactions([]);
      setTxError(null);
      return;
    }
    setLoadingTxs(true);
    setTxError(null);
    try {
      const res = await fetchMeWalletTransactions(10);
      if (res.connected) {
        setTransactions(res.transactions || []);
        setExplorerAddressUrl(res.explorerAddressUrl || null);
        if (!res.ok && res.error) {
          setTxError(res.error);
        }
      } else {
        setTransactions([]);
        setExplorerAddressUrl(null);
      }
    } catch (err) {
      setTransactions([]);
      setTxError(
        err instanceof Error ? err.message : 'Unable to retrieve Meta Earth testnet transactions.'
      );
    } finally {
      setLoadingTxs(false);
    }
  }, [isAuthenticated]);

  const loadInitialState = useCallback(
    async (forceRefresh = false) => {
      refreshDetectedProviders();
      setLoadingSession(true);
      setSessionError(null);
      try {
        const [netRes, sessRes] = await Promise.allSettled([
          fetchMeNetworkStatus(forceRefresh),
          isAuthenticated
            ? fetchMeWalletSession(forceRefresh)
            : Promise.resolve<MeWalletSessionState>({ connected: false }),
        ]);

        if (netRes.status === 'fulfilled') {
          setNetworkStatus(netRes.value);
        }

        if (sessRes.status === 'fulfilled') {
          const s = sessRes.value;
          setSession(s);
          setSessionError(null);
          if (s.connected) {
            setWorkflowState(
              s.meIdStatus === 'me_id_found_active' ? 'verification_successful' : 'wallet_connected'
            );
            void loadWalletTransactions();
          } else {
            setWorkflowState('wallet_not_connected');
            setTransactions([]);
            setExplorerAddressUrl(null);
          }
        } else {
          const errMsg =
            sessRes.reason instanceof Error
              ? sessRes.reason.message
              : 'Unable to check authenticated Meta Earth wallet session.';
          setSessionError(errMsg);
          setSession({ connected: false });
          setWorkflowState('wallet_not_connected');
          setTransactions([]);
          setExplorerAddressUrl(null);
        }
      } catch (err) {
        const errMsg =
          err instanceof Error ? err.message : 'Unable to refresh ME identity status.';
        setSessionError(errMsg);
      } finally {
        setLoadingSession(false);
      }
    },
    [isAuthenticated, loadWalletTransactions, refreshDetectedProviders]
  );

  useEffect(() => {
    void loadInitialState(false);
  }, [loadInitialState, currentUser.id]);

  const copyText = async (key: string, value?: string | null) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      showToast('Could not copy to clipboard.', 'warning');
    }
  };

  const handleOpenWalletSelector = () => {
    const nextProviders = refreshDetectedProviders();
    setSelectorExpanded(true);
    setSelectorHighlighted(true);
    window.setTimeout(() => setSelectorHighlighted(false), 1800);
    window.requestAnimationFrame(() => {
      walletSelectorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });

    if (!isAuthenticated) {
      showToast('Sign in with Google first, then choose a wallet option below.', 'info');
      return;
    }

    if (
      !nextProviders.cosmosAvailable &&
      !nextProviders.evmAvailable &&
      !nextProviders.mePassWebViewBridgeAvailable
    ) {
      showToast(
        nextProviders.isEmbeddedIframe
          ? 'No wallet extension is accessible inside this preview iframe. Open EduSphere in a normal browser tab where MetaMask, Keplr, or Leap is installed.'
          : 'No wallet extension detected yet. Install or unlock MetaMask, Keplr, or Leap and click Re-check Wallets.',
        'warning'
      );
    }
  };

  const handleConnect = async (
    method: 'cosmos' | 'evm' | 'mepass_bridge',
    cosmosProvider?: CosmosProviderKind
  ) => {
    if (!isAuthenticated) {
      showToast('Please sign in with Google first to link your EduSphere account.', 'warning');
      return;
    }

    setWorkflowError(null);
    setSessionError(null);
    setWorkflowState('verification_pending');
    setPendingStepLabel('Preparing wallet connection...');

    try {
      let nextSession: MeWalletSessionState;
      if (method === 'cosmos') {
        nextSession = await connectCosmosExtensionWallet(setPendingStepLabel, cosmosProvider);
      } else if (method === 'evm') {
        nextSession = await connectEvmExtensionWallet(
          setPendingStepLabel,
          selectedEvmProviderId || undefined
        );
      } else {
        nextSession = await connectViaMePassWebViewBridge(setPendingStepLabel);
      }

      setSession(nextSession);
      setSelectorExpanded(false);
      setWorkflowState(
        nextSession.meIdStatus === 'me_id_found_active'
          ? 'verification_successful'
          : 'wallet_connected'
      );

      void loadWalletTransactions();

      if (nextSession.meIdStatus === 'me_id_found_active' && nextSession.meId?.did) {
        showToast(
          `Wallet verified & active ME ID (${nextSession.meId.did}) found on testnet.`,
          'success'
        );
      } else {
        showToast(
          'Wallet ownership verified! Checked Meta Earth testnet for ME ID status.',
          'info'
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Wallet connection or signature verification failed.';
      setWorkflowError(msg);
      setWorkflowState(session?.connected ? 'wallet_connected' : 'verification_failed');
      showToast(msg, 'warning');
    } finally {
      setPendingStepLabel(null);
    }
  };

  const handleDisconnect = async () => {
    setWorkflowError(null);
    setSessionError(null);
    setPendingStepLabel('Disconnecting wallet...');
    try {
      await disconnectMeWalletSession();
      setSession({ connected: false, mePassOAuth: session?.mePassOAuth, network: session?.network });
      setSelectorExpanded(true);
      setTransactions([]);
      setExplorerAddressUrl(null);
      setTxError(null);
      setWorkflowState('wallet_not_connected');
      showToast('Disconnected wallet from EduSphere session.', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not disconnect wallet.', 'warning');
    } finally {
      setPendingStepLabel(null);
    }
  };

  const handleReadOnlyLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = lookupQuery.trim();
    if (!q) {
      setLookupError('Enter a Meta Earth address (me1...), EVM address (0x...), or ME ID (e.g. 0000000000001).');
      return;
    }
    setLookupError(null);
    setLookupLoading(true);
    try {
      const isAddress = q.toLowerCase().startsWith('me1') || q.toLowerCase().startsWith('0x');
      const res = await lookupMeIdReadOnly(isAddress ? { address: q } : { did: q });
      setLookupResult(res);
    } catch (err) {
      setLookupResult(null);
      setLookupError(err instanceof Error ? err.message : 'ME ID lookup failed.');
    } finally {
      setLookupLoading(false);
    }
  };

  const handleVerifyTxHash = async (e: React.FormEvent) => {
    e.preventDefault();
    const h = txVerifyHash.trim();
    if (!h) {
      setTxVerifyError('Enter a 64-character Meta Earth testnet transaction hash.');
      return;
    }
    if (!isAuthenticated) {
      setTxVerifyError('Sign in with your EduSphere Google account to verify testnet transactions.');
      return;
    }
    setTxVerifyError(null);
    setTxVerifyLoading(true);
    try {
      const res = await verifyMeTransaction(h);
      setTxVerifyResult(res);
      if (res.status === 'invalid_hash') {
        setTxVerifyError(res.error || res.message);
      }
    } catch (err) {
      setTxVerifyResult(null);
      setTxVerifyError(
        err instanceof Error ? err.message : 'Unable to verify transaction hash on testnet.'
      );
    } finally {
      setTxVerifyLoading(false);
    }
  };

  const meIdBadge = getMeIdBadgeInfo(session);
  const netHealthy = session?.network?.healthy ?? networkStatus?.healthy ?? false;
  const chainIdDisplay = session?.network?.chainId || networkStatus?.chainId || 'mechain_400-1';
  const blockHeightDisplay =
    networkStatus?.latestBlockHeight || session?.network?.latestBlockHeight || null;
  const denomDisplay = networkStatus?.denom?.display || 'MEC';
  const denomBase = networkStatus?.denom?.base || 'umec';
  const denomExponent = networkStatus?.denom?.exponent ?? 8;

  const connectionStatusLabel = (() => {
    if (workflowState === 'verification_pending') return 'Verification Pending';
    if (workflowState === 'verification_failed') return 'Verification Failed';
    if (session?.connected) {
      return session.meIdStatus === 'me_id_found_active'
        ? 'Verification Successful'
        : 'Wallet Connected';
    }
    return 'Wallet Not Connected';
  })();

  const eduBalance = eduWallet?.balance ?? 0;

  return (
    <section
      aria-labelledby="me-pass-digital-identity-heading"
      className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-sm"
    >
      {/* Header Strip matching EduSphere dark slate + teal accent */}
      <div className="bg-slate-900 text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800">
        <div className="space-y-0.5">
          <div className="flex items-center flex-wrap gap-2 text-[11px] font-semibold uppercase tracking-wider text-teal-400">
            <ShieldCheck className="w-4 h-4 shrink-0" />
            <span>Meta Earth Ecosystem · Testnet ({chainIdDisplay})</span>
          </div>
          <h2
            id="me-pass-digital-identity-heading"
            className="text-base sm:text-lg font-bold tracking-tight text-white"
          >
            ME PASS &amp; DIGITAL IDENTITY
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadInitialState(true)}
            disabled={loadingSession}
            title="Refresh Meta Earth testnet, balance, transactions & ME ID status"
            className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-medium rounded-lg inline-flex items-center gap-1.5 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingSession ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>

          {session?.connected ? (
            <button
              type="button"
              onClick={() => void handleDisconnect()}
              disabled={workflowState === 'verification_pending'}
              className="px-3 py-1.5 bg-red-950/60 hover:bg-red-900/70 border border-red-700/60 text-red-200 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Disconnect Wallet</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleOpenWalletSelector}
              disabled={workflowState === 'verification_pending'}
              className="px-4 py-1.5 bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 shadow-sm whitespace-nowrap shrink-0"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Connect Wallet</span>
            </button>
          )}
        </div>
      </div>

      <div className={`p-5 space-y-5 text-xs ${compact ? '' : 'sm:p-6'}`}>
        {/* Live ME Network Telemetry Bar */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-slate-700">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900">
              {netHealthy ? (
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              )}
              <span>
                ME Network: {netHealthy ? 'Connected (Online)' : networkStatus ? 'Degraded / Offline' : 'Checking...'}
              </span>
            </span>
            <span className="text-slate-300" aria-hidden="true">|</span>
            <span>
              Chain: <strong className="font-mono text-slate-900">{chainIdDisplay}</strong>
            </span>
            <span className="text-slate-300" aria-hidden="true">|</span>
            <span className="font-mono tabular-nums">
              Latest Block:{' '}
              <strong className="text-slate-900">
                {blockHeightDisplay ? `#${Number(blockHeightDisplay).toLocaleString()}` : '—'}
              </strong>
            </span>
            <span className="text-slate-300" aria-hidden="true">|</span>
            <span>
              Native Denom:{' '}
              <strong className="font-mono text-slate-900">
                {denomDisplay} ({denomBase}, 10^{denomExponent})
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-3 text-[11px] font-mono">
            <span
              className={
                networkStatus?.rpcStatus === 'online'
                  ? 'text-emerald-700 font-semibold'
                  : 'text-amber-700 font-semibold'
              }
            >
              RPC: {networkStatus?.rpcStatus || 'checking'}
            </span>
            <span className="text-slate-300" aria-hidden="true">·</span>
            <span
              className={
                networkStatus?.restStatus === 'online'
                  ? 'text-emerald-700 font-semibold'
                  : 'text-amber-700 font-semibold'
              }
            >
              REST: {networkStatus?.restStatus || 'checking'}
            </span>
          </div>
        </div>

        {/* Explicit Pending / Error Status Banners */}
        {workflowState === 'verification_pending' && (
          <div className="p-3.5 bg-teal-50 border border-teal-200 rounded-xl flex items-center gap-2.5 text-teal-900">
            <Loader2 className="w-4 h-4 text-teal-700 animate-spin shrink-0" />
            <div>
              <div className="font-bold">Verification Pending</div>
              <div className="text-[11px] text-teal-800">
                {pendingStepLabel || 'Waiting for cryptographic signature verification...'}
              </div>
            </div>
          </div>
        )}

        {workflowError && (
          <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5 text-red-900">
            <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-bold">Verification Failed</div>
              <div className="text-[11px] text-red-800 leading-relaxed">{workflowError}</div>
            </div>
          </div>
        )}

        {sessionError && (
          <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-start justify-between gap-3 text-red-900">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-bold">Authenticated Session Error</div>
                <div className="text-[11px] text-red-800 leading-relaxed">{sessionError}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadInitialState(true)}
              disabled={loadingSession}
              className="px-2.5 py-1 bg-red-700 hover:bg-red-800 text-white rounded text-[11px] font-semibold shrink-0 disabled:opacity-60"
            >
              Retry
            </button>
          </div>
        )}

        {/* Primary 6-Field Identity, Balance & Network Summary Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {/* 1. ME Identity Connection Status */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="text-[11px] font-medium text-slate-500">ME Identity Connection Status</div>
            <div className="flex items-center gap-1.5 font-bold text-slate-900">
              {session?.connected ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : workflowState === 'verification_failed' ? (
                <XCircle className="w-4 h-4 text-red-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-slate-400 shrink-0" />
              )}
              <span>{connectionStatusLabel}</span>
            </div>
            <div className="text-[11px] text-slate-500">
              {session?.connected
                ? `Type: ${formatWalletTypeLabel(session.walletType)}`
                : 'No user-controlled wallet verified yet'}
            </div>
          </div>

          {/* 2. Connected Public Wallet Address & Address Type */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="text-[11px] font-medium text-slate-500">Connected Public Wallet Address</div>
            {session?.connected && session.walletAddress ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-slate-900 truncate" title={session.walletAddress}>
                    {truncateMiddle(session.walletAddress)}
                  </span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => void copyText('primary', session.walletAddress)}
                      className="text-slate-500 hover:text-teal-700"
                      title="Copy public wallet address"
                    >
                      {copiedKey === 'primary' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    {(explorerAddressUrl || session.derivedMeAddress) && (
                      <a
                        href={
                          explorerAddressUrl ||
                          `https://www.explorer-testnet.me/accountDetails/${session.derivedMeAddress}`
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="text-slate-500 hover:text-teal-700"
                        title="Open wallet on ME Testnet Explorer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>
                </div>
                {session.derivedMeAddress && session.derivedMeAddress !== session.walletAddress ? (
                  <div className="text-[11px] text-slate-500 font-mono truncate">
                    Derived ME: {truncateMiddle(session.derivedMeAddress)}
                  </div>
                ) : (
                  <div className="text-[11px] text-slate-500">
                    {formatWalletTypeLabel(session.walletType)}
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="font-mono font-bold text-slate-400">—</div>
                <div className="text-[11px] text-slate-500">Click Connect Wallet to link your address</div>
              </>
            )}
          </div>

          {/* 3. Available Testnet MEC Balance (Explicitly separated from internal EDU points) */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="text-[11px] font-medium text-slate-500">Available Testnet MEC Balance</div>
            <div className="font-mono font-bold text-slate-900 tabular-nums text-sm">
              {session?.connected
                ? session.balances
                  ? `${session.balances.mecFormatted} MEC`
                  : 'Unavailable'
                : '—'}
            </div>
            <div className="text-[11px] text-slate-500">
              {session?.connected
                ? `Testnet only (no monetary value) · Your off-chain EduSphere rewards: ${eduBalance.toLocaleString()} EDU`
                : `Testnet MEC has zero monetary value · Distinct from internal EDU (${eduBalance.toLocaleString()} EDU)`}
            </div>
          </div>

          {/* 4. ME ID Verification Status */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="text-[11px] font-medium text-slate-500">ME ID Verification Status</div>
            <div
              className={`font-bold ${
                meIdBadge.tone === 'emerald'
                  ? 'text-emerald-700'
                  : meIdBadge.tone === 'amber'
                    ? 'text-amber-700'
                    : meIdBadge.tone === 'red'
                      ? 'text-red-700'
                      : 'text-slate-700'
              }`}
            >
              {meIdBadge.label}
            </div>
            <div className="text-[11px] text-slate-500 line-clamp-2">{meIdBadge.description}</div>
          </div>

          {/* 5. ME ID Identifier (ONLY when legitimately returned by testnet) */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="text-[11px] font-medium text-slate-500">ME ID Identifier (DID)</div>
            {session?.connected && session.meId?.did ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-slate-900 truncate">
                    {session.meId.did}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText('did', session.meId?.did)}
                    className="text-slate-500 hover:text-teal-700 shrink-0"
                    title="Copy ME ID"
                  >
                    {copiedKey === 'did' ? (
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
                <div className="text-[11px] text-slate-500">
                  KYC Level: <span className="font-mono">{session.meId.kycLevel}</span>
                </div>
              </>
            ) : (
              <>
                <div className="font-mono font-bold text-slate-400">Not Available</div>
                <div className="text-[11px] text-slate-500">
                  {session?.connected
                    ? 'No verified ME ID found on testnet for this address'
                    : 'Shown only when legitimately returned by testnet'}
                </div>
              </>
            )}
          </div>

          {/* 6. Connection Date */}
          <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-1">
            <div className="text-[11px] font-medium text-slate-500">Connection Date</div>
            <div className="font-bold text-slate-900 font-mono tabular-nums">
              {session?.connected ? formatDateTime(session.connectedAt) : '—'}
            </div>
            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
              {session?.connected
                ? `Last checked: ${formatDateTime(session.lastCheckedAt)}`
                : 'Session-only verification timestamp'}
            </div>
          </div>
        </div>

        {/* Connect Wallet Selector Panel */}
        {!session?.connected && !selectorExpanded && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3">
            <span className="text-[11px] text-slate-600">
              Wallet selector collapsed. Click <strong className="text-slate-900">Connect Wallet</strong> to choose Keplr, Leap, MetaMask, or view ME Pass status.
            </span>
            <button
              type="button"
              onClick={handleOpenWalletSelector}
              className="px-3 py-1.5 bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 shrink-0"
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>Show Wallet Options</span>
            </button>
          </div>
        )}

        {!session?.connected && selectorExpanded && (
          <div
            ref={walletSelectorRef}
            tabIndex={-1}
            className={`bg-slate-50 border rounded-xl p-4 space-y-4 transition-all outline-none ${
              selectorHighlighted
                ? 'border-teal-500 ring-2 ring-teal-500/30'
                : 'border-slate-200'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Connect Your Existing Meta Earth or EVM Wallet
                </h3>
                <p className="text-[11px] text-slate-600">
                  EduSphere never generates wallets or requests private keys/seed phrases. Ownership is verified via a one-time cryptographic signature challenge.
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => refreshDetectedProviders()}
                  className="text-[11px] text-teal-700 hover:text-teal-900 font-semibold inline-flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Re-check Wallets</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSelectorExpanded(false)}
                  className="text-[11px] text-slate-500 hover:text-slate-800 font-semibold"
                >
                  Hide Options
                </button>
              </div>
            </div>

            {providers.isEmbeddedIframe && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-[11px] text-amber-950">
                <div className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-semibold">Embedded Preview Frame Detected:</strong>{' '}
                    Cross-origin preview iframes (such as Google AI Studio Preview) commonly block browser wallet extensions (MetaMask, Keplr, Leap) from injecting into this page. Open EduSphere directly in a normal browser tab where your extension is installed and unlocked.
                  </div>
                </div>
                {typeof window !== 'undefined' && (
                  <a
                    href={window.location.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-1.5 bg-amber-900 hover:bg-amber-800 text-white font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start sm:self-center"
                  >
                    <span>Open in Browser Tab</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Option A: Cosmos Browser Wallet */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <div className="font-bold text-slate-900 flex items-center justify-between gap-2">
                    <span>Cosmos Wallet (me1...)</span>
                    <span
                      className={`text-[10px] font-mono ${
                        providers.cosmosAvailable ? 'text-teal-700' : 'text-slate-500'
                      }`}
                    >
                      {providers.cosmosAvailable
                        ? providers.keplrAvailable && providers.leapAvailable
                          ? 'Detected (Keplr & Leap)'
                          : providers.keplrAvailable
                            ? 'Detected (Keplr)'
                            : 'Detected (Leap)'
                        : 'Not Detected'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Connect Keplr or Leap wallet configured for Meta Earth Testnet (mechain_400-1) using Cosmos ADR-36 signing.
                  </p>
                </div>
                {providers.keplrAvailable && providers.leapAvailable ? (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={workflowState === 'verification_pending'}
                      onClick={() => void handleConnect('cosmos', 'keplr')}
                      className="py-2 px-2.5 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500 text-white font-semibold rounded-lg transition-colors"
                    >
                      Connect Keplr
                    </button>
                    <button
                      type="button"
                      disabled={workflowState === 'verification_pending'}
                      onClick={() => void handleConnect('cosmos', 'leap')}
                      className="py-2 px-2.5 bg-slate-800 hover:bg-slate-700 disabled:bg-slate-200 disabled:text-slate-500 text-white font-semibold rounded-lg transition-colors"
                    >
                      Connect Leap
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!providers.cosmosAvailable || workflowState === 'verification_pending'}
                    onClick={() =>
                      void handleConnect(
                        'cosmos',
                        providers.keplrAvailable ? 'keplr' : providers.leapAvailable ? 'leap' : undefined
                      )
                    }
                    className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-500 text-white font-semibold rounded-lg transition-colors"
                  >
                    {providers.keplrAvailable
                      ? 'Connect Keplr'
                      : providers.leapAvailable
                        ? 'Connect Leap'
                        : 'Install Keplr / Leap'}
                  </button>
                )}
              </div>

              {/* Option B: EVM Browser Wallet (EIP-6963 + legacy window.ethereum) */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="font-bold text-slate-900 flex items-center justify-between gap-2">
                    <span>EVM Wallet (0x...)</span>
                    <span
                      className={`text-[10px] font-mono ${
                        providers.evmAvailable ? 'text-teal-700' : 'text-slate-500'
                      }`}
                    >
                      {providers.evmAvailable
                        ? providers.evmProviders.length > 1
                          ? `${providers.evmProviders.length} Detected`
                          : 'Detected'
                        : 'Not Detected'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    Connect MetaMask or any EIP-6963 / EIP-1193 wallet via personal_sign. Checks ME ID sub-account &amp; derived me1 address.
                  </p>
                  {providers.evmProviders.length > 1 && (
                    <select
                      aria-label="Select detected EVM wallet"
                      value={selectedEvmProviderId}
                      onChange={(e) => setSelectedEvmProviderId(e.target.value)}
                      className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-[11px] font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-600"
                    >
                      {providers.evmProviders.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <button
                  type="button"
                  disabled={!providers.evmAvailable || workflowState === 'verification_pending'}
                  onClick={() => void handleConnect('evm')}
                  className="w-full py-2 px-3 bg-teal-700 hover:bg-teal-800 disabled:bg-slate-200 disabled:text-slate-500 text-white font-semibold rounded-lg transition-colors truncate"
                >
                  {providers.evmAvailable
                    ? `Connect ${
                        providers.evmProviders.find((p) => p.id === selectedEvmProviderId)?.name ||
                        providers.evmProviders[0]?.name ||
                        'EVM Wallet'
                      }`
                    : 'Install MetaMask'}
                </button>
              </div>

              {/* Option C: ME Pass Native App / Open Platform OAuth Status */}
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <div className="font-bold text-slate-900 flex items-center justify-between gap-2">
                    <span>ME Pass App / QR</span>
                    <span className="text-[10px] font-mono text-amber-700">
                      {providers.mePassWebViewBridgeAvailable
                        ? 'In-App Bridge Ready'
                        : 'BLOCKED · Partner Approval Req.'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 leading-relaxed">
                    {providers.mePassWebViewBridgeAvailable
                      ? 'ME Pass native WebView container detected. Authenticate via ME Pass JSBridge.'
                      : 'Web QR/OAuth authorization is BLOCKED until approved partner credentials (appCode & secretKey) from ME Pass Open Platform are configured.'}
                  </p>
                </div>
                {providers.mePassWebViewBridgeAvailable ? (
                  <button
                    type="button"
                    disabled={workflowState === 'verification_pending'}
                    onClick={() => void handleConnect('mepass_bridge')}
                    className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-lg inline-flex items-center justify-center gap-1.5"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Connect via ME Pass App</span>
                  </button>
                ) : (
                  <a
                    href={networkStatus?.mePassOAuth?.portalUrl || 'https://mepassportal-open.mec.me/en-US'}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full py-2 px-3 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded-lg inline-flex items-center justify-center gap-1.5"
                  >
                    <span>ME Pass Open Portal</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Connected Wallet Latest Blockchain Transactions */}
        {session?.connected && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Activity className="w-4 h-4 text-teal-700" />
                  <span>Latest ME Network Transactions (Testnet)</span>
                </h3>
                <p className="text-[11px] text-slate-600">
                  Live on-chain activity for{' '}
                  <span className="font-mono text-slate-800">
                    {truncateMiddle(session.derivedMeAddress)}
                  </span>{' '}
                  on <span className="font-mono">mechain_400-1</span>.
                </p>
              </div>
              <div className="flex items-center gap-2">
                {explorerAddressUrl && (
                  <a
                    href={explorerAddressUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-700 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
                  >
                    <span>Explorer Account</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => void loadWalletTransactions()}
                  disabled={loadingTxs}
                  className="px-3 py-1.5 bg-white hover:bg-slate-100 border border-slate-200 text-slate-800 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-60 whitespace-nowrap"
                >
                  <RefreshCw className={`w-3 h-3 ${loadingTxs ? 'animate-spin' : ''}`} />
                  <span>Reload Txs</span>
                </button>
              </div>
            </div>

            {loadingTxs ? (
              <div className="py-6 text-center text-slate-500 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-teal-700" />
                <span>Querying Meta Earth testnet transaction index...</span>
              </div>
            ) : txError ? (
              <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-lg flex items-center justify-between gap-2 text-[11px]">
                <span>{txError}</span>
                <button
                  type="button"
                  onClick={() => void loadWalletTransactions()}
                  className="px-2.5 py-1 bg-red-700 text-white rounded font-semibold shrink-0"
                >
                  Retry
                </button>
              </div>
            ) : transactions.length === 0 ? (
              <div className="py-6 text-center bg-white border border-slate-200 rounded-lg px-4 space-y-1">
                <div className="font-semibold text-slate-800">No Testnet Transactions Found</div>
                <p className="text-[11px] text-slate-500">
                  No confirmed Cosmos bank transfers or validator/identity transactions were returned for this address on <span className="font-mono">mechain_400-1</span> yet.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto bg-white border border-slate-200 rounded-lg">
                <table className="w-full text-left text-[11px]">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <tr>
                      <th className="py-2.5 px-3">Transaction Hash</th>
                      <th className="py-2.5 px-3">Type / Parties</th>
                      <th className="py-2.5 px-3 text-right">Amount</th>
                      <th className="py-2.5 px-3 text-right">Fee</th>
                      <th className="py-2.5 px-3 text-right">Block</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {transactions.map((tx) => (
                      <tr key={tx.hash} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3 font-mono whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <a
                              href={tx.explorerUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="text-teal-700 hover:text-teal-900 font-semibold inline-flex items-center gap-1"
                              title={tx.hash}
                            >
                              <span>{truncateMiddle(tx.hash, 8, 6)}</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                            <button
                              type="button"
                              onClick={() => void copyText(`tx-${tx.hash}`, tx.hash)}
                              className="text-slate-400 hover:text-slate-700"
                              title="Copy transaction hash"
                            >
                              {copiedKey === `tx-${tx.hash}` ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center gap-1 font-semibold text-slate-900">
                            {tx.direction === 'sent' ? (
                              <ArrowUpRight className="w-3.5 h-3.5 text-amber-700 shrink-0" />
                            ) : tx.direction === 'received' ? (
                              <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                            ) : null}
                            <span>{tx.messageType}</span>
                          </div>
                          <div className="text-[10px] font-mono text-slate-500">
                            {tx.sender ? `From: ${truncateMiddle(tx.sender, 7, 5)}` : 'From: —'}
                            {' · '}
                            {tx.recipient ? `To: ${truncateMiddle(tx.recipient, 7, 5)}` : 'To: —'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 whitespace-nowrap">
                          {tx.amount
                            ? tx.amount.mecFormatted !== null
                              ? `${tx.amount.mecFormatted} ${tx.amount.displayDenom}`
                              : tx.amount.raw
                            : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                          {tx.fee
                            ? tx.fee.mecFormatted !== null
                              ? `${tx.fee.mecFormatted} MEC`
                              : tx.fee.raw
                            : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700 whitespace-nowrap">
                          {tx.blockHeight ? `#${Number(tx.blockHeight).toLocaleString()}` : 'Pending'}
                        </td>
                        <td className="py-2.5 px-3">
                          <TxStatusIndicator status={tx.status} />
                        </td>
                        <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500 whitespace-nowrap">
                          {formatDateTime(tx.timestamp)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Persistence Transparency & Read-Only Tools Bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="flex items-start gap-2 text-[11px] text-slate-500 max-w-2xl">
            <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
            <span>
              <strong className="text-slate-700">Session-Verified Only:</strong>{' '}
              Wallet ownership is verified server-side via Firebase Auth + single-use cryptographic nonces in server memory (connections do not persist across server restarts yet; <span className="font-mono">firestore.rules</span> keeps client wallet writes locked). Testnet <span className="font-mono">MEC</span> carries no real monetary value and is separate from EduSphere <span className="font-mono">EDU</span> points.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTxVerifyOpen((prev) => !prev)}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <FileSearch className="w-3.5 h-3.5 text-teal-700" />
              <span>{txVerifyOpen ? 'Hide Tx Hash Verifier' : 'Verify Transaction Hash'}</span>
            </button>

            <button
              type="button"
              onClick={() => setLookupOpen((prev) => !prev)}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5 text-teal-700" />
              <span>{lookupOpen ? 'Hide ME ID Lookup' : 'Verify ME ID (Read-Only)'}</span>
            </button>
          </div>
        </div>

        {/* Transaction Hash Verification Utility */}
        {txVerifyOpen && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <div>
              <h4 className="font-bold text-slate-900">
                Meta Earth Testnet Transaction Hash Verification
              </h4>
              <p className="text-[11px] text-slate-600">
                Verify any 64-character transaction hash directly against <span className="font-mono">mechain_400-1</span> REST &amp; RPC nodes. Pending/unconfirmed transactions are never reported as successful.
              </p>
            </div>

            <form onSubmit={handleVerifyTxHash} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={txVerifyHash}
                onChange={(e) => setTxVerifyHash(e.target.value)}
                placeholder="Enter 64-character hex transaction hash (e.g. DE8739...)"
                className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <button
                type="submit"
                disabled={txVerifyLoading}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 disabled:opacity-60 whitespace-nowrap"
              >
                {txVerifyLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <FileSearch className="w-3.5 h-3.5" />
                )}
                <span>Verify Hash</span>
              </button>
            </form>

            {txVerifyError && (
              <div className="p-2.5 bg-red-50 border border-red-200 text-red-800 rounded-lg text-[11px]">
                {txVerifyError}
              </div>
            )}

            {txVerifyResult && txVerifyResult.status !== 'invalid_hash' && (
              <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2.5 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <div className="flex items-center gap-2 font-bold">
                    {txVerifyResult.status === 'successful' && (
                      <span className="inline-flex items-center gap-1.5 text-emerald-700">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Successful Transaction (Confirmed)</span>
                      </span>
                    )}
                    {txVerifyResult.status === 'failed' && (
                      <span className="inline-flex items-center gap-1.5 text-red-700">
                        <XCircle className="w-4 h-4" />
                        <span>Failed Transaction (Confirmed on Chain)</span>
                      </span>
                    )}
                    {txVerifyResult.status === 'pending' && (
                      <span className="inline-flex items-center gap-1.5 text-amber-700">
                        <Clock className="w-4 h-4" />
                        <span>Pending Transaction (Unconfirmed)</span>
                      </span>
                    )}
                    {txVerifyResult.status === 'not_found' && (
                      <span className="inline-flex items-center gap-1.5 text-slate-700">
                        <AlertCircle className="w-4 h-4 text-slate-500" />
                        <span>Transaction Not Found</span>
                      </span>
                    )}
                    {txVerifyResult.status === 'network_unavailable' && (
                      <span className="inline-flex items-center gap-1.5 text-red-700">
                        <AlertCircle className="w-4 h-4" />
                        <span>Network Unavailable</span>
                      </span>
                    )}
                  </div>

                  {txVerifyResult.transaction?.explorerUrl && (
                    <a
                      href={txVerifyResult.transaction.explorerUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-teal-700 hover:text-teal-900 font-semibold inline-flex items-center gap-1"
                    >
                      <span>View on ME Explorer</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                <p className="text-slate-700">{txVerifyResult.message}</p>

                {txVerifyResult.transaction && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-slate-700 pt-1">
                    <div className="sm:col-span-2 break-all">
                      <span className="text-slate-500">Hash:</span>{' '}
                      <strong className="text-slate-900">{txVerifyResult.transaction.hash}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Message Type:</span>{' '}
                      <strong>{txVerifyResult.transaction.messageType}</strong>
                    </div>
                    <div className="tabular-nums">
                      <span className="text-slate-500">Block Height:</span>{' '}
                      <strong>
                        {txVerifyResult.transaction.blockHeight
                          ? `#${Number(txVerifyResult.transaction.blockHeight).toLocaleString()}`
                          : 'Unconfirmed'}
                      </strong>
                    </div>
                    <div className="break-all">
                      <span className="text-slate-500">Sender:</span>{' '}
                      <strong>{txVerifyResult.transaction.sender || '—'}</strong>
                    </div>
                    <div className="break-all">
                      <span className="text-slate-500">Recipient:</span>{' '}
                      <strong>{txVerifyResult.transaction.recipient || '—'}</strong>
                    </div>
                    <div className="tabular-nums">
                      <span className="text-slate-500">Amount:</span>{' '}
                      <strong className="text-teal-700">
                        {txVerifyResult.transaction.amount
                          ? txVerifyResult.transaction.amount.mecFormatted !== null
                            ? `${txVerifyResult.transaction.amount.mecFormatted} ${txVerifyResult.transaction.amount.displayDenom}`
                            : txVerifyResult.transaction.amount.raw
                          : '—'}
                      </strong>
                    </div>
                    <div className="tabular-nums">
                      <span className="text-slate-500">Transaction Fee:</span>{' '}
                      <strong>
                        {txVerifyResult.transaction.fee
                          ? txVerifyResult.transaction.fee.mecFormatted !== null
                            ? `${txVerifyResult.transaction.fee.mecFormatted} MEC`
                            : txVerifyResult.transaction.fee.raw
                          : '—'}
                      </strong>
                    </div>
                    <div className="sm:col-span-2 tabular-nums">
                      <span className="text-slate-500">Timestamp:</span>{' '}
                      <strong>{formatDateTime(txVerifyResult.transaction.timestamp)}</strong>
                    </div>
                    {txVerifyResult.transaction.errorLog && (
                      <div className="sm:col-span-2 p-2 bg-red-50 border border-red-200 rounded text-red-800 break-words">
                        On-chain error (code {txVerifyResult.transaction.code}):{' '}
                        {txVerifyResult.transaction.errorLog}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {/* Read-Only ME ID / Address Lookup Utility (Clearly separated from ownership verification) */}
        {lookupOpen && (
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="font-bold text-slate-900">
                  Meta Earth Testnet ME ID Lookup (Read-Only)
                </h4>
                <p className="text-[11px] text-slate-600">
                  Inspect any public <span className="font-mono">me1...</span> address,{' '}
                  <span className="font-mono">0x...</span> sub-account, or numeric ME ID (for example{' '}
                  <button
                    type="button"
                    onClick={() => setLookupQuery('0000000000001')}
                    className="font-mono text-teal-700 underline hover:text-teal-900"
                  >
                    0000000000001
                  </button>
                  ) directly against <span className="font-mono">mechain_400-1</span>. Read-only lookup does{' '}
                  <strong>not</strong> verify wallet ownership.
                </p>
              </div>
            </div>

            <form onSubmit={handleReadOnlyLookup} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={lookupQuery}
                onChange={(e) => setLookupQuery(e.target.value)}
                placeholder="Enter me1... address, 0x... EVM address, or ME ID (e.g. 0000000000001)"
                className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-teal-600"
              />
              <button
                type="submit"
                disabled={lookupLoading}
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 disabled:opacity-60 whitespace-nowrap"
              >
                {lookupLoading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Search className="w-3.5 h-3.5" />
                )}
                <span>Check Testnet</span>
              </button>
            </form>

            {lookupError && (
              <div className="p-2.5 bg-red-50 border border-red-200 text-red-800 rounded-lg text-[11px]">
                {lookupError}
              </div>
            )}

            {lookupResult && (
              <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-2 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
                  <span className="font-bold text-slate-900">
                    {lookupResult.found && lookupResult.record
                      ? lookupResult.record.isActive
                        ? 'ME ID Found (DID_STATUS_ACTIVE)'
                        : `ME ID Found (${lookupResult.record.status})`
                      : 'ME ID Not Found on Testnet'}
                  </span>
                  <span className="font-mono text-amber-700 font-semibold">
                    Read-Only Lookup · Ownership Not Verified
                  </span>
                </div>

                {lookupResult.found && lookupResult.record ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 font-mono text-slate-700">
                    <div>
                      <span className="text-slate-500">DID:</span>{' '}
                      <strong className="text-slate-900">{lookupResult.record.did}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">KYC Level:</span>{' '}
                      <strong>{lookupResult.record.kycLevel}</strong>
                    </div>
                    <div className="sm:col-span-2 break-all">
                      <span className="text-slate-500">Chain Address:</span>{' '}
                      <strong>{lookupResult.record.address}</strong>
                    </div>
                    {lookupResult.balances && (
                      <div className="sm:col-span-2">
                        <span className="text-slate-500">Public Testnet Balance:</span>{' '}
                        <strong className="text-teal-700">
                          {lookupResult.balances.mecFormatted} MEC
                        </strong>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="text-slate-600">
                    Query <span className="font-mono">{lookupResult.normalizedQuery}</span> returned no active ME ID record on <span className="font-mono">mechain_400-1</span>.
                    {lookupResult.balances && (
                      <span className="block mt-1 font-mono text-slate-700">
                        Public Balance: {lookupResult.balances.mecFormatted} MEC
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
