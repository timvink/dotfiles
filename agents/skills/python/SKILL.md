---
name: python
description: The user's conventions for any Python work - uv for projects, scripts and tools; ty for new type checking; jiter instead of orjson for JSON; httpx2 instead of httpx for HTTP. Respect existing project tooling.
---

# Python conventions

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
- JSON: stdlib `json` is fine. When it is not enough (speed, partial LLM
  output), use jiter, never orjson: orjson has unpatched critical flaws (Trail
  of Bits, 2026-12-10). Flag orjson in a lockfile, even as a transitive
  dependency. jiter differs from `json`: `from_json` takes bytes only,
  `to_json` returns compact UTF-8 bytes, errors are plain `ValueError`, and there
  is no `load`/`dump`, `sort_keys`, `separators` or `cls`.
- HTTP: use httpx2 (`import httpx2`), Pydantic's maintained continuation of
  httpx, instead of httpx.
