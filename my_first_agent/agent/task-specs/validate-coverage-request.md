# Validate Coverage Request Task Specification

## Basic Information

- **Task ID:** T5
- **Task name:** Validate Coverage Request
- **Task type:** Verify
- **Task owner:** OCOB Peer Advisor lead

## 1. Task Description

This task starts a coverage run. It confirms that a coverage request is real before ShiftMatch contacts anyone. It applies fixed rules against the published schedule:

- The date falls within the term and the requester has a weekly shift on that weekday at that time in the published term schedule.
- The shift has not started.
- No other open request exists for the same requester, shift, and date.

A request that passes moves to T6. A request that fails is shown back to the requester on the page with the reason. Any text in the optional reason is treated as data: if it tries to instruct the agent, it is flagged and ignored.

## 2. Inputs

### Input 1

- **Input name:** Coverage Request
- **Contents and format:** Form on the ShiftMatch site, filled in by the signed-in requester: a request ID, the requester's name and email, the shift date and start time, an optional reason, and a submission timestamp.
- **Source:** Peer Advisor (ShiftMatch coverage request form)

### Input 2

- **Input name:** Published Schedule
- **Contents and format:** The term's weekly schedule: one row per advisor, weekday, and shift (start and end time).
- **Source:** Published Schedule table in the ShiftMatch Supabase database (written by T8: Publish Schedule Update)

- **If a required input is missing or invalid:** If the form is missing the shift date or time, the request is returned to the requester as invalid. If the Published Schedule cannot be read, the requester sees an error and the failure is logged.

## 3. Outputs

### Output 1

- **Output name:** Validated Coverage Request
- **Contents and format:** Structured record with the request ID, requester email, shift date, start time, end time, status "Valid", and a validation timestamp.
- **Next task or recipient:** T6: Identify Eligible Replacements
- **Complete when:** All four rule checks pass and the record is logged in the Coverage Requests table.

### Output 2

- **Output name:** Request Return Notice
- **Contents and format:** A message on the page with the request ID, status "Returned", and the failed rule in plain language.
- **Next task or recipient:** Requesting Peer Advisor (the run then ends)
- **Complete when:** The message is shown and the request is logged with status "Returned".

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
- **On timeout, exhausted retries, or an error that cannot be retried:** Record status "Schedule unavailable" and tell the requester ShiftMatch can't check the schedule right now.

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
- **On timeout, exhausted retries, or an error that cannot be retried:** Record status "Validation failed" and tell the requester ShiftMatch can't check the request right now.
