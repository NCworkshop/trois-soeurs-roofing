export function databaseUrl(): string {
  const url = process.env.DATABASE_URL;

  if (!url) {
    throw new Error("DATABASE_URL est requis.");
  }

  return url;
}

/**
 * Filesystem path for better-sqlite3.
 * file:./dev.db, file:/data/dev.db and file:///data/dev.db all resolve.
 */
export function sqliteFilePath(url = databaseUrl()): string {
  if (!url.startsWith("file:")) {
    return url;
  }

  let rest = url.slice("file:".length);

  if (rest.startsWith("///")) {
    rest = rest.slice(2);
  }

  return rest;
}

/** URL the Prisma better-sqlite3 adapter can open after it strips the file: prefix. */
export function adapterDatabaseUrl(url = databaseUrl()): string {
  return `file:${sqliteFilePath(url)}`;
}
