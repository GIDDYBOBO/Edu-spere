import crypto from 'node:crypto';
import { ethers } from 'ethers';
import { bech32 } from 'bech32';
import {
  makeSignDoc,
  rawEthSecp256k1PubkeyToRawAddress,
  rawSecp256k1PubkeyToRawAddress,
  serializeSignDoc,
} from '@cosmjs/amino';
import { Secp256k1, Secp256k1Signature, sha256 } from '@cosmjs/crypto';
import { fromBase64, toBase64, toBech32, toUtf8 } from '@cosmjs/encoding';

/**
 * Official Meta Earth Testnet HTTPS Endpoints & Chain Parameters
 * Verified live against Beta Hub (me-hub v2.0.18-8-g11ff9c02, mechain_400-1)
 * and aligned with openmetaearth/meta-earth-js-sdk v1.0.0 REST module paths.
 */
const DEFAULT_ME_TESTNET_REST_URL = 'https://beta-hub-1317.explorer-testnet.me';
const DEFAULT_ME_TESTNET_RPC_URL = 'https://beta-hub-26657.explorer-testnet.me';

function resolveHttpsUrl(envValue: string | undefined, fallback: string): string {
  const candidate = (envValue || '').trim();
  if (candidate && candidate.startsWith('https://')) {
    return candidate.replace(/\/+$/, '');
  }
  return fallback;
}

export const ME_TESTNET_REST_URL = resolveHttpsUrl(
  process.env.ME_TESTNET_REST_URL,
  DEFAULT_ME_TESTNET_REST_URL
);
export const ME_TESTNET_RPC_URL = resolveHttpsUrl(
  process.env.ME_TESTNET_RPC_URL,
  DEFAULT_ME_TESTNET_RPC_URL
);

export const ME_CHAIN_ID = 'mechain_400-1';
export const ME_EVM_CHAIN_ID = 400;
export const ME_BECH32_PREFIX = 'me';
export const ME_BASE_DENOM = 'umec';
export const ME_DISPLAY_DENOM = 'MEC';
export const ME_DENOM_EXPONENT = 8;
export const ME_TESTNET_EXPLORER_URL = 'https://www.explorer-testnet.me';

const REQUEST_TIMEOUT_MS = 8000;
const CHALLENGE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const NETWORK_CACHE_TTL_MS = 20 * 1000; // 20 seconds

export type WalletConnectionType = 'cosmos' | 'evm' | 'mepass_bridge';

export type MeIdLookupStatus =
  | 'not_checked'
  | 'me_id_not_found'
  | 'me_id_found_inactive'
  | 'me_id_found_active'
  | 'lookup_failed';

export interface MeIdRecord {
  did: string;
  address: string;
  status: string;
  isActive: boolean;
  kycLevel: string;
  regionId: string;
  subAccount: string;
  lookupSource: 'address' | 'did' | 'sub_account' | 'converted_me_address';
}

export interface MeIdLookupResult {
  ok: boolean;
  found: boolean;
  status: MeIdLookupStatus;
  queryType: 'address' | 'did' | 'sub_account';
  normalizedQuery: string;
  convertedMeAddress?: string | null;
  record: MeIdRecord | null;
  error?: string;
  checkedAt: string;
}

export interface MePublicBalanceResult {
  address: string;
  umecAmount: string;
  mecFormatted: string;
  exponent: number;
  rawBalances: Array<{ denom: string; amount: string }>;
}

export interface MeNetworkErrorEntry {
  id: string;
  operation: string;
  endpoint: string;
  statusCode: number | null;
  message: string;
  occurredAt: string;
}

export interface MeNetworkStatusResult {
  ok: boolean;
  healthy: boolean;
  environment: 'testnet';
  chainId: string;
  expectedChainId: string;
  evmChainId: number;
  appName: string | null;
  version: string | null;
  rpcStatus: 'online' | 'degraded' | 'offline';
  restStatus: 'online' | 'degraded' | 'offline';
  latestBlockHeight: string | null;
  latestBlockTime: string | null;
  catchingUp: boolean | null;
  denom: {
    base: string;
    display: string;
    exponent: number;
  };
  explorerUrl: string;
  endpoints: {
    restUrl: string;
    rpcUrl: string;
  };
  mePassOAuth: {
    configured: boolean;
    portalUrl: string;
    note: string;
  };
  sdkReference: {
    packageName: string;
    documentedVersion: string;
    repositoryUrl: string;
    npmPublished: boolean;
    notes: string;
  };
  checkedAt: string;
}

export type MeNetworkTransactionStatus = 'successful' | 'failed' | 'pending';

export type MeTxVerificationStatus =
  | 'successful'
  | 'failed'
  | 'pending'
  | 'not_found'
  | 'network_unavailable'
  | 'invalid_hash';

export interface MeNetworkTransaction {
  hash: string;
  messageType: string;
  sender: string | null;
  recipient: string | null;
  direction?: 'sent' | 'received' | 'self' | 'activity';
  amount: {
    umecAmount: string | null;
    mecFormatted: string | null;
    displayDenom: string;
    raw: string;
  } | null;
  fee: {
    umecAmount: string | null;
    mecFormatted: string | null;
    raw: string;
  } | null;
  blockHeight: string | null;
  status: MeNetworkTransactionStatus;
  code: number;
  codespace: string | null;
  errorLog: string | null;
  gasUsed: string | null;
  gasWanted: string | null;
  timestamp: string | null;
  explorerUrl: string;
}

export interface MeAddressTransactionsResult {
  ok: boolean;
  address: string;
  explorerAddressUrl: string;
  transactions: MeNetworkTransaction[];
  error?: string;
  checkedAt: string;
}

export interface MeTransactionVerificationResult {
  ok: boolean;
  status: MeTxVerificationStatus;
  confirmed: boolean;
  queryHash: string;
  normalizedHash: string | null;
  message: string;
  transaction: MeNetworkTransaction | null;
  error?: string;
  checkedAt: string;
}

export interface MeAdminNetworkOverview {
  ok: true;
  networkStatus: MeNetworkStatusResult;
  sessionStats: {
    activeWalletSessions: number;
    activeWalletLocks: number;
    pendingChallenges: number;
    persistenceMode: 'session_verified';
    persistentFirestoreEnabled: false;
    note: string;
  };
  recentNetworkErrors: MeNetworkErrorEntry[];
  checkedAt: string;
}

export interface WalletOwnershipChallenge {
  challengeId: string;
  uid: string;
  email: string;
  walletType: WalletConnectionType;
  address: string;
  derivedMeAddress: string;
  derivedEvmAddress: string;
  nonce: string;
  chainId: string;
  message: string;
  issuedAt: string;
  expiresAt: number;
  used: boolean;
}

export interface VerifiedMeWalletSession {
  connected: true;
  uid: string;
  email: string;
  walletType: WalletConnectionType;
  walletAddress: string;
  derivedMeAddress: string;
  derivedEvmAddress: string;
  ownershipVerified: true;
  connectedAt: string;
  lastCheckedAt: string;
  meIdStatus: MeIdLookupStatus;
  meId: MeIdRecord | null;
  meIdError?: string;
  balances: MePublicBalanceResult | null;
  network: {
    environment: 'testnet';
    chainId: string;
    healthy: boolean;
    latestBlockHeight: string | null;
  };
  persistence: {
    persistedToFirestore: false;
    mode: 'session_verified';
    reason: string;
  };
}

// ------------------------------------------------------------------
// In-Memory Replay Protection, Active Session & Rate Limit Stores
// ------------------------------------------------------------------
const CHALLENGE_TTL_MS_STALE_SESSION = 12 * 60 * 60 * 1000; // 12 hours max stale wallet session age
const pendingChallenges = new Map<string, WalletOwnershipChallenge>();
const activeSessionsByUid = new Map<string, VerifiedMeWalletSession>();
// Maps canonical lowercase keys (both me1... and 0x...) -> uid to enforce 1-wallet-1-account uniqueness
const activeWalletLocks = new Map<string, string>();
const recentNetworkErrors: MeNetworkErrorEntry[] = [];
const MAX_RECENT_NETWORK_ERRORS = 25;

function recordNetworkError(params: {
  operation: string;
  endpoint: string;
  statusCode: number | null;
  message: string;
}): void {
  const safeEndpoint = params.endpoint.split('?')[0].slice(0, 180);
  recentNetworkErrors.unshift({
    id: crypto.randomUUID(),
    operation: params.operation,
    endpoint: safeEndpoint,
    statusCode: params.statusCode,
    message: String(params.message || 'Network error').slice(0, 260),
    occurredAt: new Date().toISOString(),
  });
  if (recentNetworkErrors.length > MAX_RECENT_NETWORK_ERRORS) {
    recentNetworkErrors.length = MAX_RECENT_NETWORK_ERRORS;
  }
}

