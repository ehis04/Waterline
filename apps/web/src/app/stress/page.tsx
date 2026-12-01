"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { ReceiptChip } from "@/components/ReceiptChip";

type StressMode = "historical" | "what-if" | "breaking-point";
type BreakingPointNarrative = "unconstrained" | "equity_only" | "equity_capped";

interface SyntheticPosition {
  isin: string;
  name: string;
  assetClass: "Equity" | "Fixed Income";
  baselineValue: number;
  equityBeta: number;
  ratesBeta: number;
}

interface PositionImpactRow {
  isin: string;
  name: string;
  baselineValue: number;
  stressedValue: number;
  impact: number;
  returnPct: number;
  overridden: boolean;
}

interface HistoricalScenario {
  id: string;
  label: string;
  period: string;
  description: string;
  equityShock: number;
  ratesShock: number;
}

interface BreakingPointSolution {
  narrative: BreakingPointNarrative;
  lossThreshold: number;
  dStar: number;
  tailProbability: number;
  shocks: {
    equity: number;
    rates: number;
  };
  source: "api" | "synthetic-fallback";
  receiptHash: string;
}

const PORTFOLIO_POSITIONS: SyntheticPosition[] = [
  {
    isin: "ZZET00000017",
    name: "Waterline Global Core Equity UCITS ETF",
    assetClass: "Equity",
    baselineValue: 420000,
    equityBeta: 1.0,
    ratesBeta: -0.15,
  },
  {
    isin: "ZZET00000041",
    name: "Waterline Tech Titans UCITS ETF",
    assetClass: "Equity",
    baselineValue: 260000,
    equityBeta: 1.35,
    ratesBeta: -0.35,
  },
  {
    isin: "ZZET00000066",
    name: "Waterline UK Core Equity UCITS ETF",
    assetClass: "Equity",
    baselineValue: 140000,
    equityBeta: 0.9,
    ratesBeta: -0.1,
  },
  {
    isin: "ZZET00000082",
    name: "Waterline Euro Sovereign Bond UCITS ETF",
    assetClass: "Fixed Income",
    baselineValue: 180000,
    equityBeta: -0.1,
    ratesBeta: -0.85,
  },
];

const HISTORICAL_SCENARIOS: HistoricalScenario[] = [
  {
    id: "2020-liquidity-shock",
    label: "2020 Liquidity Shock",
    period: "Feb–Mar 2020",
    description:
      "Sharp global equity drawdown paired with flight-to-quality sovereign yield compression.",
    equityShock: -0.32,
    ratesShock: -0.04,
  },
  {
    id: "2022-rate-hike",
    label: "2022 Rate Hike",
    period: "Jan–Oct 2022",
    description:
      "Simultaneous equity multiple compression and sovereign duration sell-off.",
    equityShock: -0.18,
    ratesShock: 0.14,
  },
  {
    id: "tech-drawdown",
    label: "Tech Drawdown",
    period: "Q4 2018 / Sector Replay",
    description:
      "Concentrated growth and technology sell-off with modest rate relief.",
    equityShock: -0.24,
    ratesShock: -0.02,
  },
];

const NARRATIVE_LABELS: Record<
  BreakingPointNarrative,
  { title: string; subtitle: string }
> = {
  unconstrained: {
    title: "Unconstrained",
    subtitle: "Minimum Mahalanobis distance across all factors",
  },
  equity_only: {
    title: "Equity Only",
    subtitle: "Rates shock constrained to 0%; equity absorbs full loss",
  },
  equity_capped: {
    title: "Equity Capped (-10%)",
    subtitle: "Equity shock capped at -10%; rates absorbs remaining loss",
  },
};

