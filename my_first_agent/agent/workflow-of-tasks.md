# Workflow of Tasks

## 1. Workflow Goal

This workflow supports the goal in our completed [team charter](https://github.com/sanyakumar28/BUS4498_Team_Build./blob/main/README.md).

## 2. Workflow Trigger

One run starts when ShiftMatch receives either of two requests:

1. Schedule request: the Peer Advisor lead starts a schedule build after the availability submission deadline for the term.
2. Coverage request: a Peer Advisor submits a coverage request in the ShiftMatch app for a shift they are assigned to but cannot work.

## 3. Completion Condition at Runtime

A run ends successfully when the shared shift schedule shows the result, and everyone affected has been notified:

- **Schedule run:** the lead-approved schedule is published in ShiftMatch, with a read-only copy in the shared schedule Google Sheet, when every required shift is staffed, every required team-meeting overlap is met, and an email announcing that it is published has been sent to every active Peer Advisor.
- **Coverage run:** the shift shows the replacement Peer Advisor's name in the shared schedule, and a confirmation email has been sent to the requester, the replacement, and the lead. The request and recorded timestamps are kept as evidence of resolution time.

## 4. General Workflow

**Schedule requests.** ShiftMatch retrieves all Peer Advisor availability submissions for the term (T1) and validates them (T2). It checks that every Peer Advisor has submitted and converts each 30-minute availability grid and its free-text conflicts (classes, work, clubs) into structured available and unavailable time blocks. Using the validated data, ShiftMatch generates a draft schedule (T3) that staffs each shift's required headcount, respects each advisor's hour limits, and keeps overlapping availability for teammates who must meet together. The lead reviews the draft (T4). If the lead approves, ShiftMatch publishes the schedule (T8). If the lead requests changes, the lead's notes are sent back to T3 for a revised draft.

**Coverage requests.** ShiftMatch validates the coverage request (T5) by confirming that the shift exists, that the requester is assigned to it, and that it has not already started. It then identifies eligible replacements (T6): Peer Advisors who are available during that shift, are not already scheduled, and would not exceed their hour limits. ShiftMatch ranks them and emails the top five to the requester (T7). The requester arranges coverage with those advisors themselves, and the lead records the replacement in the ShiftMatch app. ShiftMatch then updates and publishes the schedule (T8) and emails a confirmation.

**Exceptions.** The workflow stops and sends the case to the lead (T9) when any of the following happens:

- Availability submissions are missing or cannot be interpreted.
- No feasible schedule exists.
- No eligible replacement is found.
- No replacement is recorded by 24 hours before the shift starts.
- A tool fails after its retry limit.

The lead receives a summary of the case: what failed, the task where it stopped, and the relevant data, such as the missing advisors, the unfilled shifts, or the advisors who were listed. After review, the workflow can go one of three ways:

- **Resume:** If the lead enters corrected availability data, the workflow resumes at T2.
- **Manual fix:** If the lead assigns a fix manually, such as hand-picking a replacement, the workflow resumes at T8 to publish it.
- **Stop:** If the lead cannot resolve the case in ShiftMatch, the run stops, and the lead handles it outside the system.

An invalid coverage request (T5) is not escalated. It is returned to the requester with the reason, and the run ends.

## 5. Workflow Diagram

```mermaid
flowchart TD
    START([Request received]) --> R{"Request type?"}

    R -->|Schedule request| T1["T1: Retrieve Availability Submissions"]
    T1 --> T2["T2: Validate Availability Data"]
    T2 --> D1{"All submissions complete and readable?"}
    D1 -->|Yes| T3["T3: Generate Draft Schedule"]
    D1 -->|No| T9
    T3 --> D2{"Feasible schedule found?"}
    D2 -->|Yes| T4["T4: Approve Draft Schedule"]
    D2 -->|No| T9
    T4 --> D3{"Lead decision?"}
    D3 -->|Approved| T8["T8: Publish Schedule Update"]
    D3 -->|Changes requested| T3

    R -->|Coverage request| T5["T5: Validate Coverage Request"]
    T5 --> D4{"Request valid?"}
    D4 -->|No| RETURN([Returned to requester with reason])
    D4 -->|Yes| T6["T6: Identify Eligible Replacements"]
    T6 --> D5{"Eligible replacement found?"}
    D5 -->|Yes| T7["T7: Share Coverage Options"]
    D5 -->|No| T9
    T7 --> D6{"Lead records replacement in time?"}
    D6 -->|Yes| T8
    D6 -->|No| T9

    T8 --> DONE([Schedule published and confirmations sent])

    T9["T9: Resolve Scheduling Exception"] --> D7{"Lead resolution?"}
    D7 -->|Corrected availability data| T2
    D7 -->|Manual assignment entered| T8
    D7 -->|Cannot resolve in system| STOP([Stopped for lead to handle offline])
```
