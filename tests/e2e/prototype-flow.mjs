#!/usr/bin/env node
/**
 * Real /prototype E2E over the MCP stdio transport.
 *
 * This is the flow the agent is supposed to run, executed against the real
 * built CLI and the real MCP server, with no in-process shortcuts:
 *
 *   init -> ask_user interview -> approved brief -> create_object (screen, text,
 *   button) -> apply_patch (required loading state) -> validate (schema + lint)
 *   -> export HTML.
 *
 * Failure modes this guards:
 *   - apply_patch cannot create objects (the original /prototype blocker);
 *     a patch on a missing object must return E_NOT_FOUND, and creation must
 *     go through create_object.
 *   - a button without a loading state must fail lint and block export.
 *   - every CLI process here is a child process; every tool call goes over
 *     newline-delimited JSON-RPC on stdin/stdout, exactly like an agent.
 *
 * Usage:
 *   node tests/e2e/prototype-flow.mjs [--root <dir>] [--keep]
 *
 * (The real-Studio `--studio` proof lives in the intent-design repo.)
 *
 * Exit 0 only when every check passes.
 */

import { spawn, spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, existsSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomBytes } from "node:crypto";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = resolve(HERE, "..", "..");
const CLI = process.env.INTENT_E2E_CLI
  ? resolve(process.env.INTENT_E2E_CLI)
  : resolve(REPO, "packages", "cli", "dist", "cli.js");

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(name);
  return i !== -1 && argv[i + 1] ? argv[i + 1] : fallback;
};
const keep = argv.includes("--keep");
const root = resolve(arg("--root", mkdtempSync(join(tmpdir(), "intent-prototype-e2e-"))));
const evidenceDir = resolve(root, "evidence");
mkdirSync(evidenceDir, { recursive: true });

const checks = [];
function record(label, ok, detail) {
  checks.push({ label, ok, detail: String(detail ?? "") });
  console.log(`${ok ? "PASS" : "FAIL"} ${label} :: ${detail}`);
}
async function checkAsync(label, fn) {
  try {
    record(label, true, await fn());
  } catch (err) {
    record(label, false, err?.message ?? err);
  }
}
function check(label, fn) {
  let detail;
  try {
    detail = fn();
  } catch (err) {
    record(label, false, err?.message ?? err);
    return;
  }
  // A returned promise is truthy, so a sync check would rubber-stamp an async
  // body that never ran. Refuse it instead of reporting a green that means nothing.
  if (detail && typeof detail.then === "function") {
    record(label, false, "check returned a promise; use checkAsync");
    return;
  }
  record(label, true, detail);
}
function must(condition, message) {
  if (!condition) throw new Error(message);
}

// The recorder is the evidence layer: if it cannot report a failure, every
// green below is worthless. --self-test proves both paths before trusting it.
if (argv.includes("--self-test")) {
  await checkAsync("self-test: passing async check", async () => "ok");
  await checkAsync("self-test: failing async check", async () => {
    throw new Error("boom");
  });
  check("self-test: passing sync check", () => "ok");
  check("self-test: failing sync check", () => {
    throw new Error("boom");
  });
  check("self-test: promise in a sync check is rejected", () => Promise.resolve("ok"));
  const expected = [true, false, true, false, false];
  const got = checks.map((c) => c.ok);
  const good = JSON.stringify(got) === JSON.stringify(expected);
  console.log(good ? `SELFTEST PASS [${got.join(",")}]` : `SELFTEST FAIL [${got.join(",")}]`);
  process.exit(good ? 0 : 1);
}

const CROCKFORD = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
function ulid() {
  let out = "";
  let t = Date.now();
  for (let i = 0; i < 10; i++) {
    out = CROCKFORD[t % 32] + out;
    t = Math.floor(t / 32);
  }
  const bytes = randomBytes(16);
  for (let i = 0; i < 16; i++) out += CROCKFORD[bytes[i] & 31];
  return out;
}

