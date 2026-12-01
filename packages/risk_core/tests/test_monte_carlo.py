"""Tests for chunked Monte Carlo portfolio simulation."""

import numpy as np
import pytest

from risk_core import MonteCarloConfig, MonteCarloResult, simulate_portfolio_mc


def test_monte_carlo_determinism_and_tail_ordering():
    weights = np.array([0.6, 0.4])
    mu = np.array([0.0003, 0.0001])
    cov = np.array([[0.0004, 0.0001], [0.0001, 0.0002]])

    cfg = MonteCarloConfig(n_paths=2000, n_steps=20, chunk_size=500, confidence=0.95, seed=123)
    res1 = simulate_portfolio_mc(weights, mu, cov, cfg)
    res2 = simulate_portfolio_mc(weights, mu, cov, cfg)

    assert isinstance(res1, MonteCarloResult)
    assert res1 == res2
    assert res1.es >= res1.var
    assert res1.volatility > 0.0
    assert res1.chunks_processed == 4
    assert res1.n_drivers == 2


def test_monte_carlo_psd_jitter_fallback():
    weights = np.array([0.5, 0.5])
    mu = np.array([0.0, 0.0])
    # Rank-1 singular PSD covariance matrix
    cov = np.array([[0.0004, 0.0004], [0.0004, 0.0004]])

    cfg = MonteCarloConfig(n_paths=500, n_steps=10, chunk_size=250, seed=7)
    res = simulate_portfolio_mc(weights, mu, cov, cfg)

    assert res.es >= res.var
    assert res.chunks_processed == 2


def test_monte_carlo_d8_large_benchmark_chunked():
    rng = np.random.default_rng(99)
    n_drivers = 50
    weights = np.full(n_drivers, 1.0 / n_drivers)
    mu = np.full(n_drivers, 0.0002)

    factor = rng.standard_normal((n_drivers, 10)) * 0.005
    cov = factor @ factor.T + np.eye(n_drivers) * 0.0001

    cfg = MonteCarloConfig(
        n_paths=10000,
        n_steps=252,
        chunk_size=1000,
        confidence=0.95,
        seed=42,
    )
    res = simulate_portfolio_mc(weights, mu, cov, cfg)

    assert res.n_paths == 10000
    assert res.n_steps == 252
    assert res.n_drivers == 50
    assert res.chunks_processed == 10
    assert res.es >= res.var
    assert np.isfinite(res.mean_return)
    assert np.isfinite(res.volatility) and res.volatility > 0.0


def test_monte_carlo_invalid_inputs():
    with pytest.raises(ValueError):
        simulate_portfolio_mc(
            np.array([1.0, 0.0]),
            np.array([0.0]),
            np.eye(2),
        )
