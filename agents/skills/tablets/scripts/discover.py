# /// script
# requires-python = ">=3.11"
# dependencies = ["zeroconf==0.154.1"]
# [tool.uv]
# exclude-newer = "24 hours"
# ///
"""Print wireless ADB connection candidates for one tablet, without connecting."""
import argparse
from ipaddress import IPv4Address, IPv4Network
from threading import Event

from zeroconf import IPVersion, ServiceBrowser, ServiceStateChange, Zeroconf

SERVICE = "_adb-tls-connect._tcp.local."
LAN = IPv4Network("192.168.68.0/22")


def discover(serial: str) -> set[str]:
    addresses = set()
    found = Event()

    def on_change(zeroconf, service_type, name, state_change):
        if state_change == ServiceStateChange.Removed or not name.startswith(f"adb-{serial}-"):
            return
        info = zeroconf.get_service_info(service_type, name, timeout=1500)
        if info and info.port:
            for ip in info.parsed_addresses(IPVersion.V4Only):
                if IPv4Address(ip) in LAN:
                    addresses.add(f"{ip}:{info.port}")
                    found.set()

    with Zeroconf(ip_version=IPVersion.V4Only) as client:
        browser = ServiceBrowser(client, SERVICE, handlers=[on_change])
        found.wait(5)
        browser.cancel()
    return addresses


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("serial")
    results = discover(parser.parse_args().serial)
    if not results:
        parser.exit(1, "No matching service. Check the tablet’s Wireless debugging screen.\n")
    print(*sorted(results), sep="\n")
