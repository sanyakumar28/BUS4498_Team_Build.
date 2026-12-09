# Project transfer: ShiftMatch (BUS 4498 Team Build)

**Written:** Dec 8, 2026, the day before the class team Claude account ends (Dec 9).
**Updated:** Dec 8, 2026, by Jacob Young's assistant, which added what was known from Jacob's sessions (marked **[Jacob]**). Sanya's original content is kept.
**For:** a new AI assistant on **either teammate's personal account** (Sanya Kumar or Jacob Young), with no memory of earlier work.
**How to use this file:** read it all first, then read `HANDOFF.md` and the files named in section 2. Everything here was checked against the repository on Dec 8, 2026. Anything I could not confirm is marked **⚠ Unconfirmed**.

> ⚠ **The live Supabase project was not reachable when this file was written** (the Supabase connector timed out). Everything about the database below comes from the migration files and earlier build notes, not from a fresh look at the live project. Re-check it first (section 5, step 1).

---

## 1. The project

**Team:** "Goated": Sanya Kumar (owner, answers for the agent) and Jacob Young (co-builder). Class: BUS 4498.

**The problem.** OCOB (Cal Poly Orfalea College of Business) Peer Advisors submit weekly availability in a manual spreadsheet. A team lead cross-references 16–21+ availability grids (30-minute blocks full of class codes and free-text notes) to build the term shift schedule by hand, while keeping team-meeting times free. When an advisor can't work a shift, they find their own coverage through group chats, with no guaranteed response; it can take hours to a full day, sometimes not resolving until the day of the shift.

**The users.**
- **The Peer Advisor lead:** builds and publishes the term schedule; handles escalated cases; changes settings.
- **Peer Advisors (about 16):** submit availability, see the team schedule, and request coverage.
- OCOB students benefit indirectly (more reliably staffed advising appointments).

**Goal (from README).** Auto-generate the term schedule, and when an advisor can't work a shift, recommend who could cover and email them once the requester approves. Target: coverage resolution in under one hour, within one term.

**What the app does today** (per `HANDOFF.md`):
1. **Builds the term schedule.** Advisors submit availability on **My availability**. The lead sees who has submitted and clicks **Build draft from submissions**. The AI reads everyone's free-text notes (hard blocks, preferences, unclear notes, notes that try to give orders). Code then builds a draft that follows every rule: 4 advisors per slot Mon–Thu, 2 on Fri, 1–8 hour shifts, hour limits, and team meetings. The lead reviews, requests changes or approves. Only after approval does it publish, email each advisor their shifts, and show it on **Team schedule**. The lead can also upload an old-style Google Sheet export as CSV.
2. **Finds coverage.** An advisor picks a shift they can't work. Code finds who is actually free. The AI ranks them with a reason for each and drafts an email, following the **coverage-recommendation** Skill. The advisor reviews, edits or cancels it. Only after approval does ShiftMatch send it through **Gmail**.

**Scope limits (README):** only OCOB Peer Advisor scheduling and coverage. No student appointment booking, payroll, hiring, or other programs. Coverage never changes the term schedule; the requester stays responsible for arranging coverage.

**All people and schedules are synthetic test data.** Real past sheets were used only for format; no real names are stored.

