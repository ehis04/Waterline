import Link from "next/link";
import { notFound } from "next/navigation";
import { METHODS_DOCS, getMethodBySlug } from "@/lib/methods";

export function generateStaticParams() {
  return METHODS_DOCS.map((m) => ({ slug: m.slug }));
}

export default async function MethodDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const method = getMethodBySlug(slug);

  if (!method) {
    notFound();
  }

  return (
    <article className="space-y-8">
      <div className="space-y-3 border-b border-slate-800 pb-6">
        <Link
          href="/methods"
          className="inline-flex items-center text-xs font-medium text-slate-400 hover:text-emerald-400"
        >
          ← Back to all methods
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-slate-50">
            {method.title}
          </h1>
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-mono text-emerald-400">
            version: {method.version}
          </span>
        </div>
        <p className="text-sm text-slate-300">{method.summary}</p>
        <p className="text-xs font-mono text-slate-400">
          Implementation: {method.module}
        </p>
      </div>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-100">
          Formula Summary
        </h2>
        <div className="space-y-3">
          {method.formulas.map((f) => (
            <div
              key={f.name}
              className="rounded-lg border border-slate-800 bg-slate-800/40 p-4 space-y-2"
            >
              <h3 className="text-sm font-semibold text-emerald-400">
                {f.name}
              </h3>
              <pre className="overflow-x-auto rounded bg-slate-950/70 px-3 py-2 text-xs font-mono text-slate-200">
                {f.expression}
              </pre>
              <p className="text-xs text-slate-400">{f.description}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid gap-6 md:grid-cols-2">
        <section className="rounded-lg border border-slate-800 bg-slate-800/30 p-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-100">
            Assumptions
          </h2>
          <ul className="list-disc space-y-2 pl-5 text-sm text-slate-300">
            {method.assumptions.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>

        <section className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-5 space-y-3">
          <h2 className="text-base font-semibold text-amber-300">
            Limitations
          </h2>
          <ul className="list-disc space-y-2 pl-5 text-sm text-slate-300">
            {method.limitations.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </section>
      </div>

      {method.relatedHref && (
        <div className="pt-2">
          <Link
            href={method.relatedHref.href}
            className="inline-flex items-center rounded-md bg-emerald-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-500"
          >
            {method.relatedHref.label} →
          </Link>
        </div>
      )}
    </article>
  );
}
