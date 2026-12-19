// Proxy auto-config: route my headless dev boxes through their per-box SSH SOCKS
// proxy so http://devbox:<port> (and homelab) load in the browser. Everything
// else goes DIRECT, so normal browsing is untouched.
//
// The `devbox` script adds `-D 1080` while connected; ~/.local/bin/ssh-tunnels
// keeps `-D 1081`/`1082` to the homelab and the Legion up all the time. With Firefox's
// network.proxy.socks_remote_dns=true the hostname is resolved AT the box, which
// maps `devbox`/`homelab`/`legion` to its own loopback (/etc/hosts) → the dev server.
//
// Managed by chezmoi. Referenced by ~/.config (Firefox user.js sets the
// autoconfig_url to file://<this file>).
function FindProxyForURL(url, host) {
    if (host === "devbox")  return "SOCKS5 127.0.0.1:1080";
    if (host === "homelab") return "SOCKS5 127.0.0.1:1081";
    if (host === "legion")  return "SOCKS5 127.0.0.1:1082";
    return "DIRECT";
}