const rateLimitWindows = new Map<string, number[]>();

export function checkRateLimit(
  bucketKey: string,
  maxRequests: number,
  windowMs: number
): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
  const now = Date.now();
  const timestamps = (rateLimitWindows.get(bucketKey) || []).filter((t) => now - t < windowMs);
  if (timestamps.length >= maxRequests) {
    const oldest = timestamps[0] || now;
    const retryAfterSeconds = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    rateLimitWindows.set(bucketKey, timestamps);
    return { allowed: false, retryAfterSeconds };
  }
  timestamps.push(now);
  rateLimitWindows.set(bucketKey, timestamps);
  return { allowed: true };
}

function purgeExpiredChallenges(): void {
  const now = Date.now();
  for (const [id, ch] of pendingChallenges.entries()) {
    if (ch.used || now > ch.expiresAt + 60_000) {
      pendingChallenges.delete(id);
    }
  }
}

// ------------------------------------------------------------------
// Address Validation & Bech32 <-> EVM Conversion
// ------------------------------------------------------------------
export function normalizeMeAddress(input: string): string | null {
  const trimmed = String(input || '').trim().toLowerCase();
  if (!trimmed.startsWith(`${ME_BECH32_PREFIX}1`) || trimmed.length < 39 || trimmed.length > 90) {
    return null;
  }
  try {
    const decoded = bech32.decode(trimmed);
    if (decoded.prefix !== ME_BECH32_PREFIX) return null;
    const rawBytes = bech32.fromWords(decoded.words);
    if (rawBytes.length !== 20) return null;
    return trimmed;
  } catch {
    return null;
  }
}

export function normalizeEvmAddress(input: string): string | null {
  const trimmed = String(input || '').trim();
  if (!/^0x[a-fA-F0-9]{40}$/.test(trimmed)) return null;
  if (!ethers.isAddress(trimmed)) return null;
  return ethers.getAddress(trimmed);
}

export function normalizeMeDid(input: string): string | null {
  const trimmed = String(input || '').trim();
  if (!/^[a-zA-Z0-9_-]{4,64}$/.test(trimmed)) return null;
  return trimmed;
}

export function evmToMeAddress(evmAddress: string): string {
  const checksummed = ethers.getAddress(evmAddress);
  const hex = checksummed.slice(2);
  const bytes = Buffer.from(hex, 'hex');
  return bech32.encode(ME_BECH32_PREFIX, bech32.toWords(bytes));
}

export function meToEvmAddress(meAddress: string): string {
  const decoded = bech32.decode(meAddress.toLowerCase());
  const rawBytes = Buffer.from(bech32.fromWords(decoded.words));
  return ethers.getAddress(`0x${rawBytes.toString('hex')}`);
}

// ------------------------------------------------------------------
// HTTPS Fetch Helper with Strict Timeout
// ------------------------------------------------------------------
async function fetchJsonWithTimeout<T>(
  url: string,
  timeoutMs = REQUEST_TIMEOUT_MS
): Promise<{ status: number; ok: boolean; data: T | null; rawText: string }> {
  if (!url.startsWith('https://')) {
    throw new Error('Only HTTPS Meta Earth network endpoints are permitted.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const resp = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'User-Agent': 'EduSphereNigeria-Harbor2026/1.0',
      },
    });
    const rawText = await resp.text();
    let parsed: T | null = null;
    try {
      parsed = JSON.parse(rawText) as T;
    } catch {
      parsed = null;
    }
    return {
      status: resp.status,
      ok: resp.ok,
      data: parsed,
      rawText,
    };
  } finally {
    clearTimeout(timer);
  }
}

// ------------------------------------------------------------------
// Network Connectivity & Verified Chain Metadata
// ------------------------------------------------------------------
let cachedNetworkStatus: { expiresAt: number; payload: MeNetworkStatusResult } | null = null;

export function getMePassOAuthConfigStatus() {
  const configured = Boolean(
    (process.env.ME_PASS_APP_CODE || '').trim() &&
      (process.env.ME_PASS_SECRET_KEY || '').trim()
  );
  return {
    configured,
    portalUrl: 'https://mepassportal-open.mec.me/en-US',
    note: configured
      ? 'ME Pass Open Platform partner credentials are configured.'
      : 'ME Pass App OAuth / QR authorization requires approved developer partner credentials (appCode & secretKey) from mepassportal-open.mec.me.',
  };
}

export async function getMeNetworkStatus(forceRefresh = false): Promise<MeNetworkStatusResult> {
  const now = Date.now();
  if (!forceRefresh && cachedNetworkStatus && now < cachedNetworkStatus.expiresAt) {
    return cachedNetworkStatus.payload;
  }

  const [rpcRes, nodeInfoRes, denomRes] = await Promise.allSettled([
    fetchJsonWithTimeout<{
      result?: {
        node_info?: { network?: string; version?: string };
        sync_info?: {
          latest_block_height?: string;
          latest_block_time?: string;
          catching_up?: boolean;
        };
      };
    }>(`${ME_TESTNET_RPC_URL}/status`),
    fetchJsonWithTimeout<{
      default_node_info?: { network?: string; version?: string };
      application_version?: { app_name?: string; version?: string };
    }>(`${ME_TESTNET_REST_URL}/cosmos/base/tendermint/v1beta1/node_info`),
    fetchJsonWithTimeout<{
      metadatas?: Array<{
        base?: string;
        display?: string;
        denom_units?: Array<{ denom?: string; exponent?: number }>;
      }>;
    }>(`${ME_TESTNET_REST_URL}/cosmos/bank/v1beta1/denoms_metadata`),
  ]);

  let rpcStatus: 'online' | 'degraded' | 'offline' = 'offline';
  let restStatus: 'online' | 'degraded' | 'offline' = 'offline';
  let observedChainId = '';
  let latestBlockHeight: string | null = null;
  let latestBlockTime: string | null = null;
  let catchingUp: boolean | null = null;
  let appName: string | null = null;
  let version: string | null = null;
  let exponent = ME_DENOM_EXPONENT;

  if (rpcRes.status === 'fulfilled' && rpcRes.value.ok && rpcRes.value.data?.result) {
    rpcStatus = 'online';
    observedChainId = rpcRes.value.data.result.node_info?.network || observedChainId;
    latestBlockHeight = rpcRes.value.data.result.sync_info?.latest_block_height || null;
    latestBlockTime = rpcRes.value.data.result.sync_info?.latest_block_time || null;
    catchingUp =
      typeof rpcRes.value.data.result.sync_info?.catching_up === 'boolean'
        ? rpcRes.value.data.result.sync_info.catching_up
        : null;
  } else if (rpcRes.status === 'fulfilled') {
    rpcStatus = 'degraded';
    recordNetworkError({
      operation: 'network_status_rpc',
      endpoint: `${ME_TESTNET_RPC_URL}/status`,
      statusCode: rpcRes.value.status,
      message: `RPC /status returned HTTP ${rpcRes.value.status}.`,
    });
  } else {
    recordNetworkError({
      operation: 'network_status_rpc',
      endpoint: `${ME_TESTNET_RPC_URL}/status`,
      statusCode: null,
      message: rpcRes.reason instanceof Error ? rpcRes.reason.message : 'RPC /status unreachable.',
    });
  }

  if (nodeInfoRes.status === 'fulfilled' && nodeInfoRes.value.ok && nodeInfoRes.value.data) {
    restStatus = 'online';
    observedChainId =
      nodeInfoRes.value.data.default_node_info?.network || observedChainId;
    appName = nodeInfoRes.value.data.application_version?.app_name || null;
    version = nodeInfoRes.value.data.application_version?.version || null;
  } else if (nodeInfoRes.status === 'fulfilled') {
    restStatus = 'degraded';
    recordNetworkError({
      operation: 'network_status_rest',
      endpoint: `${ME_TESTNET_REST_URL}/cosmos/base/tendermint/v1beta1/node_info`,
      statusCode: nodeInfoRes.value.status,
      message: `REST node_info returned HTTP ${nodeInfoRes.value.status}.`,
    });
  } else {
    recordNetworkError({
      operation: 'network_status_rest',
      endpoint: `${ME_TESTNET_REST_URL}/cosmos/base/tendermint/v1beta1/node_info`,
      statusCode: null,
      message:
        nodeInfoRes.reason instanceof Error
          ? nodeInfoRes.reason.message
          : 'REST node_info unreachable.',
    });
  }

  if (denomRes.status === 'fulfilled' && denomRes.value.ok && denomRes.value.data?.metadatas) {
    const mecMeta = denomRes.value.data.metadatas.find((m) => m.base === ME_BASE_DENOM);
    const displayUnit = mecMeta?.denom_units?.find(
      (u) => u.denom === ME_DISPLAY_DENOM && typeof u.exponent === 'number'
    );
    if (displayUnit && typeof displayUnit.exponent === 'number') {
      exponent = displayUnit.exponent;
    }
  } else if (denomRes.status === 'fulfilled' && !denomRes.value.ok) {
    recordNetworkError({
      operation: 'denom_metadata',
      endpoint: `${ME_TESTNET_REST_URL}/cosmos/bank/v1beta1/denoms_metadata`,
      statusCode: denomRes.value.status,
      message: `Denom metadata lookup returned HTTP ${denomRes.value.status}.`,
    });
  } else if (denomRes.status === 'rejected') {
    recordNetworkError({
      operation: 'denom_metadata',
      endpoint: `${ME_TESTNET_REST_URL}/cosmos/bank/v1beta1/denoms_metadata`,
      statusCode: null,
      message: denomRes.reason instanceof Error ? denomRes.reason.message : 'Denom metadata unreachable.',
    });
  }

  const healthy =
    observedChainId === ME_CHAIN_ID &&
    (restStatus === 'online' || rpcStatus === 'online');

  const payload: MeNetworkStatusResult = {
    ok: healthy,
    healthy,
    environment: 'testnet',
    chainId: observedChainId || ME_CHAIN_ID,
    expectedChainId: ME_CHAIN_ID,
    evmChainId: ME_EVM_CHAIN_ID,
    appName,
    version,
    rpcStatus,
    restStatus,
    latestBlockHeight,
    latestBlockTime,
    catchingUp,
    denom: {
      base: ME_BASE_DENOM,
      display: ME_DISPLAY_DENOM,
      exponent,
    },
    explorerUrl: ME_TESTNET_EXPLORER_URL,
    endpoints: {
      restUrl: ME_TESTNET_REST_URL,
      rpcUrl: ME_TESTNET_RPC_URL,
    },
    mePassOAuth: getMePassOAuthConfigStatus(),
    sdkReference: {
      packageName: 'meta-earth-js-sdk',
      documentedVersion: '1.0.0',
      repositoryUrl: 'https://github.com/openmetaearth/meta-earth-js-sdk',
      npmPublished: false,
      notes:
        'Using official meta-earth-js-sdk v1.0.0 REST module routes over HTTPS testnet (mechain_400-1) because the SDK ships plain-HTTP defaults and is not published on npm.',
    },
    checkedAt: new Date().toISOString(),
  };

  cachedNetworkStatus = {
    expiresAt: Date.now() + NETWORK_CACHE_TTL_MS,
    payload,
  };
  return payload;
}

