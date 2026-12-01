"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { FrequencyStatement } from "@/components/FrequencyStatement";
import { ReceiptChip } from "@/components/ReceiptChip";

interface SnapshotAsset {
  isin: string;
  name: string;
  weightA: number;
  weightB: number;
}

interface SnapshotComparison {
  id: string;
  label: string;
  snapshotALabel: string;
  snapshotBLabel: string;
  receiptHash: string;
  assets: SnapshotAsset[];
  covA: number[][];
  covB: number[][];
}

const COMPARISONS: SnapshotComparison[] = [
  {
    id: "weekly-rebalance",
    label: "Nov 18 → Nov 25, 2026 (Tech Overweight)",
    snapshotALabel: "Snapshot A (2026-11-18)",
    snapshotBLabel: "Snapshot B (2026-11-25)",
    receiptHash: "8c2f1a904e7d3b65a109c4e2d8f7b3a6e1c5d902",
    assets: [
      {
        isin: "ZZET00000017",
        name: "Waterline Global Core Equity UCITS ETF",
        weightA: 0.45,
        weightB: 0.42,
      },
      {
        isin: "ZZET00000041",
        name: "Waterline Tech Titans UCITS ETF",
        weightA: 0.18,
        weightB: 0.26,
      },
      {
        isin: "ZZET00000066",
        name: "Waterline UK Core Equity UCITS ETF",
        weightA: 0.15,
        weightB: 0.14,
      },
      {
        isin: "ZZET00000082",
        name: "Waterline Euro Sovereign Bond UCITS ETF",
        weightA: 0.22,
        weightB: 0.18,
      },
    ],
    // Annualized covariance matrices (variance = sigma^2)
    covA: [
      [0.0256, 0.024, 0.018, -0.002],
      [0.024, 0.0484, 0.019, -0.003],
      [0.018, 0.019, 0.0225, -0.0015],
      [-0.002, -0.003, -0.0015, 0.0036],
    ],
    covB: [
      [0.0324, 0.031, 0.022, -0.0015],
      [0.031, 0.0625, 0.025, -0.002],
      [0.022, 0.025, 0.0289, -0.001],
      [-0.0015, -0.002, -0.001, 0.0049],
    ],
  },
  {
    id: "defensive-rotation",
    label: "Nov 11 → Nov 18, 2026 (Duration Add)",
    snapshotALabel: "Snapshot A (2026-11-11)",
    snapshotBLabel: "Snapshot B (2026-11-18)",
    receiptHash: "3b7e91d4f20a8c56e4d1b7a9c3f0e8d2a5b4c6f1",
    assets: [
      {
        isin: "ZZET00000017",
        name: "Waterline Global Core Equity UCITS ETF",
        weightA: 0.48,
        weightB: 0.45,
      },
      {
        isin: "ZZET00000041",
        name: "Waterline Tech Titans UCITS ETF",
        weightA: 0.22,
        weightB: 0.18,
      },
      {
        isin: "ZZET00000066",
        name: "Waterline UK Core Equity UCITS ETF",
        weightA: 0.16,
        weightB: 0.15,
      },
      {
        isin: "ZZET00000082",
        name: "Waterline Euro Sovereign Bond UCITS ETF",
        weightA: 0.14,
        weightB: 0.22,
      },
    ],
    covA: [
      [0.0289, 0.026, 0.02, -0.002],
      [0.026, 0.0529, 0.021, -0.003],
      [0.02, 0.021, 0.0256, -0.0015],
      [-0.002, -0.003, -0.0015, 0.0036],
    ],
    covB: [
      [0.0256, 0.024, 0.018, -0.002],
      [0.024, 0.0484, 0.019, -0.003],
      [0.018, 0.019, 0.0225, -0.0015],
      [-0.002, -0.003, -0.0015, 0.0036],
    ],
  },
];

function matVec(mat: number[][], vec: number[]): number[] {
  return mat.map((row) =>
    row.reduce((sum, val, idx) => sum + val * vec[idx], 0)
  );
}

function portfolioVol(weights: number[], cov: number[][]): number {
  const sigmaW = matVec(cov, weights);
  const variance = weights.reduce((sum, w, i) => sum + w * sigmaW[i], 0);
  return Math.sqrt(Math.max(0, variance));
}

function formatVolPct(val: number, signed = false): string {
  const prefix = signed && val > 0 ? "+" : "";
  return `${prefix}${(val * 100).toFixed(2)}%`;
}

function formatBps(val: number): string {
  const bps = val * 10000;
  const prefix = bps > 0 ? "+" : "";
  return `${prefix}${bps.toFixed(0)} bps`;
}