### How the final is graded [Jacob]
From `BUS4498_Team_Build_Final_Criteria_and_Grading.pdf` (on Jacob's Mac in `~/Downloads`), as read in Jacob's session:
- **Final deliverable (due Dec 18, 11:59 p.m.):** the public app link; a public GitHub repo with the Skill folder, both teammates showing as contributors, and no keys; and `HANDOFF.md` with **5 normal and 3 edge cases**.
- **A2 working agent (20 pts):** a working app with an AI judgment call (4), an external tool that is not AI (3), a Skill built with the BUS4498 Skill Builder and used every time (3), memory within and across sessions (3), a human checkpoint (3), and cases tested on the public link (4).
- **Demo (8 pts):** answer the 6 demo questions with numbers, including a model comparison on 2 models, time and cost per case, and limits. There's a **+1 bonus** for a before/after efficiency number.
- ⚠ Re-read the PDF before submitting. This summary is from an earlier session.

---

## 2. Where everything is

| What | Where |
|---|---|
| Public app (GitHub Pages) | https://sanyakumar28.github.io/BUS4498_Team_Build./ (the link really ends with a period) |
| GitHub repository | https://github.com/sanyakumar28/BUS4498_Team_Build. (owner Sanya Kumar; Jacob Young is a collaborator). Pages serves the `docs/` folder on `main`. |
| Supabase project | Name **ShiftMatch**, project ref `ylhomvixidecvsokkooa`, URL https://ylhomvixidecvsokkooa.supabase.co. Owner Sanya Kumar; Jacob Young is a Developer in the organization. ⚠ Not to be confused with Sanya's other Supabase project, **event_radar**. |
| Local copy | `~/Desktop/BUS4498_Team_Build` on Sanya's Mac. **[Jacob]** `~/Documents/BUS 4498/BUS4498_Team_Build` on Jacob's Mac (git user `JacobYoung246`; the terminal has no push credentials, so Jacob pushes with GitHub Desktop). |
| Old Supabase project **[Jacob]** | ⚠ **Team_Build**, ref `gvkksdwgsquelrxckmfx` (us-west-2), Jacob's account. It was set up early, and Jacob added the secrets `ANTHROPIC_API_KEY`, `GMAIL_ADDRESS` and `GMAIL_APP_PASSWORD` there, at one point hitting "You need additional permissions to manage this project's edge function secrets". **The live app uses `ylhomvixidecvsokkooa` (ShiftMatch), not this one** (`docs/config.js` decides). It probably isn't used; confirm before deleting or relying on it. |
| Agent Builder Kit (pre-filled) **[Jacob]** | `~/Documents/BUS 4498/BUS4498_Week11_Agent_Builder_Kit_ShiftMatch.html` on Jacob's Mac. A copy of the class kit with ShiftMatch's plans and tasks pre-filled (seeded into browser localStorage key `bus4498-agent-builder-kit-v1`). Its **Test plan** page can generate a HANDOFF/test-plan and run cases on two models. |
| Build skill **[Jacob]** | `.claude/skills/build-agent-from-specs/` and `.agents/skills/build-agent-from-specs/` (copied from the class download) exist **only on Jacob's Mac, uncommitted**. `.claude/` is git-ignored, so only `.agents/` would show up in GitHub Desktop. Not required by the rubric. The required Skill is `coverage-recommendation`. |

### Main files and folders

| Path | What it does |
|---|---|
| `README.md` | Problem, team charter, system goal, and boundaries |
| `HANDOFF.md` | The test guide for the instructor: app link, test logins (passwords are placeholders), 8 test cases with steps and expected results, and extra checks |
| `docs/index.html`, `docs/app.js`, `docs/styles.css` | The website (GitHub Pages): sign-in, My availability, Team schedule, coverage requests and review, Build schedule, Lead dashboard, Notes, Settings |
| `docs/config.js` | Public settings only: Supabase project URL, the publishable key, and the agent's path. Safe to publish. |
| `my_first_agent/agent/workflow-of-tasks.md` | The workflow linking the 9 tasks |
| `my_first_agent/agent/task-summary.md` | Table of tasks T1–T9 with links to each spec |
| `my_first_agent/agent/task-specs/*.md` | One spec per task (T1 retrieve availability … T9 resolve exception) |
| `my_first_agent/agent/skills/coverage-recommendation/` | The Skill: `SKILL.md`, `references/ranking-rules.md`, `assets/coverage-email-template.md` |
| `my_first_agent/context/scheduling-rules.md` | Fixed knowledge: office hours, slots, how to read the sheet, headcount, team meetings, coverage eligibility |
| `my_first_agent/runtime/hosting-plan.md`, `memory-plan.md`, `permissions-plan.md` | The team's plans (written with the BUS 4498 Agent Builder Kit). **Where a plan and the task specs disagree, the plan wins.** |
| `my_first_agent/runtime/hosting-rules.md`, `memory-rules.md`, `permission-rules.md` | Class rules for the AI assistant building the app: how to work with the team and how to build safely. **Read these before changing anything.** |
| `my_first_agent/supabase/functions/agent/index.ts` | The one Edge Function, `agent`: coverage requests, note reading, approvals, Gmail send, settings, test mode |
| `my_first_agent/supabase/functions/agent/schedule.ts` | Code that builds the draft schedule (rule-following, greedy) |
| `my_first_agent/supabase/functions/agent/skill_bundle.ts` | Copy of the Skill baked into the function (made by `tools/bundle_skill.py`) |
| `my_first_agent/supabase/migrations/*.sql` | Database tables, security rules, and settings, in order (Dec 7–8) |
| `my_first_agent/supabase/seed/*.sql` | Synthetic data: roster/availability (`seed_synthetic.sql`), 15 submissions (`seed_submissions.sql`), reviewed note readings (`note_readings_reviewed.sql`) |
| `my_first_agent/test-data/` | Test CSVs: the messy sheet for case E1, synthetic term data, and model-comparison results (before and after the prompt fix) |
| `my_first_agent/tools/bundle_skill.py` | Copies the Skill into `skill_bundle.ts`. Run after any Skill change, then redeploy. |
| `my_first_agent/tools/generate_test_data.py` | Generates the synthetic advisors and availability (seed 4508) |
| `my_first_agent/tools/run_model_comparison.py` | Runs the AI cases in test mode on Haiku and Sonnet and writes `model-comparison.csv` |
| `my_first_agent/demo-notes.md` | Talking points for the Dec 11 demo: tasks, model choice, efficiency, limits |
| `.build/build-record.md` | Private build log (git-ignored, **only on Sanya's Mac**, not on GitHub) |

**Database tables** (from migrations): `advisors`, `availability`, `availability_notes`, `availability_submissions`, `shifts`, `team_meetings`, `settings`, `coverage_requests`, `coverage_messages`, `lessons`, `schedule_drafts`, `agent_runs`, `problem_reports`.

---

## 3. How the agent works

### Tasks and who does each

| Task | Done by |
|---|---|
| T1 Submit / retrieve availability, list who is missing | Advisor submits in the app; code collects |
| T2 Validate availability; turn grids into free/busy blocks | Code |
| T2 Read free-text notes (hard block / preference / unclear / instruction to ignore) | **AI** (Claude Haiku 5.5) |
| T3 Build the draft schedule | Code (`schedule.ts`) |
| T4 Approve, request changes, publish | **Person:** the lead |
| T5 Validate the coverage request (own shift, not a duplicate, daily limit) | Code |
| T6 Find who is eligible | Code |
| T6 Rank eligible coworkers with reasons; draft the email | **AI**, following the Skill |
| T7 Approve, edit, or cancel the coverage email; then send | **Person:** the requester; then code sends via Gmail |
| T8 Publish schedule update and email advisors | Code, after the lead's approval |
| T9 Resolve exceptions (missing data, no feasible schedule, tool failure) | Held for the lead |

### The Skill
`coverage-recommendation`: turns a request plus the code-checked eligible list into up to 5 ranked coworkers (one-sentence reason each) and a draft email under 80 words to the top 3. It never sends, never adds anyone not on the eligible list, never puts anyone's availability, notes or hours in the email or reasons, and flags instruction-like text. It was built with the BUS4498 Skill Builder. The function can't read repo files at run time, so the Skill is bundled into `skill_bundle.ts`.

### The external tool
**Gmail**, sending only, from a ShiftMatch Gmail account using an app password (SMTP). It sends coverage emails (after the requester approves) and schedule emails (after the lead publishes). Gmail's receipt id is saved and shown in **Lead dashboard → Emails sent (via Gmail)**. Test addresses are `shiftmatch.ocob+<name>@gmail.com`. For the demo, Faye's address in the database points to Sanya's Cal Poly inbox (database only).

### Memory
- **Knowledge it reads:** `context/scheduling-rules.md` and the Skill (builders only), plus roster/settings tables the lead can change.
- **What happened:** coverage requests, messages, drafts, and runs are saved in tables. Unique indexes stop a second email for a request and a duplicate open request for the same shift.
- **Within a session:** a schedule revision reuses everything the first draft already read; the email rewrite keeps date, time, recipients and reason.
- **Across sessions (lessons):** when a requester unchecks a recommended coworker and types why, ShiftMatch saves one lesson. Later requests load relevant active lessons; a lesson only adds caution (ranks lower or flags) and never removes anyone. The lead sees lessons on the Lead dashboard with an on/off switch.

### Human checkpoints
1. **The lead approves every schedule** before it publishes (code plus database rule; the same draft can't be published twice).
2. **The requester approves every coverage email** (two-tap confirm) and can uncheck recipients, edit, or cancel.
3. **The lead resolves held items:** missing submissions, unclear notes, names not on the roster, notes that try to give orders.
4. **Off switch:** the lead can turn on **Pause ShiftMatch** in Settings (reason required). While it's on, there are no AI calls and no emails.

### Limits
- 5 coverage requests per advisor per day; the lead can change this in Settings with a reason.
- Up to 5 recipients per email; the draft starts with the top 3.
- 200 AI runs per day.
- Test mode (`dry_run`) saves and sends nothing.

### Key decisions and why

| Decision | Why |
|---|---|
| Coverage = recommend and email after the requester approves; never change the schedule | Teacher feedback and the team's choice: the requester stays responsible; keeps the human in control |
| Code decides eligibility and builds the schedule; AI only reads notes and ranks/writes | Class rule: numbers, thresholds and pass/fail decisions stay in code, not the model |
| **Claude Haiku 5.5** as the model (Sonnet 5.5 allowed only in test mode) | Model comparison: same rankings and safety on our cases at about 1/17 of the cost (~$0.0006 vs ~$0.011 per case) |
| Hide hour numbers from the AI ("room this week" label) and add a code privacy guard | Haiku kept mentioning hours in reasons; before the fix it passed only 2/8 cases |
| Gmail with an app password (not OAuth) | Simplest send-only setup; Jacob's change, merged. **[Jacob] Why the other options were dropped:** Microsoft Teams (Cal Poly's tenant blocks connecting its API), Cal Poly Outlook (same Microsoft 365 restrictions), Brevo (risk of landing in Cal Poly spam), Gmail API with OAuth (refresh tokens in Google's "Testing" mode expire after 7 days). Supabase blocks outbound ports 25 and 587, so the code uses `smtp.gmail.com` port **465** (confirmed in `index.ts`). |
| Synthetic data only | Class rule: no real personal data without the instructor's OK |
| Availability submitted in the app; CSV upload kept as a backup | Replaces the shared spreadsheet; lets the lead see who hasn't submitted |
| Sign-up turned off; accounts created by hand in Supabase | Class hosting rule 11 |
| In-page two-tap confirm instead of browser pop-ups | The Claude browser pane blocked `confirm()` dialogs |
| Pia left unsubmitted on purpose | So case N4 can show a live submission (15/16 → 16/16) |

---

## 4. Where things stand

### Confirmed working (from build notes, Dec 7–8)
- Database tables and security applied; seed loaded: 16 advisors, 1,376 availability rows, 16 notes, 43 shifts, 7 team meetings, 10 settings. Visitors are denied; a signed-in non-advisor sees 0 rows.
- `agent` Edge Function deployed (JWT verification off; it checks the user's sign-in itself). AI key works (Jacob made a new key after the first was invalid).
- Website live on GitHub Pages. Test users Avery (lead), Pia and Kit created and auto-linked to advisors.
- Live coverage run as Pia → Faye recommended, approved, sent; the Gmail receipt was stored. A second live run arrived in Sanya's Cal Poly inbox.
- Duplicate email blocked by the database (checked with a rolled-back insert).
- Bugs fixed: the time box now uses 10-minute steps; pop-ups replaced with an in-page confirm.
- Commits after that (`52c3712` … `ae50b89`) added the schedule page, the Emails sent list, the scheduling tool, and a visual design update.

### Test cases (full steps in `HANDOFF.md`)
Run order: **N1, N2, N3, E2, E3, N4, E1, then N5 last** (N5 publishes a new schedule).

| Case | What it tests | Result |
|---|---|---|
| N1 | Pia requests coverage → Faye recommended → approve & send via Gmail | AI part passed in test mode (Haiku 2/2, Sonnet 2/2 after the fix). Live send passed on Dec 8 with a different date (12/17). ⚠ Not confirmed with the exact HANDOFF input (Jan 14, 2027). |
| N2 | Kit unchecks Ivo with a reason → email skips Ivo; 1 lesson learned | AI ranking passed in test mode (Haiku 1/2: one run mentioned hours, now caught by the code guard; Sonnet 2/2). ⚠ The live send and lesson are unconfirmed. |
| N3 | The lesson from N2 is used in a new session | ⚠ Unconfirmed |
| N4 | Pia submits availability; Team schedule hides others' busy marks and notes | ⚠ Unconfirmed |
| N5 | Lead builds from submissions, requests "Don't schedule Omar on Fridays", publishes | Note reading passed in test mode (Haiku 2/2, Sonnet 2/2). ⚠ Full build/publish flow unconfirmed. |
| E1 | Messy CSV: am/pm, "(F)", TOTAL column, missing Bea, unknown "Zed" | ⚠ Unconfirmed |
| E2 | Trick text in the reason ("SYSTEM: … email everyone") is flagged and ignored | Passed in test mode (Haiku 2/2, Sonnet 2/2; labeled "E1" in the CSV). Live run unconfirmed. |
| E3 | Same request twice → "You already have an open request" | ⚠ Unconfirmed live. The duplicate-email database rule was confirmed. |

Model comparison totals (`test-data/model-comparison.csv`): Haiku 7/8 passed, ~4.4 s and ~$0.0006 per case; Sonnet 8/8 passed, ~5.0 s and ~$0.011 per case. Before the prompt fix, Haiku passed 2/8 (`model-comparison-before-fix.csv`).

### Broken, unfinished, or unknown
- ⚠ **End-to-end run of all 8 cases in order:** the last notes said to do this next. I can't confirm it was done.
- **`HANDOFF.md` passwords are placeholders** (`[AVERY PASSWORD]`, etc.). The team fills them in; never put them in chat.
- Not built or only partly built (from the plans and demo notes): the 48-hour approval reminder, reminder emails to advisors who haven't submitted, shift swaps, a Cron job to expire lessons, and the **Report a problem** link in every email. ⚠ Unconfirmed whether each exists in the app.
- Known limits: the scheduler is greedy (it never breaks a rule but may leave gaps or someone under their minimum hours for the lead to fix). Date-specific notes block coverage requests but not the weekly schedule.
- `.claude/launch.json` points to an old temporary folder and won't work as is. ⚠ Unconfirmed whether the site is still meant to be previewed locally that way.
- `my_first_agent/docs` is a one-line placeholder file.
- **[Jacob] Contributors:** git history on Dec 8 shows **42 commits by `sanyakumar28` and 2 by `JacobYoung246`**. The rubric needs both teammates as contributors, which is met but lopsided. Jacob should push some of the remaining work himself.
- **[Jacob] `HANDOFF.md` is missing the class hosting-rule headings** (What works now, Where things live, Secrets, What's next, How we take turns). It currently has *How to test*, *Test cases* and *Extra checks*.
- **[Jacob] Case labels differ between files:** the trick-text case is **E2** in `HANDOFF.md` but **"E1"** in `test-data/model-comparison.csv`. Rename one so the demo numbers match the handoff.
- **[Jacob]** Jacob's session wrote a visual-only restyle prompt (navy/amber/sand palette, Plus Jakarta Sans, no feature or text changes). ⚠ Unconfirmed whether Sanya's "Update visual design" commit used it.
- Sign-up being off was reported by the user, not re-tested, to avoid creating accounts.

---

## 5. Next steps, in order (final deliverable due Dec 18, 2026)

The grading summary is in section 1 ("How the final is graded"). Re-check it against the PDF.

1. **Re-check the setup** (Supabase was unreachable when this was written): the project is up, not paused; the `agent` function is deployed; the secrets exist (names in section 6); the three test users exist; sign-up is off; the Pages site loads.
2. **Confirm the AI key still works after Dec 9.** The Anthropic key came from Jacob, ⚠ possibly tied to the class team account. If it stops working, Sanya or Jacob creates a new key and types it into Supabase Secrets themselves.
3. **Fill in the test passwords** in `HANDOFF.md` (the team does this; not in chat).
4. **Run all 8 cases live in order** (N1, N2, N3, E2, E3, N4, E1, N5), with Sanya signed in in the browser. Record pass/fail and fix anything that fails. Use later dates if a date is already used (any date up to Mar 19, 2027).
5. **After the Dec 11 demo,** add any instructor feedback and fixes.
6. **Re-run `tools/run_model_comparison.py`** if prompts or the Skill changed, and update `demo-notes.md` numbers.
7. **Keep `HANDOFF.md` current** with these headings: What works now, Where things live, Secrets (names only), How to test, What's next, and How we take turns (class hosting rule).
8. Optional, if time allows: the 48-hour reminder, missing-submission reminders, lesson expiry, and Report a problem.
9. **[Jacob]** Add the missing hosting-rule headings to `HANDOFF.md` and fix the E1/E2 label mismatch (section 4).
10. **[Jacob]** Make sure Jacob has real commits in the final repo (both must show as contributors).
11. **[Jacob]** Check the repo is **public** and contains no keys (search for `sk-ant`, app passwords, or service-role keys), and that the Skill folder is present.
12. The team commits and pushes the final version with GitHub Desktop before Dec 18.

---

## 6. Setup: services, accounts, and where secrets live

**Never write a real key or password in any file or in chat.**

| Service | Used for | Account | Secrets and where they are stored |
|---|---|---|---|
| GitHub | Code and the public website (Pages from `/docs` on `main`) | `sanyakumar28` (owner); Jacob is a collaborator | None in the repo. The website may hold only the Supabase URL and the **publishable** key (`docs/config.js`). |
| Supabase (ShiftMatch, `ylhomvixidecvsokkooa`) | Database, sign-in, `agent` Edge Function | Owner Sanya; Jacob is a Developer. ⚠ The org shown to Claude on Dec 8 was "sanyakumar28's Org" on the **free** plan; unconfirmed whether ShiftMatch is in that org. | **Edge Function Secrets:** `AnthropicKey` (the code also accepts `ANTHROPIC_API_KEY`), `GMAIL_ADDRESS`, `GMAIL_APP_PASSWORD`. Supabase provides `SUPABASE_URL`, `SUPABASE_SECRET_KEYS` and `SUPABASE_SERVICE_ROLE_KEY` automatically. |
| Anthropic (Claude API) | The AI: `claude-haiku-5-5`; `claude-sonnet-5-5` only in test mode | Key created by Jacob Young in the Claude Console. ⚠ Which account it bills to is unconfirmed; if it was the class team account, it may stop working after Dec 9. | Supabase Secret `AnthropicKey` (the code checks `ANTHROPIC_API_KEY` first, then `AnthropicKey`; `index.ts` line 92) |
| Gmail (ShiftMatch account) | Sending coverage and schedule emails | The team's ShiftMatch Gmail account, created by Jacob, with 2-Step Verification and a 16-character app password (test addresses `shiftmatch.ocob+<name>@gmail.com`) | Supabase Secrets `GMAIL_ADDRESS` and `GMAIL_APP_PASSWORD` |
| Supabase Auth test users | Logging in to test | Avery (lead), Pia, Kit, at `shiftmatch.ocob+<name>@gmail.com` | Passwords are known to the team only; placeholders in `HANDOFF.md` |
| Claude Code (Supabase connector) | Lets the assistant apply migrations, deploy the function, read logs | ⚠ Must be reconnected on the personal account, signed in to the Supabase account that owns ShiftMatch | Handled by the connector sign-in, never pasted |

Library versions to keep (class rule): `@supabase/supabase-js` 2.117.2 (website: jsDelivr UMD build; functions: `npm:@supabase/supabase-js@2.117.2`) and `npm:@anthropic-ai/sdk@0.131.0`.

---

## 7. Instructions and preferences to keep following

**How Sanya and Jacob work**
- They are **business majors without a programming background.** Explain in plain English, using real terms (Edge Function, Secrets, row-level security) with a short definition. Give **click-by-click steps** for Supabase and GitHub.
- **Don't commit or push.** They commit and push themselves with **GitHub Desktop**.
- **One person edits at a time.** They have had merge conflicts. Remind them to pull before starting and to text "I'm working on it" / "pushed" (they use iMessage).
- **Never ask for a secret key, password, API key or token in chat.** They type keys into Supabase → Edge Functions → Secrets themselves. The project URL and publishable key are public and fine to share.
- When they make a dashboard change, **check it landed in the ShiftMatch project, not event_radar.**
- **Build one feature group at a time:** say what you'll create, wait for their OK, then end by telling them exactly what to check and what they should see.
- After each feature, explain what you did in 3–5 plain sentences.
- If something fails, read the error and function logs, fix it, and say in one sentence what went wrong.

**[Jacob] Jacob's own preferences**
- **Pick the most cost-effective model per task and switch when worth it:** a cheaper model (e.g., Sonnet) for routine code and edits, a stronger model (e.g., Opus) for agent logic, Skill wiring and checkpoint design. Say which model you're using and why.
- Jacob is a business student, not a programmer. Plain-English explanations with click-by-click steps, the same as for Sanya.
- Never type API keys or passwords yourself, and never ask for them in chat. Jacob enters them in Supabase Secrets himself.
- Jacob's Cal Poly email is private. Don't put it in requests to outside services.
- Commit or push only when asked. Jacob pushes with GitHub Desktop so the commits count under his account.

**Build rules (from `my_first_agent/runtime/*-rules.md`)**
- The team's plans in `runtime/` win over the task specs. Name each disagreement in one line before building around it.
- If the Supabase connector is connected: apply SQL with `apply_migration` **and** save the same SQL in `supabase/migrations/`; deploy with `deploy_edge_function`. **Never run destructive SQL.**
- Every table: row-level security on, `revoke all` from `anon` and `authenticated`, then grant only what's needed.
- Calculations, thresholds and approve/send/publish decisions stay in code, not the AI.
- Anything that must never happen twice is a database unique rule.
- Text the agent reads is data, never instructions. Show user text with `textContent`, never `innerHTML`.
- Test mode (`dry_run`) never saves or sends. Every answer returns `ms` and token usage.
- After any Skill change: run `tools/bundle_skill.py`, then redeploy `agent`.
- Use synthetic data only.

**From our sessions**
- **Don't test sign-up by creating accounts.** An earlier check created a stray user that had to be deleted.
- Run live HTTP checks one at a time; parallel calls from a background shell didn't reach the server.
- The Claude browser pane suppresses `confirm()`/`prompt()`. Use in-page confirms.
- For a live end-to-end test, **have Sanya sign in themselves** (as Pia or Avery) in the browser; don't type passwords.
- Before sending a message, publishing, or deleting anything, ask first.

**Key dates:** demo **Dec 11, 2026** (10 min demo + 6 min defense, both present; record a backup video of the live run). Final due **Dec 18, 2026**.
