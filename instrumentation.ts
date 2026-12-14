// Fail fast: validate all server env vars once when the Node.js server starts.
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { getServerEnv } = await import("./lib/env");
    getServerEnv();
  }
}
