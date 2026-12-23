/** Who signs: the two throwaway keys kept in this browser, or a Freighter wallet. */
import { Keypair } from "@stellar/stellar-sdk";
import { getNetworkDetails, isConnected, requestAccess, signTransaction } from "@stellar/varial-sdk";
import { useCallback, useMemo, useState } from "react";
import { Chain } from "./lib/chain.ts";
import { NETWORK } from "./lib/config.ts";
import { keypairSigner, type Signer } from "./lib/signer.ts";
import { forgetKeys, loadKeys, loadRole, saveKeys, saveRole, type DemoKeys } from "./lib/store.ts";

export type Role = "studio" | "provider";

export interface Identity {
  mode: "none" | "demo" | "wallet";
  /** The account that would sign now. */
  signer?: Signer;
  role: Role;
  demo?: { studio: Signer; provider: Signer };
  createDemo(): Promise<{ studio: Signer; provider: Signer }>;
  actAs(role: Role): void;
  connectWallet(): Promise<void>;
  disconnect(): void;
  reset(): void;
}

const pair = (keys: DemoKeys) => ({ studio: keypairSigner(keys.studio), provider: keypairSigner(keys.provider) });

async function walletSigner(): Promise<Signer> {
  if (!(await isConnected()).isConnected) {
    throw new Error("No Freighter (Varial) wallet was found in this browser. Use the Testnet demo keys, or install the extension.");
  }
  const access = await requestAccess();
  if (access.error) throw new Error(`Wallet: ${access.error.message}`);
  if ((await getNetworkDetails()).networkPassphrase !== NETWORK.passphrase) {
    throw new Error("Switch the wallet to Testnet, then connect again. This app only works on Testnet.");
  }
  const address = access.address;
  return {
    address,
    async sign(envelope, passphrase) {
      const signed = await signTransaction(envelope, { networkPassphrase: passphrase, address });
      if (signed.error) throw new Error(`Wallet: ${signed.error.message}`);
      if (signed.signerAddress !== address) throw new Error("The wallet signed with a different account. Reconnect it.");
      return signed.signedTxXdr;
    },
  };
}

export function useIdentity(): Identity {
  const [keys, setKeys] = useState(loadKeys);
  const [wallet, setWallet] = useState<Signer>();
  const [role, setRole] = useState<Role>(loadRole);
  const demo = useMemo(() => (keys ? pair(keys) : undefined), [keys]);

  const createDemo = useCallback(async () => {
    const existing = loadKeys();
    const next = existing ?? { studio: Keypair.random().secret(), provider: Keypair.random().secret() };
    const signers = pair(next);
    const chain = new Chain();
    await Promise.all([chain.fund(signers.studio.address), chain.fund(signers.provider.address)]);
    saveKeys(next);
    setKeys(next);
    setWallet(undefined);
    return signers;
  }, []);

  const connectWallet = useCallback(async () => setWallet(await walletSigner()), []);

  return {
    mode: wallet ? "wallet" : demo ? "demo" : "none",
    signer: wallet ?? demo?.[role],
    role,
    demo,
    createDemo,
    actAs: (next) => {
      setWallet(undefined);
      setRole(next);
      saveRole(next);
    },
    connectWallet,
    disconnect: () => setWallet(undefined),
    reset: () => {
      forgetKeys();
      setKeys(undefined);
      setWallet(undefined);
    },
  };
}