// ------------------------------------------------------------------
// Public Balance Lookup (Read-Only)
// ------------------------------------------------------------------
export async function getMePublicBalances(address: string): Promise<MePublicBalanceResult | null> {
  const meAddr = normalizeMeAddress(address) || (() => {
    const evm = normalizeEvmAddress(address);
    return evm ? evmToMeAddress(evm) : null;
  })();

  if (!meAddr) {
    return null;
  }

  try {
    const resp = await fetchJsonWithTimeout<{
      balances?: Array<{ denom: string; amount: string }>;
    }>(`${ME_TESTNET_REST_URL}/cosmos/bank/v1beta1/balances/${encodeURIComponent(meAddr)}`);

    if (!resp.ok || !resp.data) {
      recordNetworkError({
        operation: 'balance_lookup',
        endpoint: `${ME_TESTNET_REST_URL}/cosmos/bank/v1beta1/balances`,
        statusCode: resp.status,
        message: `Balance lookup returned HTTP ${resp.status}.`,
      });
      return null;
    }

    const rawBalances = Array.isArray(resp.data.balances) ? resp.data.balances : [];
    const umecEntry = rawBalances.find((b) => b.denom === ME_BASE_DENOM);
    const umecAmount = umecEntry?.amount || '0';
    let mecFormatted = '0';
    try {
      mecFormatted = ethers.formatUnits(umecAmount, ME_DENOM_EXPONENT);
    } catch {
      mecFormatted = '0';
    }

    return {
      address: meAddr,
      umecAmount,
      mecFormatted,
      exponent: ME_DENOM_EXPONENT,
      rawBalances,
    };
  } catch (err) {
    recordNetworkError({
      operation: 'balance_lookup',
      endpoint: `${ME_TESTNET_REST_URL}/cosmos/bank/v1beta1/balances`,
      statusCode: null,
      message: err instanceof Error ? err.message : 'Balance lookup failed.',
    });
    return null;
  }
}

// ------------------------------------------------------------------
// Transaction History & Hash Verification (Cosmos REST + Tendermint RPC)
// ------------------------------------------------------------------
interface RawCosmosCoin {
  denom?: string;
  amount?: string;
}

interface RawCosmosTxMessage {
  '@type'?: string;
  from_address?: string;
  to_address?: string;
  sender?: string;
  recipient?: string;
  receiver?: string;
  signer?: string;
  staker_address?: string;
  owner_address?: string;
  delegator_address?: string;
  validator_address?: string;
  voter?: string;
  amount?: RawCosmosCoin[] | RawCosmosCoin;
}

interface RawCosmosTxBodyContainer {
  body?: {
    messages?: RawCosmosTxMessage[];
    memo?: string;
  };
  auth_info?: {
    fee?: {
      amount?: RawCosmosCoin[];
      gas_limit?: string;
    };
  };
}

interface RawCosmosTxEventAttr {
  key?: string;
  value?: string;
}

interface RawCosmosTxEvent {
  type?: string;
  attributes?: RawCosmosTxEventAttr[];
}

interface RawCosmosTxResponse {
  height?: string;
  txhash?: string;
  codespace?: string;
  code?: number;
  raw_log?: string;
  gas_wanted?: string;
  gas_used?: string;
  timestamp?: string;
  logs?: Array<{ events?: RawCosmosTxEvent[] }>;
  events?: RawCosmosTxEvent[];
}

export function normalizeTxHash(input: string): string | null {
  let trimmed = String(input || '').trim();
  if (/^0x[0-9a-fA-F]{64}$/.test(trimmed)) {
    trimmed = trimmed.slice(2);
  }
  if (!/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return null;
  }
  return trimmed.toUpperCase();
}

export function buildExplorerTxUrl(txHash: string): string {
  return `${ME_TESTNET_EXPLORER_URL}/transactions/${txHash.toUpperCase()}`;
}

export function buildExplorerAddressUrl(meAddress: string): string {
  return `${ME_TESTNET_EXPLORER_URL}/accountDetails/${meAddress}`;
}

function formatUmecSafe(umecAmount: string): string {
  try {
    return ethers.formatUnits(umecAmount, ME_DENOM_EXPONENT);
  } catch {
    return '0';
  }
}

function parseCoinSummary(
  coinsInput: RawCosmosCoin[] | RawCosmosCoin | undefined
): MeNetworkTransaction['amount'] {
  const list = Array.isArray(coinsInput)
    ? coinsInput
    : coinsInput && typeof coinsInput === 'object'
      ? [coinsInput]
      : [];

  const valid = list.filter(
    (c) => typeof c?.denom === 'string' && c.denom && typeof c?.amount === 'string' && c.amount !== ''
  );
  if (valid.length === 0) return null;

  const umecCoin = valid.find((c) => c.denom === ME_BASE_DENOM);
  if (umecCoin && umecCoin.amount) {
    return {
      umecAmount: umecCoin.amount,
      mecFormatted: formatUmecSafe(umecCoin.amount),
      displayDenom: ME_DISPLAY_DENOM,
      raw: `${umecCoin.amount} ${ME_BASE_DENOM}`,
    };
  }

  const first = valid[0];
  return {
    umecAmount: null,
    mecFormatted: null,
    displayDenom: first.denom || 'unknown',
    raw: `${first.amount} ${first.denom}`,
  };
}

function parseCoinString(coinStr: string): RawCosmosCoin[] {
  const coins: RawCosmosCoin[] = [];
  for (const part of coinStr.split(',')) {
    const match = part.trim().match(/^([0-9]+)([a-zA-Z/._-]+)$/);
    if (match) {
      coins.push({ amount: match[1], denom: match[2] });
    }
  }
  return coins;
}

