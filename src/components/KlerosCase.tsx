import { ExternalLink } from "lucide-react";
import { KLEROS_PERIODS, RULING_LABELS } from "../../sdk";
import { useChain, useKlerosCase } from "../lib/chain";
import { dateTime } from "../lib/format";
import { Badge, Notice } from "./ui";

/** Live state of a real Kleros testnet case. Renders nothing for any other arbitrator. */
export function KlerosCase({ disputeID }: { disputeID: bigint }) {
  const { arbitration } = useChain();
  const { data, error, loading } = useKlerosCase(disputeID);
  const court = arbitration?.kleros;
  if (!court) return null;

  const now = Date.now() / 1000;
  const ruling = data?.ruling == null ? null : RULING_LABELS[data.ruling] ?? "Unknown";
  return (
    <section aria-label={`Kleros case ${disputeID}`} className="rounded-md border border-line-strong/50 bg-ink/50 p-4 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h3 className="font-medium">Kleros testnet case #{String(disputeID)}</h3>
        {data && <Badge>{data.ruled ? "Ruled" : "In progress"}</Badge>}
        <a href={court.caseUrl(disputeID)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-teal underline-offset-4 hover:underline sm:ml-auto">
          View on Kleros <ExternalLink className="size-3.5" aria-hidden />
        </a>
      </div>
      <p className="mt-1 text-muted">{court.courtName}. Its jurors are expected to be AI agents.</p>
      {loading && <p className="mt-3 text-muted">Reading the case from Kleros</p>}
      {data && (
        <>
          <ol className="mt-4 grid gap-2 sm:grid-cols-5">
            {KLEROS_PERIODS.map((label, i) => {
              const done = i < data.period || data.ruled;
              const current = i === data.period && !data.ruled;
              return (
                <li key={label} aria-current={current ? "step" : undefined}
                  className={`border-t-2 pt-2 ${done ? "border-accent text-text" : current ? "border-teal font-medium text-text" : "border-line text-muted"}`}>
                  {label}
                </li>
              );
            })}
          </ol>
          <p className="mt-4">
            {data.ruled ? <>Final ruling: <strong>{ruling}</strong>. The escrow has settled this milestone.</>
              : data.period === 4 ? "Voting and appeals are over. Waiting for Kleros to deliver the ruling to the escrow."
              : data.periodEnds! > now ? `This stage ends after ${dateTime(data.periodEnds!)}.`
              : "This stage's time is up. Waiting for Kleros to move the case forward."}
          </p>
          {!data.ruled && ruling && <p className="mt-1 text-muted">Current result: {ruling}. It can still change on appeal.</p>}
        </>
      )}
      {error && <div className="mt-3"><Notice tone="warn" title="Could not refresh the Kleros case">{error}</Notice></div>}
    </section>
  );
}
