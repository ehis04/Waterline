"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  SYNTHETIC_FUNDS,
  computeLocalOverlap,
  fetchOverlapWithFallback,
  getFundByIsin,
  type OverlapResult,
} from "@/lib/overlap";

const DEFAULT_SELECTED = ["ZZET00000017", "ZZET00000041"];

function formatPct(val: number): string {
  return `${(val * 100).toFixed(2)}%`;
}

export default function OverlapCheckerPage() {
  const [selectedIsins, setSelectedIsins] = useState<string[]>(DEFAULT_SELECTED);
  const selectionKey = selectedIsins.join(",");
  const tooFew = selectedIsins.length < 2;
  // Results are stored with the selection they answer; loading is derived from a
  // mismatch rather than toggled inside the effect.
  const [fetched, setFetched] = useState<{ key: string; result: OverlapResult }>(() => ({
    key: DEFAULT_SELECTED.join(","),
    result: computeLocalOverlap(DEFAULT_SELECTED),
  }));

  useEffect(() => {
    if (tooFew) return;
    let active = true;
    fetchOverlapWithFallback(selectedIsins).then((res) => {
      if (active) {
        setFetched({ key: selectionKey, result: res });
      }
    });

    return () => {
      active = false;
    };
  }, [selectedIsins, selectionKey, tooFew]);

  const result: OverlapResult = tooFew
    ? { isins: selectedIsins, pairwise: [], source: "offline-demo" }
    : fetched.result;
  const loading = !tooFew && fetched.key !== selectionKey;

  function toggleFund(isin: string) {
    setSelectedIsins((prev) =>
      prev.includes(isin) ? prev.filter((id) => id !== isin) : [...prev, isin]
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-50">
              Fictional UCITS Overlap Checker
            </h1>
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-400">
              Public Demo
            </span>
          </div>
          <p className="max-w-2xl text-sm text-slate-400">
            Select two or more fictional <span className="font-mono text-slate-300">ZZ</span>-prefixed
            UCITS ETFs to inspect pairwise weight overlap, honest unallocated
            bounds, Jaccard constituent similarity, and shared top holdings.
          </p>
        </div>
        <Link
          href="/methods/look-through-overlap"
          className="shrink-0 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-emerald-400 transition-colors hover:border-emerald-500/50 hover:bg-slate-800/80"
        >
          Look-Through &amp; Overlap Method →
        </Link>
      </div>

      <section aria-label="Fund selector" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Select Funds ({selectedIsins.length} selected)
          </h2>
          <span className="text-xs text-slate-400">
            Source:{" "}
            <span className="font-mono text-slate-300">
              {loading ? "computing..." : result.source}
            </span>
          </span>
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {SYNTHETIC_FUNDS.map((fund) => {
            const isSelected = selectedIsins.includes(fund.isin);
            return (
              <label
                key={fund.isin}
                className={`flex cursor-pointer flex-col justify-between rounded-lg border p-3.5 transition-colors ${
                  isSelected
                    ? "border-emerald-500 bg-emerald-500/10"
                    : "border-slate-800 bg-slate-800/40 hover:border-slate-700"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <span className="block font-mono text-xs text-emerald-400">
                      {fund.isin}
                    </span>
                    <span className="block text-sm font-semibold text-slate-100">
                      {fund.shortName}
                    </span>
                  </div>
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleFund(fund.isin)}
                    aria-label={`Select ${fund.isin} ${fund.shortName}`}
                    className="mt-1 h-4 w-4 rounded border-slate-600 bg-slate-900 text-emerald-500 focus:ring-emerald-500"
                  />
                </div>
                <div className="mt-3 flex items-center justify-between text-xs text-slate-400">
                  <span>{fund.category}</span>
                  <span className="font-mono">{fund.currency}</span>
                </div>
              </label>
            );
          })}
        </div>
      </section>

      {selectedIsins.length < 2 ? (
        <div
          role="status"
          className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-300"
        >
          Select at least 2 funds above to compute pairwise overlap.
        </div>
      ) : (
        <section aria-label="Overlap results" className="space-y-6">
          <div
          role="region"
          aria-label="Overlap results table"
          tabIndex={0}
          className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-800/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 bg-slate-900/60 text-xs uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-3">Fund Pair</th>
                  <th className="px-4 py-3">Weight Overlap</th>
                  <th className="px-4 py-3">Honest Bounds</th>
                  <th className="px-4 py-3">Jaccard Count Overlap</th>
                  <th className="px-4 py-3">Shared Holdings</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {result.pairwise.map((pair) => {
                  const fa = getFundByIsin(pair.fundA);
                  const fb = getFundByIsin(pair.fundB);
                  return (
                    <tr
                      key={`${pair.fundA}-${pair.fundB}`}
                      className="hover:bg-slate-800/40"
                    >
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-100">
                          {fa?.shortName ?? pair.fundA} vs{" "}
                          {fb?.shortName ?? pair.fundB}
                        </div>
                        <div className="font-mono text-xs text-slate-400">
                          {pair.fundA} / {pair.fundB}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-mono font-semibold text-emerald-400">
                        {formatPct(pair.weightOverlap)}
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-slate-300">
                        [{formatPct(pair.bounds[0])}, {formatPct(pair.bounds[1])}]
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-200">
                        {formatPct(pair.jaccardOverlap)}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-300">
                        {pair.commonEntitiesCount}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-slate-100">
              Shared Top Holdings
            </h2>
            {result.pairwise.map((pair) => {
              const fa = getFundByIsin(pair.fundA);
              const fb = getFundByIsin(pair.fundB);
              return (
                <div
                  key={`holdings-${pair.fundA}-${pair.fundB}`}
                  className="rounded-lg border border-slate-800 bg-slate-800/30 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-200">
                      {fa?.shortName ?? pair.fundA} ×{" "}
                      {fb?.shortName ?? pair.fundB}
                    </h3>
                    <span className="text-xs font-mono text-emerald-400">
                      {pair.commonEntitiesCount} shared constituents (
                      {formatPct(pair.weightOverlap)} weight)
                    </span>
                  </div>

                  {pair.sharedHoldings.length === 0 ? (
                    <p className="text-xs text-slate-400">
                      No overlapping underlying constituents between these two
                      funds.
                    </p>
                  ) : (
                    <div
                      role="region"
                      aria-label="Shared holdings table"
                      tabIndex={0}
                      className="overflow-x-auto focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                    >
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-slate-800 text-slate-400">
                          <tr>
                            <th className="py-2 pr-3">Constituent</th>
                            <th className="py-2 pr-3">Sector</th>
                            <th className="py-2 pr-3">Country</th>
                            <th className="py-2 pr-3">Weight A</th>
                            <th className="py-2 pr-3">Weight B</th>
                            <th className="py-2">Overlap</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-800/60">
                          {pair.sharedHoldings.slice(0, 5).map((h) => (
                            <tr key={h.constituentIsin}>
                              <td className="py-2 pr-3">
                                <span className="font-medium text-slate-200">
                                  {h.name}
                                </span>{" "}
                                <span className="font-mono text-slate-400">
                                  ({h.constituentIsin})
                                </span>
                              </td>
                              <td className="py-2 pr-3 text-slate-400">
                                {h.sector}
                              </td>
                              <td className="py-2 pr-3 font-mono text-slate-400">
                                {h.country}
                              </td>
                              <td className="py-2 pr-3 font-mono text-slate-300">
                                {formatPct(h.weightA)}
                              </td>
                              <td className="py-2 pr-3 font-mono text-slate-300">
                                {formatPct(h.weightB)}
                              </td>
                              <td className="py-2 font-mono font-medium text-emerald-400">
                                {formatPct(h.overlapWeight)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
