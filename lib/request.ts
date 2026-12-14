import { connection } from "next/server";

/** Wait until request time so `next build` does not query SQLite before migrate. */
export async function deferToRequest(): Promise<void> {
  await connection();
}
