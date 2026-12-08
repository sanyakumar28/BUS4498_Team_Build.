# Hosting plan

Written in plain words with the BUS 4498 Agent Builder Kit. Our AI assistant turns it into a GitHub Pages website and a Supabase backend, following `runtime/hosting-rules.md`. Where this plan and our task specifications disagree, this plan wins.

## Our project

- GitHub repository: https://github.com/sanyakumar28/BUS4498_Team_Build.
- Our agent’s folder: `my_first_agent` (our plans are in `my_first_agent/runtime/`)
- Supabase project: https://ylhomvixidecvsokkooa.supabase.co (project name: ShiftMatch)
- Owner of the GitHub repository: Sanya Kumar. Jacob Young is a collaborator on it.
- Owner of the Supabase project: Sanya Kumar. Jacob Young is a Developer in the Supabase organization.
- We say “I’m working on it” and “pushed” in: iMessages. One of us works at a time.

## What our agent does

ShiftMatch will automatically generate the OCOB Peer Advisor shift schedule each term by matching submitted availability against shift needs and team-meeting overlap requirements, and, when a Peer Advisor cannot work an assigned shift, will recommend who could cover it and email those coworkers once the requester approves the message. The target is to reduce shift-coverage resolution time from an estimated same-day, multi-hour manual process to under one hour, within one academic term of deployment.

## Our tasks

Use the tasks in our task specifications: `my_first_agent/agent/workflow-of-tasks.md` and `my_first_agent/agent/task-specs/`.

## Who can see or change what

Each Peer Advisor sees the published schedule, their own availability submission, and their own coverage requests. They can change only their own availability (before the deadline), submit coverage requests for their own shifts, and approve, edit, or cancel the coverage email ShiftMatch drafts for them. Only the Peer Advisor lead sees every submission, every draft, and the exceptions queue, and only the lead approves a term schedule, enters a manual fix, or changes the roster, shift requirements, or the agent’s switches.

## Where the agent's records live

Everything the agent writes lives in our Supabase tables: validated availability, draft schedules, the published schedule, coverage requests and coverage messages, approvals, exceptions, the change log, lessons, and settings. The advisor roster and shift requirements are also Supabase tables that the Peer Advisor lead keeps current in the app. Supabase is the source of truth, so the database rules in our permissions plan (one coverage email per request, no duplicate notices, no double-publishing) can block a second copy. Google Sheets is used only for what people fill in (availability) and for a published copy of the schedule.

## External tools and applications

| # | Tool or application | What the agent uses it for | What it does with it | Most sensitive data it touches | How it connects |
|---|---|---|---|---|---|
| 1 | Google Sheets | Reads the availability submissions Peer Advisors fill in through the availability form | Reads from it | Confidential | A sign-in (OAuth) |
| 2 | Google Sheets | Writes a read-only published copy of the lead-approved schedule, after it is published in Supabase | Writes to it | Confidential | A sign-in (OAuth) |
| 3 | Gmail (a ShiftMatch Gmail account) | Sends the coverage email to the coworkers a requester approved, copying the requester; sends approval requests, exception notices, and schedule-change emails to Peer Advisors and the lead, at their Cal Poly email addresses | Sends with it | Internal | An app password for the ShiftMatch Gmail account (in Supabase Secrets) |

## Files people upload

None.
