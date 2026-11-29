#!/usr/bin/env node
/**
 * Drives a REAL Kilo Code session through /prototype, one turn at a time.
 *
 * Prerequisite: an approved brief exists in the live project (the /intent
 * driver creates one). This driver never invents design detail; it only
 * nudges the agent forward when it stops, and records every turn to disk.
 *
 * Evidence captured by inspection after the run: scene.json objects/states,
 * intent validate, and intent export output.
 *
 * Usage: node drive-kilo-prototype.mjs
 */
import { spawn } from "node:child_process";
import { mkdirSync, createWriteStream, readFileSync, existsSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const PROJECT = process.env.INTENT_LIVE_PROJECT ?? resolve(HERE, "..", "..", "..", "..", "intent-live-2026-11-25");
const EVIDENCE = join(HERE, "kilo-proto");
const KILO_BIN = "E:/npm-global/node_modules/@kilocode/cli/bin/kilo";
const TURN_TIMEOUT_MS = 12 * 60 * 1000;
const MAX_TURNS = 14;

mkdirSync(EVIDENCE, { recursive: true });

function approvedBriefId() {
  const dir = join(PROJECT, ".intent", "briefs");
  if (!existsSync(dir)) return null;
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".json")) continue;
    try {
      const brief = JSON.parse(readFileSync(join(dir, name), "utf8"));
      if (brief.approvalStatus === "approved") return name.replace(/\.json$/, "");
    } catch { /* ignore */ }
  }
  return null;
}

function sceneSummary() {
  const file = join(PROJECT, ".intent", "scenes", "default.json");
  if (!existsSync(file)) return { exists: false };
  try {
    const scene = JSON.parse(readFileSync(file, "utf8"));
    const objects = scene.objects ?? {};
    const types = {};
    for (const o of Object.values(objects)) types[o.type] = (types[o.type] ?? 0) + 1;
    return { exists: true, revision: scene.revision, screens: (scene.screens ?? []).length, objectCount: Object.keys(objects).length, types };
  } catch (e) {
    return { exists: true, error: String(e) };
  }
}

const stripAnsi = (s) => s.replace(/\u001b\[[0-9;]*m/g, "");

function pickReply(output) {
  const text = stripAnsi(output);
  if (/open the studio|open studio|shall I open/i.test(text)) return "Do not open the Studio. Continue building the prototype in the scene with create_object/apply_patch, then validate and export it.";
  if (/which screen|what next|continue/i.test(text) && /home|booking|confirm/i.test(text)) return "Build all three screens described in the approved brief. Use create_object for every new screen/object, set required states, then run validate and intent export.";
  if (/(^|\n)\s*1[).]/.test(text) || /option 1/i.test(text)) return "1";
  return "Continue: use create_object for every new object/screen, apply_patch only to refine existing objects, set required states, validate until lint passes with zero violations, then export. Do not open Studio.";
}

function runTurn(n, args) {
  return new Promise((done) => {
    const logPath = join(EVIDENCE, `turn-${String(n).padStart(2, "0")}.log`);
    const log = createWriteStream(logPath, { flags: "w" });
    const child = spawn(process.execPath, [KILO_BIN, "run", "--dir", PROJECT, ...args], {
      cwd: PROJECT,
      windowsHide: true,
      env: { ...process.env, NO_COLOR: "1" },
    });
    let out = "";
    const capture = (chunk) => {
      const text = chunk.toString();
      out += text;
      log.write(text);
      if (out.length > 500000) out = out.slice(-250000);
    };
    child.stdout.on("data", capture);
    child.stderr.on("data", capture);
    const timer = setTimeout(() => child.kill(), TURN_TIMEOUT_MS);
    child.on("exit", (code) => {
      clearTimeout(timer);
      log.end();
      const plain = stripAnsi(out);
      console.log(`--- turn ${n}: exit ${code}, ${plain.length} chars -> ${logPath} ---`);
      console.log(plain.slice(-1800));
      done(out);
    });
  });
}

const briefId = approvedBriefId();
if (!briefId) {
  console.error("No approved brief found in", PROJECT);
  process.exit(2);
}
console.log(`approved brief: ${briefId}`);
console.log("scene before:", sceneSummary());

let turn = 1;
let last = await runTurn(turn, ["--command", "prototype", `Build the approved brief ${briefId}. Create all three screens and real content. Do not open Studio.`]);

while (turn < MAX_TURNS) {
  const text = stripAnsi(last);
  const scene = sceneSummary();
  const hasExport = existsSync(join(PROJECT, "export.html")) || existsSync(join(PROJECT, "dist-export")) || existsSync(join(PROJECT, "export"));
  if (scene.objectCount >= 6 && hasExport) break;
  if (/Insufficient credits|402|Authentication|not logged in/i.test(text)) {
    console.log("STOP: auth/credit error.");
    break;
  }
  if (!last.trim()) { console.log("STOP: empty output."); break; }
  const reply = pickReply(last);
  console.log(`reply -> ${reply}`);
  turn += 1;
  last = await runTurn(turn, ["--continue", reply]);
}

console.log("\nRESULT", { turns: turn, briefId, scene: sceneSummary(), exportHtml: existsSync(join(PROJECT, "export.html")) });
process.exit(0);
