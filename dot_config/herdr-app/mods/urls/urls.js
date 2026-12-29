// The urls mod's text rules, kept free of Herdr imports so
// tests/test_herdr_urls.mjs can run them under node. Ported from
// tmux-url-open's perl (dot_local/bin/executable_tmux-url-open), which explains
// each rule at more length.

const C = "[A-Za-z0-9._~:/?#@!$&()*+,;=%-]";
// Bare domains count only with one of these TLDs, so README.md, main.rs and
// v1.2.3 don't. Leaves out TLDs that are also code-file extensions (md, rs, sh).
const TLD = "com|org|net|edu|gov|mil|int|info|biz|io|dev|app|ai|co|xyz|online|site|tech|cloud|nl|be|de|fr|uk|eu|us|ca|au|es|it|se|no|dk|fi|pl|ch|at|ie";
// A scheme URL with a host (an IPv6 one too: python3 -m http.server prints
// http://[::]:8000/; prose's "http://." has none), a bare domain not glued to an email's local part (so
// vinktim@gmail.com gives no gmail.com; \b keeps dashboard.community whole),
// or a bare loopback or any-address with a port, as servers print where they
// listen and `docker run -p 127.0.0.1:2323:2323` shows its published port.
// findUrls drops those on an ephemeral port: a client's, as in access logs.
const BARE_LOCAL = "(?:localhost|127\\.0\\.0\\.1|0\\.0\\.0\\.0|\\[::1?\\]):([0-9]{1,5})(?![0-9])";
const URL = new RegExp(`(https?://(?:\\[[0-9A-Fa-f:.]+\\]${C}*|[A-Za-z0-9]${C}*))|(?<![A-Za-z0-9@_.-])((?:[A-Za-z0-9-]+\\.)+(?:${TLD})\\b(?::[0-9]+)?(?:/${C}*)?)|(?<![A-Za-z0-9@_.:/-])(${BARE_LOCAL}(?:/${C}*)?)`, "g");
const ENDS_IN_URL = new RegExp(`https?://${C}*$`);
const RUN = new RegExp(`^${C}+`);
const LOOPBACK = /^(https?:\/\/)(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\])(?=[:/?#]|$)/;
const ANY = /^(https?:\/\/)(0\.0\.0\.0|\[::\])(?=[:/?#]|$)/;
// The Legion's web dev stack, which ~/.local/bin/ssh-tunnels forwards to the Mac's
// localhost.
const LEGION_FORWARDED = /^(https?:\/\/)(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\])(?=:(?:8080|8081)(?:[/?#]|$))/;

// terminalRows' rows as lines: a row the terminal wrapped joins the next one
// (tmux's capture-pane -J), and trailing blanks go.
export function screenLines(rows) {
  const lines = [];
  let line = "";
  for (const r of rows) {
    line += r.cells.map((c) => c.text || " ").join("");
    if (r.wrapped) continue;
    lines.push(line.trimEnd());
    line = "";
  }
  if (line) lines.push(line.trimEnd());
  return lines;
}

// Re-joins a URL the program broke itself (Claude Code wraps its own output and
// re-indents the rest), when the line ran to its block's wrap column (the
// widest line at that indent that the terminal didn't wrap), ends inside a URL,
// and the next line starts with 12+ URL characters. Prose resumes with a short
// word, so ".../docs" + "for the details" stays apart.
export function joinAppWrapped(lines, cols) {
  const indent = (l) => l.length - l.trimStart().length;
  const wrap = {};
  for (const l of lines) if (l.length <= cols) wrap[indent(l)] = Math.max(wrap[indent(l)] ?? 0, l.length);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    let buf = lines[i];
    while (i + 1 < lines.length) {
      const prev = lines[i];
      if (!prev.length || prev.length < (wrap[indent(prev)] ?? 0) - 2 || !ENDS_IN_URL.test(buf)) break;
      const cont = lines[i + 1].trimStart();
      if ((RUN.exec(cont)?.[0].length ?? 0) < 12) break;
      buf += cont;
      i++;
    }
    out.push(buf);
  }
  return out;
}

// Drops trailing punctuation and an unbalanced ")", as from markdown's
// [label](url); Foo_(bar) keeps its own.
function trimEnd(u) {
  for (;;) {
    if (/[.,;:]$/.test(u)) u = u.slice(0, -1);
    else if (u.endsWith(")") && u.split("(").length < u.split(")").length) u = u.slice(0, -1);
    else return u;
  }
}

// A loopback URL as this computer's browser opens it. On another machine
// (`machine`: its name), the host becomes that name, which the Mac's browser
// reaches through ~/.config/proxy.pac; the Legion's 8080 and 8081 become
// localhost instead, since its web app counts only localhost as local. Here, the
// any-address a server prints (0.0.0.0, [::]) becomes localhost: browsers don't
// open those.
export function openable(u, machine) {
  if (!machine) return u.replace(ANY, "$1localhost");
  if (machine === "legion" && LEGION_FORWARDED.test(u)) return u.replace(LEGION_FORWARDED, "$1localhost");
  return u.replace(LOOPBACK, `$1${machine}`);
}

// The URLs in lines, in reading order, as openable() gives them. Bare domains
// get https://, bare loopback addresses http://.
export function findUrls(lines, machine) {
  const urls = [];
  for (const l of lines)
    for (const m of l.matchAll(URL)) {
      if (m[3] && Number(m[4]) >= 32768) continue;
      let u = trimEnd(m[0]);
      if (m[2]) u = `https://${u}`;
      if (m[3]) u = `http://${u}`;
      urls.push(openable(u, machine));
    }
  return urls;
}

// Newest (lowest on screen) first, each once, and a paginated run folded into
// its newest URL plus how many more: URLs that match once each digit run in the
// query string is #. Digits in the path still tell /pull/1 from /pull/2.
export function newestFirst(urls) {
  const runs = new Map();
  for (const url of [...new Set(urls)].reverse()) {
    const q = url.indexOf("?");
    const key = q < 0 ? url : url.slice(0, q) + url.slice(q).replace(/[0-9]+/g, "#");
    const run = runs.get(key);
    if (run) run.more++;
    else runs.set(key, { url, more: 0 });
  }
  return [...runs.values()];
}

// A long URL as scheme://host/…tail: the tail is what tells two apart.
export function ellipsize(url, max) {
  if (url.length <= max) return url;
  const head = /^[a-z][a-z0-9+.-]*:\/\/[^/]*\//.exec(url)?.[0];
  const tail = max - (head?.length ?? 0) - 1;
  if (!head || tail < 1) return url.slice(0, max);
  return `${head}…${url.slice(-tail)}`;
}

// ps, a blank line, then the listening sockets with their pids: ss where it
// exists (Linux), else lsof (macOS). Each lists only my own processes' pids.
// Also run by sheet-tabs-below, for the ports on its tabs.
export const LISTENERS = "ps -A -o pid= -o ppid=; echo; if command -v ss >/dev/null 2>&1; then ss -Hltnp; else lsof -nP -iTCP -sTCP:LISTEN -F pcn; fi";

// Listening TCP ports inside the process tree under `root`, from LISTENERS'
// output: `ps` (pid ppid), a blank line, then `ss -Hltnp` or `lsof -F pcn`.
// One row per port, owned by the process nearest the root (a reloader rather
// than its worker), by port; `skip` (an agent's own pid) is left out.
export function servers(out, root, skip) {
  const [ps, listen = ""] = out.split(/\n\s*\n/);
  const parent = new Map();
  for (const line of ps.split("\n")) {
    const [pid, ppid] = line.trim().split(/\s+/).map(Number);
    if (pid) parent.set(pid, ppid);
  }
  const depth = (pid) => {
    for (let d = 0; pid && d < 64; d++, pid = parent.get(pid)) if (pid === root) return d;
    return -1;
  };
  const found = [];
  let pid, name;
  for (const line of listen.split("\n")) {
    if (line.startsWith("p")) pid = Number(line.slice(1));
    else if (line.startsWith("c")) name = line.slice(1);
    else if (line.startsWith("n")) found.push({ pid, name, port: Number(line.slice(line.lastIndexOf(":") + 1)) });
    else if (line.startsWith("LISTEN")) {
      const addr = line.trim().split(/\s+/)[3] ?? "";
      const port = Number(addr.slice(addr.lastIndexOf(":") + 1));
      for (const u of line.matchAll(/\("([^"]*)",pid=(\d+)/g)) found.push({ pid: Number(u[2]), name: u[1], port });
    }
  }
  const best = new Map();
  for (const s of found) {
    const d = depth(s.pid);
    if (d < 0 || s.pid === skip || !s.port) continue;
    if (!best.has(s.port) || d < best.get(s.port).d) best.set(s.port, { ...s, d });
  }
  return [...best.values()].sort((a, b) => a.port - b.port).map(({ pid, name, port }) => ({ pid, name, port }));
}