function collectEventAttributes(resp: RawCosmosTxResponse): Map<string, string[]> {
  const attrs = new Map<string, string[]>();
  const addEvent = (ev: RawCosmosTxEvent) => {
    const evType = ev.type || '';
    for (const a of ev.attributes || []) {
      if (!a.key || typeof a.value !== 'string') continue;
      const k = `${evType}.${a.key}`;
      const existing = attrs.get(k) || [];
      existing.push(a.value);
      attrs.set(k, existing);
    }
  };
  for (const logEntry of resp.logs || []) {
    for (const ev of logEntry.events || []) addEvent(ev);
  }
  for (const ev of resp.events || []) addEvent(ev);
  return attrs;
}

function parseCosmosTxRecord(
  txBody: RawCosmosTxBodyContainer | undefined,
  txResp: RawCosmosTxResponse,
  queriedMeAddress?: string
): MeNetworkTransaction | null {
  const hash = normalizeTxHash(txResp.txhash || '');
  if (!hash) return null;

  const messages = Array.isArray(txBody?.body?.messages) ? txBody!.body!.messages! : [];
  const primaryMsg = messages[0] || {};
  const rawType = typeof primaryMsg['@type'] === 'string' ? primaryMsg['@type'] : '';
  const messageType = rawType ? rawType.split('.').pop() || rawType : 'Transaction';

  const eventAttrs = collectEventAttributes(txResp);

  const senderCandidates = [
    primaryMsg.from_address,
    primaryMsg.sender,
    primaryMsg.delegator_address,
    primaryMsg.staker_address,
    primaryMsg.owner_address,
    primaryMsg.signer,
    primaryMsg.voter,
    eventAttrs.get('transfer.sender')?.[0],
    eventAttrs.get('message.sender')?.[0],
  ];
  const sender =
    senderCandidates.find((v) => typeof v === 'string' && v.trim().length > 0)?.trim() || null;

  const recipientCandidates = [
    primaryMsg.to_address,
    primaryMsg.recipient,
    primaryMsg.receiver,
    primaryMsg.validator_address,
    eventAttrs.get('transfer.recipient')?.[0],
    eventAttrs.get('coin_received.receiver')?.[0],
  ];
  const recipient =
    recipientCandidates.find((v) => typeof v === 'string' && v.trim().length > 0)?.trim() || null;

  let amount = parseCoinSummary(primaryMsg.amount);
  if (!amount) {
    const transferAmt = eventAttrs.get('transfer.amount')?.[0];
    if (transferAmt) {
      amount = parseCoinSummary(parseCoinString(transferAmt));
    }
  }

  let fee: MeNetworkTransaction['fee'] = null;
  if (txBody?.auth_info?.fee) {
    const feeCoins = Array.isArray(txBody.auth_info.fee.amount)
      ? txBody.auth_info.fee.amount
      : [];
    if (feeCoins.length === 0) {
      fee = { umecAmount: '0', mecFormatted: '0', raw: `0 ${ME_BASE_DENOM}` };
    } else {
      const parsedFee = parseCoinSummary(feeCoins);
      if (parsedFee) {
        fee = {
          umecAmount: parsedFee.umecAmount,
          mecFormatted: parsedFee.mecFormatted,
          raw: parsedFee.raw,
        };
      }
    }
  }

  const heightStr = txResp.height ? String(txResp.height).trim() : null;
  const heightNum = heightStr ? Number(heightStr) : 0;
  const code = typeof txResp.code === 'number' ? txResp.code : Number(txResp.code || 0);

  let status: MeNetworkTransactionStatus;
  if (!heightStr || !Number.isFinite(heightNum) || heightNum <= 0) {
    status = 'pending';
  } else if (code === 0) {
    status = 'successful';
  } else {
    status = 'failed';
  }

  let direction: MeNetworkTransaction['direction'] = 'activity';
  if (queriedMeAddress) {
    const qLower = queriedMeAddress.toLowerCase();
    const isSender = sender?.toLowerCase() === qLower;
    const isRecipient = recipient?.toLowerCase() === qLower;
    if (isSender && isRecipient) direction = 'self';
    else if (isSender) direction = 'sent';
    else if (isRecipient) direction = 'received';
  }

  return {
    hash,
    messageType,
    sender,
    recipient,
    direction: queriedMeAddress ? direction : undefined,
    amount,
    fee,
    blockHeight: heightStr && heightNum > 0 ? heightStr : null,
    status,
    code,
    codespace: typeof txResp.codespace === 'string' && txResp.codespace ? txResp.codespace : null,
    errorLog:
      status === 'failed' && typeof txResp.raw_log === 'string' && txResp.raw_log.trim()
        ? txResp.raw_log.trim().slice(0, 320)
        : null,
    gasUsed: txResp.gas_used ? String(txResp.gas_used) : null,
    gasWanted: txResp.gas_wanted ? String(txResp.gas_wanted) : null,
    timestamp: txResp.timestamp ? String(txResp.timestamp) : null,
    explorerUrl: buildExplorerTxUrl(hash),
  };
}

export async function getMeAddressTransactions(
  addressInput: string,
  limit = 10
): Promise<MeAddressTransactionsResult> {
  const checkedAt = new Date().toISOString();
  const meAddr =
    normalizeMeAddress(addressInput) ||
    (() => {
      const evm = normalizeEvmAddress(addressInput);
      return evm ? evmToMeAddress(evm) : null;
    })();

  if (!meAddr) {
    return {
      ok: false,
      address: String(addressInput || '').trim(),
      explorerAddressUrl: ME_TESTNET_EXPLORER_URL,
      transactions: [],
      error: 'Invalid wallet address. Expected a Meta Earth (me1...) or EVM (0x...) address.',
      checkedAt,
    };
  }

  const clampedLimit = Math.max(1, Math.min(20, Math.floor(limit)));
  const senderUrl = `${ME_TESTNET_REST_URL}/cosmos/tx/v1beta1/txs?events=${encodeURIComponent(
    `message.sender='${meAddr}'`
  )}&pagination.limit=${clampedLimit}&order_by=ORDER_BY_DESC`;
  const recipientUrl = `${ME_TESTNET_REST_URL}/cosmos/tx/v1beta1/txs?events=${encodeURIComponent(
    `transfer.recipient='${meAddr}'`
  )}&pagination.limit=${clampedLimit}&order_by=ORDER_BY_DESC`;

  interface CosmosTxSearchPayload {
    txs?: RawCosmosTxBodyContainer[];
    tx_responses?: RawCosmosTxResponse[];
    message?: string;
  }

  const [senderRes, recipientRes] = await Promise.allSettled([
    fetchJsonWithTimeout<CosmosTxSearchPayload>(senderUrl),
    fetchJsonWithTimeout<CosmosTxSearchPayload>(recipientUrl),
  ]);

  const txMap = new Map<string, MeNetworkTransaction>();
  let anySucceeded = false;

  const ingest = (
    settled: PromiseSettledResult<{
      status: number;
      ok: boolean;
      data: CosmosTxSearchPayload | null;
      rawText: string;
    }>,
    label: string,
    url: string
  ) => {
    if (settled.status === 'fulfilled' && settled.value.ok && settled.value.data) {
      anySucceeded = true;
      const txs = Array.isArray(settled.value.data.txs) ? settled.value.data.txs : [];
      const resps = Array.isArray(settled.value.data.tx_responses)
        ? settled.value.data.tx_responses
        : [];
      for (let i = 0; i < resps.length; i++) {
        const parsed = parseCosmosTxRecord(txs[i], resps[i], meAddr);
        if (parsed && !txMap.has(parsed.hash)) {
          txMap.set(parsed.hash, parsed);
        }
      }
    } else if (settled.status === 'fulfilled') {
      recordNetworkError({
        operation: label,
        endpoint: url,
        statusCode: settled.value.status,
        message:
          settled.value.data?.message || `Testnet tx search returned HTTP ${settled.value.status}.`,
      });
    } else {
      recordNetworkError({
        operation: label,
        endpoint: url,
        statusCode: null,
        message:
          settled.reason instanceof Error ? settled.reason.message : 'Testnet tx search failed.',
      });
    }
  };

  ingest(senderRes, 'address_tx_sender', senderUrl);
  ingest(recipientRes, 'address_tx_recipient', recipientUrl);

  if (!anySucceeded) {
    return {
      ok: false,
      address: meAddr,
      explorerAddressUrl: buildExplorerAddressUrl(meAddr),
      transactions: [],
      error: 'Unable to retrieve transaction history from Meta Earth testnet right now.',
      checkedAt,
    };
  }

  const sorted = Array.from(txMap.values())
    .sort((a, b) => {
      const hA = Number(a.blockHeight || 0);
      const hB = Number(b.blockHeight || 0);
      if (hB !== hA) return hB - hA;
      return (b.timestamp || '').localeCompare(a.timestamp || '');
    })
    .slice(0, clampedLimit);

  return {
    ok: true,
    address: meAddr,
    explorerAddressUrl: buildExplorerAddressUrl(meAddr),
    transactions: sorted,
    checkedAt,
  };
}

