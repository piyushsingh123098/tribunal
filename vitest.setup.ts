// Tests must never hit the network: any fetch() call fails loudly.
globalThis.fetch = (() => {
  throw new Error("Network access is disabled in tests");
}) as typeof fetch;
