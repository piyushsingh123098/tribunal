import { describe, expect, it } from "vitest";
import { networkOf } from "./visitor";

describe("who counts as one visitor", () => {
  it("keeps an IPv4 address whole", () => {
    expect(networkOf("203.0.113.7")).toBe("203.0.113.7");
    expect(networkOf("::ffff:203.0.113.7")).toBe("203.0.113.7");
    expect(networkOf("unknown")).toBe("unknown");
  });

  it("takes only the network from an IPv6 address, however it is written", () => {
    const net = "2001:db8:0:12::/64";
    for (const ip of [
      "2001:db8:0:12::1",
      "2001:0DB8:0000:0012:aaaa:bbbb:cccc:dddd",
      "2001:db8:0:12:1::",
    ])
      expect(networkOf(ip)).toBe(net);
    expect(networkOf("2001:db8:0:13::1")).not.toBe(net);
    expect(networkOf("::1")).toBe("0:0:0:0::/64");
    expect(networkOf("fe80::1%eth0")).toBe("fe80:0:0:0::/64");
  });
});
