import { Activity, Code2, FilePlus2, Files, Gavel, LayoutDashboard, LogOut, Menu, PackageCheck, Settings, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, NavLink, Navigate, Outlet, useLocation } from "react-router-dom";
import { network } from "../lib/config";
import { shortAddress, money } from "../lib/format";
import { useWallet } from "../lib/wallet";
import { SystemNotices } from "./notices";
import { Loading, Logo, Tabs, cx } from "./ui";

const NAV = [
  { to: "/app", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/app/agreements", label: "My Agreements", icon: Files, end: false },
  { to: "/app/create", label: "Create Agreement", icon: FilePlus2, end: false },
  { to: "/app/submissions", label: "Work Submissions", icon: PackageCheck, end: false },
  { to: "/app/disputes", label: "Disputes", icon: Gavel, end: false },
  { to: "/app/activity", label: "Activity", icon: Activity, end: false },
  { to: "/app/developers", label: "Developers", icon: Code2, end: false },
  { to: "/app/settings", label: "Settings", icon: Settings, end: false },
];

export function AppShell() {
  const { address, balance, role, setRole, disconnect, switchAccount, wrongNetwork, restoring } = useWallet();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  useEffect(() => {
    setOpen(false);
    window.scrollTo(0, 0);
  }, [pathname]);

  if (restoring) return <div className="px-6"><Loading label="Restoring your session" /></div>;
  if (!address) return <Navigate to="/" replace />;

  const nav = (
    <nav aria-label="Application" className="space-y-0.5 p-3">
      {NAV.map(({ to, label, icon: Icon, end }) => (
        <NavLink key={to} to={to} end={end} className={({ isActive }) => cx(
          "flex min-h-10 items-center gap-3 rounded-md px-3 text-sm transition-colors",
          isActive ? "bg-raised font-medium text-text [&_svg]:text-accent" : "text-muted hover:bg-raised/60 hover:text-text",
        )}>
          <Icon className="size-4" aria-hidden /> {label}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[15rem_1fr]">
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-line bg-panel lg:flex">
        <Link to="/" className="flex h-16 items-center border-b border-line px-5"><Logo /></Link>
        {nav}
        <p className="mt-auto border-t border-line p-5 text-xs leading-relaxed text-muted">
          Testnet prototype. Mainnet payments are disabled.
        </p>
      </aside>

      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-line bg-ink/95 backdrop-blur">
          <div className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 sm:px-8">
            <button type="button" className="-ml-2 rounded-md p-2 text-muted hover:text-text lg:hidden" aria-expanded={open} aria-label="Menu" onClick={() => setOpen(!open)}>
              {open ? <X className="size-5" /> : <Menu className="size-5" />}
            </button>
            <Tabs label="Current role" value={role} onChange={setRole} options={[{ value: "client", label: "Client" }, { value: "freelancer", label: "Freelancer" }]} />
            <div className="ml-auto flex items-center gap-x-4 text-sm">
              <span className="hidden items-center gap-2 text-muted md:flex">
                <span className={cx("size-2 rounded-full", wrongNetwork ? "bg-warn" : "bg-accent")} aria-hidden />
                {wrongNetwork ? "Wrong network" : network.name}
              </span>
              <span className="tabular-nums" title={`Balance on ${network.name}`}>
                {balance === null ? <span className="text-muted">Balance unavailable</span> : `${money(balance)}`}
              </span>
              <button type="button" onClick={switchAccount} aria-label={`Switch account. Connected: ${address}`} title={`${address}\nClick to switch account`}
                className="rounded-md px-2 py-1 font-mono text-[0.8125rem] text-muted hover:bg-raised hover:text-text">{shortAddress(address)}</button>
              <button type="button" onClick={disconnect} aria-label="Disconnect wallet" title="Disconnect wallet" className="rounded-md p-2 text-muted hover:bg-raised hover:text-text">
                <LogOut className="size-4" />
              </button>
            </div>
          </div>
          {open && <div className="border-t border-line bg-panel lg:hidden">{nav}</div>}
        </header>
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
          <SystemNotices />
          <Outlet />
        </main>
      </div>
    </div>
  );
}
