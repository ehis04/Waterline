#!/usr/bin/env bash
# One-time setup per clone. Run from anywhere inside the repo:
#   bash scripts/setup-repo.sh
# - Turns on the git hooks in .githooks (commit format, attribution, secrets, branch names)
# - Restores the .claude/skills and .github/skills links to .agents/skills if a
#   checkout without symlink support turned them into plain files
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

for dir in .claude .github; do
  target="$dir/skills"
  if [ -e "$target" ] && [ ! -L "$target" ] && [ -d "$target" ]; then
    echo "skip:   $target is a real folder; move its contents into .agents/skills, delete it, re-run"
    continue
  fi
  mkdir -p "$dir"
  rm -f "$target"
  ln -s ../.agents/skills "$target"
  echo "linked: $target -> .agents/skills"
done

chmod +x .githooks/* scripts/check-subject.sh
git config core.hooksPath .githooks
echo "hooks:  core.hooksPath = .githooks"
echo "done."
