import deployment from "../../../deployments/testnet.json" with { type: "json" };

export const NETWORK = {
  rpcUrl: "https://soroban-testnet.stellar.org",
  passphrase: "Test SDF Network ; September 2015",
  explorer: "https://stellar.expert/explorer/testnet",
} as const;

export const CONTRACT_ID: string = deployment.contract;
/** The native XLM asset contract on Testnet. */
export const XLM_TOKEN: string = deployment.token;

export const txUrl = (hash: string): string => `${NETWORK.explorer}/tx/${hash}`;
export const contractUrl = (id: string): string => `${NETWORK.explorer}/contract/${id}`;
export const accountUrl = (id: string): string => `${NETWORK.explorer}/account/${id}`;
