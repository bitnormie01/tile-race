/** The frame as a grid: what is paid, what this batch delivers again, what is new. */
import { gridFor } from "../lib/tiles.ts";

/**
 * paid: covered earlier. again: delivered by the shown batch but already paid.
 * new: the shown batch pays (or paid) for it. open: not yet accepted.
 */
export type TileState = "paid" | "again" | "new" | "open";

const LABEL: Record<TileState, string> = {
  paid: "paid",
  again: "already paid, adds 0",
  new: "newly paid by this batch",
  open: "not paid",
};

export function stateOf(tile: number, covered: bigint, shown?: { mask: bigint; newMask: bigint; approved: boolean }): TileState {
  const bit = 1n << BigInt(tile - 1);
  if (shown && shown.mask & bit) {
    const fresh = shown.approved ? shown.newMask & bit : bit & ~covered;
    return fresh ? "new" : "again";
  }
  return covered & bit ? "paid" : "open";
}

interface Props {
  tiles: number;
  state(tile: number): TileState;
  /** The agreed frame. */
  frame?: string;
  /** A delivered render, shown on the tiles the shown batch delivers. */
  render?: string;
  notes?: Map<number, string>;
  picked?: Set<number>;
  onPick?(tile: number): void;
}

export function FrameBoard({ tiles, state, frame, render, notes, picked, onPick }: Props) {
  const { cols, rows } = gridFor(tiles);
  const position = (tile: number) => {
    const col = (tile - 1) % cols;
    const row = Math.floor((tile - 1) / cols);
    return `${cols > 1 ? (col / (cols - 1)) * 100 : 0}% ${rows > 1 ? (row / (rows - 1)) * 100 : 0}%`;
  };
  return (
    <ol className={`board ${tiles > 24 ? "dense" : ""}`} style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }}>
      {Array.from({ length: tiles }, (_, i) => i + 1).map((tile) => {
        const s = state(tile);
        const image = (s === "again" || s === "new") && render ? render : frame;
        const content = (
          <>
            <span
              className="art"
              style={image ? { backgroundImage: `url("${image}")`, backgroundSize: `${cols * 100}% ${rows * 100}%`, backgroundPosition: position(tile) } : undefined}
            />
            <span className="number">{tile}</span>
            {s === "new" && <span className="mark">+1</span>}
            {s === "again" && <span className="mark">0</span>}
            {s === "paid" && <span className="mark">✓</span>}
            {notes?.has(tile) && <span className="note">{notes.get(tile)}</span>}
          </>
        );
        return (
          <li key={tile} className={`tile ${s} ${picked?.has(tile) ? "picked" : ""}`} data-testid={`tile-${tile}`} data-state={s}>
            {onPick ? (
              <button type="button" aria-pressed={picked?.has(tile)} aria-label={`Tile ${tile}, ${LABEL[s]}`} onClick={() => onPick(tile)}>
                {content}
              </button>
            ) : (
              <div aria-label={`Tile ${tile}, ${LABEL[s]}`}>{content}</div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export const Legend = () => (
  <p className="legend">
    <span className="key paid" /> paid earlier <span className="key again" /> delivered again, pays 0
    <span className="key new" /> new, paid by this batch <span className="key open" /> not paid
  </p>
);
