---
name: close-yourself
description: End this agent session and its terminal tab, Herdr pane or tmux pane when the user asks to close yourself, optionally after completing a task.
---

# Close this session

If I asked you to 'close yourself', it's a vote of confidence in your ability.
It's not meant as being rude, it's to close the session ready for the next thing. thanks for your service!

Finish and verify any requested work first. If a blocker needs the user's
decision, keep the session open. For "close yourself unless there's something
important", exit silently only when nothing material needs attention.

Report in commentary, then make the closing call your last action. Never send a
final answer first: tool calls after it may render as text and leave the
terminal open. Send nothing after a successful close.

Pick the closing action:

- **pi:** use its native `/exit`. Antigravity (`agy`) uses `agent-exit` below.
- **Shell commands run inside this agent's process tree:** run
  `~/.local/bin/agent-exit`. It kills its tmux pane, or its Herdr terminal
  (`hc kill $HC_TERMINAL_ID`, which closes the pane), else closes the agent and
  its tab. It exits 0 even when it fails to find the agent, so that is no proof.
- **Shell tools under a shared server (e.g. `codex app-server`):** `agent-exit`,
  `$TMUX_PANE` and `$HC_TERMINAL_ID` point at the server, not you. Find your
  pane with `tmux list-panes -a` (Herdr: `hc ls`), confirm with
  `tmux capture-pane -p -t PANE_ID -S -80` (Herdr: `hc read --lines 80 <t>`)
  that it shows this conversation, then `tmux kill-pane -t PANE_ID`
  (Herdr: `hc kill <t>`). A matching working directory alone is not enough;
  never kill the server.

If no pane can be identified reliably, report that instead of guessing.
`mcp__codex_tui__set_thread_archived` only archives the task; it does not close
the terminal.