export async function verifyMeTransactionHash(
  hashInput: string
): Promise<MeTransactionVerificationResult> {
  const checkedAt = new Date().toISOString();
  const queryHash = String(hashInput || '').trim();
  const normalizedHash = normalizeTxHash(queryHash);

  if (!normalizedHash) {
    return {
      ok: false,
      status: 'invalid_hash',
      confirmed: false,
      queryHash,
      normalizedHash: null,
      message: 'Invalid transaction hash format. Enter a 64-character hexadecimal hash.',
      transaction: null,
      error: 'Invalid transaction hash format. Enter a 64-character hexadecimal hash.',
      checkedAt,
    };
  }

  const restTxUrl = `${ME_TESTNET_REST_URL}/cosmos/tx/v1beta1/txs/${normalizedHash}`;
  let restReachable = false;
  let restExplicitNotFound = false;

  try {
    const resp = await fetchJsonWithTimeout<{
      tx?: RawCosmosTxBodyContainer;
      tx_response?: RawCosmosTxResponse;
      code?: number;
      message?: string;
    }>(restTxUrl);

    if (resp.ok && resp.data?.tx_response) {
      const parsed = parseCosmosTxRecord(resp.data.tx, resp.data.tx_response);
      if (parsed) {
        if (parsed.status === 'pending') {
          return {
            ok: true,
            status: 'pending',
            confirmed: false,
            queryHash,
            normalizedHash,
            message:
              'Transaction is unconfirmed (height 0 / awaiting block inclusion). Do not treat as successful yet.',
            transaction: parsed,
            checkedAt,
          };
        }
        if (parsed.status === 'successful') {
          return {
            ok: true,
            status: 'successful',
            confirmed: true,
            queryHash,
            normalizedHash,
            message: `Transaction confirmed successfully at block #${parsed.blockHeight}.`,
            transaction: parsed,
            checkedAt,
          };
        }
        return {
          ok: true,
          status: 'failed',
          confirmed: true,
          queryHash,
          normalizedHash,
          message: `Transaction was included at block #${parsed.blockHeight} but failed on-chain (code ${parsed.code}).`,
          transaction: parsed,
          checkedAt,
        };
      }
    }

    const msgLower = `${resp.data?.message || ''} ${resp.rawText || ''}`.toLowerCase();
    if (resp.status === 404 || msgLower.includes('tx not found')) {
      restReachable = true;
      restExplicitNotFound = true;
    } else {
      recordNetworkError({
        operation: 'verify_tx_rest',
        endpoint: restTxUrl,
        statusCode: resp.status,
        message: resp.data?.message || `REST tx query returned HTTP ${resp.status}.`,
      });
    }
  } catch (err) {
    recordNetworkError({
      operation: 'verify_tx_rest',
      endpoint: restTxUrl,
      statusCode: null,
      message: err instanceof Error ? err.message : 'REST tx verification request failed.',
    });
  }

  // Cross-check Tendermint RPC mempool (/unconfirmed_txs) and indexed tx (/tx)
  const unconfirmedUrl = `${ME_TESTNET_RPC_URL}/unconfirmed_txs?limit=100`;
  const rpcTxUrl = `${ME_TESTNET_RPC_URL}/tx?hash=0x${normalizedHash}`;

  const [mempoolRes, rpcTxRes] = await Promise.allSettled([
    fetchJsonWithTimeout<{ result?: { txs?: string[] } }>(unconfirmedUrl),
    fetchJsonWithTimeout<{
      result?: {
        hash?: string;
        height?: string;
        tx_result?: { code?: number; codespace?: string; log?: string; gas_used?: string; gas_wanted?: string };
      };
      error?: { message?: string; data?: string };
    }>(rpcTxUrl),
  ]);

  let rpcReachable = false;

  if (mempoolRes.status === 'fulfilled' && mempoolRes.value.ok && mempoolRes.value.data?.result) {
    rpcReachable = true;
    const rawTxs = Array.isArray(mempoolRes.value.data.result.txs)
      ? mempoolRes.value.data.result.txs
      : [];
    const foundInMempool = rawTxs.some((b64) => {
      try {
        const computed = crypto
          .createHash('sha256')
          .update(Buffer.from(b64, 'base64'))
          .digest('hex')
          .toUpperCase();
        return computed === normalizedHash;
      } catch {
        return false;
      }
    });

    if (foundInMempool) {
      return {
        ok: true,
        status: 'pending',
        confirmed: false,
        queryHash,
        normalizedHash,
        message:
          'Transaction is currently pending in the Meta Earth testnet mempool and is not yet confirmed in a block.',
        transaction: {
          hash: normalizedHash,
          messageType: 'Unconfirmed Mempool Transaction',
          sender: null,
          recipient: null,
          amount: null,
          fee: null,
          blockHeight: null,
          status: 'pending',
          code: 0,
          codespace: null,
          errorLog: null,
          gasUsed: null,
          gasWanted: null,
          timestamp: null,
          explorerUrl: buildExplorerTxUrl(normalizedHash),
        },
        checkedAt,
      };
    }
  } else if (mempoolRes.status === 'rejected') {
    recordNetworkError({
      operation: 'verify_tx_mempool',
      endpoint: unconfirmedUrl,
      statusCode: null,
      message:
        mempoolRes.reason instanceof Error
          ? mempoolRes.reason.message
          : 'RPC mempool check unreachable.',
    });
  }

  let rpcExplicitNotFound = false;
  if (rpcTxRes.status === 'fulfilled') {
    const rpcData = rpcTxRes.value.data;
    if (rpcTxRes.value.ok && rpcData?.result?.hash) {
      rpcReachable = true;
      const heightNum = Number(rpcData.result.height || 0);
      const code = Number(rpcData.result.tx_result?.code || 0);
      const pending = !Number.isFinite(heightNum) || heightNum <= 0;
      const status: MeNetworkTransactionStatus = pending
        ? 'pending'
        : code === 0
          ? 'successful'
          : 'failed';
      return {
        ok: true,
        status,
        confirmed: !pending,
        queryHash,
        normalizedHash,
        message: pending
          ? 'Transaction has not been confirmed in a finalized block yet.'
          : status === 'successful'
            ? `Transaction confirmed successfully at block #${rpcData.result.height}.`
            : `Transaction failed on-chain at block #${rpcData.result.height} (code ${code}).`,
        transaction: {
          hash: normalizedHash,
          messageType: 'Meta Earth Transaction',
          sender: null,
          recipient: null,
          amount: null,
          fee: null,
          blockHeight: !pending && rpcData.result.height ? String(rpcData.result.height) : null,
          status,
          code,
          codespace: rpcData.result.tx_result?.codespace || null,
          errorLog:
            status === 'failed' && rpcData.result.tx_result?.log
              ? rpcData.result.tx_result.log.slice(0, 320)
              : null,
          gasUsed: rpcData.result.tx_result?.gas_used || null,
          gasWanted: rpcData.result.tx_result?.gas_wanted || null,
          timestamp: null,
          explorerUrl: buildExplorerTxUrl(normalizedHash),
        },
        checkedAt,
      };
    }

    const rpcErrText = `${rpcData?.error?.message || ''} ${rpcData?.error?.data || ''}`.toLowerCase();
    if (rpcErrText.includes('not found')) {
      rpcReachable = true;
      rpcExplicitNotFound = true;
    } else if (!rpcTxRes.value.ok) {
      recordNetworkError({
        operation: 'verify_tx_rpc',
        endpoint: rpcTxUrl,
        statusCode: rpcTxRes.value.status,
        message: rpcData?.error?.data || rpcData?.error?.message || `RPC /tx HTTP ${rpcTxRes.value.status}.`,
      });
    }
  } else {
    recordNetworkError({
      operation: 'verify_tx_rpc',
      endpoint: rpcTxUrl,
      statusCode: null,
      message: rpcTxRes.reason instanceof Error ? rpcTxRes.reason.message : 'RPC /tx unreachable.',
    });
  }

  if (restExplicitNotFound || (rpcReachable && rpcExplicitNotFound)) {
    return {
      ok: true,
      status: 'not_found',
      confirmed: false,
      queryHash,
      normalizedHash,
      message:
        'Transaction hash was not found in confirmed blocks or the Meta Earth testnet mempool.',
      transaction: null,
      checkedAt,
    };
  }

  if (!restReachable && !rpcReachable) {
    return {
      ok: false,
      status: 'network_unavailable',
      confirmed: false,
      queryHash,
      normalizedHash,
      message: 'Meta Earth testnet RPC and REST endpoints are currently unavailable.',
      transaction: null,
      error: 'Unable to reach Meta Earth testnet nodes to verify this transaction hash.',
      checkedAt,
    };
  }

  return {
    ok: true,
    status: 'not_found',
    confirmed: false,
    queryHash,
    normalizedHash,
    message: 'Transaction was not found on Meta Earth testnet.',
    transaction: null,
    checkedAt,
  };
}

