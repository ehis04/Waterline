"""Versioned, hashed prompt registry (spec §14.7)."""

import hashlib
from dataclasses import dataclass
from functools import cache
from importlib import resources


@dataclass(frozen=True)
class PromptSpec:
    prompt_id: str
    text: str

    @property
    def sha256(self) -> str:
        return hashlib.sha256(self.text.encode("utf-8")).hexdigest()


class UnknownPromptError(KeyError):
    """No prompt file with this id ships in the package."""


@cache
def load_prompt(prompt_id: str) -> PromptSpec:
    """Load `prompts/<prompt_id>.txt`; ids look like `risk_brief.v1`."""
    if "/" in prompt_id or "\\" in prompt_id or prompt_id.startswith("."):
        raise UnknownPromptError(prompt_id)
    path = resources.files("waterline_ai").joinpath("prompts", f"{prompt_id}.txt")
    if not path.is_file():
        raise UnknownPromptError(prompt_id)
    return PromptSpec(prompt_id, path.read_text(encoding="utf-8"))
