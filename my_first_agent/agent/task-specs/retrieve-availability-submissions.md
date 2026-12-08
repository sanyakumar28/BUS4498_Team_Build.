# Retrieve Availability Submissions Task Specification

## Basic Information

- **Task ID:** T1
- **Task name:** Retrieve Availability Submissions
- **Task type:** Retrieve
- **Task owner:** OCOB Peer Advisor lead

## 1. Task Description

This task starts a schedule run. It collects every Peer Advisor availability submission for the term and the current advisor roster so that T2 can check completeness and interpret the data. Retrieval follows a fixed rule. Peer Advisors submit their availability in ShiftMatch (the **My availability** page). The task reads every submitted availability for the term, plus every active advisor on the roster. As a backup, the lead can instead upload the availability Google Sheet exported as CSV, in the same layout. It returns them unchanged and does not interpret or edit them.

## 2. Inputs

### Input 1

- **Input name:** Schedule Request
- **Contents and format:** Structured record with the term name, the availability submission deadline, and the requesting lead's name and email.
- **Source:** OCOB Peer Advisor lead (workflow trigger)

### Input 2

- **Input name:** Availability Submissions
- **Contents and format:** One submission per advisor per term, made in ShiftMatch: a weekly grid of 30-minute blocks (8:00 a.m. to 5:00 p.m., Friday to 3:00 p.m.), each marked want to work, can work, or busy; a preferred hours range; and a free-text note. Only submissions marked Submitted are read; advisors who haven't submitted are listed for the lead. Backup format (CSV upload): one shared availability grid per term, with one column per advisor (the advisor's name is the column header), one row per 30-minute block from 8:00 a.m. to 5:00 p.m. (Friday to 3:00 p.m.), Monday to Friday, then a Preferred Hours row and a free-text Notes row. Each cell is `1` (wants to work), blank (can work, not preferred), or text such as a course code or "work" (busy). See `context/scheduling-rules.md`.
- **Source:** Availability Submissions table in the ShiftMatch Supabase database (written by each advisor on the My availability page), or a CSV the lead uploads

### Input 3

- **Input name:** Advisor Roster
- **Contents and format:** Database table with one row per Peer Advisor: name, email, status (active or inactive), maximum weekly hours, and team-meeting group.
- **Source:** Roster table in the ShiftMatch Supabase database (kept current by the Peer Advisor lead in the app)

- **If a required input is missing or invalid:** If the term is missing from the Schedule Request, the roster cannot be read, or no submissions exist for the term, the task records status "Retrieval failed" with the reason and sends the case to T9: Resolve Scheduling Exception.

## 3. Outputs

### Output 1

- **Output name:** Raw Availability Data
- **Contents and format:** Structured table containing every submission row for the term, unchanged, plus a retrieval timestamp and a row count.
- **Next task or recipient:** T2: Validate Availability Data
- **Complete when:** The table contains every term row in the sheet at retrieval time, and the row count matches the sheet.

### Output 2

- **Output name:** Active Roster List
- **Contents and format:** Structured list of active advisors with name, email, maximum weekly hours, and team-meeting group.
- **Next task or recipient:** T2: Validate Availability Data
- **Complete when:** Every roster row with status "active" is included.

## 4. Planned Tools

### Tool 1

- **Tool name:** `retrieve_availability_submissions`
- **Input:** Schedule Request; Availability Submissions
- **Output:** Raw Availability Data
- **Implementation Route:** Database read (Supabase, read-only)
- **Integration approach:** Direct integration (Supabase database, called from the agent's Edge Function); for the CSV backup, the file is sent from the lead's browser
- **Role in this task:** Reads every submitted availability for the term and returns it as a table with the retrieval timestamp and count. It does not change any submission.
- **Task timeout:** 2 minutes
- **Maximum retries:** 2
- **Retry only when:** The API returns a rate-limit or temporary server error (HTTP 429 or 5xx). Wait 10 seconds before each retry. The tool only reads data, so retries cannot create duplicates.
- **On timeout, exhausted retries, or an error that cannot be retried:** Record status "Retrieval failed" with the error message and the time, and send the case to T9: Resolve Scheduling Exception. Do not pass partial data to T2.

### Tool 2

- **Tool name:** `retrieve_advisor_roster`
- **Input:** Advisor Roster
- **Output:** Active Roster List
- **Implementation Route:** Database read (Supabase, read-only)
- **Integration approach:** Direct integration (Supabase database, called from the agent's Edge Function)
- **Role in this task:** Reads the Roster table and returns the advisors whose status is active.
- **Task timeout:** 2 minutes, shared with Tool 1
- **Maximum retries:** 2
- **Retry only when:** The API returns HTTP 429 or 5xx. Wait 10 seconds before each retry. The tool is read-only, so retries cannot create duplicates.
- **On timeout, exhausted retries, or an error that cannot be retried:** Record status "Retrieval failed" and send the case to T9: Resolve Scheduling Exception.
