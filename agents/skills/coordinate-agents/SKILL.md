---
name: coordinate-agents
description: Find, message, read or wait for another agent session in Herdr or tmux, as in "talk to the agent in tab 2" or "wait for the Codex agent". Herdr reaches agents on other machines too; in tmux both sessions must use the same server.
---

# Coordinate agent sessions

Inside tmux (`$TMUX_PANE` set), use the tmux section. Otherwise, wherever `hc`
runs (best from a Herdr terminal, where `$HC_TERMINAL_ID` is your address), use
the Herdr section; `hc --skill` is its full manual.

Send a handoff only when the user requested it. Verify the target hosts the
intended agent first: a send also types into bare shells, where prose could
execute as a command. Include your identity, concrete outcome, relevant paths,
and the next action; the recipient lacks your context. The message becomes that
session's next prompt. Prefer notification over polling when the finishing agent
can be instructed; avoid setting up both for one handoff.

A permission prompt is not completion, and a missing status alone is not proof
of success: verify the target or report its exit.

## Herdr

Your own address is `$HC_TERMINAL_ID`. `hc ls` lists every live terminal, on
other machines too (`homelab/t3`); resolve the user's target from its `where`
(space / tab number, as the tab bar numbers them: "tab 2" is `<space> / 2`) and
`agent` columns. `hc get <t>` shows `status.state` and the
foreground program; its `cwd` is the launch folder, `foreground.cwd` the
current one.

| Status | Action |
| --- | --- |
| `working` | Wait |
| `done` or `idle` | Continue; the turn finished |
| `blocked` | It needs a person: `hc read <t>`, tell the user; keep waiting if requested |
| `error` | `hc read <t>` and report why |
| none, or `finished` | A plain program or an exited agent: check the target |

Wait with `hc wait <t>`, one call per tool call and never in a loop or with
sleep: it returns when the turn ends, blocks, errors or the program exits.
`reason: timeout` (default 180 s) is a check-in; wait again in a new call.
`reason: message` means a message to you arrived: end the call to receive it.
`hc read --lines 100 <t>` shows its screen and recent history.

Send with `hc send <t> 'From API session: tests pass; migration is ready in db/migrations/. Continue with the backfill.'`.
It pastes and presses Enter, holds while someone is typing a draft there, and
refuses while the target is `blocked`; don't `--force` past a permission
decision. `--wait` also waits for the turn it starts. To have the other agent
notify you instead, ask it to report with `hc send $HC_TERMINAL_ID "..."`.

## tmux

Identify your own pane explicitly; an untargeted query may report the window the
user is viewing instead:

```sh
tmux display-message -t "$TMUX_PANE" -p '#{session_name}:#{window_index}'
tmux list-windows -a -F '#{session_name}:#{window_index} #{window_id} #{window_name} state=#{@agent_state}'
```

Resolve the user's target from the listing, then prefer its stable window ID
(such as `@12`) for subsequent calls.

Read the target's state with `tmux show-option -wqv -t @12 '@agent_state'`:

| State | Action |
| --- | --- |
| `running` | Wait; the agent may also have automatic follow-up work |
| `done` or `idle` | Continue; both mean the turn finished |
| `needs-input` | Tell the user the other agent needs input; keep waiting if requested |
| Empty or missing window | Check whether the agent exited or the target was wrong |

Prefer a background wait that the harness can resume. Otherwise use bounded
polls so this session can report progress and receive input:

```sh
target='@12'
n=0
while [ "$n" -lt 6 ]; do
    state=$(tmux show-option -wqv -t "$target" '@agent_state') || break
    case "$state" in running|needs-input) ;; *) break ;; esac
    sleep 5
    n=$((n + 1))
done
tmux show-option -wqv -t "$target" '@agent_state'
```

Send literally with `-l`, then Enter separately so paste detection doesn't
swallow submission:

```sh
tmux send-keys -t @12 -l 'From API session: tests pass; migration is ready in db/migrations/. Continue with the backfill.'
sleep 0.3
tmux send-keys -t @12 Enter
```
