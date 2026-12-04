-- snacks.image only draws in terminals it recognises. Under tmux with
-- extended-keys it identifies the terminal by tmux's #{client_termname}, and
-- Rex (my Mac terminal) reports plain xterm-256color, so snacks would refuse to
-- draw. Rex does speak the Kitty graphics protocol (it answers an `a=q`
-- query), so when the attached client is Rex, tell snacks to treat it as kitty.
-- Checked once at startup: a session reattached from another terminal keeps
-- the answer from the client nvim started under.
if vim.env.TMUX and not vim.env.SNACKS_KITTY then
  local termtype = vim.fn.system({ "tmux", "display-message", "-p", "#{client_termtype}" })
  if vim.v.shell_error == 0 and termtype:match("^rex ") then
    vim.env.SNACKS_KITTY = "1"
  end
end

return {
  "folke/snacks.nvim",
  opts = {
    -- Render image files (and inline markdown images) in the buffer via the
    -- Kitty graphics protocol instead of showing raw bytes. Works because the
    -- outer terminal (Ghostty or Rex, see above) speaks the protocol and tmux is
    -- told to pass the escapes through (`allow-passthrough on` in
    -- dot_tmux.conf). Needs the `magick` CLI (ImageMagick) on PATH — see the
    -- package scripts. Just open a .png/.jpg/.svg/.pdf/… and it displays;
    -- :checkhealth snacks reports status.
    image = { enabled = true },
    -- Fall back to indent-based scope detection. snacks.scope's async
    -- treesitter parse trips an `attempt to call method 'range' (a nil
    -- value)` crash on BufReadPost under nvim 0.12.2 — the failing
    -- code path is unchanged on snacks' main, so avoid it.
    scope = { treesitter = { enabled = false } },
    picker = {
      sources = {
        -- Where the projects picker (dashboard `p`, `<leader>fp`) scans for repos.
        projects = {
          dev = { "~/workspace" },
        },
      },
    },
  },
}
