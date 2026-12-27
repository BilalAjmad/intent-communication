// Stand-in for the design repo's studio server (intent-design), used by the
// open_studio contract tests so this repo stays testable after the split.
// Writes .intent/runtime.json (port + token) and serves HTTP, exactly the
// contract open_studio probes. Args ("studio --no-open") are ignored.
import { createServer } from "node:http";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";

const root = process.env.INTENT_PROJECT_ROOT || process.cwd();
const dir = resolve(root, ".intent");
mkdirSync(dir, { recursive: true });

const server = createServer((_req, res) => {
  res.writeHead(200, { "content-type": "text/plain" });
  res.end("intent-design stub");
});
server.listen(0, "127.0.0.1", () => {
  const addr = server.address();
  const token = randomBytes(16).toString("hex");
  writeFileSync(
    resolve(dir, "runtime.json"),
    JSON.stringify({ port: addr.port, token, pid: process.pid })
  );
});

process.on("SIGTERM", () => process.exit(0));
process.on("SIGINT", () => process.exit(0));
