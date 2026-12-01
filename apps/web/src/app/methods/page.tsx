import Link from "next/link";
import { METHODS_DOCS } from "@/lib/methods";

export default function MethodsIndexPage() {
  return (
    <div className="space-y-8">
      <div className="space-y-2">
        <div className="flex items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-slate-50">
            Quantitative Methods
          </h1>
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
            v1.0.0
          </span>
        </div>
        <p className="max-w-2xl text-sm text-slate-400">
          Versioned mathematical specifications, assumptions, and known
          limitations for Waterline&apos;s risk, look-through, reverse stress,
          and attribution engines.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {METHODS_DOCS.map((method) => (
          <Link
            key={method.slug}
            href={`/methods/${method.slug}`}
            className="group flex min-w-0 flex-col justify-between rounded-lg border border-slate-800 bg-slate-800/40 p-5 transition-colors hover:border-emerald-500/50 hover:bg-slate-800/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="min-w-0 break-all text-xs font-mono text-slate-400">
                  {method.slug}
                </span>
                <span className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 text-xs font-mono text-emerald-400">
                  v{method.version}
                </span>
              </div>
              <h2 className="text-lg font-semibold text-slate-100 group-hover:text-emerald-400">
                {method.shortTitle}
              </h2>
              <p className="text-sm text-slate-400">{method.summary}</p>
            </div>
            <div className="mt-4 flex items-center justify-between border-t border-slate-800 pt-3 text-xs text-slate-400">
              <span className="min-w-0 truncate font-mono">{method.module}</span>
              <span className="shrink-0 font-medium text-emerald-400">
                Read spec →
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
