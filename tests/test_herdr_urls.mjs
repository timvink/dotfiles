// The Herdr urls mod's text rules: node --test tests/test_herdr_urls.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { screenLines, joinAppWrapped, findUrls, openable, newestFirst, ellipsize, servers } from "../dot_config/herdr-app/mods/urls/urls.js";

const COLS = 138;
// terminalRows' shape: one cell per column, "" for an empty one.
const row = (text, wrapped = false) => ({ cells: [...text.padEnd(wrapped ? COLS : 0)].map((ch) => ({ text: ch === " " ? "" : ch, wide: false })), wrapped });
const long = `https://example.org/${"x".repeat(160)}/end`;
const soft = `soft: ${long}`;
const screen = [
  row("bare: see dashboard.stripe.com/test/payments, not README.md or vinktim@gmail.com"),
  row("wiki: https://en.wikipedia.org/wiki/Foo_(bar) and [docs](https://docs.python.org/3/library/)."),
  row("local: http://localhost:5173/ and http://127.0.0.1:8000/x and http://0.0.0.0:9000"),
  ...Array.from({ length: 12 }, (_, i) => row(`GET https://api.github.com/repos/x/y/pulls?page=${i + 1}&per_page=100`)),
  row("  Visit the authorization page below to approve this device, then come back"),
  row("  here and paste the code. The link is valid for ten minutes only, so do it"),
  row("  now: https://auth.openai.com/oauth/authorize?client_id=app_EMoamEEZ73f0CkXa"),
  row("  XhrsJ8Zf&redirect_uri=http%3A%2F%2Flocalhost%3A1455%2Fcb&state=abc123def"),
  row("  see the guide at https://docs.example.com/guides/getting-started-with-it/docs"),
  row("  for the details, or ask in the channel when it doesn't work for you at all."),
  row(soft.slice(0, COLS), true),
  row(soft.slice(COLS)),
  row("newest: https://github.com/timvink/dotfiles/pull/42"),
  row(""),
];
const lines = joinAppWrapped(screenLines(screen), COLS);
const oauth = "https://auth.openai.com/oauth/authorize?client_id=app_EMoamEEZ73f0CkXaXhrsJ8Zf&redirect_uri=http%3A%2F%2Flocalhost%3A1455%2Fcb&state=abc123def";

test("a row the terminal wrapped joins the next", () => {
  assert.ok(lines.includes(soft));
});

test("a URL the program wrapped is joined, prose after a URL is not", () => {
  const urls = findUrls(lines, null);
  assert.ok(urls.includes(oauth));
  assert.ok(urls.includes("https://docs.example.com/guides/getting-started-with-it/docs"));
});

test("bare domains, punctuation and brackets", () => {
  const urls = findUrls(lines, null);
  assert.ok(urls.includes("https://dashboard.stripe.com/test/payments"));
  assert.ok(urls.includes("https://en.wikipedia.org/wiki/Foo_(bar)"));
  assert.ok(urls.includes("https://docs.python.org/3/library/"));
  assert.ok(!urls.some((u) => /README|gmail/.test(u)));
});

test("loopback hosts become the machine's name, only on another machine", () => {
  const here = findUrls(lines, null);
  const there = findUrls(lines, "homelab");
  assert.ok(here.includes("http://localhost:5173/") && here.includes("http://localhost:9000"));
  assert.deepEqual(findUrls(["http://[::]:8000/ http://127.0.0.1:3000/"], null), ["http://localhost:8000/", "http://127.0.0.1:3000/"]);
  for (const u of ["http://homelab:5173/", "http://homelab:8000/x", "http://homelab:9000"]) assert.ok(there.includes(u));
  assert.ok(there.includes(oauth), "a loopback URL inside the query stays");
  assert.deepEqual(findUrls(["http://[::]:8000/ and http://localhost.example.com/"], "legion"), ["http://legion:8000/", "http://localhost.example.com/"]);
});

test("the Legion's 8080 and 8081 stay localhost, which ssh-tunnels forwards there", () => {
  assert.deepEqual(
    findUrls(["http://localhost:8081/ http://127.0.0.1:8080/x?a=1 0.0.0.0:8081 http://[::1]:8080 http://localhost:80810/ http://localhost:5173/"], "legion"),
    ["http://localhost:8081/", "http://localhost:8080/x?a=1", "http://localhost:8081", "http://localhost:8080", "http://legion:80810/", "http://legion:5173/"],
  );
  assert.deepEqual(findUrls(["http://localhost:8081/"], "homelab"), ["http://homelab:8081/"]);
  assert.deepEqual(findUrls(["http://0.0.0.0:8081/"], null), ["http://localhost:8081/"]);
  assert.equal(openable("http://localhost:8081", "legion"), "http://localhost:8081");
  assert.equal(openable("http://localhost:8000", "legion"), "http://legion:8000");
  assert.equal(openable("http://localhost:8000", null), "http://localhost:8000");
});

