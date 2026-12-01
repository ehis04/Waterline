---
title: "Risk Diff: 2-Factor Shapley Volatility Attribution"
slug: "risk-diff"
version: "1.0.0"
module: "packages/risk_core/src/risk_core/risk_diff.py"
---

# Risk Diff: 2-Factor Shapley Decomposition (`v1.0.0`)

## Overview
When portfolio risk changes between two dates or snapshots ($A \to B$), both **holdings weights** ($w_A \to w_B$) and **market covariance** ($\Sigma_A \to \Sigma_B$) change simultaneously. Risk Diff uses exact 2-player Shapley values to attribute the total volatility change $\Delta \sigma = \sigma(w_B, \Sigma_B) - \sigma(w_A, \Sigma_A)$ cleanly into a Holdings contribution ($\phi_H$) and a Market contribution ($\phi_M$) with zero unexplained residual.

## Formula Summary

Define the portfolio volatility functional:
$$f(w, \Sigma) = \sqrt{w^\top \Sigma w}$$

Evaluate the four corners of the $(w, \Sigma)$ state space:
- $f_{\emptyset} = f(w_A, \Sigma_A)$ (start state)
- $f_H = f(w_B, \Sigma_A)$ (new holdings, old market)
- $f_M = f(w_A, \Sigma_B)$ (old holdings, new market)
- $f_{HM} = f(w_B, \Sigma_B)$ (end state)

### Shapley Attributions
- **Holdings Contribution ($\phi_H$)**:
  $$\phi_H = \frac{1}{2}\Big[(f_H - f_{\emptyset}) + (f_{HM} - f_M)\Big]$$
- **Market Contribution ($\phi_M$)**:
  $$\phi_M = \frac{1}{2}\Big[(f_M - f_{\emptyset}) + (f_{HM} - f_H)\Big]$$
- **Efficiency (Exact Additivity)**:
  $$\phi_H + \phi_M = f_{HM} - f_{\emptyset} = \Delta \sigma$$

## Assumptions
1. **Aligned Universe**: Weight vectors $w_A, w_B$ and covariance matrices $\Sigma_A, \Sigma_B$ are defined over a common aligned asset/factor universe.
2. **Quadratic Risk Measure**: Portfolio risk is measured by annualized volatility $\sqrt{w^\top \Sigma w}$.
3. **Symmetric Path Averaging**: Neither holdings rebalancing nor market regime shifts are given sequential priority; both orderings are weighted equally ($1/2$).

## Limitations
- **Path Independence vs. Intraday Trading**: Shapley decomposition compares two discrete snapshots and does not capture intermediate turnover or realized P&L between $A$ and $B$.
- **Linearity of Covariance Universe**: Assets that enter or exit the universe must be zero-padded in the aligned covariance matrix, which can dilute attribution if the universe changes drastically.
- **Volatility Only**: This implementation decomposes standard deviation $\sigma$, not non-subadditive or quantile-based tail metrics like Historical VaR.
