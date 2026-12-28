#!/usr/bin/env node
/**
 * Strict automated intent-match judge.
 *
 * Reads an evidence pack and scores C1-C6 from docs/intent-match-rubric.md.
 * Deterministic: same inputs => same outputs. No LLM. No human simulation.
 *
 * Usage:
 *   node scripts/strict-judge.mjs --evidence <dir> [--out <dir>]
 *   node scripts/strict-judge.mjs --self-test
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = resolve(fileURLToPath(import.meta.url), "..");
const ROOT = resolve(HERE, "..");
const RUBRIC_VERSION = "2026-12-28";
const RUBRIC_PATH = "docs/intent-match-rubric.md";

function parseArgs(argv) {
  const out = { evidence: null, out: null, selfTest: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--self-test") out.selfTest = true;
    else if (a === "--evidence") out.evidence = argv[++i];
    else if (a === "--out") out.out = argv[++i];
    else if (a === "--help" || a === "-h") out.help = true;
    else throw new Error(`Unknown arg: ${a}`);
  }
  return out;
}

function readText(dir, name) {
  const p = join(dir, name);
  return existsSync(p) ? readFileSync(p, "utf8") : null;
}
function readJson(dir, name) {
  const t = readText(dir, name);
  if (t == null) return null;
  return JSON.parse(t);
}
function findScreenshot(dir) {
  if (!existsSync(dir)) return null;
  return readdirSync(dir).find((f) => /\.(png|jpe?g|webp)$/i.test(f)) ?? null;
}
function has(hay, needle) {
  return hay.toLowerCase().includes(needle.toLowerCase());
}
function countMissing(items) { return items.filter((x) => !x.ok).length; }
function scoreFromMissing(missing, major = false) {
  if (missing <= 0) return 2;
  if (missing === 1 && !major) return 1;
  return 0;
}
function clampScore(n) { return Math.max(0, Math.min(2, n)); }

function collectScene(scene) {
  const screens = [];
  const texts = [];
  const buttons = [];
  const all = [];
  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    if (all.includes(node)) return;
    all.push(node);
    if (node.type === "screen") screens.push(node);
    if (node.type === "text") texts.push(node);
    if (node.type === "button") buttons.push(node);
    for (const c of node.children ?? []) walk(c);
  };
  // screens may live in scene.screens (map) and/or scene.objects
  for (const id of scene?.screenOrder ?? []) {
    const s = scene?.screens?.[id] ?? scene?.objects?.[id];
    walk(s);
  }
  for (const obj of Object.values(scene?.screens ?? {})) walk(obj);
  for (const obj of Object.values(scene?.objects ?? {})) walk(obj);
  return { screens, texts, buttons, all };
}

function allStrings(obj, out = []) {
  if (typeof obj === "string") { out.push(obj); return out; }
  if (Array.isArray(obj)) { for (const v of obj) allStrings(v, out); return out; }
  if (obj && typeof obj === "object") { for (const v of Object.values(obj)) allStrings(v, out); }
  return out;
}
function allStyles(obj, out = []) {
  if (!obj || typeof obj !== "object") return out;
  if (obj.style && typeof obj.style === "object") out.push(obj.style);
  for (const v of Object.values(obj)) if (v && typeof v === "object") allStyles(v, out);
  return out;
}

function hasFontFamilySerif(scene, html) {
  const styles = allStyles(scene);
  for (const s of styles) {
    const ff = String(s.fontFamily ?? s["font-family"] ?? "").toLowerCase();
    if (ff.includes("serif")) return { ok: true, cite: `style.fontFamily=${ff}` };
  }
  if (/(font-family\s*:[^;"']*serif)/i.test(html)) return { ok: true, cite: "prototype.html font-family contains serif" };
  return { ok: false, cite: "no serif fontFamily found in scene styles or HTML" };
}

function parseHexColor(s) {
  const m = String(s).trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split("").map((c) => c + c).join("");
  const n = parseInt(h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}
function isClayWarm(color) {
  const c = parseHexColor(color);
  if (!c) return false;
  // warm/clay/earthy: red dominant or near-equal red/green, clearly warmer than blue
  return c.r >= 120 && c.g >= 50 && c.b <= 170 && c.r >= c.b && (c.r - c.b) >= 20;
}
function findClayAccent(scene, html) {
  const styles = allStyles(scene);
  const colorKeys = ["color", "background", "backgroundColor", "borderColor", "accentColor", "fill"];
  for (const s of styles) {
    for (const k of colorKeys) {
      const v = s[k];
      if (typeof v === "string" && isClayWarm(v)) return { ok: true, cite: `style.${k}=${v}` };
    }
  }
  // only inspect inline styles / markup, not the default <style> token block
  const htmlNoStyleBlocks = html.replace(/<style[\s\S]*?<\/style>/gi, " ");
  const knownDefaults = new Set(["#0066cc","#0052a3","#6c757d","#ffffff","#f8f9fa","#212529","#dee2e6","#dc3545","#28a745","#ffc107","#fff","#000","#000000"]);
  const hexes = htmlNoStyleBlocks.match(/#[0-9a-fA-F]{3,6}\b/g) ?? [];
  for (const h of hexes) {
    if (knownDefaults.has(h.toLowerCase())) continue;
    if (isClayWarm(h)) return { ok: true, cite: `prototype.html inline color ${h}` };
  }
  return { ok: false, cite: "no warm/clay accent color found (scene styles + inline HTML only; default CSS tokens ignored)" };
}

function textBlob(scene, html) {
  return [html, ...allStrings(scene)].join("\n");
}

function hasAny(blob, needles) { return needles.some((n) => has(blob, n)); }

function scoreEvidence(pack) {
  const required = ["request.txt", "brief.json", "scene.json", "prototype.html"];
  const missingFiles = required.filter((n) => !existsSync(join(pack.dir, n)));
  const warnings = [];
  if (missingFiles.length) {
    return {
      rubricVersion: RUBRIC_VERSION,
      rubricPath: RUBRIC_PATH,
      evidenceDir: pack.dir,
      label: "automated-judge",
      intentLabel: "scripted-agent intent",
      matched: false,
      scorePercent: 0,
      points: 0,
      maxPoints: 12,
      missingFiles,
      criteria: [],
      warnings: ["Missing required evidence files; cannot score."],
    };
  }

  const request = readText(pack.dir, "request.txt") ?? "";
  const brief = readJson(pack.dir, "brief.json");
  const scene = readJson(pack.dir, "scene.json");
  const html = readText(pack.dir, "prototype.html") ?? "";
  const askCard = readText(pack.dir, "ask-user-card.txt");
  const result = readJson(pack.dir, "result.json");
  const screenshot = findScreenshot(pack.dir);
  const { screens, texts, buttons, all } = collectScene(scene);
  const blob = textBlob(scene, html);
  const screenTitles = screens.map((s) => String(s?.props?.title ?? s?.props?.name ?? s?.name ?? ""));
  const screenText = screenTitles.join(" | ").toLowerCase();
  const buttonLabels = buttons.map((b) => String(b?.props?.label ?? ""));
  const buttonText = buttonLabels.join(" | ").toLowerCase();
  const allText = texts.map((t) => String(t?.props?.content ?? t?.props?.text ?? "")).join("\n");
  const lowerAll = blob.toLowerCase();

  const criteria = [];

  // C1 requested content coverage
  const c1checks = [];
  c1checks.push({ name: "content: Tue 3pm with Maria", ok: has(blob, "Tue 3pm with Maria"), cite: has(blob, "Tue 3pm with Maria") ? "found in scene/html" : "missing" });
  c1checks.push({ name: "content: Book slot", ok: has(blob, "Book slot"), cite: has(blob, "Book slot") ? "found in scene/html" : "missing" });
  const hasHome = has(lowerAll, "home") || has(lowerAll, "next appointment") || has(lowerAll, "appointment");
  const hasBooking = has(lowerAll, "booking") || has(lowerAll, "book");
  const hasConfirm = has(lowerAll, "confirm") || has(lowerAll, "confirmation");
  const screenCount = screens.length;
  c1checks.push({ name: "screens >= 3 (home/booking/confirmation)", ok: screenCount >= 3 && hasHome && hasBooking && hasConfirm, cite: `screens=${screenCount}; titles=[${screenTitles.join(", ")}]` });
  const hasService = has(lowerAll, "service");
  const hasStylist = has(lowerAll, "stylist");
  const hasSlot = has(lowerAll, "slot");
  const hasConfirmStep = has(lowerAll, "confirm");
  c1checks.push({ name: "flow steps service/stylist/slot/confirm", ok: hasService && hasStylist && hasSlot && hasConfirmStep, cite: `service=${hasService} stylist=${hasStylist} slot=${hasSlot} confirm=${hasConfirmStep}` });
  const c1missing = countMissing(c1checks);
  criteria.push({
    id: "C1", name: "Requested content coverage", score: scoreFromMissing(c1missing),
    evidence: c1checks.map((c) => `${c.ok ? "PASS" : "FAIL"} ${c.name} (${c.cite})`),
    reason: c1missing === 0 ? "All requested elements present." : `${c1missing} requested element/group(s) missing.`,
  });

  // C2 content accuracy
  const c2checks = [];
  c2checks.push({ name: "value: Tue 3pm with Maria", ok: has(blob, "Tue 3pm with Maria"), cite: has(blob, "Tue 3pm with Maria") ? "exact value present" : "missing/altered" });
  c2checks.push({ name: "value: Book slot", ok: has(blob, "Book slot"), cite: has(blob, "Book slot") ? "exact value present" : "missing/altered" });
  c2checks.push({ name: "goal/title: salon booking", ok: has(lowerAll, "salon booking") || has(lowerAll, "salon"), cite: has(lowerAll, "salon booking") ? "salon booking present" : (has(lowerAll, "salon") ? "salon present" : "missing") });
  const c2missing = countMissing(c2checks);
  // contradiction check: no obvious wrong name
  const contradiction = has(lowerAll, "barber booking") || has(lowerAll, "dentist");
  const c2score = contradiction ? 0 : scoreFromMissing(c2missing);
  criteria.push({
    id: "C2", name: "Content accuracy", score: c2score,
    evidence: [...c2checks.map((c) => `${c.ok ? "PASS" : "FAIL"} ${c.name} (${c.cite})`), `contradiction=${contradiction}`],
    reason: contradiction ? "Contradicting content found." : (c2missing === 0 ? "All supplied values present." : `${c2missing} value(s) missing/altered.`),
  });

  // C3 structure and hierarchy
  const c3checks = [];
  c3checks.push({ name: "3 screens present", ok: screenCount >= 3, cite: `screenCount=${screenCount}` });
  c3checks.push({ name: "home/appointment screen present", ok: hasHome, cite: `home/appointment=${hasHome}` });
  c3checks.push({ name: "booking screen present", ok: hasBooking, cite: `booking=${hasBooking}` });
  c3checks.push({ name: "confirmation screen present", ok: hasConfirm, cite: `confirmation=${hasConfirm}` });
  c3checks.push({ name: "flow steps represented", ok: hasService && hasStylist && hasSlot && hasConfirmStep, cite: `service=${hasService} stylist=${hasStylist} slot=${hasSlot} confirm=${hasConfirmStep}` });
  const c3missing = countMissing(c3checks);
  let c3score = 2;
  if (c3missing === 0) c3score = 2;
  else if (c3missing <= 2) c3score = 1;
  else c3score = 0;
  criteria.push({
    id: "C3", name: "Structure and hierarchy", score: c3score,
    evidence: c3checks.map((c) => `${c.ok ? "PASS" : "FAIL"} ${c.name} (${c.cite})`),
    reason: c3missing === 0 ? "Structure matches requested flow." : `${c3missing} structure issue(s).`,
  });

  // C4 style conformance
  const stylePref = has(String(brief?.designDirection?.tone ?? ""), "serif") || has(String(brief?.designDirection?.tone ?? ""), "clay") || has(String(brief?.designDirection?.tone ?? ""), "warm");
  if (!stylePref) {
    criteria.push({ id: "C4", name: "Style conformance", score: null, na: true, evidence: ["N/A: no style preference expressed in brief.designDirection.tone"], reason: "No style preference expressed." });
  } else {
    const serif = hasFontFamilySerif(scene, html);
    const clay = findClayAccent(scene, html);
    // warm/calm: evidenced by warm/clay accent color or explicit warm tone in brief/request text
    const warmToneMentioned = has(String(brief?.designDirection?.tone ?? ""), "warm") || has(request, "warm");
    const warmOk = clay.ok || warmToneMentioned;
    const warmEvidence = clay.ok ? clay.cite : (warmToneMentioned ? "warm tone stated in brief/request" : "no warm/clay evidence");
    const c4checks = [
      { name: "serif heading/font", ok: serif.ok, cite: serif.cite },
      { name: "clay/warm accent color", ok: clay.ok, cite: clay.cite },
      { name: "warm/calm tone evidenced", ok: warmOk, cite: warmEvidence },
    ];
    const c4missing = countMissing(c4checks);
    criteria.push({
      id: "C4", name: "Style conformance", score: scoreFromMissing(c4missing),
      evidence: c4checks.map((c) => `${c.ok ? "PASS" : "FAIL"} ${c.name} (${c.cite})`),
      reason: c4missing === 0 ? "Stated style preferences found." : `${c4missing} style preference(s) missing.`,
    });
  }

  // C5 no unauthorized additions
  const c5checks = [];
  const extraScreens = Math.max(0, screenCount - 3);
  c5checks.push({ name: "screen count within request (<=3 expected)", ok: extraScreens === 0, cite: `screenCount=${screenCount}, requested=3` });
  const totalObjects = all.length;
  // small flow may include a handful of objects; >40 is suspicious for this request
  c5checks.push({ name: "object count reasonable", ok: totalObjects <= 40, cite: `objectCount=${totalObjects}` });
  const c5missing = countMissing(c5checks);
  // extra 1 screen = 1, extra 2+ screens = 0
  let c5score = 2;
  if (extraScreens === 0 && totalObjects <= 40) c5score = 2;
  else if (extraScreens <= 1 || totalObjects <= 60) c5score = 1;
  else c5score = 0;
  criteria.push({
    id: "C5", name: "No unauthorized additions", score: c5score,
    evidence: c5checks.map((c) => `${c.ok ? "PASS" : "FAIL"} ${c.name} (${c.cite})`),
    reason: c5score === 2 ? "No unauthorized major additions detected." : "Potential unauthorized additions detected.",
  });

  // C6 requested interactions
  const interactionRequested = has(lowerAll, "book") || has(lowerAll, "confirm") || has(lowerAll, "pick");
  if (!interactionRequested) {
    criteria.push({ id: "C6", name: "Requested interactions", score: null, na: true, evidence: ["N/A: no interactive behavior described"], reason: "No interactive behavior described." });
  } else {
    const c6checks = [];
    const hasBookControl = buttonLabels.some((l) => /book|confirm|continue|select|choose/i.test(l)) || has(lowerAll, "book slot");
    c6checks.push({ name: "booking/confirm control exists", ok: hasBookControl, cite: `buttons=[${buttonLabels.join(", ")}]` });
    const hasPickControls = (hasService && hasStylist && hasSlot) ? (buttonLabels.length >= 2 || has(lowerAll, "select") || has(lowerAll, "choose") || has(lowerAll, "pick")) : false;
    c6checks.push({ name: "pick service/stylist/slot controls represented", ok: hasPickControls, cite: `pickControls=${hasPickControls}; buttons=${buttonLabels.length}` });
    // wiring evidence: onClick in scene, data-action in html, href in html
    const hasOnClick = all.some((o) => typeof o?.props?.onClick === "string" && o.props.onClick.length > 0);
    const hasActionAttr = /data-action=|href=/.test(html);
    const wired = hasOnClick || hasActionAttr;
    c6checks.push({ name: "wiring/action evidence", ok: wired, cite: `scene.onClick=${hasOnClick}; htmlActionOrHref=${hasActionAttr}` });
    const missing = countMissing(c6checks);
    let c6score = 0;
    if (missing === 0) c6score = 2;
    else if (hasBookControl) c6score = 1; // controls exist but inert/incomplete
    else c6score = 0;
    criteria.push({
      id: "C6", name: "Requested interactions", score: c6score,
      evidence: c6checks.map((c) => `${c.ok ? "PASS" : "FAIL"} ${c.name} (${c.cite})`),
      reason: c6score === 2 ? "Controls exist with wiring/action evidence." : (c6score === 1 ? "Controls exist but interaction is incomplete/inert." : "Requested interactions missing."),
    });
  }

  const scored = criteria.filter((c) => !c.na);
  const points = scored.reduce((s, c) => s + c.score, 0);
  const maxPoints = scored.length * 2;
  const scorePercent = maxPoints === 0 ? 0 : Math.round((points / maxPoints) * 100);
  const hasZero = scored.some((c) => c.score === 0);
  const matched = scorePercent >= 90 && !hasZero;

  if (askCard) warnings.push(`ask-user-card.txt present (${askCard.length} chars)`);
  else warnings.push("ask-user-card.txt missing (optional)");
  if (result) warnings.push(`result.json present`);
  else warnings.push("result.json missing (optional)");
  if (screenshot) warnings.push(`screenshot present (${screenshot})`);
  else warnings.push("screenshot missing (optional)");

  return {
    rubricVersion: RUBRIC_VERSION,
    rubricPath: RUBRIC_PATH,
    evidenceDir: pack.dir,
    label: "automated-judge",
    intentLabel: "scripted-agent intent",
    matched,
    scorePercent,
    points,
    maxPoints,
    missingFiles: [],
    criteria,
    warnings,
    summary: {
      score: `${points}/${maxPoints} (${scorePercent}%)`,
      matched,
      rule: "matched requires score >= 90% and no criterion scored 0",
      scoredCriteria: scored.length,
      naCriteria: criteria.filter((c) => c.na).length,
    },
  };
}

function renderMarkdown(report) {
  const lines = [];
  lines.push(`# Strict Intent-Match Judge Report`);
  lines.push("");
  lines.push(`- Rubric: ${report.rubricPath} (version ${report.rubricVersion})`);
  lines.push(`- Evidence: ${report.evidenceDir}`);
  lines.push(`- Label: ${report.label}; intent: ${report.intentLabel}`);
  lines.push(`- Score: ${report.summary?.score ?? "n/a"}`);
  lines.push(`- Matched: ${report.matched ? "YES" : "NO"}`);
  lines.push(`- Rule: ${report.summary?.rule ?? "matched requires score >= 90% and no criterion scored 0"}`);
  if (report.missingFiles?.length) lines.push(`- Missing required files: ${report.missingFiles.join(", ")}`);
  lines.push("");
  lines.push(`## Criteria`);
  lines.push("");
  for (const c of report.criteria ?? []) {
    const score = c.na ? "N/A" : `${c.score}/2`;
    lines.push(`### ${c.id} ${c.name} — ${score}`);
    lines.push("");
    lines.push(`Reason: ${c.reason}`);
    lines.push("");
    lines.push(`Evidence:`);
    for (const e of c.evidence ?? []) lines.push(`- ${e}`);
    lines.push("");
  }
  if (report.warnings?.length) {
    lines.push(`## Warnings`);
    lines.push("");
    for (const w of report.warnings) lines.push(`- ${w}`);
    lines.push("");
  }
  lines.push(`## Honest note`);
  lines.push("");
  lines.push(`This is automated deterministic evidence, not human validation. Do not report as human-tested.`);
  lines.push("");
  return lines.join("\n");
}

function writeReport(report, outDir) {
  mkdirSync(outDir, { recursive: true });
  const jsonPath = join(outDir, "judge-report.json");
  const mdPath = join(outDir, "judge-report.md");
  writeFileSync(jsonPath, JSON.stringify(report, null, 2));
  writeFileSync(mdPath, renderMarkdown(report));
  return { jsonPath, mdPath };
}

function makePassingFixture(dir) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "request.txt"), [
    "Request: salon booking",
    "Answers:",
    "- goal: salon booking",
    "- users: returning salon clients",
    "- screens: home with next appointment, booking, confirmation",
    "- flow: pick service, pick stylist, pick slot, confirm",
    "- style: warm and calm, serif heading, one clay accent",
    "- content: Tue 3pm with Maria, Book slot",
  ].join("\n"));
  writeFileSync(join(dir, "ask-user-card.txt"), "Question 1/8\n1) Stated goal\n0) Don't know\ns) Skip\n");
  const brief = {
    id: "b_fixture_pass",
    sceneId: "default",
    version: 1,
    approvalStatus: "approved",
    approvedBy: "user",
    createdAt: "2026-12-29T00:00:00.000Z",
    approvedAt: "2026-12-29T00:00:00.000Z",
    summary: "A salon booking flow built from the stated answers.",
    title: "salon booking",
    goals: ["salon booking"],
    audience: { who: "returning salon clients", context: "", device: "desktop" },
    screens: ["home with next appointment", "booking", "confirmation"],
    states: ["default", "loading"],
    contentNotes: { copyTone: "", keyMessages: ["Tue 3pm with Maria, Book slot"], ctaLabels: ["Book slot"] },
    visualDirection: { tone: ["warm and calm, serif heading, one clay accent"], styleReferences: [] },
    dataModel: [],
    constraints: [],
    successCriteria: ["salon booking"],
    outOfScope: [],
    assumptions: [],
    brief: {
      title: "salon booking",
      summary: "A salon booking flow built from the stated answers.",
      goal: "salon booking",
      targetAudience: "returning salon clients",
      designDirection: { tone: "warm and calm, serif heading, one clay accent", palette: [], inspiration: ["Tue 3pm with Maria, Book slot"] },
      technicalRequirements: ["home with next appointment, booking, confirmation", "pick service, pick stylist, pick slot, confirm"],
      constraints: [],
      outOfScope: [],
      successMetrics: ["salon booking"],
    },
  };
  writeFileSync(join(dir, "brief.json"), JSON.stringify(brief, null, 2));
  const scene = {
    schemaVersion: 1,
    id: "default",
    name: "Untitled Project",
    revision: 5,
    screenOrder: ["s_home", "s_booking", "s_confirm"],
    components: [],
    objects: {
      s_home: { id: "s_home", type: "screen", name: "Home", parentId: null, children: ["t_hero", "t_appt", "b_book"], props: { title: "Home", width: 1280, height: 720, background: "#F7F1EA" }, style: { fontFamily: "Georgia, serif", background: "#F7F1EA" }, states: {} },
      t_hero: { id: "t_hero", type: "text", name: "Heading", parentId: "s_home", children: [], props: { content: "salon booking" }, style: { fontFamily: "Georgia, serif", fontSize: 40, color: "#3D2B1F" }, states: {} },
      t_appt: { id: "t_appt", type: "text", name: "Appt", parentId: "s_home", children: [], props: { content: "Tue 3pm with Maria" }, style: { fontSize: 20, color: "#3D2B1F" }, states: {} },
      b_book: { id: "b_book", type: "button", name: "Book", parentId: "s_home", children: [], props: { label: "Book slot", variant: "primary", size: "md", disabled: false, onClick: "navigate:s_booking" }, style: { minHeight: 44, minWidth: 44, background: "#C97B63", color: "#FFFFFF" }, states: { loading: { style: { opacity: 0.6 } } } },
      s_booking: { id: "s_booking", type: "screen", name: "Booking", parentId: null, children: ["t_bh", "t_service", "t_stylist", "t_slot", "b_confirm"], props: { title: "Booking", width: 1280, height: 720, background: "#F7F1EA" }, style: { fontFamily: "Georgia, serif", background: "#F7F1EA" }, states: {} },
      t_bh: { id: "t_bh", type: "text", name: "Booking heading", parentId: "s_booking", children: [], props: { content: "Book your visit" }, style: { fontFamily: "Georgia, serif", fontSize: 32, color: "#3D2B1F" }, states: {} },
      t_service: { id: "t_service", type: "text", name: "Service", parentId: "s_booking", children: [], props: { content: "Pick service: Cut & Blowdry" }, style: { color: "#3D2B1F" }, states: {} },
      t_stylist: { id: "t_stylist", type: "text", name: "Stylist", parentId: "s_booking", children: [], props: { content: "Pick stylist: Maria" }, style: { color: "#3D2B1F" }, states: {} },
      t_slot: { id: "t_slot", type: "text", name: "Slot", parentId: "s_booking", children: [], props: { content: "Pick slot: Tue 3pm" }, style: { color: "#3D2B1F" }, states: {} },
      b_confirm: { id: "b_confirm", type: "button", name: "Confirm", parentId: "s_booking", children: [], props: { label: "Confirm booking", variant: "primary", size: "md", disabled: false, onClick: "navigate:s_confirm" }, style: { minHeight: 44, minWidth: 44, background: "#C97B63", color: "#FFFFFF" }, states: { loading: { style: { opacity: 0.6 } } } },
      s_confirm: { id: "s_confirm", type: "screen", name: "Confirmation", parentId: null, children: ["t_ch", "t_cd"], props: { title: "Confirmation", width: 1280, height: 720, background: "#F7F1EA" }, style: { fontFamily: "Georgia, serif", background: "#F7F1EA" }, states: {} },
      t_ch: { id: "t_ch", type: "text", name: "Confirm heading", parentId: "s_confirm", children: [], props: { content: "Booking confirmed" }, style: { fontFamily: "Georgia, serif", fontSize: 32, color: "#3D2B1F" }, states: {} },
      t_cd: { id: "t_cd", type: "text", name: "Confirm detail", parentId: "s_confirm", children: [], props: { content: "Tue 3pm with Maria. See you then." }, style: { color: "#3D2B1F" }, states: {} },
    },
  };
  writeFileSync(join(dir, "scene.json"), JSON.stringify(scene, null, 2));
  writeFileSync(join(dir, "prototype.html"), `<!doctype html><html><head><meta charset="UTF-8"><title>salon booking</title>
  <style>body{font-family:Georgia,serif;background:#F7F1EA;color:#3D2B1F}.btn{background:#C97B63;color:#fff}</style>
  </head><body>
  <main class="intent-screen" data-screen="Home"><h1>salon booking</h1><p>Tue 3pm with Maria</p><button class="btn" data-action="navigate:s_booking">Book slot</button></main>
  <main class="intent-screen" data-screen="Booking"><h2>Book your visit</h2><p>Pick service: Cut & Blowdry</p><p>Pick stylist: Maria</p><p>Pick slot: Tue 3pm</p><button class="btn" data-action="navigate:s_confirm">Confirm booking</button></main>
  <main class="intent-screen" data-screen="Confirmation"><h2>Booking confirmed</h2><p>Tue 3pm with Maria. See you then.</p></main>
  </body></html>`);
  writeFileSync(join(dir, "result.json"), JSON.stringify({ ok: true, checks: 14 }, null, 2));
}

function makeFailingFixture(dir) {
  mkdirSync(dir, { recursive: true });
  // Deliberately incomplete: mirrors the real kept flow artifact (1 screen, missing steps/style/screens, inert).
  writeFileSync(join(dir, "request.txt"), [
    "Request: salon booking",
    "Answers: home with next appointment, booking, confirmation; pick service, pick stylist, pick slot, confirm; warm and calm, serif heading, one clay accent; Tue 3pm with Maria, Book slot",
  ].join("\n"));
  writeFileSync(join(dir, "brief.json"), JSON.stringify({
    id: "b_fixture_fail", sceneId: "default", version: 1, approvalStatus: "approved", approvedBy: "user",
    createdAt: "2026-12-29T00:00:00.000Z", approvedAt: "2026-12-29T00:00:00.000Z",
    summary: "A salon booking flow built from the stated answers.",
    title: "salon booking", goals: ["salon booking"], audience: { who: "returning salon clients", context: "", device: "desktop" },
    screens: ["home with next appointment", "booking", "confirmation"], states: ["default", "loading"],
    contentNotes: { copyTone: "", keyMessages: ["Tue 3pm with Maria, Book slot"], ctaLabels: ["Book slot"] },
    visualDirection: { tone: ["warm and calm, serif heading, one clay accent"], styleReferences: [] },
    dataModel: [], constraints: [], successCriteria: ["salon booking"], outOfScope: [], assumptions: [],
    brief: { title: "salon booking", summary: "A salon booking flow built from the stated answers.", goal: "salon booking", targetAudience: "returning salon clients",
      designDirection: { tone: "warm and calm, serif heading, one clay accent", palette: [], inspiration: ["Tue 3pm with Maria, Book slot"] },
      technicalRequirements: ["home with next appointment, booking, confirmation", "pick service, pick stylist, pick slot, confirm"],
      constraints: [], outOfScope: [], successMetrics: ["salon booking"] },
  }, null, 2));
  writeFileSync(join(dir, "scene.json"), JSON.stringify({
    schemaVersion: 1, id: "default", name: "Untitled Project", revision: 4, screenOrder: ["s1"], components: [],
    objects: {
      s1: { id: "s1", type: "screen", name: "Screen 1", parentId: null, children: ["t1", "b1"], props: { title: "Salon booking", width: 1280, height: 720 }, style: {}, states: {} },
      t1: { id: "t1", type: "text", name: "Text 1", parentId: "s1", children: [], props: { content: "Tue 3pm with Maria" }, style: { fontSize: 16 }, states: {} },
      b1: { id: "b1", type: "button", name: "Button 1", parentId: "s1", children: [], props: { label: "Book slot", variant: "primary", size: "md", disabled: false }, style: { minHeight: 44, minWidth: 44 }, states: { loading: { style: { opacity: 0.6 } } } },
    }
  }, null, 2));
  writeFileSync(join(dir, "prototype.html"), `<!doctype html><html><head><meta charset="UTF-8"><title>Untitled Project</title></head><body>
  <main class="intent-screen"><p>Tue 3pm with Maria</p><button type="button">Book slot</button></main>
  </body></html>`);
}

function runSelfTest() {
  const tmp = join(ROOT, ".test-strict-judge");
  mkdirSync(tmp, { recursive: true });
  const passDir = join(tmp, "pass");
  const failDir = join(tmp, "fail");
  makePassingFixture(passDir);
  makeFailingFixture(failDir);

  const passReport = scoreEvidence({ dir: passDir });
  const failReport = scoreEvidence({ dir: failDir });
  writeReport(passReport, passDir);
  writeReport(failReport, failDir);

  const problems = [];
  if (!passReport.matched) problems.push(`expected passing fixture to match, got ${passReport.summary?.score}`);
  if (passReport.scorePercent < 90) problems.push(`expected passing score >= 90, got ${passReport.scorePercent}`);
  if (passReport.criteria.some((c) => !c.na && c.score === 0)) problems.push(`passing fixture has a zero criterion`);
  if (failReport.matched) problems.push(`expected failing fixture to NOT match, got ${failReport.summary?.score}`);
  if (failReport.scorePercent >= 90) problems.push(`expected failing score < 90, got ${failReport.scorePercent}`);
  const failHasZero = failReport.criteria.some((c) => !c.na && c.score === 0);
  if (!failHasZero && failReport.scorePercent >= 90) problems.push(`failing fixture should have zero or <90`);

  // also verify missing-evidence case
  const emptyDir = join(tmp, "empty");
  mkdirSync(emptyDir, { recursive: true });
  const emptyReport = scoreEvidence({ dir: emptyDir });
  if (emptyReport.matched) problems.push("empty evidence must not match");
  if (emptyReport.missingFiles.length === 0) problems.push("empty evidence should report missing files");

  if (problems.length) {
    console.error("SELF-TEST FAIL");
    for (const p of problems) console.error("- " + p);
    console.error("Pass report:", JSON.stringify(passReport.summary));
    console.error("Fail report:", JSON.stringify(failReport.summary));
    return { ok: false, problems, passReport, failReport };
  }
  console.log("SELF-TEST PASS");
  console.log(` passing: ${passReport.summary.score} matched=${passReport.matched}`);
  console.log(` failing: ${failReport.summary.score} matched=${failReport.matched}`);
  console.log(` missing-evidence: matched=${emptyReport.matched} missing=${emptyReport.missingFiles.join("|")}`);
  return { ok: true, problems: [], passReport, failReport };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log("Usage: node scripts/strict-judge.mjs --evidence <dir> [--out <dir>] | --self-test");
    process.exit(0);
  }
  if (args.selfTest) {
    const r = runSelfTest();
    process.exit(r.ok ? 0 : 1);
  }
  if (!args.evidence) {
    console.error("Missing --evidence <dir> (or use --self-test)");
    process.exit(2);
  }
  const evidenceDir = resolve(args.evidence);
  const outDir = resolve(args.out ?? evidenceDir);
  const report = scoreEvidence({ dir: evidenceDir });
  const { jsonPath, mdPath } = writeReport(report, outDir);
  console.log(`Intent-match score: ${report.summary?.score ?? "n/a"}`);
  console.log(`Matched: ${report.matched ? "YES" : "NO"}`);
  console.log(`Label: ${report.label} / ${report.intentLabel}`);
  console.log(`Report JSON: ${jsonPath}`);
  console.log(`Report MD: ${mdPath}`);
  if (report.missingFiles?.length) {
    console.log(`Missing required evidence: ${report.missingFiles.join(", ")}`);
  }
  for (const c of report.criteria ?? []) {
    console.log(` ${c.id} ${c.na ? "N/A" : c.score + "/2"} ${c.name}`);
  }
  if (!report.matched) process.exit(1);
}

main();
