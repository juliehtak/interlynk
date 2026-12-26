import { Activity } from "lucide-react";
import { EventList } from "../components/EventList";
import { EmptyState, Loading, Notice, PageHeader, Panel } from "../components/ui";
import { useActivity } from "../lib/chain";
import { deployment, network } from "../lib/config";

export function ActivityPage() {
  const { data, error, loading } = useActivity();
  return (
    <>
      <PageHeader title="Activity">Contract events on {network.name} for this wallet’s agreements and withdrawals.</PageHeader>
      {error && <div className="mb-6"><Notice tone="bad" title="Could not load the latest blockchain data">{error}</Notice></div>}
      {loading && <Loading label="Reading events from the blockchain" />}
      {data && data.length > 0 && <Panel><EventList events={data} linkAgreements /></Panel>}
      {(!deployment || data?.length === 0) && <EmptyState icon={Activity} title="No activity yet">Confirmed transactions appear here with their real transaction hashes.</EmptyState>}
    </>
  );
}
