---
title: "Recursive Look-Through & Pairwise Fund Overlap"
slug: "look-through-overlap"
version: "1.0.0"
module: "packages/lookthrough/src/lookthrough/expansion.py, overlap.py"
---

# Recursive Look-Through & Pairwise Overlap (`v1.0.0`)

## Overview
Multi-asset portfolios often hold UCITS ETFs or fund-of-funds structures that share common underlying equities or bonds. Recursive look-through expands fund wrappers into their constituent exposures, while pairwise overlap quantifies how much weight and constituent count two funds share.

## Formula Summary

### 1. Recursive Look-Through Expansion
For a portfolio holding weight $w_p$ in fund $F$:
- If $F$ is in the fund catalog and current recursion depth $d < d_{\max}$ (default $d_{\max} = 3$) and $F \notin \text{path}$:
  $$w_{\text{constituent}} \mathrel{+}= w_p \cdot w_{F, i}$$
  where $w_{F, i}$ is constituent $i$'s weight inside fund $F$.
- **Residual Accounting**: Any unallocated weight $\Delta = 1 - \sum_i w_{F, i}$ (e.g., cash, derivatives, or rounding) is explicitly tracked in residual buckets (`UNALLOCATED`, `UNKNOWN_FUND`, `DEPTH_LIMIT_RESIDUAL`, `CYCLE_RESIDUAL`) so total portfolio weight is conserved.
- **Concentration Metrics**:
  $$\text{HHI} = \sum_i \tilde{w}_i^2, \quad N_{\text{eff}} = \frac{1}{\text{HHI}}$$

### 2. Pairwise Weight Overlap & Honest Bounds
Given two funds $A$ and $B$ with constituent weight maps $w_A(e)$ and $w_B(e)$:
- **Known Weight Overlap** (also the lower bound):
  $$\text{Overlap}_{\text{known}}(A, B) = \sum_{e \in E_A \cap E_B} \min\big(w_A(e), w_B(e)\big)$$
- **Unallocated Weight**:
  $$u_A = \max\left(0, 1 - \sum_{e \in E_A} w_A(e)\right), \quad u_B = \max\left(0, 1 - \sum_{e \in E_B} w_B(e)\right)$$
- **Upper Overlap Bound**:
  $$\text{Overlap}_{\max}(A, B) = \min\Big(1, \text{Overlap}_{\text{known}}(A, B) + \min(u_A, u_B)\Big)$$

### 3. Jaccard Count Overlap
Measures constituent-set similarity independent of portfolio weights:
$$\text{Jaccard}(A, B) = \frac{|E_A \cap E_B|}{|E_A \cup E_B|}$$

## Assumptions
1. **Identifier Canonicalization**: Constituents are matched by canonical ISIN/entity ID across funds.
2. **Static Snapshot**: Fund constituent weights reflect the latest reported holdings snapshot (`as_of` date) and are treated as additive across routes.
3. **Cycle & Depth Safety**: Fund-of-funds graphs are traversed up to `MAX_EXPANSION_DEPTH = 3` with cycle detection along the active traversal path.

## Limitations
- **Stale Holdings**: Fund disclosures older than 45 days trigger a staleness warning; intraday constituent drift is not captured.
- **Residual Opacity**: Unallocated weights (`u_A`, `u_B`) widen the `[min, max]` overlap bound because unknown holdings could either match or be disjoint.
- **Synthetic Public Catalog**: The public overlap endpoint operates on fictional `ZZ`-prefixed UCITS ETFs rather than licensed live market data.
