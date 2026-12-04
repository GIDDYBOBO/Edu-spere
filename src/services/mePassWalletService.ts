import { ethers } from 'ethers';
import { auth } from '../lib/firebase';
import type {
  MeAdminNetworkOverview,
  MeIdReadOnlyLookupResponse,
  MeNetworkStatus,
  MeTransactionVerificationResponse,
  MeWalletConnectionType,
  MeWalletSessionState,
  MeWalletTransactionsResponse,
} from '../types';

export const ME_TESTNET_CHAIN_CONFIG = {
  chainId: 'mechain_400-1',
  chainName: 'Meta Earth Testnet',
  rpc: 'https://beta-hub-26657.explorer-testnet.me',
  rest: 'https://beta-hub-1317.explorer-testnet.me',
  bip44: {
    coinType: 118,
  },
  bech32Config: {
    bech32PrefixAccAddr: 'me',
    bech32PrefixAccPub: 'mepub',
    bech32PrefixValAddr: 'mevaloper',
    bech32PrefixValPub: 'mevaloperpub',
    bech32PrefixConsAddr: 'mevalcons',
    bech32PrefixConsPub: 'mevalconspub',
  },
  currencies: [
    {
      coinDenom: 'MEC',
      coinMinimalDenom: 'umec',
      coinDecimals: 8,
    },
  ],
  feeCurrencies: [
    {
      coinDenom: 'MEC',
      coinMinimalDenom: 'umec',
      coinDecimals: 8,
      gasPriceStep: {
        low: 0.01,
        average: 0.025,
        high: 0.04,
      },
    },
  ],
  stakeCurrency: {
    coinDenom: 'MEC',
    coinMinimalDenom: 'umec',
    coinDecimals: 8,
  },
};

export interface DetectedWalletProviders {
  cosmosAvailable: boolean;
  cosmosLabel: string | null;
  evmAvailable: boolean;
  evmLabel: string | null;
  mePassWebViewBridgeAvailable: boolean;
}

interface KeplrLikeProvider {
  experimentalSuggestChain?: (chainInfo: typeof ME_TESTNET_CHAIN_CONFIG) => Promise<void>;
  enable: (chainId: string) => Promise<void>;
  getKey: (chainId: string) => Promise<{
    name?: string;
    algo?: string;
    pubKey?: Uint8Array;
    address?: Uint8Array;
    bech32Address: string;
  }>;
  signArbitrary: (
    chainId: string,
    signer: string,
    data: string | Uint8Array
  ) => Promise<{
    pub_key: { type: string; value: string };
    signature: string;
  }>;
}

interface Eip1193Provider {
  isMetaMask?: boolean;
  isCoinbaseWallet?: boolean;
  request: (args: { method: string; params?: unknown[] }) => Promise<unknown>;
}

interface BridgeHostWindow extends Window {
  keplr?: KeplrLikeProvider;
  leap?: KeplrLikeProvider;
  ethereum?: Eip1193Provider;
  flutter_inappwebview?: { callHandler?: (name: string, payload?: unknown) => Promise<unknown> };
  webkit?: { messageHandlers?: { jsToApp?: { postMessage?: (msg: unknown) => void } } };
  jsToApp?: { postMessage?: (msg: unknown) => void };
  JSBright?: unknown;
  MyKotlinObject?: unknown;
  MeConnect?: (payload: unknown) => void;
}

export function detectMeWalletProviders(): DetectedWalletProviders {
  if (typeof window === 'undefined') {
    return {
      cosmosAvailable: false,
      cosmosLabel: null,
      evmAvailable: false,
      evmLabel: null,
      mePassWebViewBridgeAvailable: false,
    };
  }
  const win = window as BridgeHostWindow;
  const cosmosAvailable = Boolean(win.keplr || win.leap);
  const cosmosLabel = win.keplr ? 'Keplr Browser Extension' : win.leap ? 'Leap Cosmos Wallet' : null;
  const evmAvailable = Boolean(win.ethereum && typeof win.ethereum.request === 'function');
  const evmLabel = win.ethereum?.isMetaMask
    ? 'MetaMask (EVM Extension)'
    : win.ethereum?.isCoinbaseWallet
      ? 'Coinbase Wallet (EVM Extension)'
      : evmAvailable
        ? 'EIP-1193 Browser Wallet'
        : null;

  const mePassWebViewBridgeAvailable = Boolean(
    win.flutter_inappwebview?.callHandler ||
      win.webkit?.messageHandlers?.jsToApp?.postMessage ||
      win.jsToApp?.postMessage ||
      win.JSBright ||
      win.MyKotlinObject
  );

  return {
    cosmosAvailable,
    cosmosLabel,
    evmAvailable,
    evmLabel,
    mePassWebViewBridgeAvailable,
  };
}

