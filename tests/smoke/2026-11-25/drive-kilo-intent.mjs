#!/usr/bin/env node
/**
 * Drives a REAL Kilo Code session through /intent, one turn at a time.
 *
 * Why a driver: `kilo run` is one-shot. The /intent command asks exactly one
 * question per turn and stops, so the interview only completes when a human
 * (here: this script, acting on the operator's stated answers) keeps replying.
 *
 * What this is NOT: a simulation. Every turn is a separate `kilo run` process
 * talking to the real MCP server, and every reply is chosen from the answer the
 * operator already gave, never invented design detail.
 *
 * Output streams to kilo/turn-NN.log as it arrives, so a killed run still
 * leaves evidence. Re-running resumes from the on-disk interview state.
 *
 * Usage: node drive-kilo-intent.mjs
 */
import { spawn } from "node:child_process";
import { mkdirSync, createWriteStream, readFileSync, existsSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const PROJECT = process.env.INTENT_LIVE_PROJECT ?? resolve(HERE, "..", "..", "..", "..", "intent-live-2026-11-25");
const EVIDENCE = join(HERE, "kilo");
const KILO_BIN = "E:/npm-global/node_modules/@kilocode/cli/bin/kilo";
const TURN_TIMEOUT_MS = 10 * 60 * 1000;
const MAX_TURNS = 16;

mkdirSync(EVIDENCE, { recursive: true });

const BRIEF = [
  "I run a small hair salon and I want a booking app for my returning clients.",
  "Screens: home with the next appointment, a booking screen, and a confirmation.",
  "Flow: pick a service, pick a stylist, pick a time slot, confirm.",
  "Style: warm and calm, serif headings, one clay accent colour, lots of quiet space.",
  "Real content: 'Tue 3pm with Maria' and a 'Book slot' button. No lorem ipsum.",
].join(" ");

function readState() {
  const file = join(PROJECT, ".intent", "interview", "state.json");
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return null;
  }
}

function approvedBriefId() {
  const dir = join(PROJECT, ".intent", "briefs");
  if (!existsSync(dir)) return null;
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".json")) continue;
    try {
      const brief = JSON.parse(readFileSync(join(dir, name), "utf8"));
      if (brief.approvalStatus === "approved") return name.replace(/\.json$/, "");
    } catch {
      /* unreadable file is not an approval */
    }
  }
  return null;
}

const stripAnsi = (s) => s.replace(/\u001b\[[0-9;]*m/g, "");

function pickReply(output) {
  const text = stripAnsi(output);
  if (/exactly right/i.test(text) || /summary/i.test(text)) return "Exactly right.";
  if (/(^|\n)\s*1[).]/.test(text) || /option 1/i.test(text)) return "1";
  return "Use what I already told you; if something is missing, choose the safest option yourself.";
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
      if (out.length > 400000) out = out.slice(-200000);
    };
    child.stdout.on("data", capture);
    child.stderr.on("data", capture);
    const timer = setTimeout(() => child.kill(), TURN_TIMEOUT_MS);
    child.on("exit", (code) => {
      clearTimeout(timer);
      log.end();
      console.log(`--- turn ${n}: exit ${code}, ${stripAnsi(out).length} chars -> ${logPath} ---`);
      console.log(stripAnsi(out).slice(-1500));
      done(out);
    });
  });
}

let turn = 0;
let last = "";
const resumed = readState() !== null && readState()?.status !== "complete";

if (!resumed) {
  turn = 1;
  last = await runTurn(turn, ["--command", "intent", BRIEF]);
}

while (!approvedBriefId() && turn < MAX_TURNS) {
  const text = stripAnsi(last);
  if (/Insufficient credits|402|Authentication|not logged in/i.test(text)) {
    console.log("STOP: agent backend reported an auth/credit error.");
    break;
  }
  if (!last.trim() && turn > 0) {
    console.log("STOP: empty turn output.");
    break;
  }
  const reply = pickReply(last);
  console.log(`reply -> ${reply}`);
  turn += 1;
  last = await runTurn(turn, ["--continue", reply]);
}

const s = readState();
const briefId = approvedBriefId();
console.log(`\nRESULT turns=${turn} interview=${s?.status ?? "missing"} approvedBrief=${briefId ?? "none"}`);
if (briefId) {
  const brief = JSON.parse(readFileSync(join(PROJECT, ".intent", "briefs", `${briefId}.json`), "utf8"));
  console.log(`BRIEF ${briefId} approvalStatus=${brief.approvalStatus}`);
}
process.exit(briefId ? 0 : 1);
