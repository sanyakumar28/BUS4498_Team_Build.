# Share Coverage Options Task Specification

## Basic Information

- **Task ID:** T7
- **Task name:** Share Coverage Options
- **Task type:** Act
- **Task owner:** OCOB Peer Advisor lead

## 1. Task Description

This task tells the requester who could take their shift, so they can find coverage quickly. ShiftMatch sends one email, only to the requester. The email lists the eligible advisors from T6, with the shift details and the request ID. The requester then arranges coverage with those advisors themselves. ShiftMatch does not offer the shift to anyone or accept on anyone's behalf.

Once coverage is arranged, the Peer Advisor lead records the replacement in the ShiftMatch app. That record is the human checkpoint: no schedule change happens until the lead records it. If no replacement is recorded by 24 hours before the shift starts, the case goes to the lead as an exception.

## 2. Inputs

### Input 1

- **Input name:** Replacement Candidate List
- **Contents and format:** Ranked list of up to five eligible advisors (name and hours that week), plus the request ID, the requester, and the shift details.
- **Source:** T6: Identify Eligible Replacements

### Input 2

- **Input name:** Lead-Recorded Replacement
- **Contents and format:** The request ID, the replacement advisor the requester arranged, the lead's name, and a timestamp.
- **Source:** Peer Advisor lead (entered in the ShiftMatch app, saved in the Coverage Requests table)

- **If a required input is missing or invalid:** If the candidate list is empty or missing shift details, record status "No options shared" and send the case to T9: Resolve Scheduling Exception. A recorded replacement who is not eligible under the T6 rules (unavailable, already scheduled, or over hours) is refused with the reason, and the lead can record a different advisor or resolve the case in T9.

## 3. Outputs

### Output 1

- **Output name:** Coverage Options Email
- **Contents and format:** One email to the requester (their @calpoly.edu address) that lists the eligible advisors, the shift, and the request ID, with a link to the request in the ShiftMatch app.
- **Next task or recipient:** The requester, who arranges coverage
- **Complete when:** The send is logged in the Coverage Requests table with the request ID, and Gmail accepted the email (SMTP reply 250) and returned a message ID, which is stored.

### Output 2

- **Output name:** Recorded Coverage Assignment
- **Contents and format:** Structured record with the request ID, the shift, the requester, the replacement, the lead who recorded it, the request timestamp, and the recorded timestamp.
- **Next task or recipient:** T8: Publish Schedule Update
- **Complete when:** The lead records an eligible replacement, and the request is closed to further changes.

### Output 3

- **Output name:** Coverage Not Recorded Report
- **Contents and format:** The request ID, the shift, the advisors who were listed, and the time the deadline passed.
- **Next task or recipient:** T9: Resolve Scheduling Exception
- **Complete when:** No replacement is recorded by 24 hours before the shift starts (or by the shift start, for a request made less than 24 hours ahead).

## 4. Planned Tools

### Tool 1

- **Tool name:** `send_coverage_options`
- **Input:** Replacement Candidate List
- **Output:** Coverage Options Email
- **Implementation Route:** Email sent through Gmail (SMTP on port 465, signed in with an app password)
- **Integration approach:** Direct integration (Gmail SMTP called from the agent's Edge Function; the Gmail address and app password are kept in Supabase Secrets)
- **Role in this task:** Logs the send with the request ID and recipient, then emails the requester the list of eligible advisors through Gmail (Gmail SMTP, from the team's ShiftMatch Gmail account, with `GMAIL_ADDRESS` and `GMAIL_APP_PASSWORD` from Supabase Secrets). The email carries only names, the shift, the request ID, and a link; no one's availability details or hours limits. Success is SMTP reply 250, which is stored with the log.
- **Task timeout:** 2 minutes for sending
- **Maximum retries:** 1
- **Retry only when:** Gmail returns a temporary SMTP error (a 4xx reply) or the connection times out. Wait 10 seconds before retrying. An email already logged as sent for this request ID and recipient is never sent again; if it is uncertain whether the email went out, do not resend.
- **On timeout, exhausted retries, or an error that cannot be retried:** Record status "No options shared" and send the case to T9: Resolve Scheduling Exception.

### Tool 2

- **Tool name:** `record_arranged_coverage`
- **Input:** Lead-Recorded Replacement
- **Output:** Recorded Coverage Assignment; Coverage Not Recorded Report
- **Implementation Route:** Database write (Supabase, Coverage Requests table; a unique rule allows only one recorded replacement per request)
- **Integration approach:** Direct integration (Supabase database, called from the agent's Edge Function)
- **Role in this task:** Checks the recorded replacement against the T6 eligibility rules, saves it once, and closes the request so a second replacement is refused. When the deadline passes with nothing recorded, it produces the Coverage Not Recorded Report.
- **Task timeout:** Human deadline of 24 hours before the shift starts
- **Maximum retries:** 1
- **Retry only when:** A write returns HTTP 429 or 5xx. Wait 5 seconds before retrying. Read the request's status first, so a replacement is never recorded twice.
- **On timeout, exhausted retries, or an error that cannot be retried:** On deadline expiry, produce the Coverage Not Recorded Report for T9. If the save cannot be confirmed, record status "Recording uncertain" and send the case to T9 rather than assume coverage.
