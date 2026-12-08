# Resolve Scheduling Exception Task Specification

## Basic Information

- **Task ID:** T9
- **Task name:** Resolve Scheduling Exception
- **Task type:** Decide
- **Task owner:** OCOB Peer Advisor lead

## 1. Task Description

This is the human-review task for every case that ShiftMatch cannot finish on its own:

- Missing or unreadable availability
- No feasible schedule
- No eligible replacement
- Coverage not recorded in time (no replacement recorded by 24 hours before the shift starts)
- An overdue approval
- A tool failure

The lead uses judgment and direct contact with advisors to resolve the case, then chooses one of three outcomes:

- **Corrected availability data:** The workflow resumes at T2: Validate Availability Data.
- **Manual assignment:** The workflow resumes at T8: Publish Schedule Update.
- **Cannot resolve in system:** The run stops and the lead handles the case outside ShiftMatch.

## 2. Inputs

### Input 1

- **Input name:** Exception Case
- **Contents and format:** Structured record with the case ID, the source task ID and name, the status code (for example, "No eligible replacement"), the request or draft ID, the time of escalation, and the run type (schedule or coverage).
- **Source:** T1–T8 (whichever task escalated)

### Input 2

- **Input name:** Exception Evidence
- **Contents and format:** The supporting report from the escalating task, such as the Validation Report, the unfilled shifts and failing groups from T3, the No Eligible Replacement Report, the Coverage Not Recorded Report, or an error message.
- **Source:** The escalating task (T1–T8)

- **If a required input is missing or invalid:** If the evidence is missing, the lead still receives the case. The lead looks at the source task's run log in the ShiftMatch Supabase database before deciding.

## 3. Outputs

### Output 1

- **Output name:** Exception Resolution
- **Contents and format:** Structured record with the case ID, the outcome ("Corrected availability data", "Manual assignment", or "Cannot resolve in system"), the lead's notes, the lead's name, and a timestamp.
- **Next task or recipient:** Exceptions table in the ShiftMatch Supabase database (the run record)
- **Complete when:** An outcome is recorded for the case ID.

### Output 2

- **Output name:** Corrected Availability Data
- **Contents and format:** Advisor email, the corrected time blocks or conflict interpretation, and the lead's name. Produced only when that outcome is chosen.
- **Next task or recipient:** T2: Validate Availability Data
- **Complete when:** The corrections are saved and T2 is restarted for the term.

### Output 3

- **Output name:** Manual Assignment
- **Contents and format:** The case ID, the shift, the advisor or advisors to assign or remove, and the lead's name. Produced only when that outcome is chosen.
- **Next task or recipient:** T8: Publish Schedule Update
- **Complete when:** The assignment is saved and passed to T8.

## 4. Planned Tools

### Tool 1

- **Tool name:** `send_exception_notice`
- **Input:** Exception Case; Exception Evidence
- **Output:** None to the workflow (an email to the lead that says a case is waiting, gives the case ID, the case summary and evidence, and a link to the resolution form in the ShiftMatch app, and the case is also logged in the Exceptions table)
- **Implementation Route:** Email sent through Gmail (SMTP on port 465, signed in with an app password) and a database write (Supabase, Exceptions table)
- **Integration approach:** Direct integration (Gmail SMTP called from the agent's Edge Function; the Gmail address and app password are kept in Supabase Secrets)
- **Role in this task:** Emails the lead (Gmail SMTP, from the team's ShiftMatch Gmail account, with `GMAIL_ADDRESS` and `GMAIL_APP_PASSWORD` from Supabase Secrets) that a case is waiting and adds it to the open-exceptions list. Each send is logged in the database with the case ID and recipient before sending, the returned message ID is stored, and an email already logged for that ID and recipient is never sent again. Success is SMTP reply 250. Retry only when Gmail returns a temporary SMTP error (a 4xx reply) or the connection times out. If it is uncertain whether an email went out, do not resend.
- **Task timeout:** Human response deadline of the shift start for coverage cases, and 48 hours for schedule cases
- **Maximum retries:** Not applicable — manual task.
- **Retry only when:** Not applicable
- **On timeout, exhausted retries, or an error that cannot be retried:** If the notice cannot be sent or the deadline passes, mark the case "Overdue" in the Exceptions table and email the Peer Advisor program supervisor (cc'd or in a separate email). The original request stays unresolved and is not marked complete.

### Tool 2

- **Tool name:** `record_exception_resolution`
- **Input:** The lead's resolution form response
- **Output:** Exception Resolution; Corrected Availability Data; Manual Assignment
- **Implementation Route:** Database write (Supabase, Exceptions table)
- **Integration approach:** Direct integration (Supabase database, called from the agent's Edge Function)
- **Role in this task:** Saves the lead's outcome and routes the run: corrected data to T2, a manual assignment to T8, or the case closed as handled offline.
- **Task timeout:** Same human response deadline as Tool 1
- **Maximum retries:** Not applicable — manual task.
- **Retry only when:** Not applicable
- **On timeout, exhausted retries, or an error that cannot be retried:** If the resolution cannot be saved, mark the case "Resolution not saved" and email the lead to re-enter it. Do not route the run onward until the save is confirmed.