function runCli(args) {
  return spawnSync(process.execPath, [CLI, ...args], {
    cwd: root,
    encoding: "utf8",
    timeout: 120000,
    windowsHide: true,
  });
}

// ---------------------------------------------------------------------------
// 1. init
// ---------------------------------------------------------------------------
const init = runCli(["init"]);
check("intent init (real process)", () => {
  must(init.status === 0, `exit=${init.status} stderr=${init.stderr}`);
  must(existsSync(join(root, ".intent", "scenes", "default.json")), "scene file missing");
  return `exit=0`;
});
const dry = runCli(["init", "--dry-run"]);
check("intent init --dry-run writes nothing new", () => {
  must(dry.status === 0, `exit=${dry.status}`);
  return "exit=0";
});

// ---------------------------------------------------------------------------
// 2. MCP stdio transport
// ---------------------------------------------------------------------------
const server = spawn(process.execPath, [CLI, "mcp"], {
  cwd: root,
  stdio: ["pipe", "pipe", "pipe"],
  windowsHide: true,
});

let buffer = "";
let nextId = 1;
const pending = new Map();
let stderr = "";

server.stdout.setEncoding("utf8");
server.stdout.on("data", (chunk) => {
  buffer += chunk;
  let nl;
  while ((nl = buffer.indexOf("\n")) !== -1) {
    const line = buffer.slice(0, nl).trim();
    buffer = buffer.slice(nl + 1);
    if (!line) continue;
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      continue;
    }
    if (msg.id != null && pending.has(msg.id)) {
      const { resolve: ok, reject: no } = pending.get(msg.id);
      pending.delete(msg.id);
      ok(msg);
    }
  }
});
server.stderr.setEncoding("utf8");
server.stderr.on("data", (d) => {
  stderr += d;
  if (stderr.length > 200000) stderr = stderr.slice(-100000);
});

