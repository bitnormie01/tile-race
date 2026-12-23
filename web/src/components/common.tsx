import { accountUrl, txUrl } from "../lib/config.ts";
import type { Action } from "../useAction.ts";

export const short = (id: string): string => `${id.slice(0, 4)}…${id.slice(-4)}`;

export const Account = ({ id }: { id: string }) => (
  <a className="mono" href={accountUrl(id)} target="_blank" rel="noreferrer" title={id}>
    {short(id)}
  </a>
);

export const Tx = ({ hash }: { hash: string }) => (
  <a className="mono" href={txUrl(hash)} target="_blank" rel="noreferrer" title={hash}>
    {hash.slice(0, 8)}…
  </a>
);

export function Status({ action }: { action: Action }) {
  return (
    <div aria-live="polite">
      {action.busy && (
        <p className="pending" data-testid="pending">
          <span className="spinner" /> {action.busy}
          {action.pending ? (
            <>
              : waiting for Testnet to confirm <Tx hash={action.pending} />
            </>
          ) : (
            "…"
          )}
        </p>
      )}
      {action.error && (
        <p className="error" role="alert">
          {action.error.message} {action.error.hash && <Tx hash={action.error.hash} />}
        </p>
      )}
    </div>
  );
}
