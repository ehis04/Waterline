#!/usr/bin/env bash
# Checks one commit subject or PR title against the format in AGENTS.md.
# Used by .githooks/commit-msg and .github/workflows/pr-title.yml, so the
# rules live in one place.
#
#   scripts/check-subject.sh "feat: implemented overlap matrix"
#   scripts/check-subject.sh --types     # prints the allowed types, one per line
set -euo pipefail

TYPES="feat|fix|chore|refactor|test|docs|perf|build|ci|style|revert"
MAX=72
# Irregular past-tense verbs; anything else must end in "ed".
IRREGULAR="built|made|wrote|rewrote|set|reset|split|put|ran|kept|cut|let|led|bound|did|undid|redid|got|took|gave|began|brought|spun|hid|shut|sped"

if [ "${1:-}" = "--types" ]; then
  printf '%s\n' "${TYPES//|/$'\n'}"
  exit 0
fi

subject="${1:-}"

fail() {
  echo "subject check: $1" >&2
  echo "  got:      \"$subject\"" >&2
  echo "  expected: <type>(<optional-scope>): <past-tense summary>" >&2
  echo "  e.g.      feat: implemented fund overlap matrix" >&2
  echo "  types:    ${TYPES//|/, }" >&2
  exit 1
}

if ! printf '%s' "$subject" | grep -Eq "^(${TYPES})(\([a-z0-9._-]+\))?!?: [^ ]"; then
  fail "must start with a type, e.g. 'feat: ' or 'fix(api): '"
fi

description="${subject#*: }"
if ! printf '%s' "$description" | grep -Eq '^[a-z0-9`]'; then
  fail "summary must start with a lowercase letter"
fi
if printf '%s' "$description" | grep -Eq '[.]$'; then
  fail "summary must not end with a full stop"
fi
if [ "${#subject}" -gt "$MAX" ]; then
  fail "is ${#subject} characters (max $MAX)"
fi

first_word="${description%% *}"
if ! printf '%s' "$first_word" | grep -Eq "^([a-z-]+ed|${IRREGULAR})$"; then
  fail "summary must start with a past-tense verb ('implemented', 'added', 'fixed')"
fi