export async function getMeAdminNetworkOverview(
  forceRefresh = false
): Promise<MeAdminNetworkOverview> {
  const networkStatus = await getMeNetworkStatus(forceRefresh);
  purgeExpiredChallenges();
  return {
    ok: true,
    networkStatus,
    sessionStats: {
      activeWalletSessions: activeSessionsByUid.size,
      activeWalletLocks: activeWalletLocks.size,
      pendingChallenges: pendingChallenges.size,
      persistenceMode: 'session_verified',
      persistentFirestoreEnabled: false,
      note: 'Session-only in-memory counts reset whenever the server restarts. Permanent Firestore wallet persistence is not yet enabled.',
    },
    recentNetworkErrors: [...recentNetworkErrors],
    checkedAt: new Date().toISOString(),
  };
}

// ------------------------------------------------------------------
// Official ME ID / DID Lookup (/metaearth/did/* & /metaearth/kyc/*)
// ------------------------------------------------------------------
interface RawChainDidInfo {
  did?: string;
  address?: string;
  status?: string;
  kycLevel?: string;
  regionId?: string;
  sub_account?: string;
}

function parseMeIdRecord(
  info: RawChainDidInfo,
  lookupSource: MeIdRecord['lookupSource']
): MeIdRecord | null {
  const did = typeof info.did === 'string' ? info.did.trim() : '';
  const address = typeof info.address === 'string' ? info.address.trim() : '';
  if (!did) return null;
  const status = typeof info.status === 'string' ? info.status.trim() : 'DID_STATUS_INACTIVE';
  return {
    did,
    address,
    status,
    isActive: status === 'DID_STATUS_ACTIVE',
    kycLevel: typeof info.kycLevel === 'string' ? info.kycLevel : 'KYC_LEVEL_NONE',
    regionId: typeof info.regionId === 'string' ? info.regionId : '',
    subAccount: typeof info.sub_account === 'string' ? info.sub_account : '',
    lookupSource,
  };
}

function isChainDidNotFoundMessage(statusCode: number, rawText: string, message?: string): boolean {
  const combined = `${message || ''} ${rawText || ''}`.toLowerCase();
  if (
    combined.includes('did not found') ||
    combined.includes('failed to get did') ||
    combined.includes('not found')
  ) {
    return true;
  }
  return statusCode === 404;
}

async function queryChainDidEndpoint(
  url: string,
  lookupSource: MeIdRecord['lookupSource']
): Promise<
  | { outcome: 'found'; record: MeIdRecord }
  | { outcome: 'not_found' }
  | { outcome: 'error'; error: string }
> {
  try {
    const resp = await fetchJsonWithTimeout<{
      info?: RawChainDidInfo;
      message?: string;
      code?: number;
    }>(url);

    if (resp.ok && resp.data?.info) {
      const record = parseMeIdRecord(resp.data.info, lookupSource);
      if (record) {
        return { outcome: 'found', record };
      }
      return { outcome: 'not_found' };
    }

    if (isChainDidNotFoundMessage(resp.status, resp.rawText, resp.data?.message)) {
      return { outcome: 'not_found' };
    }

    const errMsg = resp.data?.message || `Meta Earth testnet returned HTTP ${resp.status}.`;
    recordNetworkError({
      operation: 'did_lookup',
      endpoint: url,
      statusCode: resp.status,
      message: errMsg,
    });
    return {
      outcome: 'error',
      error: errMsg,
    };
  } catch (err) {
    const errMsg =
      err instanceof Error && err.name === 'AbortError'
        ? 'Meta Earth testnet lookup timed out.'
        : err instanceof Error
          ? err.message
          : 'Unable to reach Meta Earth testnet DID endpoint.';
    recordNetworkError({
      operation: 'did_lookup',
      endpoint: url,
      statusCode: null,
      message: errMsg,
    });
    return {
      outcome: 'error',
      error: errMsg,
    };
  }
}

export async function lookupMeIdByAddress(addressInput: string): Promise<MeIdLookupResult> {
  const checkedAt = new Date().toISOString();
  const meAddr = normalizeMeAddress(addressInput);
  if (meAddr) {
    const res = await queryChainDidEndpoint(
      `${ME_TESTNET_REST_URL}/metaearth/did/did?address=${encodeURIComponent(meAddr)}`,
      'address'
    );
    if (res.outcome === 'found') {
      return {
        ok: true,
        found: true,
        status: res.record.isActive ? 'me_id_found_active' : 'me_id_found_inactive',
        queryType: 'address',
        normalizedQuery: meAddr,
        convertedMeAddress: meAddr,
        record: res.record,
        checkedAt,
      };
    }
    if (res.outcome === 'not_found') {
      return {
        ok: true,
        found: false,
        status: 'me_id_not_found',
        queryType: 'address',
        normalizedQuery: meAddr,
        convertedMeAddress: meAddr,
        record: null,
        checkedAt,
      };
    }
    return {
      ok: false,
      found: false,
      status: 'lookup_failed',
      queryType: 'address',
      normalizedQuery: meAddr,
      convertedMeAddress: meAddr,
      record: null,
      error: res.error,
      checkedAt,
    };
  }

  const evmAddr = normalizeEvmAddress(addressInput);
  if (evmAddr) {
    const convertedMeAddr = evmToMeAddress(evmAddr);
    // 1) Official SDK sub-account KYC DID lookup (?sub_account=0x...)
    const subRes = await queryChainDidEndpoint(
      `${ME_TESTNET_REST_URL}/metaearth/kyc/QuerySubAccountDidResponse?sub_account=${encodeURIComponent(
        evmAddr
      )}`,
      'sub_account'
    );
    if (subRes.outcome === 'found') {
      return {
        ok: true,
        found: true,
        status: subRes.record.isActive ? 'me_id_found_active' : 'me_id_found_inactive',
        queryType: 'sub_account',
        normalizedQuery: evmAddr,
        convertedMeAddress: convertedMeAddr,
        record: subRes.record,
        checkedAt,
      };
    }

    // 2) Fallback: check corresponding Bech32 me1... address derived from the EVM 20-byte address
    const meRes = await queryChainDidEndpoint(
      `${ME_TESTNET_REST_URL}/metaearth/did/did?address=${encodeURIComponent(convertedMeAddr)}`,
      'converted_me_address'
    );
    if (meRes.outcome === 'found') {
      return {
        ok: true,
        found: true,
        status: meRes.record.isActive ? 'me_id_found_active' : 'me_id_found_inactive',
        queryType: 'address',
        normalizedQuery: evmAddr,
        convertedMeAddress: convertedMeAddr,
        record: meRes.record,
        checkedAt,
      };
    }

    if (subRes.outcome === 'error' && meRes.outcome === 'error') {
      return {
        ok: false,
        found: false,
        status: 'lookup_failed',
        queryType: 'sub_account',
        normalizedQuery: evmAddr,
        convertedMeAddress: convertedMeAddr,
        record: null,
        error: meRes.error || subRes.error,
        checkedAt,
      };
    }

    return {
      ok: true,
      found: false,
      status: 'me_id_not_found',
      queryType: 'sub_account',
      normalizedQuery: evmAddr,
      convertedMeAddress: convertedMeAddr,
      record: null,
      checkedAt,
    };
  }

  return {
    ok: false,
    found: false,
    status: 'lookup_failed',
    queryType: 'address',
    normalizedQuery: String(addressInput || '').trim(),
    record: null,
    error: 'Invalid wallet address. Expected a Meta Earth Bech32 address (me1...) or EVM address (0x...).',
    checkedAt,
  };
}

