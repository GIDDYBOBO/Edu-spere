import { http } from 'viem';
import { baseSepolia } from 'viem/chains';
import { createConfig } from 'wagmi';
import { injected } from 'wagmi/connectors';

/**
 * Base Sepolia development configuration for EduSphere (Phase B1).
 *
 * - Active development network is strictly Base Sepolia (Chain ID 84532).
 * - Base Mainnet is intentionally NOT activated in this configuration.
 * - Client-safe VITE_BASE_* variables only — never place private keys or secrets here.
 */

export const BASE_SEPOLIA_CHAIN_ID = baseSepolia.id; // 84532
export const BASE_SEPOLIA_DEFAULT_RPC_URL = 'https://sepolia.base.org';
export const BASE_SEPOLIA_DEFAULT_EXPLORER_URL = 'https://sepolia.basescan.org';

const envRecord: Record<string, string | undefined> =
  typeof import.meta !== 'undefined' && import.meta.env
    ? (import.meta.env as Record<string, string | undefined>)
    : {};

function resolveClientHttpsUrl(raw: string | undefined, fallback: string): string {
  const candidate = String(raw || '').trim();
  if (!candidate) return fallback;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'https:') {
      return parsed.toString().replace(/\/+$/, '');
    }
  } catch {
    // Fall back to the official Base Sepolia HTTPS endpoint.
  }
  return fallback;
}

export const BASE_SEPOLIA_RPC_URL = resolveClientHttpsUrl(
  envRecord.VITE_BASE_SEPOLIA_RPC_URL,
  BASE_SEPOLIA_DEFAULT_RPC_URL
);

export const BASE_SEPOLIA_EXPLORER_URL = resolveClientHttpsUrl(
  envRecord.VITE_BASE_EXPLORER_URL,
  BASE_SEPOLIA_DEFAULT_EXPLORER_URL
);

export const BASE_NETWORK_CONFIG = {
  network: 'base-sepolia' as const,
  isTestnet: true,
  mainnetEnabled: false,
  chain: baseSepolia,
  chainId: BASE_SEPOLIA_CHAIN_ID,
  chainName: baseSepolia.name,
  nativeCurrency: {
    name: baseSepolia.nativeCurrency.name,
    symbol: baseSepolia.nativeCurrency.symbol, // 'ETH'
    decimals: baseSepolia.nativeCurrency.decimals, // 18
  },
  rpcUrl: BASE_SEPOLIA_RPC_URL,
  explorerUrl: BASE_SEPOLIA_EXPLORER_URL,
} as const;

export const BASE_SUPPORTED_CHAINS = [baseSepolia] as const;

export function getBaseExplorerTxUrl(txHash: string): string {
  return `${BASE_SEPOLIA_EXPLORER_URL}/tx/${encodeURIComponent(txHash.trim())}`;
}

export function getBaseExplorerAddressUrl(address: string): string {
  return `${BASE_SEPOLIA_EXPLORER_URL}/address/${encodeURIComponent(address.trim())}`;
}

export function isSupportedBaseChainId(chainId: number | null | undefined): boolean {
  return chainId === BASE_SEPOLIA_CHAIN_ID;
}

/**
 * Modular wagmi configuration locked exclusively to Base Sepolia (84532).
 * Uses EIP-6963 multi-injected provider discovery for EVM-compatible wallets
 * (MetaMask, Coinbase Wallet, Rabby, Rainbow, Trust, etc.) with no fake wallets.
 */
export function createBaseWagmiConfig() {
  return createConfig({
    chains: BASE_SUPPORTED_CHAINS,
    multiInjectedProviderDiscovery: true,
    connectors: [
      injected({
        shimDisconnect: true,
      }),
    ],
    transports: {
      [baseSepolia.id]: http(BASE_SEPOLIA_RPC_URL),
    },
    ssr: false,
  });
}

export const baseWagmiConfig = createBaseWagmiConfig();
