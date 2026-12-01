"""Tests for multi-factor OLS decomposition."""

import numpy as np
import pytest

from risk_core import FactorModelResult, fit_factor_model


def test_factor_model_synthetic_recovery():
    rng = np.random.default_rng(42)
    t_obs = 500
    n_factors = 3
    n_assets = 4

    true_alpha = np.array([0.001, -0.0005, 0.0002, 0.0])
    true_betas = np.array([
        [1.2, 0.3, -0.2],
        [0.8, -0.5, 0.4],
        [0.4, 1.1, 0.1],
        [1.0, 0.0, -0.6],
    ])

    factors = rng.normal(0.0, 0.02, size=(t_obs, n_factors))
    noise = rng.normal(0.0, 0.001, size=(t_obs, n_assets))
    asset_returns = true_alpha + factors @ true_betas.T + noise

    res = fit_factor_model(asset_returns, factors)

    assert isinstance(res, FactorModelResult)
    assert res.alpha.shape == (n_assets,)
    assert res.betas.shape == (n_assets, n_factors)
    assert res.idiosyncratic_var.shape == (n_assets,)
    assert res.r_squared.shape == (n_assets,)
    assert res.systematic_cov.shape == (n_assets, n_assets)
    assert res.total_cov.shape == (n_assets, n_assets)

    assert np.allclose(res.alpha, true_alpha, atol=5e-4)
    assert np.allclose(res.betas, true_betas, atol=2e-2)
    assert np.all(res.r_squared > 0.95)
    assert np.all(res.idiosyncratic_var >= 0.0)

    # total_cov must be symmetric and positive semi-definite
    assert np.allclose(res.total_cov, res.total_cov.T, atol=1e-12)
    eigvals = np.linalg.eigvalsh(res.total_cov)
    assert np.all(eigvals >= -1e-12)


def test_factor_model_single_factor():
    rng = np.random.default_rng(7)
    factors = rng.normal(0.0, 0.015, size=(200, 1))
    true_betas = np.array([[1.5], [0.5]])
    asset_returns = factors @ true_betas.T + rng.normal(0.0, 0.0005, size=(200, 2))

    res = fit_factor_model(asset_returns, factors)
    assert res.betas.shape == (2, 1)
    assert np.allclose(res.betas, true_betas, atol=2e-2)
    assert np.all(res.r_squared > 0.95)


def test_factor_model_mismatched_rows_raises():
    with pytest.raises(ValueError):
        fit_factor_model(np.zeros((10, 2)), np.zeros((8, 2)))
