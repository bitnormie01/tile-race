import { buildHistory, toCsv } from "../lib/history.ts";
import { formatXlm, ranges } from "../lib/tiles.ts";
import type { Loaded } from "../useJob.ts";
import { Tx } from "./common.tsx";

const STEP = { created: "Job created", submitted: "Delivered", approved: "Approved" };

export function History({ id, data }: { id: bigint; data: Loaded }) {
  const rows = buildHistory(data.job, data.batches, data.events);
  const download = () => {
    const url = URL.createObjectURL(new Blob([toCsv(id, rows)], { type: "text/csv" }));
    const link = Object.assign(document.createElement("a"), { href: url, download: `tile-race-job-${id}.csv` });
    link.click();
    URL.revokeObjectURL(url);
  };
  return (
    <section>
      <h2>
        History{" "}
        <button type="button" className="quiet" onClick={download}>
          Download CSV
        </button>
      </h2>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th>Step</th>
              <th>Delivered tiles</th>
              <th>Newly paid</th>
              <th>XLM</th>
              <th>Transaction</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.tx ?? `${r.type}-${r.batch}-${i}`}>
                <td>
                  {STEP[r.type]}
                  {r.batch ? ` #${r.batch}` : ""}
                </td>
                <td>{r.delivered.length ? ranges(r.delivered) : ""}</td>
                <td>{r.type === "approved" ? ranges(r.newTiles) : ""}</td>
                <td>{r.type === "approved" ? formatXlm(r.amount) : ""}</td>
                <td>{r.tx ? <Tx hash={r.tx} /> : <span className="fine">ledger {r.ledger}</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="fine">
        Steps and amounts come from contract storage; transaction links from RPC events, which are only kept for about a week.
      </p>
    </section>
  );
}