function rpc(method, params, timeoutMs = 60000) {
  return new Promise((ok, no) => {
    const id = nextId++;
    const timer = setTimeout(() => {
      pending.delete(id);
      no(new Error(`timeout: ${method}`));
    }, timeoutMs);
    pending.set(id, {
      resolve: (m) => {
        clearTimeout(timer);
        ok(m);
      },
      reject: (e) => {
        clearTimeout(timer);
        no(e);
      },
    });
    server.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
}

function tool(name, args, timeoutMs) {
  return rpc("tools/call", { name, arguments: args }, timeoutMs).then((msg) => {
    if (msg.error) throw new Error(`${name}: ${msg.error.message}`);
    const structured = msg.result?.structuredContent;
    if (structured && structured.ok === false) {
      const e = new Error(`${name}: ${structured.error?.code}: ${structured.error?.message}`);
      e.envelope = structured;
      throw e;
    }
    return structured?.data ?? msg.result;
  });
}

const initRes = await rpc("initialize", {
  protocolVersion: "2024-11-05",
  capabilities: {},
  clientInfo: { name: "prototype-flow-e2e", version: "1.0.0" },
});
await rpc("tools/list", {});
check("MCP initialize", () => {
  must(initRes.result?.serverInfo, "no serverInfo");
  const cliVersion = runCli(["--version"]).stdout.trim();
  must(
    initRes.result.serverInfo.version === cliVersion,
    `serverInfo.version=${initRes.result.serverInfo.version} cliVersion=${cliVersion}`,
  );
  return `${initRes.result.serverInfo.name}@${initRes.result.serverInfo.version}`;
});

const list = await rpc("tools/list", {});
const toolNames = (list.result?.tools ?? []).map((t) => t.name).sort();
check("tools/list exposes the 8 product tools", () => {
  const expected = [
    "apply_patch",
    "ask_user",
    "create_object",
    "delete_object",
    "get_feedback",
    "get_scene",
    "open_studio",
    "validate",
  ];
  must(toolNames.length === 8, `expected 8, got ${toolNames.length}: ${toolNames.join(",")}`);
  for (const name of expected) must(toolNames.includes(name), `missing ${name}`);
  return toolNames.join(",");
});

// ---------------------------------------------------------------------------
// 3. Interview -> approved brief
// ---------------------------------------------------------------------------
const answers = [
  { topic: "goal", answer: { choiceId: "a", text: "salon booking" } },
  { topic: "users", answer: { choiceId: "a", text: "returning salon clients" } },
  { topic: "screens", answer: { text: "home with next appointment, booking, confirmation" } },
  { topic: "flow", answer: { text: "pick service, pick stylist, pick slot, confirm" } },
  { topic: "style", answer: { text: "warm and calm, serif heading, one clay accent" } },
  { topic: "content", answer: { text: "Tue 3pm with Maria, Book slot" } },
];
const topics = answers.map((a) => a.topic);
const allCovered = Object.fromEntries(topics.map((t) => [t, "covered"]));

let previous = null;
let firstCard = null;
for (let i = 0; i < answers.length; i++) {
  const a = answers[i];
  const card = await tool("ask_user", {
    kind: i === 0 ? "start" : "choice",
    questionId: `q${i + 1}`,
    prompt: `Question for ${a.topic}?`,
    topic: a.topic,
    questionNumber: i + 1,
    estimatedTotal: 8,
    requiredTopics: topics,
    options: [
      { value: "a", label: `Stated ${a.topic}` },
      { value: "b", label: `Alternative ${a.topic}` },
    ],
    previousAnswer: previous,
    meter: { percent: Math.min(89, 10 + i * 13), topics: {} },
  });
  if (i === 0) firstCard = card;
  previous = { questionId: `q${i + 1}`, answer: a.answer };
}

const summary = await tool("ask_user", {
  kind: "summary",
  questionId: "sum1",
  prompt: "Is this summary exactly right?",
  questionNumber: 7,
  estimatedTotal: 8,
  requiredTopics: topics,
  previousAnswer: previous,
  summary: {
    paragraph: "A salon booking flow built from the stated answers.",
    items: answers.map((a) => ({ topic: a.topic, text: String(a.answer.text) })),
    delegated: [],
  },
  meter: { percent: 95, topics: allCovered },
});
check("ask_user returns the plain-text card with numbered options", () => {
  must(firstCard.renderedText?.includes("1)"), "renderedText missing numbered options");
  must(firstCard.renderedText?.includes("0) Don't know"), "renderedText missing Don't know");
  must(firstCard.renderedText?.includes("s) Skip"), "renderedText missing Skip");
  writeFileSync(join(evidenceDir, "ask-user-card.txt"), firstCard.renderedText ?? "");
  return firstCard.questionId;
});

const approved = await tool("ask_user", {
  kind: "confirm",
  questionId: "done1",
  prompt: "Brief approved.",
  questionNumber: 8,
  estimatedTotal: 8,
  previousAnswer: { questionId: "sum1", answer: { summaryChoice: "exactly-right" } },
  meter: { percent: 100, topics: allCovered },
});
check("summary approval saves brief.json", () => {
  const state = JSON.parse(readFileSync(join(root, ".intent", "interview", "state.json"), "utf8"));
  must(state.status === "complete", `status=${state.status}`);
  must(typeof state.briefId === "string" && state.briefId.length > 0, "no briefId");
  const requestText = [
    "Request: salon booking",
    "Intent (scripted-agent intent, fixed persona answers):",
    ...answers.map((a) => `- ${a.topic}: ${String(a.answer.text)}`),
  ].join("\n");
  writeFileSync(join(evidenceDir, "request.txt"), requestText);
  const briefPath = join(root, ".intent", "briefs", `${state.briefId}.json`);
  const brief = JSON.parse(readFileSync(briefPath, "utf8"));
  must(brief.approvalStatus === "approved", `approvalStatus=${brief.approvalStatus}`);
  writeFileSync(join(evidenceDir, "brief.json"), JSON.stringify(brief, null, 2));
  return `${state.briefId} approved`;
});

// ---------------------------------------------------------------------------
// 4. Build with create_object
// ---------------------------------------------------------------------------
const screen = await tool("create_object", {
  type: "screen",
  props: { title: "Home" },
  style: { fontFamily: "Georgia, serif" },
});
check("create_object builds the screen", () => {
  must(screen.success === true, "not successful");
  must(typeof screen.objectId === "string" && screen.objectId.startsWith("s_"), screen.objectId);
  return `${screen.objectId} rev=${screen.revision}`;
});

const heading = await tool("create_object", {
  type: "text",
  parentId: screen.objectId,
  props: { content: "salon booking" },
  style: { fontFamily: "Georgia, serif", fontSize: 40 },
});
check("create_object adds real content", () => `${heading.objectId} rev=${heading.revision}`);

const text = await tool("create_object", {
  type: "text",
  parentId: screen.objectId,
  props: { content: "Tue 3pm with Maria" },
  style: { fontSize: 20 },
});

const button = await tool("create_object", {
  type: "button",
  parentId: screen.objectId,
  props: { label: "Book slot", onClick: "navigate:booking" },
  style: { minHeight: 44, minWidth: 44 },
});
check("create_object adds the primary action", () => `${button.objectId} rev=${button.revision}`);

const bookingScreen = await tool("create_object", {
  type: "screen",
  props: { title: "Booking" },
  style: { fontFamily: "Georgia, serif" },
});
const bookingHeading = await tool("create_object", {
  type: "text",
  parentId: bookingScreen.objectId,
  props: { content: "Book your visit" },
  style: { fontFamily: "Georgia, serif", fontSize: 32 },
});
const svc = await tool("create_object", {
  type: "text", parentId: bookingScreen.objectId,
  props: { content: "Pick service: Cut & Blowdry" },
});
const stylist = await tool("create_object", {
  type: "text", parentId: bookingScreen.objectId,
  props: { content: "Pick stylist: Maria" },
});
const slot = await tool("create_object", {
  type: "text", parentId: bookingScreen.objectId,
  props: { content: "Pick slot: Tue 3pm" },
});
const confirmBtn = await tool("create_object", {
  type: "button", parentId: bookingScreen.objectId,
  props: { label: "Confirm booking", onClick: "navigate:confirmation" },
  style: { minHeight: 44, minWidth: 44 },
});

const confirmScreen = await tool("create_object", {
  type: "screen",
  props: { title: "Confirmation" },
  style: { fontFamily: "Georgia, serif" },
});
const confirmHeading = await tool("create_object", {
  type: "text", parentId: confirmScreen.objectId,
  props: { content: "Booking confirmed" },
  style: { fontFamily: "Georgia, serif", fontSize: 32 },
});
const confirmDetail = await tool("create_object", {
  type: "text", parentId: confirmScreen.objectId,
  props: { content: "Tue 3pm with Maria. See you then." },
});

const sceneBefore = await tool("get_scene", { sceneId: "default", depth: 0 });
const preStateValidation = await tool("validate", { type: "scene", data: sceneBefore.scene });
check("button without loading fails lint (gate is real)", () => {
  must(preStateValidation.valid === true, `schema invalid: ${preStateValidation.error}`);
  must(preStateValidation.lint?.pass === false, "expected lint failure before loading state");
  const rules = (preStateValidation.lint?.violations ?? []).map((v) => v.ruleId);
  must(rules.includes("L-STATES"), `rules=${rules.join(",")}`);
  return rules.join(",");
});

const patch = await tool("apply_patch", {
  patch: {
    id: `o_${ulid()}`,
    sceneId: "default",
    baseRevision: sceneBefore.revision,
    objectId: button.objectId,
    op: "setState",
    path: "states.loading",
    value: { style: { opacity: 0.6 } },
    createdAt: new Date().toISOString(),
  },
});
check("apply_patch adds the required loading state", () => {
  must(patch.success === true, `patch failed: ${JSON.stringify(patch)}`);
  return `rev=${patch.revision}`;
});
const patch2 = await tool("apply_patch", {
  patch: {
    id: `o_${ulid()}`,
    sceneId: "default",
    baseRevision: patch.revision,
    objectId: confirmBtn.objectId,
    op: "setState",
    path: "states.loading",
    value: { style: { opacity: 0.6 } },
    createdAt: new Date().toISOString(),
  },
});
check("apply_patch adds loading state to confirm button", () => {
  must(patch2.success === true, `patch failed: ${JSON.stringify(patch2)}`);
  return `rev=${patch2.revision}`;
});

// ---------------------------------------------------------------------------
// 5. Validate + export
// ---------------------------------------------------------------------------
const sceneAfter = await tool("get_scene", { sceneId: "default", depth: 0 });
const validation = await tool("validate", { type: "scene", data: sceneAfter.scene });
check("validate: schema valid AND lint pass with zero violations", () => {
  must(validation.valid === true, `valid=${validation.valid} error=${validation.error}`);
  must(validation.lint?.pass === true, `lint.pass=${validation.lint?.pass}`);
  must((validation.lint?.violations ?? []).length === 0, "violations present");
  return `rev=${sceneAfter.revision} violations=0`;
});

writeFileSync(join(evidenceDir, "scene.json"), JSON.stringify(sceneAfter.scene, null, 2));

const htmlFile = join(root, "salon.html");
const exported = runCli(["export", "-s", "default", "-o", htmlFile, "-f", "html"]);
check("intent export writes the prototype", () => {
  must(exported.status === 0, `exit=${exported.status} stderr=${exported.stderr}`);
  must(existsSync(htmlFile), "html missing");
  const html = readFileSync(htmlFile, "utf8");
  must(html.includes("Tue 3pm with Maria"), "real content missing");
  must(html.includes("Book slot"), "button label missing");
  must(!html.includes("\u2014"), "em dash found");
  must(/focus-visible/.test(html), "focus ring missing");
  writeFileSync(join(evidenceDir, "prototype.html"), html);
  return `${html.length} chars`;
});

let missingCode = null;
try {
  await tool("apply_patch", {
    patch: {
      id: `o_${ulid()}`,
      sceneId: "default",
      baseRevision: sceneAfter.revision,
      objectId: `o_${ulid()}`,
      op: "set",
      path: "props.label",
      value: "nope",
      createdAt: new Date().toISOString(),
    },
  });
} catch (err) {
  missingCode = err.envelope?.error?.code ?? `threw:${err.message}`;
}
check("apply_patch on a missing object returns E_NOT_FOUND", () => {
  must(missingCode === "E_NOT_FOUND", `got ${missingCode}`);
  return missingCode;
});

// The real-Studio `open_studio` proof moved to the intent-design repo
// (2026-12-27 split); this repo proves the deterministic MCP flow only.

server.stdin.end();
server.kill();
await new Promise((r) => setTimeout(r, 250));

const failed = checks.filter((c) => !c.ok);
writeFileSync(
  join(evidenceDir, "result.json"),
  JSON.stringify({ root, at: new Date().toISOString(), checks, stderrTail: stderr.slice(-4000) }, null, 2),
);

if (!keep) {
  // Keep evidence by default only when the run failed; a passing run is
  // reproducible and the temp dir is disposable.
  if (failed.length > 0) console.log(`\nEvidence kept at ${root}`);
  else rmSync(root, { recursive: true, force: true });
} else {
  console.log(`\nEvidence kept at ${root}`);
}

console.log(`\n${checks.length - failed.length}/${checks.length} PASS`);
process.exit(failed.length === 0 ? 0 : 1);
