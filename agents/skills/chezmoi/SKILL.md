---
name: chezmoi
description: Use before changing any dotfile, agent configuration (CLAUDE.md, AGENTS.md, skills, MCP servers), installed tool or package, or machine setup. These live files are chezmoi-generated; never hand-edit them. Also locates the source of a live config file.
---

# Machine setup via chezmoi

Managed files in the home directory are generated output. Edit their source and
apply the affected targets; declare persistent package changes in the setup scripts.

```sh
chezmoi source-path ~/.gitconfig
# Edit the returned source path.
chezmoi diff ~/.gitconfig
chezmoi apply ~/.gitconfig
```

Prefer a targeted apply so unrelated machine setup does not run. Source is
authoritative: `chezmoi apply --force <target>` is fine when an installer appended
to a managed file. If `source-path`
fails, investigate whether the file is unmanaged; `chezmoi add <path>` imports an
existing file when adding it to management is part of the task.

Packages: `.chezmoiscripts/run_onchange_setup_packages_darwin.sh` (macOS) and
`run_onchange_setup_packages_linux.sh` (Linux). Apps that mutate their own config
need `modify_` scripts that inject managed keys and preserve runtime state.
Shared agent instructions and skills live in `agents/` (see `agents/README.md`);
edits are live through links or configured paths and need no apply.

On Omarchy, `.chezmoiignore` ignores everything except an allow-list. To port a
config, add its paths there and a line to `DECISIONS.md`; install via `omarchy`
commands in `.chezmoiscripts/run_onchange_setup_omarchy.sh.tmpl`.

Source names encode attributes: `dot_` adds a leading dot, `private_` restricts
permissions, `executable_` adds execution permission, `symlink_` creates a link,
and `.tmpl` renders a template. `run_onchange_*` scripts rerun when their rendered
content changes; `.chezmoitemplates/` holds shared partials.

Commit finished work as the source repo's `AGENTS.md` directs.