function formatCurrency(val: number): string {
  const sign = val < 0 ? "-" : val > 0 ? "+" : "";
  return `${sign}€${Math.abs(val).toLocaleString("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

function formatPct(val: number, decimals = 2): string {
  const sign = val > 0 ? "+" : "";
  return `${sign}${(val * 100).toFixed(decimals)}%`;
}

// Standard normal survival function 1 - Phi(x) via Abramowitz & Stegun 7.1.26
function normalTailProb(x: number): number {
  if (x <= 0) return 0.5;
  const t = 1 / (1 + 0.2316419 * x);
  const d = 0.3989422804014327 * Math.exp((-x * x) / 2);
  const poly =
    t *
    (0.31938153 +
      t *
        (-0.356563782 +
          t * (1.781477937 + t * (-1.821255978 + t * 1.330274429))));
  return Math.max(0, Math.min(1, d * poly));
}

function computeSyntheticBreakingPoint(
  lossThreshold: number,
  narrative: BreakingPointNarrative
): BreakingPointSolution {
  const T = Math.max(0.01, Math.min(0.95, lossThreshold));
  // Portfolio factor exposures: a = [equityExposure, ratesExposure]
  const totalVal = PORTFOLIO_POSITIONS.reduce(
    (sum, p) => sum + p.baselineValue,
    0
  );
  const eqExp = PORTFOLIO_POSITIONS.reduce(
    (sum, p) => sum + (p.baselineValue / totalVal) * p.equityBeta,
    0
  );
  const rtExp = PORTFOLIO_POSITIONS.reduce(
    (sum, p) => sum + (p.baselineValue / totalVal) * p.ratesBeta,
    0
  );

  // Factor covariance C = [[0.04, -0.004], [-0.004, 0.0064]]
  const c11 = 0.04;
  const c12 = -0.004;
  const c22 = 0.0064;
  const det = c11 * c22 - c12 * c12;
  const inv11 = c22 / det;
  const inv12 = -c12 / det;
  const inv22 = c11 / det;

  let sEq = 0;
  let sRt = 0;

  // Loss L(s) = -(eqExp * sEq + rtExp * sRt) = T  =>  a = [-eqExp, -rtExp]
  const a1 = -eqExp;
  const a2 = -rtExp;

  if (narrative === "unconstrained") {
    const ca1 = c11 * a1 + c12 * a2;
    const ca2 = c12 * a1 + c22 * a2;
    const denom = a1 * ca1 + a2 * ca2;
    sEq = (T / denom) * ca1;
    sRt = (T / denom) * ca2;
  } else if (narrative === "equity_only") {
    sRt = 0;
    sEq = T / a1;
  } else {
    // equity_capped at -10%
    sEq = -0.1;
    sRt = (T - a1 * sEq) / a2;
  }

  const dSquared =
    sEq * (inv11 * sEq + inv12 * sRt) + sRt * (inv12 * sEq + inv22 * sRt);
  const dStar = Math.sqrt(Math.max(0, dSquared));

  return {
    narrative,
    lossThreshold: T,
    dStar,
    tailProbability: normalTailProb(dStar),
    shocks: {
      equity: sEq,
      rates: sRt,
    },
    source: "synthetic-fallback",
    receiptHash: "a4f9c2e81b037d449f12e8b6a0c4d1e9f3b7a2c8",
  };
}

export default function StressPage() {
  const [mode, setMode] = useState<StressMode>("historical");
  const [selectedScenarioId, setSelectedScenarioId] = useState<string>(
    HISTORICAL_SCENARIOS[0].id
  );

  // Hypothetical What-If state
  const [equityShockPct, setEquityShockPct] = useState<number>(-15);
  const [ratesShockPct, setRatesShockPct] = useState<number>(5);
  const [overrideIsin, setOverrideIsin] = useState<string>("ZZET00000041");
  const [overrideEnabled, setOverrideEnabled] = useState<boolean>(true);
  const [overrideReturnPct, setOverrideReturnPct] = useState<number>(-35);

  // Breaking Point state
  const [lossThresholdPct, setLossThresholdPct] = useState<number>(15);
  const [narrative, setNarrative] =
    useState<BreakingPointNarrative>("unconstrained");
  const bpThreshold = Math.max(0.01, Math.min(0.95, lossThresholdPct / 100));
  const bpKey = `${bpThreshold}:${narrative}`;
  const bpFallback = useMemo(
    () => computeSyntheticBreakingPoint(bpThreshold, narrative),
    [bpThreshold, narrative]
  );
  // API answers are kept with the inputs they were computed for, so a stale answer
  // is never shown and the synthetic fallback needs no state of its own.
  const [bpApi, setBpApi] = useState<{
    key: string;
    result: BreakingPointSolution;
  } | null>(null);
  const bpResult = bpApi?.key === bpKey ? bpApi.result : bpFallback;
  const [scenarioSource, setScenarioSource] = useState<
    "api" | "synthetic-fallback"
  >("synthetic-fallback");
  const [scenarioReceiptHash, setScenarioReceiptHash] = useState<string>(
    "e7b14d902c3f8a651d0e9b47c2a8f613d5e9c0b2"
  );

  const activeScenario = useMemo(
    () =>
      HISTORICAL_SCENARIOS.find((s) => s.id === selectedScenarioId) ??
      HISTORICAL_SCENARIOS[0],
    [selectedScenarioId]
  );

  // Compute per-position impacts for current mode
  const positionImpacts: PositionImpactRow[] = useMemo(() => {
    const eqShock =
      mode === "historical"
        ? activeScenario.equityShock
        : mode === "what-if"
          ? equityShockPct / 100
          : bpResult.shocks.equity;
    const rtShock =
      mode === "historical"
        ? activeScenario.ratesShock
        : mode === "what-if"
          ? ratesShockPct / 100
          : bpResult.shocks.rates;

    return PORTFOLIO_POSITIONS.map((pos) => {
      const factorReturn = pos.equityBeta * eqShock + pos.ratesBeta * rtShock;
      // Rule Q-31: direct asset override replaces, rather than adds to, factor-implied return
      const isOverridden =
        mode === "what-if" && overrideEnabled && pos.isin === overrideIsin;
      const returnPct = isOverridden ? overrideReturnPct / 100 : factorReturn;
      const stressedValue = Math.max(0, pos.baselineValue * (1 + returnPct));
      return {
        isin: pos.isin,
        name: pos.name,
        baselineValue: pos.baselineValue,
        stressedValue,
        impact: stressedValue - pos.baselineValue,
        returnPct,
        overridden: isOverridden,
      };
    });
  }, [
    mode,
    activeScenario,
    equityShockPct,
    ratesShockPct,
    overrideEnabled,
    overrideIsin,
    overrideReturnPct,
    bpResult,
  ]);

  // Attempt live API call for Scenario mode, fallback silently to deterministic synthetic
  useEffect(() => {
    if (mode === "breaking-point") return;
    let active = true;
    const shocksPayload = positionImpacts.map((p) => ({
      isin: p.isin,
      override_return: Number(p.returnPct.toFixed(6)),
    }));

    fetch("/v1/runs/scenario", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        portfolio_id: "demo-growth",
        shocks: shocksPayload,
      }),
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data) => {
        if (active && data?.receipt_id) {
          setScenarioSource("api");
          setScenarioReceiptHash(String(data.receipt_id).replace(/-/g, ""));
        }
      })
      .catch(() => {
        if (active) {
          setScenarioSource("synthetic-fallback");
        }
      });

    return () => {
      active = false;
    };
  }, [mode, selectedScenarioId, equityShockPct, ratesShockPct, overrideEnabled, overrideIsin, overrideReturnPct, positionImpacts]);

  // Attempt live API call for Breaking Point mode, fallback to deterministic synthetic
  useEffect(() => {
    if (mode !== "breaking-point") return;
    let active = true;
    const threshold = bpThreshold;
    const fallback = bpFallback;

    fetch("/v1/runs/breaking-point", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        portfolio_id: "demo-growth",
        loss_threshold: threshold,
        narrative,
      }),
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data) => {
        if (active && typeof data?.d_star === "number") {
          setBpApi({
            key: bpKey,
            result: {
              narrative,
              lossThreshold: Number(data.loss_threshold ?? threshold),
              dStar: data.d_star,
              tailProbability:
                data.gaussian_tail_probability ??
                normalTailProb(data.d_star),
              shocks: {
                equity: data.shocks?.equity ?? fallback.shocks.equity,
                rates: data.shocks?.rates ?? fallback.shocks.rates,
              },
              source: "api",
              receiptHash: String(data.receipt_id ?? fallback.receiptHash).replace(
                /-/g,
                ""
              ),
            },
          });
        }
      })
      .catch(() => {
        // The synthetic fallback is already shown while no API answer matches.
      });

    return () => {
      active = false;
    };
  }, [mode, bpKey, bpThreshold, bpFallback, narrative]);

  const summary = useMemo(() => {
    const totalBaseline = positionImpacts.reduce(
      (s, r) => s + r.baselineValue,
      0
    );
    const totalImpact = positionImpacts.reduce((s, r) => s + r.impact, 0);
    const totalPnlPct = totalBaseline > 0 ? totalImpact / totalBaseline : 0;
    const worst = [...positionImpacts].sort((a, b) => a.impact - b.impact)[0];
    return {
      totalBaseline,
      totalImpact,
      totalPnlPct,
      worst,
    };
  }, [positionImpacts]);

  const activeReceiptHash =
    mode === "breaking-point" ? bpResult.receiptHash : scenarioReceiptHash;
  const activeSource =
    mode === "breaking-point" ? bpResult.source : scenarioSource;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-50">
              Stress Studio
            </h1>
            <ReceiptChip hash={activeReceiptHash} />
            <span className="rounded-full border border-slate-700 bg-slate-800 px-2.5 py-0.5 text-xs font-mono text-slate-300">
              {activeSource}
            </span>
          </div>
          <p className="max-w-2xl text-sm text-slate-400">
            Evaluate historical crisis replays, hypothetical factor shocks with
            Rule Q-31 asset overrides, and Mahalanobis reverse stress testing.
          </p>
        </div>
        <Link
          href="/methods/breaking-point"
          className="shrink-0 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-emerald-400 transition-colors hover:border-emerald-500/50 hover:bg-slate-800/80"
        >
          Breaking Point Method →
        </Link>
      </div>

      {/* Mode Tabs */}
      <div
        role="tablist"
        aria-label="Stress testing modes"
        className="flex flex-wrap gap-2 border-b border-slate-800 pb-3"
      >
        {(
          [
            { id: "historical", label: "Historical Scenarios" },
            { id: "what-if", label: "Hypothetical What-If" },
            { id: "breaking-point", label: "Breaking Point" },
          ] as const
        ).map((tab) => {
          const selected = mode === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setMode(tab.id)}
              className={`rounded-md px-4 py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                selected
                  ? "bg-emerald-500/15 text-emerald-400 border border-emerald-500/40"
                  : "border border-slate-800 bg-slate-800/50 text-slate-300 hover:bg-slate-800 hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Mode Controls */}
      {mode === "historical" && (
        <section
          aria-label="Historical scenarios"
          className="grid gap-3 sm:grid-cols-3"
        >
          {HISTORICAL_SCENARIOS.map((sc) => {
            const active = sc.id === activeScenario.id;
            return (
              <button
                key={sc.id}
                type="button"
                onClick={() => setSelectedScenarioId(sc.id)}
                className={`flex flex-col justify-between rounded-lg border p-4 text-left transition-colors ${
                  active
                    ? "border-emerald-500 bg-emerald-500/10"
                    : "border-slate-800 bg-slate-800/40 hover:border-slate-700"
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-slate-100">
                      {sc.label}
                    </span>
                    <span className="font-mono text-xs text-slate-400">
                      {sc.period}
                    </span>
                  </div>
                  <p className="text-xs text-slate-400">{sc.description}</p>
                </div>
                <div className="mt-3 flex items-center gap-4 text-xs font-mono">
                  <span className="text-rose-400">
                    Equity {formatPct(sc.equityShock, 0)}
                  </span>
                  <span
                    className={
                      sc.ratesShock >= 0 ? "text-amber-400" : "text-emerald-400"
                    }
                  >
                    Rates {formatPct(sc.ratesShock, 0)}
                  </span>
                </div>
              </button>
            );
          })}
        </section>
      )}

      {mode === "what-if" && (
        <section
          aria-label="Hypothetical factor shocks and Rule Q-31 override"
          className="grid gap-6 rounded-lg border border-slate-800 bg-slate-800/30 p-5 md:grid-cols-2"
        >
          <div className="space-y-4">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
              Factor Shocks
            </h2>
            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <label htmlFor="equity-shock-slider" className="text-slate-300">
                  Equity Factor Shock
                </label>
                <span className="font-mono text-rose-400">
                  {equityShockPct > 0 ? `+${equityShockPct}%` : `${equityShockPct}%`}
                </span>
              </div>
              <input
                id="equity-shock-slider"
                type="range"
                min={-50}
                max={30}
                step={1}
                value={equityShockPct}
                onChange={(e) => setEquityShockPct(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
            </div>

            <div className="space-y-2">
              <div className="flex justify-between text-sm">
                <label htmlFor="rates-shock-slider" className="text-slate-300">
                  Rates Factor Shock
                </label>
                <span className="font-mono text-amber-400">
                  {ratesShockPct > 0 ? `+${ratesShockPct}%` : `${ratesShockPct}%`}
                </span>
              </div>
              <input
                id="rates-shock-slider"
                type="range"
                min={-15}
                max={20}
                step={1}
                value={ratesShockPct}
                onChange={(e) => setRatesShockPct(Number(e.target.value))}
                className="w-full accent-emerald-500"
              />
            </div>
          </div>

          <div className="space-y-4 border-t border-slate-800 pt-4 md:border-l md:border-t-0 md:pl-6 md:pt-0">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
                  Asset Override (Rule Q-31)
                </h2>
                <p className="text-xs text-slate-400">
                  Direct asset override replaces, not adds to, factor-implied
                  return.
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs text-slate-300">
                <input
                  type="checkbox"
                  checked={overrideEnabled}
                  onChange={(e) => setOverrideEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-600 bg-slate-900 text-emerald-500"
                />
                Active
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="override-asset-select"
                  className="mb-1 block text-xs text-slate-400"
                >
                  Target Position
                </label>
                <select
                  id="override-asset-select"
                  value={overrideIsin}
                  disabled={!overrideEnabled}
                  onChange={(e) => setOverrideIsin(e.target.value)}
                  className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-100 disabled:opacity-50"
                >
                  {PORTFOLIO_POSITIONS.map((p) => (
                    <option key={p.isin} value={p.isin}>
                      {p.isin} — {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="override-return-input"
                  className="mb-1 block text-xs text-slate-400"
                >
                  Override Return (%)
                </label>
                <input
                  id="override-return-input"
                  type="number"
                  min={-95}
                  max={100}
                  step={1}
                  disabled={!overrideEnabled}
                  value={overrideReturnPct}
                  onChange={(e) => setOverrideReturnPct(Number(e.target.value))}
                  className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-xs text-slate-100 disabled:opacity-50"
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {mode === "breaking-point" && (
        <section
          aria-label="Breaking Point reverse stress testing"
          className="space-y-5 rounded-lg border border-slate-800 bg-slate-800/30 p-5"
        >
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-3">
              <label
                htmlFor="loss-threshold-input"
                className="block text-sm font-medium text-slate-200"
              >
                Target Loss Threshold (%)
              </label>
              <div className="flex items-center gap-3">
                <input
                  id="loss-threshold-input"
                  type="number"
                  min={1}
                  max={90}
                  step={1}
                  value={lossThresholdPct}
                  onChange={(e) =>
                    setLossThresholdPct(
                      Math.max(1, Math.min(90, Number(e.target.value) || 1))
                    )
                  }
                  className="w-28 rounded-md border border-slate-700 bg-slate-900 px-3 py-2 font-mono text-sm text-slate-100"
                />
                <span className="text-xs text-slate-400">
                  Target portfolio loss T = {(lossThresholdPct / 100).toFixed(2)}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <span className="block text-sm font-medium text-slate-200">
                Narrative Constraint
              </span>
              <div className="grid gap-2 sm:grid-cols-3">
                {(
                  ["unconstrained", "equity_only", "equity_capped"] as const
                ).map((nar) => {
                  const selected = narrative === nar;
                  return (
                    <button
                      key={nar}
                      type="button"
                      onClick={() => setNarrative(nar)}
                      className={`rounded-md border px-3 py-2 text-left text-xs transition-colors ${
                        selected
                          ? "border-emerald-500 bg-emerald-500/15 text-emerald-300"
                          : "border-slate-700 bg-slate-900/70 text-slate-300 hover:border-slate-600"
                      }`}
                    >
                      <div className="font-semibold">
                        {NARRATIVE_LABELS[nar].title}
                      </div>
                      <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                        {nar}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="grid gap-4 border-t border-slate-800 pt-4 sm:grid-cols-4">
            <div className="rounded-md border border-slate-800 bg-slate-900/70 p-3">
              <div className="text-xs text-slate-400">Mahalanobis d*</div>
              <div className="mt-1 font-mono text-xl font-bold text-emerald-400">
                {bpResult.dStar.toFixed(3)}σ
              </div>
            </div>
            <div className="rounded-md border border-slate-800 bg-slate-900/70 p-3">
              <div className="text-xs text-slate-400">Gaussian Tail Prob</div>
              <div className="mt-1 font-mono text-xl font-bold text-amber-400">
                {(bpResult.tailProbability * 100).toFixed(3)}%
              </div>
            </div>
            <div className="rounded-md border border-slate-800 bg-slate-900/70 p-3">
              <div className="text-xs text-slate-400">Req. Equity Shock</div>
              <div className="mt-1 font-mono text-xl font-bold text-rose-400">
                {formatPct(bpResult.shocks.equity)}
              </div>
            </div>
            <div className="rounded-md border border-slate-800 bg-slate-900/70 p-3">
              <div className="text-xs text-slate-400">Req. Rates Shock</div>
              <div className="mt-1 font-mono text-xl font-bold text-slate-100">
                {formatPct(bpResult.shocks.rates)}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Portfolio Impact Summary */}
      <section aria-label="Portfolio impact summary" className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-slate-800 bg-slate-800/40 p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Total P&amp;L %
          </div>
          <div
            className={`mt-1.5 font-mono text-2xl font-bold ${
              summary.totalPnlPct < 0 ? "text-rose-400" : "text-emerald-400"
            }`}
          >
            {formatPct(summary.totalPnlPct)}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-800/40 p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Currency Impact
          </div>
          <div
            className={`mt-1.5 font-mono text-2xl font-bold ${
              summary.totalImpact < 0 ? "text-rose-400" : "text-emerald-400"
            }`}
          >
            {formatCurrency(summary.totalImpact)}
          </div>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-800/40 p-4">
          <div className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Worst Position
          </div>
          <div className="mt-1.5 text-sm font-semibold text-slate-100">
            {summary.worst.isin}
          </div>
          <div className="font-mono text-xs text-rose-400">
            {formatCurrency(summary.worst.impact)} ({formatPct(summary.worst.returnPct)})
          </div>
        </div>
      </section>

      {/* Per-Position Impact Table */}
      <section aria-label="Position impact breakdown" className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
          Per-Position Impact
        </h2>
        <div
          role="region"
          aria-label="Position impacts table"
          tabIndex={0}
          className="overflow-x-auto rounded-lg border border-slate-800 bg-slate-800/30 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-900/60 text-xs uppercase text-slate-400">
              <tr>
                <th className="px-4 py-3">Position</th>
                <th className="px-4 py-3">Baseline</th>
                <th className="px-4 py-3">Stressed</th>
                <th className="px-4 py-3">Return</th>
                <th className="px-4 py-3">P&amp;L Impact</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {positionImpacts.map((row) => (
                <tr key={row.isin} className="hover:bg-slate-800/40">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-slate-100">
                        {row.name}
                      </span>
                      {row.overridden && (
                        <span className="rounded border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-mono text-amber-300">
                          Rule Q-31
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-xs text-slate-400">
                      {row.isin}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-300">
                    €{row.baselineValue.toLocaleString("en-US")}
                  </td>
                  <td className="px-4 py-3 font-mono text-slate-200">
                    €{Math.round(row.stressedValue).toLocaleString("en-US")}
                  </td>
                  <td
                    className={`px-4 py-3 font-mono ${
                      row.returnPct < 0 ? "text-rose-400" : "text-emerald-400"
                    }`}
                  >
                    {formatPct(row.returnPct)}
                  </td>
                  <td
                    className={`px-4 py-3 font-mono font-semibold ${
                      row.impact < 0 ? "text-rose-400" : "text-emerald-400"
                    }`}
                  >
                    {formatCurrency(row.impact)}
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
