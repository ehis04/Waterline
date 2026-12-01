"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { DepthToggle } from "@/components/DepthToggle";
import { FrequencyStatement } from "@/components/FrequencyStatement";
import { ReceiptChip } from "@/components/ReceiptChip";
import { SYNTHETIC_FUNDS, type SyntheticFund } from "@/lib/overlap";

interface PortfolioHoldingInput {
  id: string;
  name: string;
  ticker: string;
  weight: number;
  kind: "fund" | "equity" | "residual";
}

interface DemoPortfolio {
  id: string;
  name: string;
  description: string;
  receiptHash: string;
  holdings: PortfolioHoldingInput[];
}

interface XRayRow {
  isin: string;
  name: string;
  ticker: string;
  directWeight: number;
  indirectWeight: number;
  totalWeight: number;
  sourceFunds: string[];
}

interface XRaySummary {
  hhi: number;
  effectivePositions: number;
  directWeight: number;
  indirectWeight: number;
  residualWeight: number;
  rows: XRayRow[];
  source: "api" | "offline-demo";
}

interface ApiXRayPosition {
  entity_id: string;
  name: string;
  weight: number | string;
  asset_class: string;
  sector: string;
  country: string;
  routes_count: number;
}

interface ApiXRayResponse {
  portfolio_id: string;
  positions: ApiXRayPosition[];
  coverage_ratio: number | string;
  duplicate_exposure_weight: number | string;
  hhi: number | string;
  n_effective: number | string;
  warnings: string[];
}

const FUND_OF_FUNDS_CATALOG: Record<
  string,
  { name: string; shortName: string; children: { isin: string; weight: number }[] }
> = {
  ZZET00000090: {
    name: "Plumbline Balanced Multi-Asset FoF UCITS (Acc)",
    shortName: "Balanced FoF",
    children: [
      { isin: "ZZET00000017", weight: 0.6 },
      { isin: "ZZET00000082", weight: 0.4 },
    ],
  },
};

const SYNTHETIC_FUND_MAP = new Map<string, SyntheticFund>(
  SYNTHETIC_FUNDS.map((f) => [f.isin, f])
);

const DEMO_PORTFOLIOS: DemoPortfolio[] = [
  {
    id: "demo-core-etf",
    name: "Core Global ETF + Directs",
    description: "Global equity UCITS ETFs combined with direct technology exposure.",
    receiptHash: "9f4e2a1c8b7d6035e2f1a9c4",
    holdings: [
      {
        id: "ZZET00000017",
        name: "Plumbline Global Developed Core UCITS ETF (Acc)",
        ticker: "PLGC",
        weight: 0.5,
        kind: "fund",
      },
      {
        id: "ZZET00000033",
        name: "Plumbline US Large Cap 100 EUR-Hedged UCITS ETF (Acc)",
        ticker: "PLUS",
        weight: 0.3,
        kind: "fund",
      },
      {
        id: "ZZEQ01010018",
        name: "Aether Technologies",
        ticker: "AETH",
        weight: 0.15,
        kind: "equity",
      },
      {
        id: "ZZCASH000001",
        name: "Unallocated Cash & Residual",
        ticker: "CASH",
        weight: 0.05,
        kind: "residual",
      },
    ],
  },
  {
    id: "demo-tech-tilt",
    name: "Tech Tilt Growth",
    description: "Concentrated technology ETFs with direct semiconductor positions.",
    receiptHash: "3b8d1f7a4c2e9012d8b6f3a1",
    holdings: [
      {
        id: "ZZET00000041",
        name: "Plumbline Global Technology Titans UCITS ETF (Acc)",
        ticker: "PLTT",
        weight: 0.45,
        kind: "fund",
      },
      {
        id: "ZZET00000033",
        name: "Plumbline US Large Cap 100 EUR-Hedged UCITS ETF (Acc)",
        ticker: "PLUS",
        weight: 0.25,
        kind: "fund",
      },
      {
        id: "ZZEQ01020017",
        name: "Boreas Systems",
        ticker: "BORS",
        weight: 0.2,
        kind: "equity",
      },
      {
        id: "ZZEQ01040015",
        name: "Delta Semiconductor",
        ticker: "DLTA",
        weight: 0.1,
        kind: "equity",
      },
    ],
  },
  {
    id: "demo-balanced",
    name: "Balanced Multi-Asset (2-Hop)",
    description: "Includes a 2-hop fund-of-funds sleeve to illustrate recursive depth expansion.",
    receiptHash: "7c1a5e9d2f4b8306a1c7e5d9",
    holdings: [
      {
        id: "ZZET00000090",
        name: "Plumbline Balanced Multi-Asset FoF UCITS (Acc)",
        ticker: "PLBF",
        weight: 0.4,
        kind: "fund",
      },
      {
        id: "ZZET00000058",
        name: "Plumbline Europe Stoxx Select UCITS ETF (Dist)",
        ticker: "PLEU",
        weight: 0.35,
        kind: "fund",
      },
      {
        id: "ZZET00000066",
        name: "Plumbline UK Core Equity UCITS ETF (Dist)",
        ticker: "PLUK",
        weight: 0.15,
        kind: "fund",
      },
      {
        id: "ZZEQ01090010",
        name: "Imperial Midland Bank",
        ticker: "IMBK",
        weight: 0.07,
        kind: "equity",
      },
      {
        id: "ZZCASH000002",
        name: "Unmapped Sleeve Residual",
        ticker: "RESD",
        weight: 0.03,
        kind: "residual",
      },
    ],
  },
];

