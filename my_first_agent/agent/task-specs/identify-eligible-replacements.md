# Identify Eligible Replacements Task Specification

## Basic Information

- **Task ID:** T6
- **Task name:** Identify Eligible Replacements
- **Task type:** Reason
- **Task owner:** OCOB Peer Advisor lead

## 1. Task Description

This task tells the requester who they could ask to cover their shift, and drafts the message to send them. The requester stays responsible for finding coverage; ShiftMatch only recommends and drafts.

First, fixed rules in code decide who is **eligible**. An eligible advisor is:

- Active.
- Not the requester.
- Available for every 30-minute block of the shift in the Validated Availability Table (a `1` or a blank cell, never a busy cell or a hard block from their notes).
- Not already on shift at an overlapping time that week.
- Still within their maximum weekly hours once the shift is added.
- Not in a team meeting at that time on that date.

Then the AI makes a **judgment call**: it ranks the eligible advisors and gives each one a short reason, using:

- Whether they marked the time `1` (wants to work) or left it blank (can work).
- Their soft preferences from their notes (for example "prefers mornings" or "no Fridays").
- Whether they are already on campus (on shift right before or after).
- How many hours they are below their maximum that week.
- Coverage history: who has covered recently, so the same person is not asked every time.

The AI then drafts a short, friendly email asking the top recommendations if they can cover the shift. The draft goes to T7, where the requester approves, edits, or cancels it. Nothing is sent in this task.

## 2. Inputs

### Input 1

- **Input name:** Validated Coverage Request
- **Contents and format:** Structured record with the request ID, requester name and email, shift date, start time, end time, and the optional reason.
- **Source:** T5: Validate Coverage Request

### Input 2

- **Input name:** Validated Availability Table
- **Contents and format:** One row per active advisor, marked preferred, available, or unavailable for each 30-minute block, plus maximum weekly hours, team, and soft preferences from their notes.
- **Source:** Validated Availability table in the ShiftMatch Supabase database (written by T2: Validate Availability Data)

### Input 3

- **Input name:** Published Schedule
- **Contents and format:** The term's weekly schedule: one row per advisor, weekday, and shift, plus team-meeting times.
- **Source:** Published Schedule table in the ShiftMatch Supabase database (written by T8: Publish Schedule Update)

### Input 4

- **Input name:** Coverage History
- **Contents and format:** Earlier coverage requests this term: who was recommended, who was messaged, and who the requester said covered the shift.
- **Source:** Coverage Requests and Coverage Messages tables in the ShiftMatch Supabase database (written by T5 and T7)

- **If a required input is missing or invalid:** If any input cannot be read, the requester sees "ShiftMatch couldn't check the schedule right now; please find coverage directly," and the failure is logged.

## 3. Outputs

### Output 1

- **Output name:** Coverage Recommendations
- **Contents and format:** Ranked list of up to 5 advisors, each with name, email, and a one-sentence reason, plus the list of what the agent checked (rules, history, and lessons used). Also a drafted email addressed to the top 3, which the requester can change.
- **Next task or recipient:** T7: Approve and Send Coverage Message
- **Complete when:** The list contains at least one advisor who meets every eligibility rule.

### Output 2

- **Output name:** No Eligible Replacement Notice
- **Contents and format:** Shown to the requester on the page: the shift, and how many advisors each rule excluded (unavailable, already on shift, over hours, team meeting).
- **Next task or recipient:** The requester (the run ends)
- **Complete when:** The notice is shown and the request is logged with status "No eligible replacement".

## 4. Planned Tools

### Tool 1

- **Tool name:** `find_eligible_advisors`
- **Input:** Validated Coverage Request; Validated Availability Table; Published Schedule
- **Output:** Eligible advisor list, or the counts for the No Eligible Replacement Notice
- **Implementation Route:** Functions/scripts (code in the agent's Edge Function), with read-only database reads
- **Integration approach:** Direct integration (Supabase database, called from the agent's Edge Function)
- **Role in this task:** Applies the eligibility rules. It changes no records.
- **Task timeout:** 1 minute for the whole task
- **Maximum retries:** 2
- **Retry only when:** A database read returns a temporary error. Wait 5 seconds before each retry. The tool is read-only.
- **On timeout, exhausted retries, or an error that cannot be retried:** Show the requester the "couldn't check" message and log status "Matching failed".

### Tool 2

- **Tool name:** `rank_and_draft`
- **Input:** Eligible advisor list; Coverage History; the coverage-recommendation Skill; relevant lessons
- **Output:** Coverage Recommendations
- **Implementation Route:** Web API calls (language-model API)
- **Integration approach:** Direct integration (Anthropic API called from the agent's Edge Function, with the key in Supabase Secrets)
- **Role in this task:** Reads the Skill's instructions, ranks the eligible advisors with a reason for each, and drafts the email. Code then checks that every advisor the AI returned is on the eligible list; anyone else is dropped.
- **Task timeout:** 1 minute for the whole task, shared with Tool 1
- **Maximum retries:** 1
- **Retry only when:** The model call times out or returns an error. The tool sends nothing, so a retry cannot create duplicates.
- **On timeout, exhausted retries, or an error that cannot be retried:** Show the eligible advisors in rule order (fewest hours first) with no AI reasons, and a plain draft from a template, so the requester can still continue.
