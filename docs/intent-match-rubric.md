# Intent-Match Rubric (strict automated judge)

**Status:** defined. Automated scoring is available via `scripts/strict-judge.mjs`. No human-judged session is required by this rubric; human testing remains optional evidence, never fabricated.

## 1. Purpose and scope

This document is the scoring instrument for **intent match**: how well a finished prototype matches what the user actually asked for.

It is **judge-facing for a strict automated judge**. The judge is deterministic code (`scripts/strict-judge.mjs`) that reads an evidence pack and scores only from cited evidence. It does not guess, does not use an LLM, and does not "pass" incomplete evidence.

This rubric does not replace the two tool-facing numbers in `test.md` 9.2 (TS1):

| Instrument | What it measures | Who/what produces it |
|---|---|---|
| Initial match (trd 17.2 acceptance rate) | How much of the first approved scene survived later edits | The tools, from patch files |
| Final match (review pass) | Share of exported objects the user themselves marked "this is what I wanted" | The user, per object |
| **Intent-match score (this rubric)** | Whether the finished prototype matches the stated intent, judged against the brief and artifacts | Strict automated judge (`scripts/strict-judge.mjs`) |

The three numbers are reported separately, each with denominator and sample size. They are never combined into one number.

## 2. Who/what may judge

- The default judge is `scripts/strict-judge.mjs` (deterministic, same inputs => same score).
- A human may also apply this rubric, but human runs must be labeled **human-judged**. Automated runs must be labeled **automated-judge**.
- An agent may run the judge script; that is still **automated-judge** evidence, not human validation.
- A score is invalid without cited evidence (object IDs, screen IDs, brief fields, HTML strings/selectors, or file names).

## 3. Runs that may be scored

- Real MCP/Studio flows and scripted flows may both be scored **as the artifact they produced**. A scripted run cannot have human intent; its request/answers must be labeled **scripted-agent intent** (fixed persona answers), not a human trial.
- The judge scores the evidence pack only. Missing evidence cannot support a passing criterion.
- Minimum for any reported aggregate: 3 scored runs with recorded evidence. Below 3, label the number **pilot**.

## 4. Evidence pack (required/optional)

Required:
1. `request.txt` - the request/persona intent and the fixed answers given (verbatim or faithfully recorded).
2. `brief.json` - approved brief (`.intent/briefs/<id>.json`).
3. `scene.json` - final scene JSON.
4. `prototype.html` - exported HTML artifact.

Optional (cited when present):
5. `ask-user-card.txt` - interview card text.
6. `result.json` - flow/check output.
7. screenshot image (`.png`/`.jpg`/`.webp`) - rendered proof.

The judge records per criterion: score, pass/fail reason, and cited evidence. A score without citations is invalid.

## 5. Criteria and anchored scoring

Each criterion is scored 0, 1, or 2. If a criterion does not apply (the brief/request expresses no such preference), mark **N/A with reason** and exclude it from numerator and denominator.

### C1 Requested content coverage
Every element explicitly requested by the brief/request exists in the final artifact.
- **2** every explicitly requested element is present.
- **1** at most one explicitly requested element is missing or clearly incomplete.
- **0** two or more requested elements are missing, or a requested centerpiece is absent.

### C2 Content accuracy
User-supplied values appear as given; nothing contradicts the brief.
- **2** all supplied values are correct; no contradiction.
- **1** one wrong/altered value or one unverifiable invented statement.
- **0** two or more wrong values, or any meaning-changing invented claim.

### C3 Structure and hierarchy
Grouping/order matches the described flow/structure.
- **2** structure matches.
- **1** all parts present but one visibly misplaced/regrouped.
- **0** described flow/hierarchy not recognizable.

### C4 Style conformance
Stated style preferences are followed.
- **2** stated preferences followed.
- **1** partially followed/inconsistent.
- **0** ignored or contradicted.
- **N/A** no style preference expressed.

### C5 No unauthorized additions
No major elements the user never asked for.
- **2** no unauthorized major additions.
- **1** one unauthorized major addition.
- **0** two or more unauthorized major additions.

### C6 Requested interactions
Described actions/behaviors have controls and are wired/represented in the artifact.
- **2** every described interaction has a control and is wired or explicitly represented with action evidence.
- **1** controls exist but one interaction is missing/inert/unwired.
- **0** described interactions absent or mostly non-functional.
- **N/A** no interactive behavior described.

## 6. Aggregation

- Points = sum of scored criteria (0-2 each). Maximum = 2 x number of scored criteria (N/A excluded).
- **Intent-match score** = points / maximum x 100, rounded to a whole number. Denominator is always shown.
- **Matched** = score >= 90 and no criterion scored 0.
- Report score, denominator, per-criterion citations, matched/not-matched, and evidence label (`automated-judge` / `human-judged`, `scripted-agent intent` / `human intent`).

## 7. When a percentage may be claimed

A percentage from this rubric may appear in README only when:
1. Evidence pack exists and the judge report is committed or linked.
2. The claim names run count, evidence label, rubric version/date, and judge command/output.
3. The number is reported exactly as measured (below target if below target).

No fabricated human claim. No 97-99% claim without actual measured >=97% evidence.

## 8. Honest limits

- The judge scores the artifact against the brief/request, not taste.
- Intent match is not usability or visual beauty.
- Static HTML export may be interactive-inert; C6 must score that honestly unless wiring evidence exists.
- Small samples do not prove all users/tasks/agents.
- Automated judging is deterministic evidence, not human preference.

## 9. Change log

- 2026-12-27 - rubric defined (human-only). Status: defined, NOT RUN.
- 2026-12-28 - rubric revised for strict automated judge (`scripts/strict-judge.mjs`), automated/scripted evidence labeling, same C1-C6 anchors and 90%/no-zero matched rule. Status: defined; no measured human intent-match percentage.