async function getFirebaseAuthHeaders(): Promise<Record<string, string>> {
  const user = auth?.currentUser;
  if (!user) {
    throw new Error('Please sign in with your EduSphere Google account before linking a wallet.');
  }
  const idToken = await user.getIdToken();
  return {
    Authorization: `Bearer ${idToken}`,
    'Content-Type': 'application/json',
  };
}

interface ChallengeApiResponse {
  ok: boolean;
  error?: string;
  challenge?: {
    challengeId: string;
    uid: string;
    address: string;
    walletType: MeWalletConnectionType;
    chainId: string;
    message: string;
    issuedAt: string;
    expiresAt: number;
  };
}

async function requestBackendChallenge(
  address: string,
  walletType: MeWalletConnectionType
): Promise<NonNullable<ChallengeApiResponse['challenge']>> {
  const headers = await getFirebaseAuthHeaders();
  const resp = await fetch('/api/me/wallet/challenge', {
    method: 'POST',
    headers,
    body: JSON.stringify({ address, walletType }),
  });
  const data = (await resp.json()) as ChallengeApiResponse;
  if (!resp.ok || !data.ok || !data.challenge) {
    throw new Error(data.error || 'Could not create wallet ownership verification challenge.');
  }
  return data.challenge;
}

async function submitSignedChallenge(params: {
  challengeId: string;
  signature: string;
  pubkeyBase64?: string;
  pubkeyType?: string;
}): Promise<MeWalletSessionState> {
  const headers = await getFirebaseAuthHeaders();
  const resp = await fetch('/api/me/wallet/verify', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });
  const data = (await resp.json()) as MeWalletSessionState & { error?: string };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Cryptographic wallet verification failed.');
  }
  return data;
}

export async function fetchMeNetworkStatus(forceRefresh = false): Promise<MeNetworkStatus> {
  const resp = await fetch(
    `/api/me/network/status${forceRefresh ? '?refresh=true' : ''}`,
    { headers: { Accept: 'application/json' } }
  );
  const data = (await resp.json()) as MeNetworkStatus & { error?: string };
  if (!resp.ok && !data.chainId) {
    throw new Error(data.error || 'Failed to retrieve Meta Earth testnet status.');
  }
  return data;
}

export async function fetchMeWalletSession(refresh = false): Promise<MeWalletSessionState> {
  if (!auth?.currentUser) {
    return { connected: false };
  }
  const headers = await getFirebaseAuthHeaders();
  const resp = await fetch(
    `/api/me/wallet/session${refresh ? '?refresh=true' : ''}`,
    { headers }
  );
  const data = (await resp.json()) as MeWalletSessionState & { error?: string };
  if (!resp.ok) {
    throw new Error(data.error || 'Failed to inspect ME Pass wallet session.');
  }
  return data;
}

export async function disconnectMeWalletSession(): Promise<void> {
  if (!auth?.currentUser) return;
  const headers = await getFirebaseAuthHeaders();
  const resp = await fetch('/api/me/wallet/disconnect', {
    method: 'POST',
    headers,
  });
  const data = (await resp.json()) as { ok?: boolean; error?: string };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Could not disconnect wallet.');
  }
}

export async function lookupMeIdReadOnly(params: {
  address?: string;
  did?: string;
}): Promise<MeIdReadOnlyLookupResponse> {
  const qs = new URLSearchParams();
  if (params.address?.trim()) qs.set('address', params.address.trim());
  if (params.did?.trim()) qs.set('did', params.did.trim());

  const resp = await fetch(`/api/me/identity/lookup?${qs.toString()}`, {
    headers: { Accept: 'application/json' },
  });
  const data = (await resp.json()) as MeIdReadOnlyLookupResponse & { error?: string };
  if (!resp.ok && data.error) {
    throw new Error(data.error);
  }
  return data;
}

export async function fetchMeWalletTransactions(limit = 10): Promise<MeWalletTransactionsResponse> {
  if (!auth?.currentUser) {
    return {
      ok: true,
      connected: false,
      transactions: [],
      checkedAt: new Date().toISOString(),
    };
  }
  const headers = await getFirebaseAuthHeaders();
  const resp = await fetch(`/api/me/wallet/transactions?limit=${encodeURIComponent(String(limit))}`, {
    headers,
  });
  const data = (await resp.json()) as MeWalletTransactionsResponse & { error?: string };
  if (!resp.ok && data.error) {
    throw new Error(data.error);
  }
  return data;
}

