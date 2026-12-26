import { ArbitrationNotice } from "../components/notices";
import { AddressLink, Button, PageHeader, Panel } from "../components/ui";
import { useChain } from "../lib/chain";
import { deployment, network } from "../lib/config";
import { money } from "../lib/format";
import { useWallet } from "../lib/wallet";

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="grid gap-1 sm:grid-cols-[11rem_1fr]"><dt className="text-muted">{label}</dt><dd className="min-w-0">{children}</dd></div>
);

export function SettingsPage() {
  const { address, chainId, wrongNetwork, switchNetwork, switchAccount, disconnect } = useWallet();
  const { arbitration } = useChain();
  return (
    <>
      <PageHeader title="Settings" />
      <div className="space-y-6">
        <Panel title="Wallet" action={<div className="flex flex-wrap gap-2"><Button variant="secondary" className="min-h-9" onClick={switchAccount}>Switch account</Button><Button variant="danger" className="min-h-9" onClick={disconnect}>Disconnect</Button></div>}>
          <dl className="space-y-3 text-sm">
            <Row label="Address">{address && <AddressLink address={address} full />}</Row>
            <Row label="Wallet network">{wrongNetwork ? <>Chain {chainId} <Button variant="secondary" className="ml-2 min-h-8 py-1" onClick={switchNetwork}>Switch to {network.name}</Button></> : network.name}</Row>
          </dl>
          <p className="mt-5 max-w-prose text-xs leading-relaxed text-muted">Switch account opens your wallet so you can choose which accounts this site may use. With several approved, the app follows the one selected in your wallet. Disconnecting ends your session and asks your wallet to remove this site’s access.</p>
        </Panel>
        <Panel title="Network and contracts">
          <dl className="space-y-3 text-sm">
            <Row label="Network">{network.name}, chain {network.chainId}</Row>
            <Row label="Escrow contract">{deployment ? <AddressLink address={deployment.escrow} full /> : "Not deployed yet"}</Row>
            <Row label="Arbitrator">{arbitration ? <AddressLink address={arbitration.arbitrator} full /> : "Not available"}</Row>
            <Row label="Arbitration fee">{arbitration ? `${money(arbitration.fee)}` : "Not available"}</Row>
            <Row label="Mainnet payments">Disabled in this prototype</Row>
          </dl>
          <div className="mt-5"><ArbitrationNotice /></div>
        </Panel>
      </div>
    </>
  );
}
