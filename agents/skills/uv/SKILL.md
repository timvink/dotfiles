---
name: uv
description: Choose uv workflows for Python projects, standalone scripts, and tools; includes the user's ty preference for new type-checking setups. Respect existing project tooling.
---

# Python tooling

- Prefer uv for new Python work. In existing projects keep their lockfile and
  tooling; don't migrate Poetry, PDM, or requirements files as a side effect.
- In uv projects use `uv run`/`uv add`, not pip or manual venv activation. Use
  `uvx` for one-off tools and `uv run --with`/`uv add --script` for scripts.
- Prefer ty when adding type checking (`uv run ty check` or `uvx ty check`); keep
  an existing checker. Scope any ignore to the specific rule and explain it.
- Keep existing cooldown and audit policies. After dependency changes, run the
  project's audit (or `uv audit`); report blockers instead of upgrading
  unrelated packages.
- Persistent tool installs go through chezmoi package setup.
