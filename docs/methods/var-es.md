---
title: "Historical & Gaussian Value at Risk (VaR) and Expected Shortfall (ES)"
slug: "var-es"
version: "1.0.0"
module: "packages/risk_core/src/risk_core/metrics.py"
---

# Historical & Gaussian VaR / ES (`v1.0.0`)

## Overview
Value at Risk (VaR) and Expected Shortfall (ES) quantify downside portfolio tail risk over a specified lookback window at confidence level $\alpha \in (0, 1)$ (default $\alpha = 0.95$, window $W = 252$ trading days). By convention in Waterline, **losses are represented as positive numbers** ($L_t = -r_t$).

## Formula Summary

### 1. Historical Simulation VaR & ES
Given $N \ge 10$ sorted historical loss observations $L_{(1)} \le L_{(2)} \le \dots \le L_{(N)}$:

- **Quantile Index**:
  $$k = \lceil \alpha N \rceil$$
- **Historical VaR**:
  $$\text{VaR}_\alpha = L_{(\min(k, N))}$$
- **Historical ES (Conditional Tail Expectation)**:
  Let $m = \max(1, N - k)$. Expected Shortfall is the arithmetic mean of the worst $m$ tail losses:
  $$\text{ES}_\alpha = \frac{1}{m} \sum_{i = N - m + 1}^{N} L_{(i)}$$

### 2. Parametric Gaussian VaR & ES
Given sample mean loss $\mu_L$ and standard deviation $\sigma_L$:

- Let $z_\alpha = \Phi^{-1}(\alpha)$ be the standard normal quantile and $\phi(z_\alpha)$ be the standard normal density.
- **Gaussian VaR**:
  $$\text{VaR}^{\text{Norm}}_\alpha = \mu_L + z_\alpha \sigma_L$$
- **Gaussian ES**:
  $$\text{ES}^{\text{Norm}}_\alpha = \mu_L + \sigma_L \frac{\phi(z_\alpha)}{1 - \alpha}$$

### 3. Complementary Risk Metrics
- **Maximum Drawdown (MDD)** over wealth path $\{W_t\}$:
  $$\text{MDD} = \max_t \left(\frac{\text{Peak}_t - W_t}{\text{Peak}_t}\right)$$
- **EWMA Annualized Volatility** (decay $\lambda = 0.94$, 252 trading days):
  $$\sigma^2_t = \lambda \sigma^2_{t-1} + (1 - \lambda) r_t^2, \quad \sigma_{\text{ann}} = \sqrt{252 \cdot \sigma^2_T}$$

## Assumptions
1. **Stationarity**: Historical return distributions over the lookback window are representative of near-term future loss distributions.
2. **Liquidity & Horizon**: Positions can be marked or liquidated over the single-period horizon without endogenous market impact.
3. **Normality (Parametric only)**: Gaussian VaR/ES assumes portfolio losses follow a normal distribution parameterized solely by $(\mu_L, \sigma_L)$.

## Limitations
- **Small-Sample Tail Uncertainty**: Historical VaR/ES requires at least $N = 10$ observations and emits a `SMALL_SAMPLE_VAR` warning when $N < 60$, because fewer than 3 tail observations exist at $\alpha = 0.95$.
- **Fat Tails & Skewness**: Parametric Gaussian VaR/ES systematically underestimates extreme tail losses when asset returns exhibit excess kurtosis or negative skewness.
- **Regime Shifts**: Unweighted historical simulation reacts slowly to sudden volatility spikes compared to EWMA-scaled models.
