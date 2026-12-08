# Validate Coverage Request Task Specification

## Basic Information

- **Task ID:** T5
- **Task name:** Validate Coverage Request
- **Task type:** Verify
- **Task owner:** OCOB Peer Advisor lead

## 1. Task Description

This task starts a coverage run. It confirms that a coverage request is real before ShiftMatch contacts anyone. It applies fixed rules against the published schedule:

- The shift exists.
- The requester is assigned to that shift.
- The shift has not started.
- No other open request exists for the same requester and shift.

A request that passes moves to T6. A request that fails is returned to the requester with the reason, in an email to the requester.

## 2. Inputs

### Input 1

- **Input name:** Coverage Request
- **Contents and format:** Form response with a request ID, the requester's name and email, the shift date and start time, an optional reason, and a submission timestamp.
- **Source:** Peer Advisor (ShiftMatch coverage request form)

### Input 2

- **Input name:** Published Schedule
- **Contents and format:** Database table with one row per shift: date, start time, end time, and assigned advisor emails.
- **Source:** Published Schedule table in the ShiftMatch Supabase database (written by T8: Publish Schedule Update)

- **If a required input is missing or invalid:** If the form is missing the shift date or time, the request is returned to the requester as invalid. If the Published Schedule cannot be read, the case goes to T9: Resolve Scheduling Exception.

## 3. Outputs

### Output 1

- **Output name:** Validated Coverage Request
- **Contents and format:** Structured record with the request ID, requester email, shift date, start time, end time, status "Valid", and a validation timestamp.
- **Next task or recipient:** T6: Identify Eligible Replacements
- **Complete when:** All four rule checks pass and the record is logged in the Coverage Requests table.

### Output 2

- **Output name:** Request Return Notice
- **Contents and format:** Email to the requester, with the request ID, the shift date and time, status "Returned", and the failed rule in plain language. The email carries no other advisor's details.
- **Next task or recipient:** Requesting Peer Advisor, by email (the run then ends)
- **Complete when:** Gmail accepted the email (SMTP reply 250) and returned a message ID, and the send is logged with the request ID.

## 4. Planned Tools

### Tool 1

- **Tool name:** `read_published_schedule`
- **Input:** Published Schedule
- **Output:** Published Schedule (rows used in the checks)
- **Implementation Route:** Database read (Supabase, read-only)
- **Integration approach:** Direct integration (Supabase database, called from the agent's Edge Function)
- **Role in this task:** Reads the shift rows for the requested date.
- **Task timeout:** 1 minute for the whole task
- **Maximum retries:** 2
- **Retry only when:** The API returns HTTP 429 or 5xx. Wait 5 seconds before each retry. The tool is read-only.
- **On timeout, exhausted retries, or an error that cannot be retried:** Record status "Schedule unavailable" and send the case to T9: Resolve Scheduling Exception.

### Tool 2

- **Tool name:** `validate_coverage_request`
- **Input:** Coverage Request; Published Schedule
- **Output:** Validated Coverage Request
- **Implementation Route:** Functions/scripts (code in the agent's Edge Function)
- **Integration approach:** Direct integration
- **Role in this task:** Applies the four rule checks and returns "Valid" or "Returned" with the failed rule.
- **Task timeout:** 1 minute for the whole task, shared with the other tools
- **Maximum retries:** 0
- **Retry only when:** Not applicable. The check is deterministic.
- **On timeout, exhausted retries, or an error that cannot be retried:** Record status "Validation failed" and send the case to T9: Resolve Scheduling Exception.

### Tool 3

- **Tool name:** `send_request_return_notice`
- **Input:** Coverage Request (when returned)
- **Output:** Request Return Notice
- **Implementation Route:** Email sent through Gmail (SMTP on port 465, signed in with an app password)
- **Integration approach:** Direct integration (Gmail SMTP called from the agent's Edge Function; the Gmail address and app password are kept in Supabase Secrets)
- **Role in this task:** Emails the requester the reason the request was returned, through Gmail (Gmail SMTP, from the team's ShiftMatch Gmail account, with `GMAIL_ADDRESS` and `GMAIL_APP_PASSWORD` from Supabase Secrets).
- **Task timeout:** 1 minute for the whole task, shared with the other tools
- **Maximum retries:** 1
- **Retry only when:** Gmail returns a temporary SMTP error (a 4xx reply) or the connection times out. Wait 10 seconds before retrying. The send is logged in the database with the request ID and recipient before sending, the returned message ID is stored, and an email already logged for that ID and recipient is never sent again. If it is uncertain whether the email went out, do not resend.
- **On timeout, exhausted retries, or an error that cannot be retried:** Record status "Notice not sent" and send the case to T9: Resolve Scheduling Exception so the lead can tell the requester directly.