test("a bare loopback address with a port is an http URL", () => {
  const docker = "docker run --rm -it -p 127.0.0.1:2323:2323 -v dev:/data img -local :2323";
  assert.deepEqual(findUrls([docker, "listening on [::]:2323"], null), ["http://127.0.0.1:2323", "http://localhost:2323"]);
  assert.deepEqual(findUrls([docker, "listening on [::]:2323"], "homelab"), ["http://homelab:2323", "http://homelab:2323"]);
  assert.deepEqual(findUrls(["Server at localhost:3000/api, or 0.0.0.0:8080."], null), ["http://localhost:3000/api", "http://localhost:8080"]);
  assert.deepEqual(findUrls(["http://localhost:5173/ once", "10:30:00 at 1.127.0.0.1:80 x127.0.0.1:80 localhost:123456 localhost"], null), ["http://localhost:5173/"]);
  const log = [52100, 52101, 61000].map((p) => `INFO:     127.0.0.1:${p} - "GET / HTTP/1.1" 200 OK`);
  assert.deepEqual(findUrls(log, null), [], "a client's ephemeral port isn't a server");
  assert.deepEqual(findUrls(["http://localhost:52100/cb"], null), ["http://localhost:52100/cb"]);
});

test("a scheme with no host isn't a URL", () => {
  assert.deepEqual(findUrls(["when there's no http://. Or as http://, then http://... and http:// alone"], null), []);
});

test("newest first, each once, a paginated run folded", () => {
  const list = newestFirst(findUrls(lines, null));
  assert.equal(list[0].url, "https://github.com/timvink/dotfiles/pull/42");
  assert.equal(list.at(-1).url, "https://dashboard.stripe.com/test/payments");
  const pages = list.filter((u) => u.url.startsWith("https://api.github.com/"));
  assert.deepEqual(pages, [{ url: "https://api.github.com/repos/x/y/pulls?page=12&per_page=100", more: 11 }]);
  assert.deepEqual(newestFirst(["https://a.io/1", "https://a.io/2", "https://a.io/1"]).map((u) => u.url), ["https://a.io/2", "https://a.io/1"]);
});

test("ellipsize keeps scheme, host and the tail", () => {
  assert.equal(ellipsize("https://a.io/x", 80), "https://a.io/x");
  const short = ellipsize(long, 40);
  assert.equal(short.length, 40);
  assert.ok(short.startsWith("https://example.org/…") && short.endsWith("/end"));
});

const PS = `    1     0
  500     1
  600   500
  601   600
  602   601
  700   600
  800     1
`;

test("servers from ss: the terminal's tree only, nearest the root, by port", () => {
  const ss = `LISTEN 0 5      127.0.0.1:8000  0.0.0.0:* users:(("python3",pid=601,fd=3))
LISTEN 0 5          [::]:8000     [::]:* users:(("python3",pid=601,fd=4))
LISTEN 0 4096   127.0.0.1:5173  0.0.0.0:* users:(("node",pid=602,fd=20),("node",pid=601,fd=20))
LISTEN 0 4096   127.0.0.1:9898  0.0.0.0:*
LISTEN 0 4096   127.0.0.1:2489  0.0.0.0:* users:(("sshd",pid=800,fd=9))
LISTEN 0 4096   127.0.0.1:41234 0.0.0.0:* users:(("claude",pid=700,fd=9))
`;
  assert.deepEqual(servers(`${PS}\n${ss}`, 600, 700), [
    { pid: 601, name: "node", port: 5173 },
    { pid: 601, name: "python3", port: 8000 },
  ]);
});

test("servers from lsof -F pcn", () => {
  const lsof = `p601\ncpython3\nf3\nn127.0.0.1:8000\nf4\nn[::1]:8000\np800\ncsshd\nf9\nn*:22\n`;
  assert.deepEqual(servers(`${PS}\n${lsof}`, 500, null), [{ pid: 601, name: "python3", port: 8000 }]);
  assert.deepEqual(servers(`${PS}\n`, 500, null), []);
});
