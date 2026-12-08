# Approve and Send Coverage Message Task Specification

## Basic Information

- **Task ID:** T7
- **Task name:** Approve and Send Coverage Message
- **Task type:** Act
- **Task owner:** The requesting Peer Advisor

## 1. Task Description

This is the human checkpoint for coverage. Before ShiftMatch emails any coworker, the requester sees who the email will go to, why each person was recommended, and the exact message. The requester can:

- **Approve:** send the message as drafted.
- **Edit:** add or remove recipients (only from the recommended list) or change the wording, then send.
- **Cancel:** send nothing. The requester handles coverage on their own.

When the requester approves, ShiftMatch sends one email from the ShiftMatch account to the chosen coworkers, with the requester copied, so replies go straight to the requester. ShiftMatch does not track replies or change the schedule: the requester is responsible for finding coverage.

Later, the requester can mark who covered the shift (or "no one"). That record is saved and used in future recommendations (coverage history).

## 2. Inputs

### Input 1

- **Input name:** Coverage Recommendations
- **Contents and format:** Ranked list of up to 5 advisors with reasons, and the drafted email addressed to the top 3.
- **Source:** T6: Identify Eligible Replacements

### Input 2

- **Input name:** Requester Decision
- **Contents and format:** Approve, Edit (with the final recipients and wording), or Cancel, clicked on the ShiftMatch site by the signed-in requester.
- **Source:** The requesting Peer Advisor

### Input 3

- **Input name:** Coverage Outcome (optional, later)
- **Contents and format:** The name of the advisor who covered the shift, or "no one".
- **Source:** The requesting Peer Advisor, on the ShiftMatch site

- **If a required input is missing or invalid:** A recipient who is not on the recommended list is refused. An empty message or an empty recipient list cannot be sent.

## 3. Outputs

### Output 1

- **Output name:** Coverage Message
- **Contents and format:** One email from the ShiftMatch account to the approved coworkers, copying the requester, with the shift date and time and the request ID. Logged with the message ID, the final recipients, the final text, who approved it, and when.
- **Next task or recipient:** The chosen coworkers and the requester (the run ends)
- **Complete when:** The email has a logged message ID.

### Output 2

- **Output name:** Coverage History Record
- **Contents and format:** The request ID and who covered the shift (or "no one"), with a timestamp.
- **Next task or recipient:** Coverage Requests table, read by T6 in later coverage runs
- **Complete when:** The outcome is saved.

## 4. Planned Tools

### Tool 1

- **Tool name:** `send_coverage_message`
- **Input:** Coverage Recommendations; Requester Decision
- **Output:** Coverage Message
- **Implementation Route:** Email sent through Gmail (SMTP on port 465, signed in with an app password)
- **Integration approach:** Direct integration (Gmail SMTP called from the agent's Edge Function; the Gmail address and app password are kept in Supabase Secrets as GMAIL_ADDRESS and GMAIL_APP_PASSWORD)
- **Role in this task:** Sends the approved email only after the requester clicks Approve. A unique rule on the request ID allows only one message per request.
- **Task timeout:** 1 minute
- **Maximum retries:** 1
- **Retry only when:** The send returns no message ID. Wait 10 seconds before retrying. Check the Coverage Messages table first; if a message ID is already logged for this request, do not resend.
- **On timeout, exhausted retries, or an error that cannot be retried:** Tell the requester the email was not sent and show them the recipients' emails and the message so they can send it themselves. Log status "Send failed".

### Tool 2

- **Tool name:** `record_coverage_outcome`
- **Input:** Coverage Outcome
- **Output:** Coverage History Record
- **Implementation Route:** Database write (Supabase, Coverage Requests table)
- **Integration approach:** Direct integration (Supabase database, called from the agent's Edge Function)
- **Role in this task:** Saves who covered the shift, so later recommendations can spread requests fairly.
- **Task timeout:** 30 seconds
- **Maximum retries:** 1
- **Retry only when:** The write returns a temporary error. Saving the same outcome twice gives the same result.
- **On timeout, exhausted retries, or an error that cannot be retried:** Tell the requester the outcome was not saved and ask them to try again.