export async function verifyMeTransaction(
  txHash: string
): Promise<MeTransactionVerificationResponse> {
  const headers = await getFirebaseAuthHeaders();
  const resp = await fetch(
    `/api/me/transactions/verify?hash=${encodeURIComponent(txHash.trim())}`,
    { headers }
  );
  const data = (await resp.json()) as MeTransactionVerificationResponse & { error?: string };
  if (resp.status === 401 || resp.status === 403 || resp.status === 429) {
    throw new Error(data.error || 'Unable to verify transaction right now.');
  }
  return data;
}

export async function fetchAdminMeNetworkOverview(
  adminSessionToken: string,
  forceRefresh = false
): Promise<MeAdminNetworkOverview> {
  const user = auth?.currentUser;
  if (!user) {
    throw new Error('Administrator Google sign-in is required.');
  }
  if (!adminSessionToken) {
    throw new Error('Admin security gate session token is required.');
  }
  const idToken = await user.getIdToken();
  const resp = await fetch(
    `/api/me/admin/network${forceRefresh ? '?refresh=true' : ''}`,
    {
      headers: {
        Authorization: `Bearer ${idToken}`,
        'X-Admin-Session': adminSessionToken,
        Accept: 'application/json',
      },
    }
  );
  const data = (await resp.json()) as MeAdminNetworkOverview & { error?: string };
  if (!resp.ok || !data.ok) {
    throw new Error(data.error || 'Unable to retrieve ME Network admin telemetry.');
  }
  return data;
}

/**
 * Connect an existing Cosmos extension wallet (Keplr / Leap) configured for Meta Earth Testnet (mechain_400-1)
 * and verify address ownership via Cosmos ADR-36 cryptographic signature challenge.
 */
export async function connectCosmosExtensionWallet(
  onStep?: (stepLabel: string) => void
): Promise<MeWalletSessionState> {
  const win = window as BridgeHostWindow;
  const provider = win.keplr || win.leap;
  if (!provider) {
    throw new Error(
      'No Cosmos browser wallet detected. Install Keplr or Leap wallet extension, or use an EVM wallet / read-only ME ID lookup.'
    );
  }

  onStep?.('Adding Meta Earth Testnet (mechain_400-1) to wallet...');
  if (provider.experimentalSuggestChain) {
    await provider.experimentalSuggestChain(ME_TESTNET_CHAIN_CONFIG);
  }
  await provider.enable(ME_TESTNET_CHAIN_CONFIG.chainId);

  const keyInfo = await provider.getKey(ME_TESTNET_CHAIN_CONFIG.chainId);
  if (!keyInfo?.bech32Address || !keyInfo.bech32Address.startsWith('me1')) {
    throw new Error('Wallet did not return a valid Meta Earth (me1...) address.');
  }

  onStep?.('Requesting single-use verification challenge...');
  const challenge = await requestBackendChallenge(keyInfo.bech32Address, 'cosmos');

  onStep?.('Waiting for wallet signature approval...');
  const stdSignature = await provider.signArbitrary(
    ME_TESTNET_CHAIN_CONFIG.chainId,
    keyInfo.bech32Address,
    challenge.message
  );

  onStep?.('Verifying signature and checking ME ID on Meta Earth Testnet...');
  return submitSignedChallenge({
    challengeId: challenge.challengeId,
    signature: stdSignature.signature,
    pubkeyBase64: stdSignature.pub_key.value,
    pubkeyType: stdSignature.pub_key.type,
  });
}

/**
 * Connect an existing EIP-1193 browser wallet (MetaMask, Coinbase Wallet, etc.)
 * and verify address ownership via EIP-191 personal_sign challenge.
 */