export default function RiskDiffPage() {
  const [selectedId, setSelectedId] = useState<string>(COMPARISONS[0].id);

  const comparison = useMemo(
    () => COMPARISONS.find((c) => c.id === selectedId) ?? COMPARISONS[0],
    [selectedId]
  );

  const diff = useMemo(() => {
    const wA = comparison.assets.map((a) => a.weightA);
    const wB = comparison.assets.map((a) => a.weightB);
    const { covA, covB } = comparison;

    // 4 Shapley corners: f(w, Sigma) = sqrt(w^T Sigma w)
    const fEmpty = portfolioVol(wA, covA);
    const fH = portfolioVol(wB, covA);
    const fM = portfolioVol(wA, covB);
    const fHM = portfolioVol(wB, covB);

    const allocationEffect = 0.5 * (fH - fEmpty + (fHM - fM));
    const marketEffect = 0.5 * (fM - fEmpty + (fHM - fH));
    const totalRiskDelta = fHM - fEmpty;

    // Component volatility contributions under Snapshot A and Snapshot B
    const sigmaWA = matVec(covA, wA);
    const sigmaWB = matVec(covB, wB);

    const contributors = comparison.assets.map((asset, i) => {
      const contribA = fEmpty > 0 ? (wA[i] * sigmaWA[i]) / fEmpty : 0;
      const contribB = fHM > 0 ? (wB[i] * sigmaWB[i]) / fHM : 0;
      return {
        ...asset,
        weightDelta: asset.weightB - asset.weightA,
        contribA,
        contribB,
        contribDelta: contribB - contribA,
      };
    });

    contributors.sort(
      (a, b) => Math.abs(b.contribDelta) - Math.abs(a.contribDelta)
    );

    return {
      volA: fEmpty,
      volB: fHM,
      totalRiskDelta,
      allocationEffect,
      marketEffect,
      contributors,
    };
  }, [comparison]);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-50">
              Risk Diff
            </h1>
            <ReceiptChip hash={comparison.receiptHash} />
          </div>
          <p className="max-w-2xl text-sm text-slate-400">
            2-Factor Shapley volatility attribution decomposing risk changes
            between Snapshot A (prior) and Snapshot B (current) into exact
            Allocation and Market effects.
          </p>
          <FrequencyStatement intervalMs={86400000} />
        </div>
        <Link
          href="/methods/risk-diff"
          className="shrink-0 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-emerald-400 transition-colors hover:border-emerald-500/50 hover:bg-slate-800/80"
        >
          Risk Diff Shapley Method →
        </Link>
      </div>

      {/* Snapshot Comparison Selector */}
      <section
        aria-label="Snapshot comparison selector"
        className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-slate-800 bg-slate-800/30 p-4"
      >
        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="rounded border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-xs text-slate-300">
            {comparison.snapshotALabel}: {formatVolPct(diff.volA)}
          </span>
          <span className="text-slate-500">→</span>
          <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-xs text-emerald-300">
            {comparison.snapshotBLabel}: {formatVolPct(diff.volB)}
          </span>
        </div>

        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <label
            htmlFor="comparison-select"
            className="text-xs text-slate-400"
          >
            Window:
          </label>
          <select
            id="comparison-select"
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="max-w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-100"
          >
            {COMPARISONS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* Shapley Decomposition Cards */}
      <section aria-label="Shapley decomposition summary" className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-800 bg-slate-800/40 p-5">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Total Risk Delta (Δσ)
          </div>
          <div
            className={`mt-2 font-mono text-2xl font-bold ${
              diff.totalRiskDelta > 0 ? "text-rose-400" : "text-emerald-400"
            }`}
          >
            {formatVolPct(diff.totalRiskDelta, true)}
          </div>
          <div className="mt-1 font-mono text-xs text-slate-400">
            {formatBps(diff.totalRiskDelta)} (φ_H + φ_M)
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-800/40 p-5">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Weight / Allocation Effect (φ_H)
          </div>
          <div
            className={`mt-2 font-mono text-2xl font-bold ${
              diff.allocationEffect > 0 ? "text-amber-400" : "text-emerald-400"
            }`}
          >
            {formatVolPct(diff.allocationEffect, true)}
          </div>
          <div className="mt-1 font-mono text-xs text-slate-400">
            {formatBps(diff.allocationEffect)} from rebalancing
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-800/40 p-5">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Covariance / Market Effect (φ_M)
          </div>
          <div
            className={`mt-2 font-mono text-2xl font-bold ${
              diff.marketEffect > 0 ? "text-rose-400" : "text-emerald-400"
            }`}
          >
            {formatVolPct(diff.marketEffect, true)}
          </div>
          <div className="mt-1 font-mono text-xs text-slate-400">
            {formatBps(diff.marketEffect)} from regime shift
          </div>
        </div>
      </section>

      {/* Top Risk Contributors Table */}
      <section aria-label="Top risk contributors" className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
          Top Risk Contributors
        </h2>
        <div
          role="region"
          aria-label="Risk contribution table"
          tabIndex={0}
          className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-800/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-900/60 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Instrument</th>
                <th className="px-4 py-3">Weight A</th>
                <th className="px-4 py-3">Weight B</th>
                <th className="px-4 py-3">Weight Δ</th>
                <th className="px-4 py-3">Risk Contrib A</th>
                <th className="px-4 py-3">Risk Contrib B</th>
                <th className="px-4 py-3">Risk Δ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {diff.contributors.map((row) => (
                <tr key={row.isin} className="hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-100">{row.name}</div>
                    <div className="font-mono text-xs text-slate-400">
                      {row.isin}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-300">
                    {formatVolPct(row.weightA)}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-200">
                    {formatVolPct(row.weightB)}
                  </td>
                  <td
                    className={`px-4 py-3 font-mono ${
                      row.weightDelta > 0
                        ? "text-amber-400"
                        : row.weightDelta < 0
                          ? "text-emerald-400"
                          : "text-slate-400"
                    }`}
                  >
                    {formatVolPct(row.weightDelta, true)}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-300">
                    {formatVolPct(row.contribA)}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-200">
                    {formatVolPct(row.contribB)}
                  </td>
                  <td
                    className={`px-4 py-3 font-mono font-semibold ${
                      row.contribDelta > 0 ? "text-rose-400" : "text-emerald-400"
                    }`}
                  >
                    {formatVolPct(row.contribDelta, true)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
