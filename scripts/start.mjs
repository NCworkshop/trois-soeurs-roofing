import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

function sqliteFilePath(url) {
  if (!url.startsWith("file:")) {
    return url;
  }

  let rest = url.slice("file:".length);

  if (rest.startsWith("///")) {
    rest = rest.slice(2);
  }

  return rest;
}

const databaseUrl = process.env.DATABASE_URL ?? "file:./dev.db";
const uploadDir = process.env.UPLOAD_DIR ?? "./uploads";

mkdirSync(dirname(resolve(sqliteFilePath(databaseUrl))), { recursive: true });
mkdirSync(resolve(uploadDir), { recursive: true });

function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit", env: process.env });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

run("npx", ["prisma", "migrate", "deploy"]);
run("npx", ["tsx", "scripts/ensure-roofer.ts"]);
run("npx", ["next", "start"]);
