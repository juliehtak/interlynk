import { FilePlus2, Files } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { AgreementStatus } from "../../sdk";
import { AgreementList } from "../components/AgreementList";
import { EmptyState, Loading, Notice, PageHeader, Tabs, buttonClass } from "../components/ui";
import { useAgreements } from "../lib/chain";
import { deployment } from "../lib/config";

type Filter = "all" | "open" | "closed";

export function AgreementsPage() {
  const { data, error, loading } = useAgreements();
  const [filter, setFilter] = useState<Filter>("all");
  const closed = (s: number) => s === AgreementStatus.Completed || s === AgreementStatus.Cancelled;
  const shown = data?.agreements.filter((a) => filter === "all" || closed(a.status) === (filter === "closed")) ?? [];
  return (
    <>
      <PageHeader title="My Agreements" action={<Link to="/app/create" className={buttonClass()}><FilePlus2 className="size-4" aria-hidden /> Create agreement</Link>}>
        Every agreement that names this wallet, in either role.
      </PageHeader>
      <div className="mb-5">
        <Tabs<Filter> label="Filter agreements" value={filter} onChange={setFilter} options={[{ value: "all", label: "All" }, { value: "open", label: "Open" }, { value: "closed", label: "Closed" }]} />
      </div>
      {error && <div className="mb-6"><Notice tone="bad" title="Could not load the latest blockchain data">{error}</Notice></div>}
      {loading && <Loading label="Reading agreements from the blockchain" />}
      {data && shown.length > 0 && <AgreementList agreements={shown} now={data.now} />}
      {(!deployment || (data && shown.length === 0)) && (
        <EmptyState icon={Files} title={filter === "all" ? "No agreements yet" : `No ${filter} agreements`}>
          Agreements appear here once their creation is confirmed on-chain.
        </EmptyState>
      )}
    </>
  );
}
