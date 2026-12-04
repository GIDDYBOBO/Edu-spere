import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ExternalLink,
  HardDrive,
  Loader2,
  RefreshCw,
  Search,
  Server,
  ShieldAlert,
  Users,
  XCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  fetchAdminMeNetworkOverview,
  verifyMeTransaction,
} from '../services/mePassWalletService';
import type {
  MeAdminNetworkOverview,
  MeTransactionVerificationResponse,
} from '../types';

function formatShortTimestamp(value: string | null | undefined): string {
  if (!value) return 'Unavailable';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString('en-NG', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function EndpointStatusBadge({
  label,
  status,
  url,
}: {
  label: string;
  status: 'online' | 'degraded' | 'offline';
  url?: string;
}) {
  const tone =
    status === 'online'
      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
      : status === 'degraded'
        ? 'bg-amber-50 border-amber-200 text-amber-800'
        : 'bg-red-50 border-red-200 text-red-800';

  const Icon =
    status === 'online'
      ? CheckCircle2
      : status === 'degraded'
        ? AlertTriangle
        : XCircle;

  return (
    <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-slate-700">{label}</span>
        <span
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold capitalize ${tone}`}
        >
          <Icon className="w-3 h-3" />
          <span>{status}</span>
        </span>
      </div>
      <div className="text-[11px] font-mono text-slate-600 break-all">
        {url || 'Endpoint unavailable'}
      </div>
    </div>
  );
}

export const AdminMeNetworkSection: React.FC = () => {
  const { adminSession, showToast } = useApp();
  const [overview, setOverview] = useState<MeAdminNetworkOverview | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [txHashInput, setTxHashInput] = useState<string>('');
  const [verifyingTx, setVerifyingTx] = useState<boolean>(false);
  const [txVerification, setTxVerification] =
    useState<MeTransactionVerificationResponse | null>(null);

  const loadOverview = useCallback(
    async (forceRefresh = false) => {
      if (!adminSession?.token) {
        setErrorMsg('Admin security gate session token is required to inspect ME Network telemetry.');
        setLoading(false);
        return;
      }
      if (forceRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMsg(null);
      try {
        const data = await fetchAdminMeNetworkOverview(adminSession.token, forceRefresh);
        setOverview(data);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Unable to retrieve Meta Earth testnet administrative telemetry.';
        setErrorMsg(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [adminSession?.token]
  );

  useEffect(() => {
    void loadOverview(false);
  }, [loadOverview]);

  const handleVerifyTx = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = txHashInput.trim();
    if (!cleaned) return;
    setVerifyingTx(true);
    try {
      const result = await verifyMeTransaction(cleaned);
      setTxVerification(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Transaction verification request failed.';
      showToast(msg, 'warning');
    } finally {
      setVerifyingTx(false);
    }
  };

  const net = overview?.networkStatus;
  const sessions = overview?.sessionStats;
  const recentErrors = overview?.recentNetworkErrors || [];

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Activity className="w-4 h-4 text-teal-700" />
            <h3 className="text-sm font-bold text-slate-900">
              Meta Earth (ME) Network Testnet Telemetry &amp; Wallet Sessions
            </h3>
          </div>
          <p className="text-xs text-slate-500">
            Live Tendermint RPC &amp; Cosmos LCD health, active in-memory wallet sessions, and recorded node errors.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {net?.explorerUrl && (
            <a
              href={net.explorerUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <span>Testnet Explorer</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          )}
          <button
            type="button"
            onClick={() => void loadOverview(true)}
            disabled={loading || refreshing}
            className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
          >
            {refreshing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>{refreshing ? 'Checking Node...' : 'Refresh Live Status'}</span>
          </button>
        </div>
      </div>

      <div className="p-6 space-y-6">
        {loading && !overview ? (
          <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-teal-700" />
            <span>Querying live Meta Earth testnet RPC and REST endpoints...</span>
          </div>
        ) : errorMsg ? (
          <div className="p-4 bg-red-50 border border-red-200 rounded-lg text-xs text-red-900 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              <div>
                <strong className="block">ME Network Telemetry Unavailable</strong>
                <span>{errorMsg}</span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadOverview(true)}
              className="px-3 py-1.5 bg-red-700 hover:bg-red-800 text-white rounded-md font-semibold shrink-0"
            >
              Retry
            </button>
          </div>
        ) : overview && net && sessions ? (
          <>
            {/* Top Telemetry Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                  Network Health
                </div>
                <div className="flex items-center gap-2">
                  {net.healthy ? (
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Healthy (Testnet)</span>
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-sm font-bold text-red-700">
                      <AlertTriangle className="w-4 h-4" />
                      <span>Degraded / Offline</span>
                    </span>
                  )}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  Syncing: {net.catchingUp === null ? 'Unknown' : net.catchingUp ? 'Catching up' : 'Caught up'} · Checked {formatShortTimestamp(overview.checkedAt)}
                </div>
              </div>

              <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                  Chain Identifier
                </div>
                <div className="text-sm font-bold font-mono text-slate-900 tabular-nums">
                  {net.chainId || 'Unavailable'}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  EVM Chain ID: {net.evmChainId} · Native: {net.denom.display} ({net.denom.base}, 10^{net.denom.exponent})
                </div>
              </div>

              <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                  Latest Block Height
                </div>
                <div className="text-lg font-bold font-mono text-slate-900 tabular-nums">
                  {net.latestBlockHeight ? Number(net.latestBlockHeight).toLocaleString() : 'Unavailable'}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  Block time: {formatShortTimestamp(net.latestBlockTime)}
                </div>
              </div>

              <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-slate-500" />
                  <span>Active Wallet Sessions</span>
                </div>
                <div className="text-lg font-bold font-mono text-slate-900 tabular-nums">
                  {sessions.activeWalletSessions}
                </div>
                <div className="text-[11px] text-slate-500 tabular-nums">
                  Locks: {sessions.activeWalletLocks} · Pending challenges: {sessions.pendingChallenges}
                </div>
              </div>
            </div>

            {/* Session-Only Honesty Notice */}
            <div className="p-3.5 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-950 flex items-start gap-2.5">
              <HardDrive className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-semibold">
                  Persistence Mode: Session-Only (In-Memory — Permanent Firestore Persistence Not Enabled)
                </div>
                <p className="text-[11px] text-amber-900 leading-relaxed">
                  {sessions.note} Verified wallet counts above reflect only the current running Express server process and clear if the server restarts.
                </p>
              </div>
            </div>

            {/* REST & RPC Endpoint Availability */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                <Server className="w-4 h-4 text-slate-600" />
                <span>Endpoint Availability</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <EndpointStatusBadge
                  label="Cosmos LCD / REST API"
                  status={net.restStatus}
                  url={net.endpoints?.restUrl}
                />
                <EndpointStatusBadge
                  label="Tendermint / CometBFT RPC"
                  status={net.rpcStatus}
                  url={net.endpoints?.rpcUrl}
                />
              </div>
              {(net.appName || net.version) && (
                <div className="text-[11px] text-slate-500 font-mono">
                  Node binary: {net.appName || 'me-chain'} {net.version ? `v${net.version}` : ''}
                </div>
              )}
            </div>

            {/* Admin Transaction Hash Inspector */}
            <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5 text-teal-700" />
                  <span>Inspect ME Network Transaction Hash (Real On-Chain Query)</span>
                </div>
                <span className="text-[11px] text-slate-500">Testnet Explorer Sync</span>
              </div>

              <form onSubmit={handleVerifyTx} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={txHashInput}
                  onChange={(e) => setTxHashInput(e.target.value)}
                  placeholder="Enter 64-character hex transaction hash (with or without 0x)..."
                  className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                />
                <button
                  type="submit"
                  disabled={verifyingTx || !txHashInput.trim()}
                  className="px-4 py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-60 transition-colors"
                >
                  {verifyingTx ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Search className="w-3.5 h-3.5" />
                  )}
                  <span>{verifyingTx ? 'Verifying...' : 'Verify Hash'}</span>
                </button>
              </form>

              {txVerification && (
                <div
                  className={`p-3 rounded-lg border text-xs space-y-2 ${
                    txVerification.status === 'successful'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                      : txVerification.status === 'pending'
                        ? 'bg-amber-50 border-amber-200 text-amber-950'
                        : txVerification.status === 'failed' ||
                            txVerification.status === 'network_unavailable'
                          ? 'bg-red-50 border-red-200 text-red-950'
                          : 'bg-white border-slate-300 text-slate-800'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-semibold">
                      {txVerification.status === 'successful' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                      ) : txVerification.status === 'pending' ? (
                        <Clock className="w-4 h-4 text-amber-700" />
                      ) : (
                        <AlertCircle className="w-4 h-4 text-slate-700" />
                      )}
                      <span className="uppercase tracking-wide text-[11px]">
                        Status: {txVerification.status.replace('_', ' ')}
                      </span>
                    </div>
                    {txVerification.transaction?.explorerUrl && (
                      <a
                        href={txVerification.transaction.explorerUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold underline"
                      >
                        <span>View on Explorer</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <p className="text-[11px]">{txVerification.message}</p>
                  {txVerification.transaction && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-1 text-[11px] font-mono tabular-nums">
                      <div>
                        <span className="text-slate-500 block font-sans">Height</span>
                        {txVerification.transaction.blockHeight || 'Pending'}
                      </div>
                      <div>
                        <span className="text-slate-500 block font-sans">Message</span>
                        {txVerification.transaction.messageType}
                      </div>
                      <div>
                        <span className="text-slate-500 block font-sans">Amount</span>
                        {txVerification.transaction.amount?.raw || 'None'}
                      </div>
                      <div>
                        <span className="text-slate-500 block font-sans">Timestamp</span>
                        {formatShortTimestamp(txVerification.transaction.timestamp)}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Recent Network Errors */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                  <ShieldAlert className="w-4 h-4 text-slate-600" />
                  <span>Recent ME Network Errors ({recentErrors.length})</span>
                </div>
                <span className="text-[11px] text-slate-500">
                  Bounded in-memory buffer (latest 25 events)
                </span>
              </div>

              {recentErrors.length === 0 ? (
                <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-600 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span>No Meta Earth testnet network errors recorded during this server session.</span>
                </div>
              ) : (
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] text-slate-500 uppercase border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Occurred</th>
                        <th className="px-3 py-2 font-semibold">Operation</th>
                        <th className="px-3 py-2 font-semibold">HTTP</th>
                        <th className="px-3 py-2 font-semibold">Message</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 bg-white">
                      {recentErrors.map((err) => (
                        <tr key={err.id}>
                          <td className="px-3 py-2 whitespace-nowrap text-[11px] text-slate-500 tabular-nums">
                            {formatShortTimestamp(err.occurredAt)}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-slate-800 whitespace-nowrap">
                            {err.operation}
                          </td>
                          <td className="px-3 py-2 font-mono text-[11px] text-red-700 whitespace-nowrap tabular-nums">
                            {err.statusCode ?? 'NET'}
                          </td>
                          <td className="px-3 py-2 text-[11px] text-slate-700 break-words max-w-md">
                            <div>{err.message}</div>
                            <div className="font-mono text-[10px] text-slate-400 truncate max-w-md">
                              {err.endpoint}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
};
