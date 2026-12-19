-- Options are automatically loaded before lazy.nvim startup
-- Default options that are always set: https://github.com/LazyVim/LazyVim/blob/main/lua/lazyvim/config/options.lua
-- Add any additional options here

-- Use smart indentation
vim.opt.smartindent = true

-- Relative line numbers, for quick jumps with j/k
vim.opt.relativenumber = true

-- No format-on-save (Omarchy's choice too): saving reformats the whole file,
-- which makes noisy diffs in repos whose style doesn't match the formatter.
-- Format on demand with <leader>cf.
vim.g.autoformat = false

-- Soft-wrap long lines in every filetype instead of scrolling sideways.
-- LazyVim sets `wrap = false` globally and only wraps markdown/text/gitcommit,
-- so writing anywhere else ran off the right edge. `linebreak` breaks at word
-- boundaries; LazyVim's j/k already move by screen line on wrapped text.
vim.opt.wrap = true
vim.opt.linebreak = true

-- LazyVim enables `list`, and nvim's default `listchars` marks trailing
-- whitespace with `-`. Mid-sentence the space you just typed *is* trailing, so a
-- `-` flickers after every word while typing. Hide the marker in insert mode and
-- restore it on leaving, so real trailing whitespace is still visible in normal
-- mode. `listchars` is window-local, so clear any local value the current window
-- picked up before falling back to the global one.
local trail = vim.opt.listchars:get().trail
if trail then
  vim.api.nvim_create_autocmd("InsertEnter", {
    desc = "Stop flagging the space being typed as trailing whitespace",
    callback = function()
      vim.opt_local.listchars = nil
      vim.opt.listchars:remove("trail")
    end,
  })
  vim.api.nvim_create_autocmd("InsertLeave", {
    desc = "Flag trailing whitespace again once out of insert mode",
    callback = function()
      vim.opt_local.listchars = nil
      vim.opt.listchars:append({ trail = trail })
    end,
  })
end

-- Spell-check Dutch as well as English. LazyVim already enables `spell` for
-- prose filetypes (markdown, text, gitcommit); this just adds the nl dictionary
-- so Dutch words stop being flagged. First time nvim sees `nl` it offers to
-- download the dictionary (~/.local/share/nvim/site/spell/nl.utf-8.spl).
vim.opt.spelllang = { "en", "nl" }

-- Over SSH, mirror yanks to the *host* machine's clipboard via OSC 52, so text
-- yanked in nvim (on the homelab, a devbox, …) can be pasted into another app on
-- the Mac. tmux forwards the escape onward (`set-clipboard on`) and Ghostty drops
-- it on the macOS clipboard. Herdr terminals on Linux too: herdr-core runs them,
-- so they have no SSH_CONNECTION (on the Legion they have its desktop instead,
-- whose clipboard isn't mine at the Mac), and the Herdr app showing one, on the
-- Mac or here, writes OSC 52 to its own clipboard. Two things have to happen for
-- a plain `y` to feed that chain:
--
--  1. The clipboard *provider* must be OSC 52 — pinned explicitly here rather
--     than letting nvim probe for xclip/wl-copy, which over SSH would target the
--     box's unreachable headless X clipboard.
--  2. `clipboard` must include `unnamedplus` so `y` writes the `+` register.
--     LazyVim sets `clipboard = ""` whenever $SSH_CONNECTION is set, and (the
--     subtle part) it *defers* that: config/init.lua captures the value, blanks
--     it for startup, and re-applies `""` on the VeryLazy event — which fires
--     after this file. So assigning `clipboard` here is silently clobbered. We
--     re-assert it inside a VeryLazy autocmd, vim.schedule-d so it lands after
--     LazyVim's own VeryLazy handler regardless of autocmd registration order.
--
-- Paste must NOT do an OSC 52 *read*: that round-trips a terminal query tmux/
-- Ghostty often won't answer, hanging `p`. Two paste sources instead:
--
--  * Inside tmux: read `tmux show-buffer`. `set-clipboard on` funnels every
--    OSC 52 yank — from *any* nvim on this tmux server — into a tmux paste
--    buffer, so this lets `p` in one nvim pull what was yanked in a different
--    session/pane. (Without it, paste read each nvim's *local* unnamed register,
--    so a yank in session A was invisible to a paste in session B — you'd get
--    B's stale register content instead.)
--  * No tmux: fall back to nvim's own unnamed register (the last local yank).
--
-- Copy inside tmux goes through `tmux load-buffer -w`, not a raw OSC 52 from
-- nvim. tmux forwards a pane's OSC 52 to the outer terminal on its drawing path
-- and silently drops it while that pane or client has a redraw pending (tmux 3.4
-- screen_write_set_client_cb / tty_client_ready) — over a laggy SSH link that hit
-- the first yank after a big redraw (e.g. explorer `Y`), so it took two presses.
-- `load-buffer -w` hands the text to the client directly, and still fills the
-- tmux buffer the paste below reads. Needs tmux >= 3.2.
--
-- Either way, pasting *host*-clipboard text (copied in a Mac app) into nvim
-- stays a normal terminal paste (⌘V) — neither source sees the Mac clipboard.
if vim.env.SSH_CONNECTION or (vim.fn.has("linux") == 1 and vim.env.HC_TERMINAL_ID) then
  local osc52 = require("vim.ui.clipboard.osc52")
  local from_reg = function()
    return { vim.fn.split(vim.fn.getreg(""), "\n"), vim.fn.getregtype("") }
  end
  local paste = from_reg
  local copy = { ["+"] = osc52.copy("+"), ["*"] = osc52.copy("*") }
  if vim.env.TMUX then
    -- :wait() keeps a `p` right after the yank from reading the old buffer.
    local tmux_copy = function(lines)
      vim.system({ "tmux", "load-buffer", "-w", "-" }, { stdin = table.concat(lines, "\n") }):wait()
    end
    copy = { ["+"] = tmux_copy, ["*"] = tmux_copy }
    paste = function()
      local text = vim.fn.system({ "tmux", "show-buffer" })
      if vim.v.shell_error ~= 0 then
        return from_reg()
      end
      -- A trailing newline marks a linewise yank; strip it and report "V" so
      -- `p` lands the text on its own line(s) rather than mid-line.
      local regtype = "v"
      if text:sub(-1) == "\n" then
        regtype, text = "V", text:sub(1, -2)
      end
      return { vim.split(text, "\n", { plain = true }), regtype }
    end
  end
  vim.g.clipboard = {
    name = "OSC 52",
    copy = copy,
    paste = { ["+"] = paste, ["*"] = paste },
  }
  vim.api.nvim_create_autocmd("User", {
    pattern = "VeryLazy",
    callback = function()
      vim.schedule(function()
        vim.opt.clipboard = "unnamedplus"
      end)
    end,
  })
end
