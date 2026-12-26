import { AlertTriangle, ExternalLink, Info, Loader2, type LucideIcon } from "lucide-react";
import { useId, type ButtonHTMLAttributes, type ReactNode } from "react";
import { AGREEMENT_STATUS_LABELS, MILESTONE_STATE_LABELS } from "../../sdk";
import { addressUrl, txUrl } from "../lib/config";
import { safeHref, shortAddress, shortHash } from "../lib/format";

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

const VARIANTS = {
  primary: "bg-accent text-ink hover:bg-teal font-semibold",
  secondary: "border border-line-strong/60 text-text hover:bg-raised hover:border-line-strong",
  danger: "border border-danger/50 text-danger hover:bg-danger/10",
  ghost: "text-muted hover:text-text hover:bg-raised",
};

export function buttonClass(variant: keyof typeof VARIANTS = "primary", className = "") {
  return cx(
    "inline-flex min-h-10 items-center justify-center gap-2 whitespace-nowrap rounded-md px-4 py-2 text-sm font-medium transition-colors",
    "disabled:cursor-not-allowed disabled:opacity-45",
    VARIANTS[variant],
    className,
  );
}

export function Button({ variant = "primary", className, loading, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: keyof typeof VARIANTS;
  loading?: boolean;
}) {
  return (
    <button type="button" className={buttonClass(variant, className)} {...rest}>
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cx("inline-flex items-center gap-2.5 text-lg font-semibold tracking-tight", className)}>
      <svg viewBox="0 0 32 32" className="size-7" fill="none" strokeWidth="3" strokeLinecap="round" aria-hidden>
        <path d="M18 9h-6a7 7 0 0 0 0 14h2" className="stroke-accent" />
        <path d="M14 23h6a7 7 0 0 0 0-14h-2" className="stroke-teal" />
        <path d="M12 16h8" className="stroke-text" />
      </svg>
      Interlynk
    </span>
  );
}

const TONES = {
  neutral: "border-line-strong/50 text-muted",
  info: "border-teal/40 text-teal",
  good: "border-accent/50 text-accent",
  warn: "border-warn/50 text-warn",
  bad: "border-danger/50 text-danger",
};
export function Badge({ tone = "neutral", children }: { tone?: keyof typeof TONES; children: ReactNode }) {
  return (
    <span className={cx("inline-flex items-center whitespace-nowrap rounded border px-2 py-0.5 text-xs font-medium", TONES[tone])}>
      {children}
    </span>
  );
}
const AGREEMENT_TONES = ["neutral", "warn", "warn", "info", "good", "neutral"] as const;
const MILESTONE_TONES = ["neutral", "info", "warn", "warn", "bad", "good", "neutral", "neutral"] as const;
export const AgreementBadge = ({ status }: { status: number }) => (
  <Badge tone={AGREEMENT_TONES[status]}>{AGREEMENT_STATUS_LABELS[status]}</Badge>
);
export const MilestoneBadge = ({ state }: { state: number }) => (
  <Badge tone={MILESTONE_TONES[state]}>{MILESTONE_STATE_LABELS[state]}</Badge>
);

export function Notice({ tone = "info", title, children, action }: {
  tone?: "info" | "warn" | "bad";
  title: string;
  children?: ReactNode;
  action?: ReactNode;
}) {
  const Icon = tone === "info" ? Info : AlertTriangle;
  const color = { info: "border-teal/40 text-teal", warn: "border-warn/40 text-warn", bad: "border-danger/40 text-danger" }[tone];
  return (
    <div role={tone === "bad" ? "alert" : "note"} className={cx("flex flex-wrap items-start gap-3 rounded-md border bg-panel px-4 py-3", color)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 basis-56 text-sm">
        <p className="font-medium">{title}</p>
        {children && <div className="mt-1 leading-relaxed text-muted">{children}</div>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children, action }: { icon: LucideIcon; title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-lg border border-dashed border-line-strong/50 px-6 py-10">
      <Icon className="size-6 text-muted" aria-hidden />
      <p className="font-medium">{title}</p>
      <p className="max-w-prose text-sm leading-relaxed text-muted">{children}</p>
      {action}
    </div>
  );
}

export function Loading({ label }: { label: string }) {
  return (
    <p role="status" className="flex items-center gap-2 py-10 text-sm text-muted">
      <Loader2 className="size-4 animate-spin" aria-hidden /> {label}
    </p>
  );
}

export function PageHeader({ title, children, action }: { title: ReactNode; children?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {children && <div className="mt-2 max-w-prose text-sm leading-relaxed text-muted">{children}</div>}
      </div>
      {action}
    </header>
  );
}

export function Panel({ title, action, children, className }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("rounded-lg border border-line bg-panel", className)}>
      {title && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <h2 className="text-sm font-semibold">{title}</h2>
          {action}
        </div>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Field({ label, hint, error, children }: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: (props: { id: string; "aria-invalid": boolean; "aria-describedby": string | undefined }) => ReactNode;
}) {
  const id = useId();
  const note = error || hint;
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>
      {children({ id, "aria-invalid": !!error, "aria-describedby": note ? `${id}-note` : undefined })}
      {note && <p id={`${id}-note`} className={cx("mt-1.5 text-xs leading-relaxed", error ? "text-danger" : "text-muted")}>{note}</p>}
    </div>
  );
}

const linkClass = "inline-flex items-center gap-1 font-mono text-[0.8125rem] text-teal underline-offset-4 hover:underline";

export function TxLink({ hash }: { hash: string }) {
  const url = txUrl(hash);
  if (!url) return <span className="font-mono text-[0.8125rem] text-muted" title={hash}>{shortHash(hash)}</span>;
  return (
    <a href={url} target="_blank" rel="noreferrer" className={linkClass} title={hash}>
      {shortHash(hash)} <ExternalLink className="size-3" aria-label="(opens block explorer)" />
    </a>
  );
}

export function AddressLink({ address, full }: { address: string; full?: boolean }) {
  const text = full ? address : shortAddress(address);
  const url = addressUrl(address);
  if (!url) return <span className="break-all font-mono text-[0.8125rem]" title={address}>{text}</span>;
  return (
    <a href={url} target="_blank" rel="noreferrer" className={cx(linkClass, "break-all")} title={address}>
      {text} <ExternalLink className="size-3 shrink-0" aria-label="(opens block explorer)" />
    </a>
  );
}

/** Link supplied by an agreement party. Unsafe schemes are shown as plain text. */
export function ReferenceLink({ uri }: { uri: string }) {
  const href = safeHref(uri);
  if (!href) return <span className="break-all text-sm">{uri}</span>;
  return (
    <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-sm text-teal underline underline-offset-4">
      {uri}
    </a>
  );
}

export function Tabs<T extends string>({ value, onChange, options, label }: {
  value: T;
  onChange(value: T): void;
  options: { value: T; label: string }[];
  label: string;
}) {
  return (
    <div role="group" aria-label={label} className="inline-flex rounded-md border border-line-strong/60 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx("rounded px-3 py-1.5 text-sm transition-colors", value === o.value ? "bg-raised font-medium text-text" : "text-muted hover:text-text")}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
