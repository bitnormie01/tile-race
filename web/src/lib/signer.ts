import { Keypair, TransactionBuilder } from "@stellar/stellar-sdk";

export interface Signer {
  address: string;
  sign(envelope: string, passphrase: string): Promise<string>;
}

export function keypairSigner(secret: string): Signer {
  const keypair = Keypair.fromSecret(secret);
  return {
    address: keypair.publicKey(),
    async sign(envelope, passphrase) {
      const tx = TransactionBuilder.fromXdr(envelope, passphrase);
      tx.sign(keypair);
      return tx.toXdr();
    },
  };
}
