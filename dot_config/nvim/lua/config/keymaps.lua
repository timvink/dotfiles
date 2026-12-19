-- Keymaps are automatically loaded on the VeryLazy event
-- Default keymaps that are always set: https://github.com/LazyVim/LazyVim/blob/main/lua/lazyvim/config/keymaps.lua

-- On Linux every open (gx, Neo-tree's o, plugins calling vim.ui.open) goes to
-- my xdg-open shim by path, which opens on this box's own screen or on the Mac
-- (see its header). nvim would run the first xdg-open on PATH, the system one
-- on Omarchy, and drop its output, including the shim's fallback URL, so show it.
-- Default gx also kills the opener after one second; the bridge may need three,
-- so gx calls vim.ui.open without waiting.
local host_opener = vim.fn.expand("~/.local/bin/xdg-open")
if vim.fn.has("linux") == 1 and vim.fn.executable(host_opener) == 1 then
  vim.ui.open = function(path)
    if path == "" then
      return nil, "vim.ui.open: nothing to open"
    end
    if not path:match("%w+:") then
      path = vim.fs.normalize(path)
    end
    return vim.system({ host_opener, path }, { text = true, detach = true }, function(result)
      vim.schedule(function()
        local message = vim.trim((result.stdout or "") .. (result.stderr or ""))
        if result.code ~= 0 then
          vim.notify(message ~= "" and message or "Host browser opener failed", vim.log.levels.ERROR)
        elseif message ~= "" then
          vim.notify(message, vim.log.levels.INFO)
        end
      end)
    end), nil
  end
  vim.keymap.set("n", "gx", function()
    for _, url in ipairs(vim.ui._get_urls()) do
      vim.ui.open(url)
    end
  end, { desc = "Open with xdg-open shim" })
  vim.keymap.set("x", "gx", function()
    local lines = vim.fn.getregion(vim.fn.getpos("."), vim.fn.getpos("v"), { type = vim.fn.mode() })
    vim.ui.open(table.concat(vim.iter(lines):map(vim.trim):totable()))
  end, { desc = "Open with xdg-open shim" })
end

-- When we paste over a selection, don't replace the paste buffer
vim.keymap.set("x", "<leader>p", [["_dP]])

-- Remap Ctrl-d and Ctrl-u to scroll and then center the screen.
-- This creates a more fluid scrolling experience.
vim.keymap.set("n", "<C-d>", "<C-d>zz", { desc = "Scroll down half page and center" })
vim.keymap.set("n", "<C-u>", "<C-u>zz", { desc = "Scroll up half page and center" })

-- Move selections up and down in visual mode
vim.keymap.set("v", "J", ":m '>+1<CR>gv=gv")
vim.keymap.set("v", "K", ":m '<-2<CR>gv=gv")

-- move up/down with arrow keys
vim.keymap.set("n", "<Down>", "<Down>zz")
vim.keymap.set("n", "<Up>", "<Up>zz")

-- Search next/previous with the match centred. LazyVim's own n/N make n always
-- search forward and N backward, even after a `?` search; keep that and add zz.
vim.keymap.set("n", "n", "'Nn'[v:searchforward].'zzzv'", { expr = true, desc = "Next search result" })
vim.keymap.set("n", "N", "'nN'[v:searchforward].'zzzv'", { expr = true, desc = "Prev search result" })