export async function connectEvmExtensionWallet(
  onStep?: (stepLabel: string) => void
): Promise<MeWalletSessionState> {
  const win = window as BridgeHostWindow;
  const ethereum = win.ethereum;
  if (!ethereum || typeof ethereum.request !== 'function') {
    throw new Error(
      'No EVM browser wallet (such as MetaMask) was detected in this browser.'
    );
  }

  onStep?.('Requesting connected wallet account...');
  const accountsRaw = await ethereum.request({ method: 'eth_requestAccounts' });
  const accounts = Array.isArray(accountsRaw) ? accountsRaw : [];
  const rawAddress = typeof accounts[0] === 'string' ? accounts[0] : '';
  if (!rawAddress || !ethers.isAddress(rawAddress)) {
    throw new Error('No valid EVM wallet address was selected.');
  }
  const checksummedAddress = ethers.getAddress(rawAddress);

  onStep?.('Requesting single-use verification challenge...');
  const challenge = await requestBackendChallenge(checksummedAddress, 'evm');

  onStep?.('Please approve the verification signature in your wallet...');
  const messageHex = ethers.hexlify(ethers.toUtf8Bytes(challenge.message));
  const signatureRaw = await ethereum.request({
    method: 'personal_sign',
    params: [messageHex, checksummedAddress],
  });

  if (typeof signatureRaw !== 'string' || !signatureRaw.startsWith('0x')) {
    throw new Error('Wallet did not return a valid personal_sign signature.');
  }

  onStep?.('Verifying signature and checking ME ID on Meta Earth Testnet...');
  return submitSignedChallenge({
    challengeId: challenge.challengeId,
    signature: signatureRaw,
  });
}

/**
 * Connect via official ME Pass Native App WebView JSBridge (mepassportal-open.mec.me Article 2).
 * Only works when EduSphere is opened inside the ME Pass Mobile App mini-app container.
 */
export async function connectViaMePassWebViewBridge(
  onStep?: (stepLabel: string) => void
): Promise<MeWalletSessionState> {
  const win = window as BridgeHostWindow;
  const detected = detectMeWalletProviders();
  if (!detected.mePassWebViewBridgeAvailable) {
    throw new Error(
      'ME Pass Native JSBridge is only available inside the ME Pass Mobile App WebView. Outside the app, ME Pass OAuth / QR login requires approved partner credentials (appCode & secretKey) from mepassportal-open.mec.me.'
    );
  }

  onStep?.('Requesting identity payload from ME Pass host container...');

  const callBridge = (funcName: string, data?: Record<string, unknown>): Promise<any> => {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        reject(new Error(`ME Pass JSBridge "${funcName}" timed out.`));
      }, 15000);

      const previousCallback = win.MeConnect;
      win.MeConnect = (rawMessage: unknown) => {
        clearTimeout(timeout);
        win.MeConnect = previousCallback;
        try {
          const parsed = typeof rawMessage === 'string' ? JSON.parse(rawMessage) : rawMessage;
          resolve(parsed);
        } catch (err) {
          reject(err);
        }
      };

      const payload = { funcName, data: data || {} };
      try {
        if (win.flutter_inappwebview?.callHandler) {
          win.flutter_inappwebview
            .callHandler('jsToApp', JSON.stringify(payload))
            .then((res) => {
              if (res) {
                clearTimeout(timeout);
                win.MeConnect = previousCallback;
                resolve(typeof res === 'string' ? JSON.parse(res) : res);
              }
            })
            .catch(() => {
              // Wait for MeConnect callback
            });
        } else if (win.webkit?.messageHandlers?.jsToApp?.postMessage) {
          win.webkit.messageHandlers.jsToApp.postMessage(payload);
        } else if (win.jsToApp?.postMessage) {
          win.jsToApp.postMessage(JSON.stringify(payload));
        }
      } catch (err) {
        clearTimeout(timeout);
        win.MeConnect = previousCallback;
        reject(err);
      }
    });
  };

  const userInfo = await callBridge('getUserInfo');
  const bridgeAddress =
    typeof userInfo?.address === 'string' ? userInfo.address.trim() : '';
  if (!bridgeAddress) {
    throw new Error('ME Pass App did not return a wallet address.');
  }

  onStep?.('Requesting single-use EduSphere verification challenge...');
  const challenge = await requestBackendChallenge(bridgeAddress, 'mepass_bridge');

  onStep?.('Waiting for ME Pass App authorization signature...');
  const signResult = await callBridge('sendAuthSign', { message: challenge.message });
  const signature =
    typeof signResult?.signature === 'string' ? signResult.signature : '';
  const pubkeyBase64 =
    typeof signResult?.pubKey === 'string' ? signResult.pubKey : undefined;

  if (!signature) {
    throw new Error('ME Pass App did not return a cryptographic signature.');
  }

  return submitSignedChallenge({
    challengeId: challenge.challengeId,
    signature,
    pubkeyBase64,
  });
}
