<!-- Shared instructions for Claude Code, Codex, Antigravity, and pi.
     Edit this file in the chezmoi source; agent config paths link here. -->

## Working approach

- State consequential assumptions, question unnecessary complexity, and fix the root
cause of a problem. Define the requested outcome and verify it with checks
proportionate to the change.
- use context7 for library or api docs when available
- For text-only fetches of public pages, try prefixing the URL with `https://markdown.new/`; fetch directly if it fails.
- use subagents whenever they help
- review critical work with another agent (claude reviews with codex, codex with claude)
- commit completed changes
- you own the codebase and you'll keep building on it. Proactively merge duplicated code, remove unnecessary code, comments and docs, and fix any bugs you encounter.

## Machine configuration and secrets

- I use chezmoi for managing dotfiles and personal machine setup 

## Supply chain

In my repos: pin GitHub Actions to a full commit SHA with the tag as a comment
(`@<sha> # v1.2.3`), and verify a SHA-256 for downloaded binaries. Publish to
PyPI with Trusted Publishing, never a token. Keep zizmor findings at zero. Set a
24-hour cooldown (`exclude-newer = "24 hours"` in `[tool.uv]`,
`min-release-age=1` in `.npmrc`, Dependabot `cooldown`), but don't shorten an
existing longer one.

## Project tooling and worktrees

Prefer `prek` for new hook setups; retain a project's existing runner.
In a worktree, use the project's setup procedure (for example, `make setup`) and
its `.worktreeinclude` when present. When removing a worktree, clean up.
