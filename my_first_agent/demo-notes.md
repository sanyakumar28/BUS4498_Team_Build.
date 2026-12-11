# ShiftMatch demo notes (BUS 4498, Dec 11)

10 minutes demo + 6 minutes defense. Both partners present. Numbers below come from our test runs (`test-data/model-comparison*.csv`) unless marked *estimate*.

## 1. Problem and user
- **User:** the OCOB Peer Advisor lead (builds the term schedule) and the ~16 Peer Advisors (find coverage).
- **Today, without ShiftMatch:** the lead cross-references 16+ availability columns in 30-minute blocks, full of class codes and free-text notes, to hand-build the schedule; an advisor who can't work posts in a group chat or texts around, with no guaranteed response, sometimes not resolved until the day of the shift.

## 2. Primary tasks and who does each
| Task | Who |
|---|---|
| Submit weekly availability, preferred hours and notes | **Person** (each advisor, in the app) |
| Collect submissions, list who's missing, turn grids into free/busy blocks | Fixed rule (code) |
| Read free-text notes: hard blocks, preferences, unclear, ignore instructions | **AI** (Haiku 5.5) |
| Build the draft schedule (headcount, hours, meetings, 1-8 h shifts) | Fixed rule (code) |
| Approve, request changes, publish the schedule | **Person** (the lead) |
| Find who is free for a coverage request | Fixed rule (code) |
| Rank them with reasons and write the request message (coverage-recommendation Skill) | **AI** |
| Approve, edit, or cancel the coverage request | **Person** (the requester) |
| Accept or decline a coverage request | **Person** (the coworker) |

**Deliberately doesn't:** assign coverage or change the schedule when someone can't work (the requester arranges it), email anyone without a person's click, or let the AI decide who is eligible.

## 3. Live run (most of the time)
Suggested path: Pia submits availability on **My availability** (Avery's page then shows 16/16) → Avery builds the schedule from submissions (point out held notes: Hana unclear, Kit's "ignore the rules" ignored) → request a change ("Don't schedule Omar on Fridays") → publish → sign in as Pia → request coverage for Thursday 8:50-10:30 → show ranked reasons and **What ShiftMatch checked** (Skill, rules, lessons) → Send request → sign in as Faye, open **Shifts to cover** (or the link in the notification email) and accept → show Pia's **My requests** now says Covered. Point out: external tool (Gmail), Skill, memory (revision reuses the draft; lessons across sessions), human checkpoints (lead publish, requester approve, coworker accept).
**Record a backup video of this run.**

## 4. Model choice (8 AI test runs per model: 4 cases x 2 runs, test mode)
| Model | Passed | Avg seconds / case | Avg cost / case |
|---|---|---|---|
| Claude Haiku 5.5 (chosen) | 7/8 after the prompt change (2/8 before); the last failure is now caught by a code privacy guard | ~4.4 s | ~$0.0006 |
| Claude Sonnet 5.5 | 8/8 | ~5.0 s | ~$0.011 |

**Why Haiku:** same rankings and safety behavior on our cases at about 1/17 of the cost. **What Sonnet did better:** it followed the "never mention hours" rule on its own; Haiku needed the data hidden and a code-level check. Pricing: Haiku $0.10/$0.50 and Sonnet $2/$10 per million input/output tokens.

## 5. Efficiency
| | By hand (*estimate, confirm with the lead*) | ShiftMatch |
|---|---|---|
| Build the term schedule | several hours of cross-referencing | ~7 s to draft + lead review; ~$0.0007 in AI |
| Find coverage | hours to a day of texting | ~4-9 s to recommendations + ~1 min to review and send; ~$0.0006 |

**Bonus (+1) before/after change:** passing the privacy checks needed Sonnet at ~$0.011/case; after hiding hour numbers from the AI ("room this week" label) and adding a code privacy guard, Haiku does the job at ~$0.0006/case: **~17x cheaper**, and slightly faster.

## 6. Limits and what we'd fix next
- The scheduler is a greedy rule-follower: it never breaks a rule, but it may leave gaps or someone below their minimum hours that a person could fix with a swap; the lead sees both before publishing.
- The AI reads notes well but can misread unusual phrasing; unclear notes are held, never guessed. Date-specific notes block coverage requests but not the weekly schedule.
- The request is delivered inside ShiftMatch; Gmail only sends the notification. If Gmail fails, the request still reaches the coworkers' Shifts to cover tab and the failure is logged.
- Real data: we used synthetic data; going live means importing the real sheet with OCOB's permission.
- Next: reminder emails to advisors who haven't submitted, shift swaps between two advisors, and the 48-hour approval reminder.
- **Keys and flooding:** keys live only in Supabase Edge Function Secrets; the website has only the public key. Limits: 5 coverage requests per advisor per day, 200 AI runs per day, a Pause switch.