function deriveTicker(isin: string, name: string): string {
  if (isin.startsWith("ZZET")) {
    return `ETF-${isin.slice(-4)}`;
  }
  const letters = name
    .replace(/[^A-Za-z]/g, "")
    .toUpperCase()
    .slice(0, 4);
  return letters || isin.slice(-4);
}

function computeLocalXRay(portfolio: DemoPortfolio, depth: number): XRaySummary {
  const rowMap = new Map<
    string,
    {
      isin: string;
      name: string;
      ticker: string;
      directWeight: number;
      indirectWeight: number;
      sourceFunds: Set<string>;
    }
  >();

  let directWeight = 0;
  let indirectWeight = 0;
  let residualWeight = 0;

  function addRow(
    isin: string,
    name: string,
    ticker: string,
    weight: number,
    isDirect: boolean,
    sourceFund?: string
  ) {
    const existing = rowMap.get(isin);
    if (existing) {
      if (isDirect) {
        existing.directWeight += weight;
      } else {
        existing.indirectWeight += weight;
      }
      if (sourceFund) {
        existing.sourceFunds.add(sourceFund);
      }
      return;
    }

    rowMap.set(isin, {
      isin,
      name,
      ticker,
      directWeight: isDirect ? weight : 0,
      indirectWeight: isDirect ? 0 : weight,
      sourceFunds: sourceFund ? new Set([sourceFund]) : new Set(),
    });
  }

  function expandNode(
    id: string,
    name: string,
    ticker: string,
    weight: number,
    remainingDepth: number,
    sourceLabel: string | undefined,
    isTopLevel: boolean
  ) {
    if (remainingDepth <= 1) {
      if (isTopLevel) {
        directWeight += weight;
        addRow(id, name, ticker, weight, true, undefined);
      } else {
        indirectWeight += weight;
        addRow(id, name, ticker, weight, false, sourceLabel);
      }
      return;
    }

    const fof = FUND_OF_FUNDS_CATALOG[id];
    if (fof) {
      for (const child of fof.children) {
        const childFund = SYNTHETIC_FUND_MAP.get(child.isin);
        const childName = childFund?.name ?? child.isin;
        const childTicker = childFund
          ? deriveTicker(child.isin, childFund.shortName)
          : child.isin.slice(-4);
        expandNode(
          child.isin,
          childName,
          childTicker,
          weight * child.weight,
          remainingDepth - 1,
          `${fof.shortName} (${id})`,
          false
        );
      }
      return;
    }

    const fund = SYNTHETIC_FUND_MAP.get(id);
    if (fund) {
      for (const c of fund.constituents) {
        const childWeight = weight * c.weight;
        indirectWeight += childWeight;
        addRow(
          c.constituentIsin,
          c.name,
          deriveTicker(c.constituentIsin, c.name),
          childWeight,
          false,
          `${fund.shortName} (${fund.isin})`
        );
      }
      return;
    }

    if (isTopLevel) {
      directWeight += weight;
      addRow(id, name, ticker, weight, true, undefined);
    } else {
      indirectWeight += weight;
      addRow(id, name, ticker, weight, false, sourceLabel);
    }
  }

  for (const holding of portfolio.holdings) {
    if (holding.kind === "residual") {
      residualWeight += holding.weight;
      continue;
    }
    if (holding.kind === "equity") {
      directWeight += holding.weight;
      addRow(holding.id, holding.name, holding.ticker, holding.weight, true);
      continue;
    }
    expandNode(
      holding.id,
      holding.name,
      holding.ticker,
      holding.weight,
      depth,
      undefined,
      true
    );
  }

  const rows: XRayRow[] = Array.from(rowMap.values())
    .map((r) => ({
      isin: r.isin,
      name: r.name,
      ticker: r.ticker,
      directWeight: r.directWeight,
      indirectWeight: r.indirectWeight,
      totalWeight: r.directWeight + r.indirectWeight,
      sourceFunds: Array.from(r.sourceFunds),
    }))
    .sort((a, b) => b.totalWeight - a.totalWeight);

  const knownWeight = rows.reduce((sum, r) => sum + r.totalWeight, 0);
  const hhi =
    knownWeight > 0
      ? rows.reduce((sum, r) => {
          const normalized = r.totalWeight / knownWeight;
          return sum + normalized * normalized;
        }, 0)
      : 0;
  const effectivePositions = hhi > 0 ? 1 / hhi : 0;

  return {
    hhi,
    effectivePositions,
    directWeight,
    indirectWeight,
    residualWeight,
    rows,
    source: "offline-demo",
  };
}

