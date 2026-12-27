import { NextRequest } from "next/server";
import { beforeEach, expect, it, vi } from "vitest";

const { rpc, searchNse } = vi.hoisted(() => ({
  rpc: vi.fn(),
  searchNse: vi.fn(),
}));
vi.mock("next/server", async (load) => ({
  ...(await load<typeof import("next/server")>()),
  connection: async () => {},
}));
vi.mock("@/lib/db/server", () => ({ getAdminClient: () => ({ rpc }) }));
vi.mock("@/lib/data/yahoo", async (load) => ({
  ...(await load<typeof import("@/lib/data/yahoo")>()),
  searchNse,
}));
vi.mock("@/lib/live/visitor", () => ({ visitorOf: () => "v" }));

import { GET } from "./route";

const ask = (q: string) =>
  GET(
    new NextRequest(`http://localhost/api/search?q=${encodeURIComponent(q)}`),
  );

beforeEach(() => {
  vi.clearAllMocks();
  searchNse.mockResolvedValue([{ ticker: "ITC.NS", name: "ITC Limited" }]);
});

it("asks Yahoo only while the visitor is within the limit", async () => {
  rpc.mockResolvedValue({ data: true, error: null });
  expect((await ask("itc limited")).status).toBe(200);
  expect(searchNse).toHaveBeenCalledTimes(1);

  rpc.mockResolvedValue({ data: false, error: null });
  const refused = await ask("itc limited");
  expect(refused.status).toBe(429);
  // Or Vercel would keep the refusal for everyone.
  expect(refused.headers.get("cache-control")).toBe("no-store");
  expect(searchNse).toHaveBeenCalledTimes(1);
});

it("refuses when the count can't be read, and says nothing about why", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  rpc.mockResolvedValue({ data: null, error: { message: "secret detail" } });
  const res = await ask("itc limited");
  expect(res.status).toBe(503);
  expect(await res.text()).not.toContain("secret");
  expect(searchNse).not.toHaveBeenCalled();
});

it("doesn't look up what can't be a name", async () => {
  expect((await ask("<script>")).status).toBe(400);
  expect(rpc).not.toHaveBeenCalled();
});
