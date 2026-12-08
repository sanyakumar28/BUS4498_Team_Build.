# Publish Schedule Update Task Specification

## Basic Information

- **Task ID:** T8
- **Task name:** Publish Schedule Update
- **Task type:** Act
- **Task owner:** OCOB Peer Advisor lead

## 1. Task Description

This task makes approved changes official and tells the people they affect. It handles three kinds of input:

- **Approved term schedule:** The task copies the whole approved draft to the Published Schedule table, refreshes the read-only copy in the shared schedule Google Sheet, and sends one email to every active Peer Advisor announcing that the schedule is published, with the link.
- **Recorded coverage swap:** The task replaces the requester with the replacement the lead recorded on that one shift and emails the requester, the replacement, and the lead.
- **Lead's manual assignment:** The task applies it the same way as a coverage swap.

Each update is logged with its source ID, which is used to check that it was not already applied.

## 2. Inputs

### Input 1

- **Input name:** Approval Decision
- **Contents and format:** Draft ID, the decision "Approve", the lead's name, and a timestamp. The draft itself is read from the Draft Schedule table.
- **Source:** T4: Approve Draft Schedule

### Input 2

- **Input name:** Recorded Coverage Assignment
- **Contents and format:** Request ID, the shift, the requester email, the replacement email, and the time the lead recorded the replacement.
- **Source:** T7: Share Coverage Options

### Input 3

- **Input name:** Manual Assignment
- **Contents and format:** Case ID, the shift, the advisor or advisors to assign or remove, and the lead's name.
- **Source:** T9: Resolve Scheduling Exception

- **If a required input is missing or invalid:** Only one input arrives per run. If it is missing required fields, or if the draft ID does not match the saved draft, nothing is published. The task records status "Publish blocked" and sends the case to T9: Resolve Scheduling Exception.

## 3. Outputs

### Output 1

- **Output name:** Updated Published Schedule
- **Contents and format:** The Published Schedule table showing the new assignments, plus a change-log row with the source ID, the shifts changed, and a timestamp.
- **Next task or recipient:** Published Schedule table in the ShiftMatch Supabase database (read later by T5 and T6)
- **Complete when:** The table shows the change and the change-log row exists for the source ID.

### Output 2

- **Output name:** Schedule Notifications
- **Contents and format:** Emails stating what changed. For a full schedule, one email to every active advisor announces that the schedule is published, with the link to the ShiftMatch app. For a swap or manual change, one email goes to the affected people (for a swap, the requester, the replacement, and the lead) with the shift details and the request or case ID.
- **Next task or recipient:** Every active Peer Advisor for a full schedule, or the affected Peer Advisors and the OCOB Peer Advisor lead where relevant (the run ends successfully)
- **Complete when:** Gmail accepted each email (SMTP reply 250) and returned a message ID, and the sends are logged with the source ID.

## 4. Planned Tools

### Tool 1

- **Tool name:** `publish_schedule_update`
- **Input:** Approval Decision, Recorded Coverage Assignment, or Manual Assignment
- **Output:** Updated Published Schedule
- **Implementation Route:** Database write (Supabase, Published Schedule and Change Log tables), then a Google Sheets API call that refreshes the read-only published copy
- **Integration approach:** Direct integration (Supabase database, plus the Google Sheets API with the Google sign-in kept in Supabase Secrets)
- **Role in this task:** Applies the change to the Published Schedule table and adds a change-log row. For a swap, it first confirms that the requester is still assigned to the shift.
- **Task timeout:** 3 minutes for the whole task
- **Maximum retries:** 1
- **Retry only when:** The write returns HTTP 429 or 5xx. Wait 10 seconds before retrying. Before retrying, check the Change Log for the source ID. If the change is already logged, do not write it again.
- **On timeout, exhausted retries, or an error that cannot be retried:** Record status "Publish failed" with the source ID and send the case to T9: Resolve Scheduling Exception. Do not send notifications for a change that is not confirmed as written.

### Tool 2

- **Tool name:** `send_schedule_notifications`
- **Input:** Updated Published Schedule
- **Output:** Schedule Notifications
- **Implementation Route:** Email sent through Gmail (SMTP on port 465, signed in with an app password)
- **Integration approach:** Direct integration (Gmail SMTP called from the agent's Edge Function; the Gmail address and app password are kept in Supabase Secrets)
- **Role in this task:** Sends the change emails through Gmail (Gmail SMTP, from the team's ShiftMatch Gmail account, with `GMAIL_ADDRESS` and `GMAIL_APP_PASSWORD` from Supabase Secrets) after the publish succeeds. Each send is logged in the database with the source ID and recipient before sending, the returned message ID is stored, and an email already logged for that ID and recipient is never sent again. The emails carry shift details, names, the source ID, and a link to the app.
- **Task timeout:** 3 minutes for the whole task, shared with Tool 1
- **Maximum retries:** 1
- **Retry only when:** Gmail returns a temporary SMTP error (a 4xx reply) or the connection times out. Wait 10 seconds before retrying, and retry only if no send is logged as sent for that source ID and recipient. If it is uncertain whether an email went out, do not resend.
- **On timeout, exhausted retries, or an error that cannot be retried:** Record status "Notification incomplete" with the people who were not emailed, and send the case to T9: Resolve Scheduling Exception so the lead can notify them directly. The schedule change itself stays published.