function formatPct(val: number): string {
  return `${(val * 100).toFixed(2)}%`;
}

export default function XRayPage() {
  const [selectedPortfolioId, setSelectedPortfolioId] = useState<string>(
    DEMO_PORTFOLIOS[0].id
  );
  const [depth, setDepth] = useState<number>(3);
  const requestKey = `${selectedPortfolioId}:${depth}`;
  // The API answer is stored with the request it answers (null when the API is
  // unavailable), so loading and staleness are derived instead of set in the effect.
  const [apiState, setApiState] = useState<{
    key: string;
    summary: XRaySummary | null;
  } | null>(null);
  const loading = apiState?.key !== requestKey;
  const apiSummary = loading ? null : (apiState?.summary ?? null);

  const selectedPortfolio = useMemo(
    () =>
      DEMO_PORTFOLIOS.find((p) => p.id === selectedPortfolioId) ??
      DEMO_PORTFOLIOS[0],
    [selectedPortfolioId]
  );

  const localSummary = useMemo(
    () => computeLocalXRay(selectedPortfolio, depth),
    [selectedPortfolio, depth]
  );

  useEffect(() => {
    let active = true;
    const apiBaseUrl =
      process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

    fetch(`${apiBaseUrl}/v1/portfolios/${selectedPortfolioId}/xray`, {
      method: "GET",
      headers: { Accept: "application/json" },
    })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as ApiXRayResponse;
      })
      .then((data): XRaySummary | null => {
        if (!data || !Array.isArray(data.positions) || depth !== 3) {
          return null;
        }
        const coverage = Number(data.coverage_ratio ?? 1);
        const hhi = Number(data.hhi ?? 0);
        const nEffective = Number(data.n_effective ?? (hhi > 0 ? 1 / hhi : 0));
        const rows: XRayRow[] = data.positions.map((pos) => {
          const w = Number(pos.weight);
          return {
            isin: pos.entity_id,
            name: pos.name,
            ticker: deriveTicker(pos.entity_id, pos.name),
            directWeight: pos.routes_count <= 1 ? w : 0,
            indirectWeight: pos.routes_count > 1 ? w : 0,
            totalWeight: w,
            sourceFunds:
              pos.routes_count > 1 ? [`${pos.routes_count} look-through routes`] : [],
          };
        });
        const directWeight = rows.reduce((s, r) => s + r.directWeight, 0);
        const indirectWeight = rows.reduce((s, r) => s + r.indirectWeight, 0);
        return {
          hhi,
          effectivePositions: nEffective,
          directWeight,
          indirectWeight,
          residualWeight: Math.max(0, 1 - coverage),
          rows,
          source: "api",
        };
      })
      // Any failure falls back to the synthetic local look-through.
      .catch(() => null)
      .then((summary) => {
        if (active) setApiState({ key: requestKey, summary });
      });

    return () => {
      active = false;
    };
  }, [selectedPortfolioId, depth, requestKey]);

  const summary = apiSummary ?? localSummary;
  const depthLabel =
    depth === 1
      ? "Depth 1: Fund-Level"
      : depth === 2
        ? "Depth 2: Direct + 1-Hop"
        : "Depth 3+: Full Leaf Look-Through";

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-50">
              Portfolio Look-Through X-Ray
            </h1>
            <ReceiptChip hash={`${selectedPortfolio.receiptHash}d${depth}`} />
          </div>
          <p className="max-w-2xl text-sm text-slate-400">
            Decompose fund-of-funds and UCITS ETFs into underlying leaf holdings
            to uncover true concentration, direct vs. indirect weights, and
            residual unmapped exposure.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <FrequencyStatement intervalMs={300_000} />
            <span className="text-xs text-slate-400">
              Source:{" "}
              <span className="font-mono text-slate-300">
                {loading ? "syncing..." : summary.source}
              </span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/overlap"
            className="shrink-0 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-emerald-500/50 hover:text-white"
          >
            Overlap Checker →
          </Link>
          <Link
            href="/methods/look-through-overlap"
            className="shrink-0 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-emerald-400 transition-colors hover:border-emerald-500/50 hover:bg-slate-800/80"
          >
            Look-Through &amp; Overlap Method →
          </Link>
        </div>
      </header>

      <section
        aria-label="Portfolio and depth controls"
        className="flex flex-col gap-4 rounded-lg border border-slate-800 bg-slate-800/30 p-4 sm:flex-row sm:items-end sm:justify-between"
      >
        <div className="w-full space-y-1.5 sm:max-w-sm">
          <label
            htmlFor="portfolio-select"
            className="block text-xs font-semibold uppercase tracking-wider text-slate-400"
          >
            Portfolio
          </label>
          <select
            id="portfolio-select"
            aria-label="Select portfolio"
            value={selectedPortfolioId}
            onChange={(e) => setSelectedPortfolioId(e.target.value)}
            className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none focus:ring-1 focus:ring-emerald-500"
          >
            {DEMO_PORTFOLIOS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.id})
              </option>
            ))}
          </select>
          <p className="text-xs text-slate-400">{selectedPortfolio.description}</p>
        </div>

        <div className="flex flex-col items-start gap-1.5 sm:items-end">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Expansion Depth
          </span>
          <DepthToggle initialDepth={depth} onChange={setDepth} />
          <span className="text-xs font-mono text-emerald-400">{depthLabel}</span>
        </div>
      </section>

      <section
        aria-label="X-Ray summary metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div className="rounded-lg border border-slate-800 bg-slate-800/40 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Look-Through HHI
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-50">
            {summary.hhi.toFixed(4)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Sum of squared leaf weights
          </p>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-800/40 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Effective Positions (1/HHI)
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-emerald-400">
            {summary.effectivePositions.toFixed(2)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Equal-weighted equivalent count
          </p>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-800/40 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Direct vs Indirect Weight
          </p>
          <p className="mt-2 font-mono text-xl font-bold text-slate-50">
            {formatPct(summary.directWeight)}{" "}
            <span className="text-slate-500">/</span>{" "}
            <span className="text-emerald-400">
              {formatPct(summary.indirectWeight)}
            </span>
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Direct holdings vs look-through
          </p>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-800/40 p-4">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Residual / Unknown Weight
          </p>
          <p className="mt-2 font-mono text-2xl font-bold text-amber-300">
            {formatPct(summary.residualWeight)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Cash or unmapped sleeve exposure
          </p>
        </div>
      </section>

      <section aria-label="Leaf holdings breakdown" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-100">
            Holdings Breakdown ({summary.rows.length} positions)
          </h2>
          <span className="text-xs font-mono text-slate-400">{depthLabel}</span>
        </div>

        <div
          role="region"
          aria-label="Leaf holdings table"
          tabIndex={0}
          className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-800/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-900/60 text-xs uppercase text-slate-400">
              <tr>
                <th scope="col" className="px-4 py-3">
                  Ticker / Name
                </th>
                <th scope="col" className="px-4 py-3">
                  ISIN
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Direct Weight
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Indirect Weight
                </th>
                <th scope="col" className="px-4 py-3 text-right">
                  Total Weight
                </th>
                <th scope="col" className="px-4 py-3">
                  Source Funds
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {summary.rows.map((row) => (
                <tr key={row.isin} className="hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-100">{row.name}</div>
                    <div className="font-mono text-xs text-emerald-400">
                      {row.ticker}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-slate-300">
                    {row.isin}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-slate-300">
                    {formatPct(row.directWeight)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-slate-300">
                    {formatPct(row.indirectWeight)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-semibold text-emerald-400">
                    {formatPct(row.totalWeight)}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-400">
                    {row.sourceFunds.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {row.sourceFunds.map((src) => (
                          <span
                            key={src}
                            className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-mono text-[11px] text-slate-300"
                          >
                            {src}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-slate-500">Direct holding</span>
                    )}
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
