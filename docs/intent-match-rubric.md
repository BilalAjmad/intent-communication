# Intent-Match Rubric (judge-facing, for the human trial and stranger tests)

**Status:** defined, **NOT RUN**. No session has been scored with this rubric — by a human or anyone else. Until a scored session exists, the 97–99% figure stays what `README.md` already says it is: a target, never a result.

## 1. Purpose and scope

This document is the scoring instrument for **intent match**: how well a finished prototype matches what the user actually asked for. It exists so the 97–99% target can be measured honestly instead of guessed.

It is **judge-facing**. It is applied by a human judge to the artifacts of a real session. It does not replace the two tool-facing numbers in `test.md` 9.2 (TS1):

| Instrument | What it measures | Who produces it |
|---|---|---|
| Initial match (trd 17.2 acceptance rate) | How much of the first approved scene survived later edits | The tools, from patch files |
| Final match (review pass) | Share of exported objects the user themselves marked "this is what I wanted" | The user, per object |
| **Intent-match score (this rubric)** | Whether the finished prototype matches the user's stated intent, judged independently against the brief | A human judge, per session, using sections 4–6 below |

The three numbers are reported separately, each with its denominator and sample size. They are never combined into one number (test.md 9.2 rule 1).

## 2. Who may judge

- A judge must be a human who was **not the session's agent** and did not build this project.
- For the stranger test (test.md 8.3) the judge is a different person from the participant.
- The session's own agent may never score intent match, not even as a "second opinion." Agent self-scores and agent simulations are not evidence (binding; also `acceptance-protocol.md` "never agent-run").
- Two judges per session when available. Both scores are recorded. A difference greater than 2 points (on the 0–12 scale, section 6) triggers a third judge or a recorded discussion; the resolution is written down.
- Judges see the evidence pack (section 4) and nothing else — not the agent's own claims about the session, not other judges' scores.

## 3. Sessions that may be scored

- Real sessions only: a real user, a real request of their own choosing (or a task card from the human trial, test.md 9.4), run through the real flow (interview → approved brief → scene → Studio → export).
- Scripted or agent-driven runs may validate the **pipeline** but are never scored for intent match. A script cannot have intent.
- Minimum for any reported number: 3 real sessions from 3 different users. Below the full trial size (8 people, test.md 9.4), every number must be labeled **pilot**.

## 4. Evidence pack (what a judge receives, per session)

1. The user's original request, verbatim (prompt or task card).
2. The approved brief (`.intent/brief.json`) and the interview answers it rests on.
3. The exported artifact (HTML) plus the final scene JSON.
4. At least one screenshot of the rendered result.
5. The user's own final-review marks, if a review pass was done (final match, TS1).
6. Wall-clock time and count of correction rounds (Send cycles), recorded by the observer.

The judge records, per criterion: the score, the evidence cited (object IDs, brief fields), and any N/A with a reason. A score without cited evidence is invalid and is redone.

## 5. Criteria and anchored scoring

Each criterion is scored 0, 1, or 2. If a criterion does not apply (the user never expressed the preference it covers), it is marked **N/A with a reason** and leaves both the numerator and the denominator (section 6).

### 5.1 C1 — Requested content coverage

Every element the user explicitly asked for (screens, sections, blocks, controls, features) exists in the final artifact.

- **2** — every explicitly requested element is present.
- **1** — at most one explicitly requested element is missing, or one is present but clearly incomplete.
- **0** — two or more requested elements are missing, or a requested centerpiece is absent.

### 5.2 C2 — Content accuracy

Values the user gave (names, numbers, prices, claims, labels) appear as given, and nothing in the artifact contradicts the brief.

- **2** — all user-supplied values are correct; nothing contradicts the brief.
- **1** — one user-supplied value is wrong or altered, or one invented statement is unverifiable against the brief.
- **0** — two or more wrong values, or any invented claim that changes meaning (wrong price, wrong product name, false statement).

### 5.3 C3 — Structure and hierarchy

Grouping and order match the structure the user described (e.g. "hero with a CTA, then pricing, then FAQ").

- **2** — structure matches the description.
- **1** — all parts present but one is visibly misplaced or regrouped.
- **0** — a described flow or hierarchy is not recognizable.

### 5.4 C4 — Style conformance

Where the user stated style preferences (tone, colors, mood, examples), the artifact follows them.

- **2** — stated preferences are followed.
- **1** — followed in most of the scene but not consistently.
- **0** — stated preferences are ignored or contradicted.
- **N/A** — the user expressed no style preference at any point.

### 5.5 C5 — No unauthorized additions

The artifact does not contain major elements the user never asked for.

- **2** — no unauthorized major additions; fillers, where present, are minor and neutral.
- **1** — one unauthorized major addition (an extra section, feature block or claim) that the user did not ask for.
- **0** — two or more unauthorized major additions.

### 5.6 C6 — Requested interactions

Where the user described actions or behavior (buttons that submit, links that navigate, forms), the corresponding controls exist and are wired in the artifact.

- **2** — every described interaction has a control.
- **1** — one described interaction lacks its control or is present but inert.
- **0** — interactions described by the user are absent or non-functional in the export.
- **N/A** — the user described no interactive behavior.

## 6. Aggregation

- Points = sum of scored criteria (0–2 each). Maximum = 2 × number of criteria actually scored (N/A excluded).
- **Session intent-match score** = points / maximum × 100, rounded to a whole number. The denominator (e.g. "10 of 12 possible points") is always shown beside it.
- **Matched session** (proposal, for the user to rule): score ≥ 90 and no criterion at 0.
- Across sessions, report the **median, minimum and maximum** score, the number of sessions, the number of judges, and the matched-session share (matched / total). No average without spread. No significance claim (small sample; test.md 9.4).

## 7. When a percentage may be claimed

A percentage derived from this rubric may appear in `README.md` only when **all** of the following are true:

1. At least 3 real sessions from 3 different users were scored (label: **pilot**), or the full trial (8 people, test.md 9.4) ran (full claim).
2. Every judge was human and independent of the session (section 2).
3. The claim names: the session count, the user count, the judge count, this rubric's version (section 9), and the aggregation (section 6).
4. The number is reported with its definition and denominator, exactly as measured — below target if it is below target (`acceptance-protocol.md` honesty rules).

Until then, no percentage from this rubric exists, and the 97–99% figure remains a target.

## 8. Honest limits

- A judge scores the artifact against the **brief**, not against what the judge personally would have built. Taste is not a criterion.
- Intent match is not usability: a session can score 12/12 and still be ugly, or score 6/12 and satisfy its user. The user's own satisfaction is a separate measure (the 1–5 answer and the "Exactly right" pick).
- Small samples say nothing about all users, all tasks or all agents (test.md 9.4).
- This rubric measures one session at a time. It cannot validate the product-level claim ("raises match from ~70% to 97–99%"); only the A/B trial design in test.md 9.4 can approach that.

## 9. Change log

- 2026-12-27 — rubric defined (6 criteria, 0–2 anchors, N/A handling, aggregation, claim rules). Status: defined, NOT RUN, no measured number exists.
