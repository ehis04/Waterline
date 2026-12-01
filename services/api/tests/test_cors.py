"""CORS origin configuration read from CORS_ALLOW_ORIGINS."""

import pytest
from app.main import cors_allow_origins


@pytest.mark.parametrize("raw", [None, "", "  ", " , "])
def test_unset_or_blank_allows_any_origin(raw: str | None) -> None:
    assert cors_allow_origins(raw) == ["*"]


def test_parses_comma_separated_origins_and_strips_trailing_slash() -> None:
    raw = "https://waterline.vercel.app/, http://localhost:3000"
    assert cors_allow_origins(raw) == ["https://waterline.vercel.app", "http://localhost:3000"]
