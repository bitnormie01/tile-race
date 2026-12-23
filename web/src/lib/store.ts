/** What this browser keeps: throwaway keys, delivery files and frame images. */
import { parseDelivery, type Delivery } from "./delivery.ts";

export interface DemoKeys {
  studio: string;
  provider: string;
}

const KEYS = "tile-race.demo-keys";
const deliveryKey = (contract: string, job: bigint, digest: string) => `tile-race.delivery.${contract}.${job}.${digest}`;
const frameKey = (hash: string) => `tile-race.frame.${hash}`;

function get(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Storage can be full or blocked; the app works without it, so failures are dropped. */
function set(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // nothing to do: the value is only a convenience
  }
}

export function loadKeys(): DemoKeys | undefined {
  const text = get(KEYS);
  return text ? (JSON.parse(text) as DemoKeys) : undefined;
}

const ROLE = "tile-race.role";
export const loadRole = (): "studio" | "provider" => (get(ROLE) === "provider" ? "provider" : "studio");
export const saveRole = (role: "studio" | "provider"): void => set(ROLE, role);

export const saveKeys = (keys: DemoKeys): void => localStorage.setItem(KEYS, JSON.stringify(keys));
export const forgetKeys = (): void => localStorage.removeItem(KEYS);

export function loadDelivery(contract: string, job: bigint, digest: string): Delivery | undefined {
  const text = get(deliveryKey(contract, job, digest));
  try {
    return text ? parseDelivery(text) : undefined;
  } catch {
    return undefined;
  }
}

export const saveDelivery = (delivery: Delivery, digest: string): void =>
  set(deliveryKey(delivery.contract, BigInt(delivery.job), digest), JSON.stringify(delivery));

export const loadFrame = (hash: string): string | undefined => get(frameKey(hash)) ?? undefined;
export const saveFrame = (hash: string, dataUrl: string): void => set(frameKey(hash), dataUrl);
