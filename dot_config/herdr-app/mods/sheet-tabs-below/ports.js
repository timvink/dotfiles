// The listening ports of each tab's servers, in green after its name, as tmux's
// tab bar showed them (tmux-port-scan). Found with the urls mod's rules (Claude
// Code's own port left out): every 5 s, one ps + ss/lsof per machine the active
// space's tabs run on, none while the window is hidden. Ports from 49152 up are
// ephemeral (an editor's or agent's helper), not servers, so they don't show.
import { exec, panes, terminals, window, checking } from "herdr";
import { LISTENERS, servers } from "./urls.js";

const EVERY = 5000;
const MAX = 6;

// From render, with the tabs it shows: starts the poll, and polls at once when
// those tabs change (another space, a new tab). view.ports: tab id -> "8000 5173".
export function trackPorts(view, tabs, cx) {
  if (checking()) return;
  view.portTimer ??= cx.timer.every(EVERY, (cx) => poll(view, cx));
  const key = tabs.map((t) => t.id).join();
  if (key === view.portTabs) return;
  view.portTabs = key;
  poll(view, cx);
}

function poll(view, cx) {
  if (view.polling || window()?.visible === false) return;
  const ids = new Set(view.shown.map((t) => t.id));
  const term = new Map(terminals().map((t) => [t.address, t]));
  const machines = new Map(); // machine (null: here) -> [{ tab, t }]
  for (const p of panes()) {
    const t = ids.has(p.tab) && term.get(p.terminal);
    if (!t?.pid) continue;
    const on = p.terminal.includes("/") ? p.terminal.slice(0, p.terminal.indexOf("/")) : null;
    if (!machines.has(on)) machines.set(on, []);
    machines.get(on).push({ tab: p.tab, t });
  }
  view.polling = true;
  cx.spawn(async (cx) => {
    const found = new Map(); // tab id -> Set of ports
    try {
      await Promise.all([...machines].map(async ([on, list]) => {
        const out = await exec("sh", ["-c", LISTENERS], { on, timeout: 10000 }).catch(() => null);
        if (!out) return;
        for (const { tab, t } of list)
          for (const s of servers(out.stdout, t.pid, t.program?.agent ? t.foreground?.pid : null)) {
            if (s.port >= 49152) continue;
            if (!found.has(tab)) found.set(tab, new Set());
            found.get(tab).add(s.port);
          }
      }));
    } finally {
      view.polling = false;
    }
    const ports = new Map([...found].map(([tab, set]) => [tab, [...set].sort((a, b) => a - b).slice(0, MAX).join(" ")]));
    if (JSON.stringify([...ports]) === JSON.stringify([...(view.ports ?? [])])) return;
    view.ports = ports;
    cx.notify();
  });
}
