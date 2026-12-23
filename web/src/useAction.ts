/** One action at a time, with its pending transaction and a readable failure. */
import { useCallback, useRef, useState } from "react";
import { explain, RaceError } from "./lib/errors.ts";

export interface Action {
  busy?: string;
  /** Hash of the transaction being waited for. */
  pending?: string;
  error?: { message: string; hash?: string };
  run(label: string, work: (onHash: (hash: string) => void) => Promise<void>): Promise<void>;
}

export function useAction(): Action {
  const [busy, setBusy] = useState<string>();
  const [pending, setPending] = useState<string>();
  const [error, setError] = useState<Action["error"]>();
  const running = useRef(false);

  const run = useCallback<Action["run"]>(async (label, work) => {
    if (running.current) return;
    running.current = true;
    setBusy(label);
    setError(undefined);
    try {
      await work(setPending);
    } catch (e) {
      setError({ message: explain(e instanceof Error ? e.message : String(e)), hash: e instanceof RaceError ? e.hash : undefined });
    } finally {
      running.current = false;
      setBusy(undefined);
      setPending(undefined);
    }
  }, []);

  return { busy, pending, error, run };
}
