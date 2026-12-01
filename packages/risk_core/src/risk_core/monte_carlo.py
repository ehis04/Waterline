"""Chunked Monte Carlo portfolio simulation (D.8)."""

from dataclasses import dataclass
import math
import numpy as np


@dataclass(frozen=True)
class MonteCarloConfig:
    """Configuration for chunked Monte Carlo simulation."""

    n_paths: int = 10000
    n_steps: int = 252
    chunk_size: int = 1000
    confidence: float = 0.95
    seed: int = 42


@dataclass(frozen=True)
class MonteCarloResult:
    """Output summary of a Monte Carlo portfolio simulation."""

    var: float
    es: float
    mean_return: float
    volatility: float
    n_paths: int
    n_steps: int
    n_drivers: int
    chunks_processed: int


def _cholesky_with_jitter(cov: np.ndarray) -> np.ndarray:
    """Compute lower-triangular Cholesky factor, adding small jitter for PSD matrices."""
    sym_cov = 0.5 * (cov + cov.T)
    try:
        return np.linalg.cholesky(sym_cov)
    except np.linalg.LinAlgError:
        diag_scale = max(1.0, float(np.mean(np.diag(sym_cov))))
        eye = np.eye(sym_cov.shape[0], dtype=np.float64)
        for exp in (-10, -9, -8, -7, -6, -5):
            jitter = (10.0 ** exp) * diag_scale
            try:
                return np.linalg.cholesky(sym_cov + jitter * eye)
            except np.linalg.LinAlgError:
                continue
        raise ValueError("Covariance matrix is not positive semi-definite")


def simulate_portfolio_mc(
    weights: np.ndarray,
    mu: np.ndarray,
    cov: np.ndarray,
    config: MonteCarloConfig | None = None,
) -> MonteCarloResult:
    """Simulate terminal portfolio returns in memory-bounded chunks.

    Never materializes the full (n_paths, n_steps, n_drivers) tensor at once.
    Losses follow the positive-loss convention matching ``metrics.py``.
    """
    cfg = config if config is not None else MonteCarloConfig()

    if cfg.n_paths < 1:
        raise ValueError("n_paths must be at least 1")
    if cfg.n_steps < 1:
        raise ValueError("n_steps must be at least 1")
    if cfg.chunk_size < 1:
        raise ValueError("chunk_size must be at least 1")
    if not (0.0 < cfg.confidence < 1.0):
        raise ValueError("confidence must be strictly between 0 and 1")

    w = np.asarray(weights, dtype=np.float64)
    mu_arr = np.asarray(mu, dtype=np.float64)
    cov_arr = np.asarray(cov, dtype=np.float64)

    if w.ndim != 1 or mu_arr.ndim != 1 or cov_arr.ndim != 2:
        raise ValueError("weights and mu must be 1D, cov must be 2D")

    n_drivers = w.shape[0]
    if n_drivers == 0 or mu_arr.shape[0] != n_drivers or cov_arr.shape != (n_drivers, n_drivers):
        raise ValueError("Incompatible dimensions among weights, mu, and cov")

    chol_t = _cholesky_with_jitter(cov_arr).T
    rng = np.random.default_rng(cfg.seed)

    terminal_returns = np.empty(cfg.n_paths, dtype=np.float64)
    chunks_processed = 0

    for start in range(0, cfg.n_paths, cfg.chunk_size):
        end = min(start + cfg.chunk_size, cfg.n_paths)
        chunk_len = end - start

        # Accumulate compounded portfolio wealth per path in the chunk
        # without allocating (chunk_len, n_steps, n_drivers).
        wealth = np.ones(chunk_len, dtype=np.float64)
        for _ in range(cfg.n_steps):
            z = rng.standard_normal((chunk_len, n_drivers))
            step_driver_returns = mu_arr + z @ chol_t
            step_port_returns = step_driver_returns @ w
            wealth *= 1.0 + step_port_returns

        terminal_returns[start:end] = wealth - 1.0
        chunks_processed += 1

    losses = -terminal_returns
    sorted_losses = np.sort(losses)

    k = int(math.ceil(cfg.confidence * cfg.n_paths))
    var_idx = min(k - 1, cfg.n_paths - 1)
    var_val = float(sorted_losses[var_idx])

    tail_count = max(1, cfg.n_paths - k)
    es_val = float(np.mean(sorted_losses[cfg.n_paths - tail_count :]))

    mean_ret = float(np.mean(terminal_returns))
    vol = float(np.std(terminal_returns, ddof=1)) if cfg.n_paths > 1 else 0.0

    return MonteCarloResult(
        var=var_val,
        es=es_val,
        mean_return=mean_ret,
        volatility=vol,
        n_paths=cfg.n_paths,
        n_steps=cfg.n_steps,
        n_drivers=n_drivers,
        chunks_processed=chunks_processed,
    )
