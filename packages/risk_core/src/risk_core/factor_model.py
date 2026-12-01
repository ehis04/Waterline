"""Multi-factor OLS decomposition and covariance estimation."""

from dataclasses import dataclass
import numpy as np


@dataclass(frozen=True)
class FactorModelResult:
    """Fitted OLS multi-factor model outputs."""

    alpha: np.ndarray
    betas: np.ndarray
    idiosyncratic_var: np.ndarray
    r_squared: np.ndarray
    systematic_cov: np.ndarray
    total_cov: np.ndarray


def fit_factor_model(
    asset_returns: np.ndarray,
    factor_returns: np.ndarray,
) -> FactorModelResult:
    """Fit OLS ``r_i = alpha_i + beta_i^T f + eps_i`` for each asset.

    Args:
        asset_returns: Array of shape ``(T, N)``.
        factor_returns: Array of shape ``(T, K)``.

    Returns:
        FactorModelResult with estimated alphas, betas, idiosyncratic variances,
        per-asset R-squared, systematic covariance, and total covariance.
    """
    r_mat = np.asarray(asset_returns, dtype=np.float64)
    f_mat = np.asarray(factor_returns, dtype=np.float64)

    if r_mat.ndim != 2 or f_mat.ndim != 2:
        raise ValueError("asset_returns and factor_returns must be 2D arrays")

    t_obs, n_assets = r_mat.shape
    t_factors, n_factors = f_mat.shape

    if t_obs != t_factors:
        raise ValueError("asset_returns and factor_returns must have the same number of rows (T)")
    if t_obs < 2 or n_assets < 1 or n_factors < 1:
        raise ValueError("Require T >= 2, N >= 1, and K >= 1")

    design = np.column_stack([np.ones(t_obs, dtype=np.float64), f_mat])
    coeffs, _, _, _ = np.linalg.lstsq(design, r_mat, rcond=None)

    alpha = coeffs[0, :]
    betas = coeffs[1:, :].T  # shape (N, K)

    residuals = r_mat - design @ coeffs
    dof = max(1, t_obs - n_factors - 1)
    idiosyncratic_var = np.sum(residuals ** 2, axis=0) / dof

    ss_res = np.sum(residuals ** 2, axis=0)
    r_centered = r_mat - np.mean(r_mat, axis=0, keepdims=True)
    ss_tot = np.sum(r_centered ** 2, axis=0)
    r_squared = np.where(ss_tot > 1e-15, 1.0 - ss_res / np.where(ss_tot > 1e-15, ss_tot, 1.0), 0.0)
    r_squared = np.clip(r_squared, 0.0, 1.0)

    factor_cov = np.atleast_2d(np.cov(f_mat, rowvar=False, ddof=1))
    systematic_cov = betas @ factor_cov @ betas.T
    systematic_cov = 0.5 * (systematic_cov + systematic_cov.T)
    total_cov = systematic_cov + np.diag(idiosyncratic_var)

    return FactorModelResult(
        alpha=alpha,
        betas=betas,
        idiosyncratic_var=idiosyncratic_var,
        r_squared=r_squared,
        systematic_cov=systematic_cov,
        total_cov=total_cov,
    )
