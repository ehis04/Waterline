export interface MethodSection {
  heading: string;
  items: string[];
}

export interface MethodDoc {
  slug: string;
  title: string;
  shortTitle: string;
  version: string;
  module: string;
  summary: string;
  formulas: {
    name: string;
    expression: string;
    description: string;
  }[];
  assumptions: string[];
  limitations: string[];
  relatedHref?: { label: string; href: string };
}

export const METHODS_DOCS: MethodDoc[] = [
  {
    slug: "var-es",
    title: "Historical & Gaussian Value at Risk (VaR) and Expected Shortfall (ES)",
    shortTitle: "Historical & Gaussian VaR / ES",
    version: "1.0.0",
    module: "packages/risk_core/src/risk_core/metrics.py",
    summary:
      "Quantifies downside portfolio tail risk over a lookback window at confidence level alpha (default 0.95, 252 trading days). Losses are represented as positive numbers.",
    formulas: [
      {
        name: "Historical VaR",
        expression: "k = ceil(alpha * N);  VaR_alpha = L_(min(k, N))",
        description:
          "Empirical alpha-quantile of N >= 10 sorted historical loss observations.",
      },
      {
        name: "Historical Expected Shortfall (ES)",
        expression: "ES_alpha = (1 / m) * sum_{i = N - m + 1}^{N} L_(i),  m = max(1, N - k)",
        description:
          "Arithmetic mean of the worst m tail losses beyond the VaR threshold.",
      },
      {
        name: "Gaussian VaR & ES",
        expression:
          "VaR = mu_L + z_alpha * sigma_L;  ES = mu_L + sigma_L * phi(z_alpha) / (1 - alpha)",
        description:
          "Parametric normal approximation using sample mean loss mu_L and standard deviation sigma_L.",
      },
      {
        name: "Maximum Drawdown & EWMA Volatility",
        expression:
          "MDD = max_t ((Peak_t - W_t) / Peak_t);  sigma_ann = sqrt(252 * sigma_T^2)",
        description:
          "Peak-to-trough wealth drawdown and exponentially weighted moving average volatility (decay = 0.94).",
      },
    ],
    assumptions: [
      "Stationarity: Historical return distributions over the lookback window represent near-term future loss distributions.",
      "Liquidity & Horizon: Positions can be marked or liquidated over the single-period horizon without endogenous market impact.",
      "Normality (Parametric only): Gaussian VaR/ES assumes portfolio losses follow a normal distribution parameterized by (mu_L, sigma_L).",
    ],
    limitations: [
      "Small-Sample Tail Uncertainty: Requires N >= 10 observations and emits a SMALL_SAMPLE_VAR warning when N < 60.",
      "Fat Tails & Skewness: Parametric Gaussian VaR/ES underestimates extreme tail losses under excess kurtosis or negative skewness.",
      "Regime Shifts: Unweighted historical simulation reacts slowly to sudden volatility spikes compared to EWMA-scaled models.",
    ],
  },
  {
    slug: "look-through-overlap",
    title: "Recursive Look-Through & Pairwise Fund Overlap",
    shortTitle: "Recursive Look-Through & Overlap",
    version: "1.0.0",
    module: "packages/lookthrough/src/lookthrough/expansion.py, overlap.py",
    summary:
      "Expands UCITS ETFs and fund-of-funds structures into underlying constituent exposures with cycle guards, residual accounting, and pairwise overlap bounds.",
    formulas: [
      {
        name: "Recursive Constituent Expansion",
        expression: "w_constituent += w_p * w_(F,i)   (depth < max_depth = 3, F not in path)",
        description:
          "Propagates portfolio weights through nested fund wrappers while conserving unallocated weight in residual buckets.",
      },
      {
        name: "Pairwise Weight Overlap (Known / Lower Bound)",
        expression: "Overlap_known(A, B) = sum_{e in E_A ∩ E_B} min(w_A(e), w_B(e))",
        description:
          "Minimum shared weight across common underlying constituents of funds A and B.",
      },
      {
        name: "Honest Upper Overlap Bound",
        expression:
          "Overlap_max(A, B) = min(1, Overlap_known(A, B) + min(u_A, u_B)),  u_X = max(0, 1 - sum w_X)",
        description:
          "Accounts for unallocated or undisclosed fund weights that could potentially overlap.",
      },
      {
        name: "Jaccard Count Overlap & Concentration",
        expression:
          "Jaccard(A, B) = |E_A ∩ E_B| / |E_A ∪ E_B|;  HHI = sum(w_i^2),  N_eff = 1 / HHI",
        description:
          "Set-based constituent similarity and effective number of look-through positions.",
      },
    ],
    assumptions: [
      "Identifier Canonicalization: Constituents are matched by canonical ISIN/entity ID across funds.",
      "Static Snapshot: Fund constituent weights reflect the latest reported holdings snapshot and are additive across routes.",
      "Cycle & Depth Safety: Fund-of-funds graphs are traversed up to MAX_EXPANSION_DEPTH = 3 with active-path cycle detection.",
    ],
    limitations: [
      "Stale Holdings: Disclosures older than 45 days trigger a staleness warning; intraday constituent drift is not captured.",
      "Residual Opacity: Unallocated weights widen the [min, max] overlap bound because unknown holdings could match or be disjoint.",
      "Synthetic Public Catalog: The public overlap checker operates on fictional ZZ-prefixed UCITS ETFs rather than licensed live data.",
    ],
    relatedHref: {
      label: "Try the Public Overlap Checker",
      href: "/overlap",
    },
  },
  {
    slug: "breaking-point",
    title: "Breaking Point: Mahalanobis Reverse Stress Testing",
    shortTitle: "Mahalanobis Reverse Stress",
    version: "1.0.0",
    module: "packages/risk_core/src/risk_core/breaking_point.py",
    summary:
      "Finds the most plausible factor shock scenario (minimum Mahalanobis distance under factor covariance C) that produces a target portfolio loss T > 0.",
    formulas: [
      {
        name: "Unconstrained Minimum-Distance Shock",
        expression: "s* = (T / (a^T C a)) * C a,   where a = -b",
        description:
          "Closed-form solution minimizing s^T C^-1 s subject to linear loss L(s) = a^T s = T.",
      },
      {
        name: "Mahalanobis Distance & Tail Probability",
        expression: "d* = T / sqrt(a^T C a);   p_tail = 1 - Phi(d*)",
        description:
          "Standardized multi-factor shock magnitude and corresponding Gaussian tail probability.",
      },
      {
        name: "Constrained 2-Factor Narratives",
        expression:
          "equity_only: s_2 = 0, s_1 = T / a_1;   equity_capped: s_1 = s_cap, s_2 = (T - a_1 s_1) / a_2",
        description:
          "Narrative-constrained stress scenarios evaluating Mahalanobis distance via pseudoinverse C^+.",
      },
    ],
    assumptions: [
      "Linear Loss Approximation: Portfolio loss is locally linear in factor shocks (L(s) = -b^T s), omitting convexity.",
      "Elliptical / Gaussian Factor Geometry: Mahalanobis distance and tail probability assume jointly normal shocks with constant covariance C.",
      "Non-Degenerate Exposure: Portfolio variance along the exposure direction must be strictly positive (a^T C a > 1e-15).",
    ],
    limitations: [
      "Covariance Stability: Stress regimes often exhibit correlation breakdown, which historical C may understate.",
      "Tail Probability Understatement: Real factor returns have fatter tails than the normal distribution; p_tail is a relative plausibility index.",
      "2-Factor Narrative Scope: equity_only and equity_capped narratives require at least two factors.",
    ],
  },
  {
    slug: "risk-diff",
    title: "Risk Diff: 2-Factor Shapley Volatility Attribution",
    shortTitle: "2-Factor Shapley Risk Diff",
    version: "1.0.0",
    module: "packages/risk_core/src/risk_core/risk_diff.py",
    summary:
      "Decomposes the change in portfolio volatility between two snapshots (A -> B) into exact Holdings and Market contributions using 2-player Shapley values.",
    formulas: [
      {
        name: "Volatility Functional",
        expression: "f(w, Sigma) = sqrt(w^T Sigma w)",
        description:
          "Evaluated at four corners: f_empty = f(w_A, Sigma_A), f_H = f(w_B, Sigma_A), f_M = f(w_A, Sigma_B), f_HM = f(w_B, Sigma_B).",
      },
      {
        name: "Holdings Contribution (phi_H)",
        expression: "phi_H = 0.5 * [(f_H - f_empty) + (f_HM - f_M)]",
        description:
          "Average marginal volatility impact of changing portfolio weights from w_A to w_B.",
      },
      {
        name: "Market Contribution (phi_M)",
        expression: "phi_M = 0.5 * [(f_M - f_empty) + (f_HM - f_H)]",
        description:
          "Average marginal volatility impact of changing market covariance from Sigma_A to Sigma_B.",
      },
      {
        name: "Exact Additivity",
        expression: "phi_H + phi_M = f_HM - f_empty = Delta_sigma",
        description:
          "Shapley efficiency guarantees zero unexplained interaction residual.",
      },
    ],
    assumptions: [
      "Aligned Universe: Weight vectors w_A, w_B and covariance matrices Sigma_A, Sigma_B share a common aligned asset universe.",
      "Quadratic Risk Measure: Portfolio risk is measured by annualized volatility sqrt(w^T Sigma w).",
      "Symmetric Path Averaging: Both rebalancing-first and market-shift-first orderings are weighted equally (1/2).",
    ],
    limitations: [
      "Snapshot Comparison Only: Does not capture intermediate turnover or realized P&L between snapshots A and B.",
      "Universe Padding: Entering or exiting assets must be zero-padded in the aligned covariance matrix.",
      "Volatility Only: Decomposes standard deviation rather than non-subadditive quantile metrics like Historical VaR.",
    ],
  },
];

export function getMethodBySlug(slug: string): MethodDoc | undefined {
  return METHODS_DOCS.find((m) => m.slug === slug);
}
