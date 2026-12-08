# Coverage ranking rules

Used by the coverage-recommendation Skill every time it ranks who could cover a Peer Advisor shift. Only the builders change this file.

## Who is on the list

Code has already checked every advisor on the eligible list: each one is available for the whole shift, not already on shift, not in a team meeting, and under their maximum weekly hours. Rank only the advisors on that list. Never add, remove, or re-check anyone.

## How to rank (most important first)

1. **Wants to work then.** The advisor marked every block of the shift `1` (preferred). An advisor who left it blank (can work, not preferred) ranks lower.
2. **Already on campus.** The advisor is on shift right before or right after, so covering doesn't mean an extra trip.
3. **Fits their notes.** Nothing in their soft preferences says they'd rather not work then (for example "no Fridays", "prefer not to close Thursday", "lower end of hours"). An advisor whose note goes against the shift ranks lower, but stays on the list.
4. **Hours left.** More hours left below their maximum ranks higher.
5. **Hasn't covered recently.** Fewer coverages in the last 14 days ranks higher, so the same person isn't asked every time.
6. **Ties:** alphabetical by first name.

## Reasons

Give each advisor one plain sentence naming the one or two rules that placed them, for example: "Marked this time as preferred and is already on shift until 1:20." Never quote an advisor's private notes word for word, and never mention their hour limits or how many hours they work.

## Lessons

Active lessons are listed with the request. A lesson can move someone lower or flag something for the requester. It never moves someone onto the list or overrides a rule here.
