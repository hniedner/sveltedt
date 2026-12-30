// A page and its counts read from one state of a PostgreSQL database, for no longer than somebody waits for them. The
// types are what this uses of the pool and the client of the package `pg`.
export interface Client {
  query(
    text: string,
    values?: unknown[],
  ): Promise<{ rows: Record<string, unknown>[] }>;
  release(destroy?: boolean): void;
  on(event: "error", listener: (error: Error) => void): unknown;
  off(event: "error", listener: (error: Error) => void): unknown;
}
export interface Pool {
  connect(): Promise<Client>;
}

// For `new pg.Pool({ ...LIMITS, connectionString })`; without them a query waits as long as the database does
export const LIMITS = {
  // For a free connection, where all are at work
  connectionTimeoutMillis: 3_000,
  // For one statement: PostgreSQL ends it, and a little later `pg` gives up on a line that says nothing more
  statement_timeout: 10_000,
  query_timeout: 12_000,
  // PostgreSQL 14 and later: ends a query within a second once its connection is gone, where it would work on to the end
  options: "-c client_connection_check_interval=1000",
};

// Runs `read` in one read-only transaction. When `signal` aborts, or anything fails, the connection is closed, which
// ends its query, and the pool opens a new one when it needs it
export async function snapshot<T>(
  pool: Pool,
  signal: AbortSignal,
  read: (query: Client["query"]) => Promise<T>,
): Promise<T> {
  signal.throwIfAborted();
  const client = await pool.connect();
  // The pool listens to its idle connections alone, and an error nobody listens to ends Node. The query fails as well
  const heard = () => {};
  client.on("error", heard);
  let held = true;
  const giveBack = (destroy: boolean) => {
    if (!held) return;
    held = false;
    client.release(destroy);
    // One that is closed can still report an error
    if (!destroy) client.off("error", heard);
  };
  const stop = () => giveBack(true);
  signal.addEventListener("abort", stop);
  try {
    signal.throwIfAborted();
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const answer = await read((text, values) => client.query(text, values));
    await client.query("COMMIT");
    giveBack(false);
    return answer;
  } finally {
    signal.removeEventListener("abort", stop);
    giveBack(true);
  }
}
