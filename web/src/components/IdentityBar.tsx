import type { Identity } from "../identity.ts";
import { useAction } from "../useAction.ts";
import { Account, Status } from "./common.tsx";

export function IdentityBar({ identity }: { identity: Identity }) {
  const action = useAction();
  return (
    <section className="identity" aria-label="Signing account">
      {identity.mode === "wallet" ? (
        <p>
          <strong>Wallet</strong> <Account id={identity.signer!.address} />{" "}
          <button type="button" className="quiet" onClick={identity.disconnect}>
            Disconnect
          </button>
        </p>
      ) : identity.demo ? (
        <p>
          <strong>Testnet demo keys</strong> (kept only in this browser). Act as{" "}
          {(["studio", "provider"] as const).map((role) => (
            <button key={role} type="button" className={identity.role === role ? "on" : "quiet"} aria-pressed={identity.role === role} onClick={() => identity.actAs(role)}>
              {role === "studio" ? "Studio" : "Provider"}
            </button>
          ))}{" "}
          <Account id={identity.signer!.address} />{" "}
          <button type="button" className="quiet" onClick={identity.reset}>
            Forget keys
          </button>
        </p>
      ) : (
        <p>
          Reading needs no account. To sign:{" "}
          <button type="button" disabled={!!action.busy} onClick={() => action.run("Creating and funding demo keys", async () => void (await identity.createDemo()))}>
            Create Testnet demo keys
          </button>
        </p>
      )}
      {identity.mode !== "wallet" && (
        <button type="button" className="quiet" disabled={!!action.busy} onClick={() => action.run("Connecting the wallet", identity.connectWallet)}>
          Connect Freighter wallet
        </button>
      )}
      <Status action={action} />
    </section>
  );
}
