"""Receipt field references: `<receipt_id>:<path>` resolved against authorised receipts."""

import re
from collections.abc import Mapping
from dataclasses import dataclass
from typing import Any, Final

_REF_RE: Final = re.compile(r"^(?P<rid>[A-Za-z0-9_-]{1,64}):(?P<path>[A-Za-z_][A-Za-z0-9_.\[\]]*)$")
_SEGMENT_RE: Final = re.compile(r"^(?P<key>[A-Za-z_][A-Za-z0-9_]*)(?P<idx>(\[\d{1,4}\])*)$")
_INDEX_RE: Final = re.compile(r"\[(\d{1,4})\]")

# Only fields meant for display can be referenced; snapshot ids, inputs and integrity
# blocks stay out of model output (spec §14.5).
REFERENCEABLE_ROOTS: Final = frozenset(
    {"result", "coverage", "as_of", "base_currency", "run_type", "statement_type"}
)

# Path fragments that mark an attribution output (AI-05).
ATTRIBUTION_MARKERS: Final = ("euler", "factor", "shapley", "contribution", "attribution")


class RefError(ValueError):
    """Reference is malformed, unauthorised or does not resolve."""


@dataclass(frozen=True)
class Ref:
    receipt_id: str
    path: tuple[str | int, ...]

    @classmethod
    def parse(cls, raw: str) -> "Ref":
        m = _REF_RE.match(raw)
        if m is None:
            raise RefError(f"malformed ref {raw!r}")
        steps: list[str | int] = []
        for seg in m["path"].split("."):
            sm = _SEGMENT_RE.match(seg)
            if sm is None:
                raise RefError(f"malformed path segment {seg!r} in {raw!r}")
            steps.append(sm["key"])
            steps.extend(int(i) for i in _INDEX_RE.findall(sm["idx"]))
        if steps[0] not in REFERENCEABLE_ROOTS:
            raise RefError(f"field {steps[0]!r} is not referenceable")
        return cls(m["rid"], tuple(steps))

    @property
    def is_attribution(self) -> bool:
        return any(
            isinstance(s, str) and any(mark in s.lower() for mark in ATTRIBUTION_MARKERS)
            for s in self.path
        )

    @property
    def is_delta(self) -> bool:
        last = next((s for s in reversed(self.path) if isinstance(s, str)), "")
        return any(mark in last.lower() for mark in ("delta", "change", "diff"))

    def __str__(self) -> str:
        out = ""
        for s in self.path:
            out += f"[{s}]" if isinstance(s, int) else (f".{s}" if out else s)
        return f"{self.receipt_id}:{out}"


class ReceiptIndex:
    """Receipts created or read in this request and authorised for this user (AI-02)."""

    def __init__(self, receipts: Mapping[str, Mapping[str, Any]]) -> None:
        self._receipts = dict(receipts)

    @property
    def receipt_ids(self) -> list[str]:
        return sorted(self._receipts)

    def receipt(self, receipt_id: str) -> Mapping[str, Any]:
        try:
            return self._receipts[receipt_id]
        except KeyError:
            raise RefError(f"receipt {receipt_id!r} is not part of this request") from None

    def resolve(self, ref: Ref) -> Any:
        node: Any = self.receipt(ref.receipt_id)
        for step in ref.path:
            if isinstance(step, int):
                if not isinstance(node, list) or step >= len(node):
                    raise RefError(f"{ref} does not resolve")
                node = node[step]
            else:
                if not isinstance(node, Mapping) or step not in node:
                    raise RefError(f"{ref} does not resolve")
                node = node[step]
        return node
