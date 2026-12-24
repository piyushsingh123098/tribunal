/**
 * A stand-in for Supabase's REST API, so that the smoke tests need no keys, no
 * network and no luck with today's data. It knows only what the pages ask for:
 * eq, in, gte and lte filters, order, limit, and columns inside JSON.
 */
import { createServer } from "node:http";

export type Row = Record<string, unknown>;

export const DB_PORT = 54321;
/** Words that aren't column filters. */
const SETTINGS = new Set(["select", "order", "limit", "offset"]);

/** "judge->scores" or "judge->>stance" of a row. */
const read = (row: Row, path: string) =>
  path
    .split(/->>?/)
    .reduce<unknown>((value, key) => (value as Row | null)?.[key], row);

function passes(row: Row, column: string, filter: string): boolean {
  const value = read(row, column);
  const [op, ...rest] = filter.split(".");
  const wanted = rest.join(".");
  switch (op) {
    case "eq":
      return String(value) === wanted;
    case "in":
      return wanted
        .slice(1, -1)
        .split(",")
        .map((w) => w.replaceAll('"', ""))
        .includes(String(value));
    case "gte":
      return String(value) >= wanted;
    case "lte":
      return String(value) <= wanted;
    case "not":
      if (wanted === "is.null") return value != null;
  }
  throw new Error(`The stand-in database can't do ${column}=${filter}`);
}

/** "*", "a,b" or "a,b:judge->>c". */
function pick(row: Row, select: string): Row {
  if (select === "*") return row;
  return Object.fromEntries(
    select.split(",").map((part) => {
      const [name, path = name] = part.split(":") as [string, string?];
      return [name, read(row, path) ?? null];
    }),
  );
}

export function query(rows: Row[], params: URLSearchParams): Row[] {
  let found = rows.filter((row) =>
    [...params].every(
      ([key, value]) => SETTINGS.has(key) || passes(row, key, value),
    ),
  );
  const [column, direction] = params.get("order")?.split(".") ?? [];
  if (column) {
    const sign = direction === "desc" ? -1 : 1;
    found = found.toSorted(
      (a, b) => sign * (String(a[column]) < String(b[column]) ? -1 : 1),
    );
  }
  return found
    .slice(0, Number(params.get("limit") ?? 1000))
    .map((row) => pick(row, params.get("select") ?? "*"));
}

export function serve(tables: Record<string, Row[]>) {
  return createServer((req, res) => {
    const url = new URL(req.url ?? "/", `http://localhost:${DB_PORT}`);
    const answer = (status: number, body: unknown) => {
      res.writeHead(status, {
        "content-type": "application/json",
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
      });
      res.end(JSON.stringify(body));
    };
    if (req.method === "OPTIONS" || url.pathname === "/")
      return answer(200, {});
    const rows = tables[url.pathname.replace("/rest/v1/", "")];
    // The tests never write, and must never think that they did.
    if (!rows || req.method !== "GET")
      return answer(404, { message: `no ${req.method} ${url.pathname}` });
    try {
      answer(200, query(rows, url.searchParams));
    } catch (e) {
      console.error(e);
      answer(400, { message: String(e) });
    }
  });
}