export async function lookupMeIdByDid(didInput: string): Promise<MeIdLookupResult> {
  const checkedAt = new Date().toISOString();
  const did = normalizeMeDid(didInput);
  if (!did) {
    return {
      ok: false,
      found: false,
      status: 'lookup_failed',
      queryType: 'did',
      normalizedQuery: String(didInput || '').trim(),
      record: null,
      error: 'Invalid ME ID format. Use alphanumeric/numeric DID characters (4–64 chars).',
      checkedAt,
    };
  }

  const res = await queryChainDidEndpoint(
    `${ME_TESTNET_REST_URL}/metaearth/did/didInfo?did=${encodeURIComponent(did)}`,
    'did'
  );
  if (res.outcome === 'found') {
    return {
      ok: true,
      found: true,
      status: res.record.isActive ? 'me_id_found_active' : 'me_id_found_inactive',
      queryType: 'did',
      normalizedQuery: did,
      convertedMeAddress: res.record.address || null,
      record: res.record,
      checkedAt,
    };
  }
  if (res.outcome === 'not_found') {
    return {
      ok: true,
      found: false,
      status: 'me_id_not_found',
      queryType: 'did',
      normalizedQuery: did,
      record: null,
      checkedAt,
    };
  }
  return {
    ok: false,
    found: false,
    status: 'lookup_failed',
    queryType: 'did',
    normalizedQuery: did,
    record: null,
    error: res.error,
    checkedAt,
  };
}

// ------------------------------------------------------------------
// Cryptographic Ownership Challenge & Signature Verification
// ------------------------------------------------------------------
function buildChallengeMessage(params: {
  uid: string;
  address: string;
  nonce: string;
  issuedAt: string;
  expiresAtIso: string;
}): string {
  return [
    'EduSphere Nigeria — ME Pass & Digital Identity Verification',
    'Action: Prove Wallet Ownership (Read-Only Identity Binding)',
    `EduSphere Account UID: ${params.uid}`,
    `Wallet Address: ${params.address}`,
    `Network Chain ID: ${ME_CHAIN_ID} (Meta Earth Testnet)`,
    `Nonce: ${params.nonce}`,
    `Issued At: ${params.issuedAt}`,
    `Expires At: ${params.expiresAtIso}`,
  ].join('\n');
}

function getWalletConflictOwner(
  derivedMeAddress: string,
  derivedEvmAddress: string,
  currentUid: string
): string | null {
  const meOwner = activeWalletLocks.get(derivedMeAddress.toLowerCase());
  if (meOwner && meOwner !== currentUid) return meOwner;
  const evmOwner = activeWalletLocks.get(derivedEvmAddress.toLowerCase());
  if (evmOwner && evmOwner !== currentUid) return evmOwner;
  return null;
}

export function createWalletChallenge(params: {
  uid: string;
  email: string;
  address: string;
  walletType: WalletConnectionType;
}):
  | { ok: true; challenge: Omit<WalletOwnershipChallenge, 'used'> }
  | { ok: false; status: number; error: string } {
  purgeExpiredChallenges();

  const walletType = params.walletType;
  if (walletType !== 'cosmos' && walletType !== 'evm' && walletType !== 'mepass_bridge') {
    return { ok: false, status: 400, error: 'Unsupported wallet connection type.' };
  }

  let normalizedAddress: string | null = null;
  let derivedMeAddress: string;
  let derivedEvmAddress: string;

  if (walletType === 'cosmos') {
    normalizedAddress = normalizeMeAddress(params.address);
    if (!normalizedAddress) {
      return {
        ok: false,
        status: 400,
        error: 'Invalid Meta Earth Cosmos address. Expected valid Bech32 address starting with me1.',
      };
    }
    derivedMeAddress = normalizedAddress;
    derivedEvmAddress = meToEvmAddress(normalizedAddress);
  } else if (walletType === 'evm') {
    normalizedAddress = normalizeEvmAddress(params.address);
    if (!normalizedAddress) {
      return {
        ok: false,
        status: 400,
        error: 'Invalid EVM wallet address. Expected valid 0x... checksummed hex address.',
      };
    }
    derivedEvmAddress = normalizedAddress;
    derivedMeAddress = evmToMeAddress(normalizedAddress);
  } else {
    const me = normalizeMeAddress(params.address);
    const evm = normalizeEvmAddress(params.address);
    if (me) {
      normalizedAddress = me;
      derivedMeAddress = me;
      derivedEvmAddress = meToEvmAddress(me);
    } else if (evm) {
      normalizedAddress = evm;
      derivedEvmAddress = evm;
      derivedMeAddress = evmToMeAddress(evm);
    } else {
      return {
        ok: false,
        status: 400,
        error: 'Invalid ME Pass wallet address.',
      };
    }
  }

  const conflictOwner = getWalletConflictOwner(derivedMeAddress, derivedEvmAddress, params.uid);
  if (conflictOwner) {
    return {
      ok: false,
      status: 409,
      error:
        'This wallet address is already connected to another active EduSphere student account. Disconnect it from the other account first.',
    };
  }

  // Invalidate any prior unconsumed challenges for this UID
  for (const [existingId, existing] of pendingChallenges.entries()) {
    if (existing.uid === params.uid && !existing.used) {
      pendingChallenges.delete(existingId);
    }
  }

  const now = Date.now();
  const expiresAt = now + CHALLENGE_TTL_MS;
  const issuedAt = new Date(now).toISOString();
  const expiresAtIso = new Date(expiresAt).toISOString();
  const challengeId = crypto.randomUUID();
  const nonce = crypto.randomBytes(32).toString('hex');

  const message = buildChallengeMessage({
    uid: params.uid,
    address: normalizedAddress,
    nonce,
    issuedAt,
    expiresAtIso,
  });

  const record: WalletOwnershipChallenge = {
    challengeId,
    uid: params.uid,
    email: params.email,
    walletType,
    address: normalizedAddress,
    derivedMeAddress,
    derivedEvmAddress,
    nonce,
    chainId: ME_CHAIN_ID,
    message,
    issuedAt,
    expiresAt,
    used: false,
  };

  pendingChallenges.set(challengeId, record);

  const { used: _used, ...publicChallenge } = record;
  return { ok: true, challenge: publicChallenge };
}

function verifyCosmosAdr36Signature(params: {
  expectedBech32Address: string;
  message: string;
  signatureBase64: string;
  pubkeyBase64: string;
  pubkeyType?: string;
}): { ok: true } | { ok: false; error: string } {
  try {
    const pubkeyBytes = fromBase64(params.pubkeyBase64.trim());
    const sigBytes = fromBase64(params.signatureBase64.trim());

    if (pubkeyBytes.length !== 33 && pubkeyBytes.length !== 65) {
      return { ok: false, error: 'Invalid Cosmos public key length.' };
    }
    if (sigBytes.length !== 64) {
      return { ok: false, error: 'Invalid Cosmos secp256k1 signature length.' };
    }

    const compressedPubkey = Secp256k1.compressPubkey(pubkeyBytes);
    const derivedStandard = toBech32(
      ME_BECH32_PREFIX,
      rawSecp256k1PubkeyToRawAddress(compressedPubkey)
    );
    const derivedEth = toBech32(
      ME_BECH32_PREFIX,
      rawEthSecp256k1PubkeyToRawAddress(compressedPubkey)
    );

    const expectedLower = params.expectedBech32Address.toLowerCase();
    const matchesPubkeyAddress =
      derivedStandard.toLowerCase() === expectedLower ||
      derivedEth.toLowerCase() === expectedLower;

    if (!matchesPubkeyAddress) {
      return {
        ok: false,
        error: 'Public key does not derive the claimed Meta Earth wallet address.',
      };
    }

    // Standard Keplr ADR-36 SignDoc
    const signDoc = makeSignDoc(
      [
        {
          type: 'sign/MsgSignData',
          value: {
            signer: params.expectedBech32Address,
            data: toBase64(toUtf8(params.message)),
          },
        },
      ],
      { amount: [], gas: '0' },
      '',
      '',
      0,
      0
    );

    const digest = sha256(serializeSignDoc(signDoc));
    const parsedSig = Secp256k1Signature.fromFixedLength(sigBytes);
    const valid = Secp256k1.verifySignature(parsedSig, digest, compressedPubkey);

    if (!valid) {
      return {
        ok: false,
        error: 'Cryptographic ADR-36 signature verification failed for the Meta Earth challenge.',
      };
    }

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? `Invalid Cosmos signature payload: ${err.message}`
          : 'Invalid Cosmos signature payload.',
    };
  }
}

