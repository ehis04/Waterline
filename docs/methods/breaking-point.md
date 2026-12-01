---
title: "Breaking Point: Mahalanobis Reverse Stress Testing"
slug: "breaking-point"
version: "1.0.0"
module: "packages/risk_core/src/risk_core/breaking_point.py"
---

# Breaking Point: Mahalanobis Reverse Stress (`v1.0.0`)

## Overview
Reverse stress testing answers the question: *"What is the most plausible factor shock scenario that causes a portfolio loss of at least $T$?"* Plausibility is measured by minimizing the squared Mahalanobis distance under the factor covariance matrix $C$.

## Formula Summary

Let $b$ be the portfolio's factor exposure vector, $a = -b$ so that portfolio loss is linear in factor shocks $s$:
$$L(s) = a^\top s = -b^\top s$$
Given a strictly positive loss threshold $T > 0$ and factor covariance matrix $C$:

### 1. Unconstrained Closed-Form Minimum-Distance Scenario
Solve $\min_s s^\top C^{-1} s$ subject to $a^\top s = T$:
$$s^* = \frac{T}{a^\top C a} C a$$
- **Mahalanobis Distance**:
  $$d^* = \sqrt{(s^*)^\top C^{-1} s^*} = \frac{T}{\sqrt{a^\top C a}}$$
- **Gaussian Tail Probability**:
  $$p_{\text{tail}} = 1 - \Phi(d^*)$$

### 2. Constrained Narratives (2-Factor Mode)
- **`equity_only`**: Fixes the second factor shock $s_2 = 0$ and solves $s_1 = T / a_1$, computing $d = \sqrt{s^\top C^{-1} s}$.
- **`equity_capped`**: Caps the primary factor shock at $s_1 = s_{1,\text{cap}}$ (e.g., $-10\%$) and solves for the compensating second factor shock $s_2 = (T - a_1 s_1) / a_2$.

## Assumptions
1. **Linear Loss Approximation**: Portfolio loss is locally linear in factor shocks ($L(s) = -b^\top s$), omitting higher-order convexity/gamma terms.
2. **Elliptical / Gaussian Factor Geometry**: Mahalanobis distance $d^*$ and tail probability $1 - \Phi(d^*)$ assume jointly normal factor shocks with constant covariance $C$.
3. **Non-Degenerate Exposure**: Portfolio variance along the exposure direction must be strictly positive ($a^\top C a > 10^{-15}$).

## Limitations
- **Covariance Stability**: Stress regimes often exhibit correlation breakdown (correlations approaching $\pm 1$), which historical $C$ may understate.
- **Tail Probability Understatement**: Because real factor returns have fatter tails than the normal distribution, $1 - \Phi(d^*)$ should be interpreted as a relative plausibility index rather than an exact empirical frequency.
- **2-Factor Narrative Scope**: The `equity_only` and `equity_capped` narratives require at least two factors and solve exact 2-factor linear constraints.
