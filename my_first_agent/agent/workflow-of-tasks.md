# Workflow of Tasks

## 1. Workflow Goal

This workflow supports the goal in our completed [team charter](https://github.com/sanyakumar28/BUS4498_Team_Build./blob/main/README.md).

## 2. Workflow Trigger

One run starts when ShiftMatch receives either of two requests:

1. Schedule request: the Peer Advisor lead starts a schedule build after the availability submission deadline for the term.
2. Coverage request: a Peer Advisor submits a coverage request on the ShiftMatch site for a shift they are assigned to but cannot work.

## 3. Completion Condition at Runtime

A run ends successfully when the shared shift schedule shows the result, and everyone affected has been notified:

- **Schedule run:** the lead-approved schedule is published in ShiftMatch (visible to every advisor on the Team schedule page, and downloadable in the Google Sheet layout) when every required shift is staffed, every required team-meeting overlap is met, and every Peer Advisor has received a notice that it is published.
- **Coverage run:** the requester has seen ranked recommendations of who could cover, and either approved an email that ShiftMatch sent to the coworkers they chose, or cancelled. The request and send timestamps are recorded as evidence of how fast coverage outreach starts. The term schedule does not change: the requester is responsible for finding coverage, and can later record who covered the shift.

## 4. General Workflow

**Schedule requests.** Each Peer Advisor submits their availability in ShiftMatch before the deadline; the lead sees who has and hasn't submitted. When the lead starts a build, ShiftMatch retrieves all submitted availability for the term (T1) and validates them (T2). It checks that every Peer Advisor has submitted and converts each 30-minute availability grid and its free-text conflicts (classes, work, clubs) into structured available and unavailable time blocks. Using the validated data, ShiftMatch generates a draft schedule (T3) that staffs each shift's required headcount, respects each advisor's hour limits, and keeps overlapping availability for teammates who must meet together. The lead reviews the draft (T4). If the lead approves, ShiftMatch publishes the schedule (T8). If the lead requests changes, the lead's notes are sent back to T3 for a revised draft.

**Coverage requests.** ShiftMatch validates the coverage request (T5) by confirming that the requester has that shift in the term schedule and that it has not already started. It then identifies eligible replacements (T6): Peer Advisors who are available during that shift, are not already on shift, are not in a team meeting, and would not exceed their hour limits. The AI ranks them with a reason for each, using their preferences and who has covered recently, and drafts an email to the top three. The requester reviews the recommendations and the draft (T7) and approves, edits, or cancels it. Only after approval does ShiftMatch email the chosen coworkers, copying the requester, who then arranges the coverage directly. The schedule is not changed.

**Exceptions.** A schedule run stops and sends the case to the lead (T9) when any of the following happens:

- Availability submissions are missing or cannot be interpreted.
- No feasible schedule exists.
- The lead does not decide on a draft within 48 hours.
- A tool fails after its retry limit.

Coverage runs never go to the lead. If no eligible replacement exists or a tool fails, the requester sees the reason on the page and finds coverage directly.

The lead receives a summary of the case: what failed, the task where it stopped, and the relevant data, such as the missing advisors, or the unfilled shifts. After review, the workflow can go one of three ways:

- **Resume:** If the lead enters corrected availability data, the workflow resumes at T2.
- **Manual fix:** If the lead assigns a fix manually, such as hand-picking a replacement, the workflow resumes at T8 to publish it.
- **Stop:** If the lead cannot resolve the case in ShiftMatch, the run stops, and the lead handles it outside the system.

An invalid coverage request (T5) is not escalated. It is shown back to the requester with the reason, and the run ends.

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
    D5 -->|Yes| T7["T7: Approve and Send Coverage Message"]
    D5 -->|No| NONE([Requester told no one is eligible])
    T7 --> D6{"Requester decision?"}
    D6 -->|Approve or edit| SENT([Email sent to chosen coworkers; requester arranges coverage])
    D6 -->|Cancel| CANCEL([Nothing sent; requester handles it])

    T8 --> DONE([Schedule published and confirmations sent])

    T9["T9: Resolve Scheduling Exception"] --> D7{"Lead resolution?"}
    D7 -->|Corrected availability data| T2
    D7 -->|Manual assignment entered| T8
    D7 -->|Cannot resolve in system| STOP([Stopped for lead to handle offline])
```