function verifyEvmPersonalSignature(params: {
  expectedEvmAddress: string;
  message: string;
  signature: string;
}): { ok: true } | { ok: false; error: string } {
  try {
    const recovered = ethers.verifyMessage(params.message, params.signature.trim());
    if (ethers.getAddress(recovered) !== ethers.getAddress(params.expectedEvmAddress)) {
      return {
        ok: false,
        error: 'Signature signer does not match the claimed wallet address.',
      };
    }
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: 'Invalid EVM personal_sign signature.',
    };
  }
}

export async function verifyWalletChallengeAndConnect(params: {
  uid: string;
  challengeId: string;
  signature: string;
  pubkeyBase64?: string;
  pubkeyType?: string;
}): Promise<
  | { ok: true; session: VerifiedMeWalletSession }
  | { ok: false; status: number; error: string }
> {
  purgeExpiredChallenges();

  const challenge = pendingChallenges.get(String(params.challengeId || '').trim());
  if (!challenge) {
    return {
      ok: false,
      status: 400,
      error: 'Verification challenge not found or expired. Please start a fresh wallet connection.',
    };
  }

  if (challenge.uid !== params.uid) {
    return {
      ok: false,
      status: 403,
      error: 'Verification challenge does not belong to the signed-in EduSphere account.',
    };
  }

  if (challenge.used) {
    return {
      ok: false,
      status: 409,
      error: 'Verification challenge has already been consumed (replay protection). Request a new challenge.',
    };
  }

  if (Date.now() > challenge.expiresAt) {
    challenge.used = true;
    pendingChallenges.delete(challenge.challengeId);
    return {
      ok: false,
      status: 400,
      error: 'Verification challenge expired. Please sign a new challenge.',
    };
  }

  // Consume nonce BEFORE verifying so replay attempts cannot succeed even concurrently
  challenge.used = true;
  pendingChallenges.delete(challenge.challengeId);

  if (!params.signature || typeof params.signature !== 'string' || params.signature.length > 1024) {
    return { ok: false, status: 400, error: 'Missing or malformed cryptographic signature.' };
  }

  // Enforce 1-wallet-1-account uniqueness right before binding
  const conflictOwner = getWalletConflictOwner(
    challenge.derivedMeAddress,
    challenge.derivedEvmAddress,
    params.uid
  );
  if (conflictOwner) {
    return {
      ok: false,
      status: 409,
      error:
        'This wallet address is already connected to another active EduSphere account.',
    };
  }

  const isEvmAddress = Boolean(normalizeEvmAddress(challenge.address));
  if (isEvmAddress) {
    const evmCheck = verifyEvmPersonalSignature({
      expectedEvmAddress: challenge.address,
      message: challenge.message,
      signature: params.signature,
    });
    if (!evmCheck.ok) {
      return { ok: false, status: 401, error: evmCheck.error };
    }
  } else {
    if (!params.pubkeyBase64 || typeof params.pubkeyBase64 !== 'string') {
      return {
        ok: false,
        status: 400,
        error: 'Cosmos public key is required to verify Meta Earth ADR-36 signature.',
      };
    }
    const cosmosCheck = verifyCosmosAdr36Signature({
      expectedBech32Address: challenge.address,
      message: challenge.message,
      signatureBase64: params.signature,
      pubkeyBase64: params.pubkeyBase64,
      pubkeyType: params.pubkeyType,
    });
    if (!cosmosCheck.ok) {
      return { ok: false, status: 401, error: cosmosCheck.error };
    }
  }

  // Acquire 1-wallet-1-account locks SYNCHRONOUSLY before awaiting external testnet I/O
  // to prevent concurrent claims by two different accounts from racing.
  const preAwaitConflict = getWalletConflictOwner(
    challenge.derivedMeAddress,
    challenge.derivedEvmAddress,
    params.uid
  );
  if (preAwaitConflict) {
    return {
      ok: false,
      status: 409,
      error:
        'This wallet address is already connected to another active EduSphere account.',
    };
  }

  releaseWalletLocksForUid(params.uid);
  activeWalletLocks.set(challenge.derivedMeAddress.toLowerCase(), params.uid);
  activeWalletLocks.set(challenge.derivedEvmAddress.toLowerCase(), params.uid);
  const claimId = crypto.randomUUID();
  activeClaimByUid.set(params.uid, claimId);

  // Signature is cryptographically valid! Perform live Meta Earth testnet ME ID & balance lookup.
  const [meIdLookup, balances, networkStatus] = await Promise.all([
    lookupMeIdByAddress(challenge.address),
    getMePublicBalances(challenge.derivedMeAddress),
    getMeNetworkStatus(false),
  ]);

  // Guard against mid-flight disconnect or newer claim replacing this one
  if (activeClaimByUid.get(params.uid) !== claimId) {
    return {
      ok: false,
      status: 409,
      error: 'Wallet connection was superseded or disconnected during verification. Please retry.',
    };
  }

  const nowIso = new Date().toISOString();
  const session: VerifiedMeWalletSession = {
    connected: true,
    uid: params.uid,
    email: challenge.email,
    walletType: challenge.walletType,
    walletAddress: challenge.address,
    derivedMeAddress: challenge.derivedMeAddress,
    derivedEvmAddress: challenge.derivedEvmAddress,
    ownershipVerified: true,
    connectedAt: nowIso,
    lastCheckedAt: nowIso,
    meIdStatus: meIdLookup.status,
    meId: meIdLookup.record,
    meIdError: meIdLookup.error,
    balances,
    network: {
      environment: 'testnet',
      chainId: networkStatus.chainId,
      healthy: networkStatus.healthy,
      latestBlockHeight: networkStatus.latestBlockHeight,
    },
    persistence: {
      persistedToFirestore: false,
      mode: 'session_verified',
      reason:
        'Session-verified in memory only: backend Firebase Admin Firestore writes require GCP IAM roles/datastore.user (currently returning 7 PERMISSION_DENIED), and firestore.rules intentionally blocks untrusted client writes to wallet identity fields.',
    },
  };

  activeSessionsByUid.set(params.uid, session);
  return { ok: true, session };
}

const activeClaimByUid = new Map<string, string>();

function releaseWalletLocksForUid(uid: string): void {
  for (const [walletKey, ownerUid] of activeWalletLocks.entries()) {
    if (ownerUid === uid) {
      activeWalletLocks.delete(walletKey);
    }
  }
}

export function isWalletLockOwnedByUid(
  uid: string,
  derivedMeAddress: string,
  derivedEvmAddress: string
): boolean {
  const meOwner = activeWalletLocks.get(derivedMeAddress.toLowerCase());
  const evmOwner = activeWalletLocks.get(derivedEvmAddress.toLowerCase());
  return meOwner === uid && evmOwner === uid;
}

export async function getWalletSessionForUid(
  uid: string,
  refresh = false
): Promise<VerifiedMeWalletSession | null> {
  const existing = activeSessionsByUid.get(uid);
  if (!existing) {
    return null;
  }

  // Expire stale in-memory sessions so old bindings cannot remain trusted indefinitely
  const lastActivityMs = Date.parse(existing.lastCheckedAt || existing.connectedAt);
  if (
    !Number.isFinite(lastActivityMs) ||
    Date.now() - lastActivityMs > CHALLENGE_TTL_MS_STALE_SESSION
  ) {
    disconnectWalletForUid(uid);
    return null;
  }

  // Verify the exclusivity lock still belongs strictly to this authenticated UID
  if (!isWalletLockOwnedByUid(uid, existing.derivedMeAddress, existing.derivedEvmAddress)) {
    disconnectWalletForUid(uid);
    return null;
  }

  if (!refresh) {
    return existing;
  }

  const [meIdLookup, balances, networkStatus] = await Promise.all([
    lookupMeIdByAddress(existing.walletAddress),
    getMePublicBalances(existing.derivedMeAddress),
    getMeNetworkStatus(true),
  ]);

  const updated: VerifiedMeWalletSession = {
    ...existing,
    lastCheckedAt: new Date().toISOString(),
    meIdStatus: meIdLookup.status,
    meId: meIdLookup.record,
    meIdError: meIdLookup.error,
    balances,
    network: {
      environment: 'testnet',
      chainId: networkStatus.chainId,
      healthy: networkStatus.healthy,
      latestBlockHeight: networkStatus.latestBlockHeight,
    },
  };
  activeSessionsByUid.set(uid, updated);
  return updated;
}

export function disconnectWalletForUid(uid: string): boolean {
  activeClaimByUid.delete(uid);
  const existed = activeSessionsByUid.delete(uid);
  releaseWalletLocksForUid(uid);
  for (const [challengeId, ch] of pendingChallenges.entries()) {
    if (ch.uid === uid) {
      pendingChallenges.delete(challengeId);
    }
  }
  return existed;
}
