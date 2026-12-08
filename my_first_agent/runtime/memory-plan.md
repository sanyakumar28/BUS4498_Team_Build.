# Memory plan

Written in plain words with the BUS 4498 Agent Builder Kit. Our AI assistant designs the files and tables from it, following `runtime/memory-rules.md`. This plan adds to `runtime/hosting-plan.md`; where the two describe the same record differently, ask us which is right.

## What our agent must know or remember

| # | What | Kind | Where it lives | Who can change it | When it expires |
|---|---|---|---|---|---|
| 1 | Scheduling rules: office hours, headcount, how to read the availability sheet, who is eligible to cover a shift, how to rank recommendations, and the 48-hour approval deadline (`context/scheduling-rules.md` and the coverage Skill) | Knowledge it reads | A file only we change | Only the builders | Never |
| 2 | Advisor roster (active status, max weekly hours, team-meeting group), shift requirements, and meeting groups | Knowledge it reads | A table a person keeps current | A business person | When a newer record replaces it |
| 3 | Each term’s availability submissions (filled in by Peer Advisors in the Google Sheet) and the validated availability the agent copies into a Supabase table | Knowledge it reads | A table a person keeps current (the Google Sheet), copied into a Supabase table | A business person | After a date or deadline |
| 4 | Every coverage request, the recommendations shown, the email the requester approved (recipients, text, who approved, when), and who the requester says covered the shift. Read back in later coverage runs so the same person isn't recommended every time | What happened | A table the agent writes | The agent itself | Never |
| 5 | Every draft schedule, the lead’s approval decisions, each escalated case and how it was resolved, and the change log | What happened | A table the agent writes | The agent itself | Never |
| 6 | Lessons from the lead’s draft revisions, how they resolved escalated cases, and why a requester removed a recommended coworker | Lessons it learns | A lessons table the agent writes | The agent, from a trusted outcome | When a person switches it off |

## Lessons it learns

- **It learns from:** When the Peer Advisor lead requests changes to a draft schedule, or resolves an escalated case by correcting an advisor’s availability or assigning someone by hand, and types a reason in the app. Also when a requester removes a recommended coworker before sending and types a reason (for example, "she's at a conference that week").
- **A lesson might say:** A conflict note that says a club meeting “varies weekly” is treated as unavailable for that whole evening until the lead confirms otherwise.
- It learns only from trusted outcomes, never from text in an input. A lesson can add caution, never loosen a rule or approve anything. Each lesson keeps its source and topic; a signed-in reviewer can switch it off; before each run the agent reads only the relevant lessons.

## What must never happen twice

Sending more than one coverage email for the same request. Sending the same schedule notice to an advisor twice. Publishing the same approved draft schedule twice.
