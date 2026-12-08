// ShiftMatch term-schedule builder: fixed rules in code (T1 read the sheet, T2 grid -> blocks, T3 draft).
// The AI is used elsewhere only to read free-text notes and the lead's change notes; every
// headcount, hour limit, meeting, and "never" rule below is code.

export const DAY_NAMES = ["", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"];
const toMin = (t: string) => { const [h, m] = t.slice(0, 5).split(":").map(Number); return h * 60 + m; };
export const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
const overlaps = (a1: number, a2: number, b1: number, b2: number) => a1 < b2 && b1 < a2;

// ---------------------------------------------------------------- CSV
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ""; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim()));
}

const cleanName = (s: string) => s.replace(/\(.*?\)|\[.*?\]/g, "").trim();

// "8:00-8:30am", "08:00-08:30", "12:00-12:30pm", "4:30-5:00pm", "8:00-8:50am" -> [startMin, endMin]
export function parseTimeRange(label: string): [number, number] | null {
  const m = label.toLowerCase().replace(/\s/g, "").match(/^(\d{1,2})(?::(\d{2}))?(am|pm)?[-–](\d{1,2})(?::(\d{2}))?(am|pm)?$/);
  if (!m) return null;
  m[2] = m[2] ?? "00"; m[5] = m[5] ?? "00"; // "2:20-3pm"
  const to24 = (h: number, tag?: string) => (tag === "pm" && h < 12 ? h + 12 : tag === "am" && h === 12 ? 0 : h);
  // end time: use its am/pm, or assume office hours (1:00-5:59 without a tag is afternoon)
  const eh = m[6] ? to24(Number(m[4]), m[6]) : (Number(m[4]) < 7 ? Number(m[4]) + 12 : Number(m[4]));
  const b = eh * 60 + Number(m[5]);
  // start time: use its own tag if given; otherwise pick the reading that ends up shortly before the end
  let a: number;
  if (m[3]) a = to24(Number(m[1]), m[3]) * 60 + Number(m[2]);
  else {
    const h = Number(m[1]) % 12;
    const options = [h * 60, (h + 12) * 60].map((x) => x + Number(m[2])).filter((x) => x < b && b - x <= 180);
    a = options.length ? Math.max(...options) : -1;
  }
  return a >= 0 && b > a ? [a, b] : null;
}

type Roster = { id: string; first_name: string; team: string; is_lead: boolean; min_hours: number; max_hours: number };

export function parseAvailabilitySheet(csvText: string, roster: Roster[]) {
  const rows = parseCsv(csvText);
  const byFirst = new Map(roster.map((r) => [r.first_name.toLowerCase(), r]));
  const avail: { advisor_id: string; weekday: number; block_start: string; status: string; raw_cell: string }[] = [];
  const seen = new Set<string>(); const unknown = new Set<string>();
  let day = 0; let cols: (Roster | null)[] = [];
  const prefHours = new Map<string, string>(); const notes = new Map<string, string>();
  for (const r of rows) {
    const first = (r[0] || "").trim();
    const dayIdx = DAY_NAMES.findIndex((d, i) => i > 0 && first.toUpperCase().startsWith(d.toUpperCase()));
    if (dayIdx > 0) {
      day = dayIdx;
      cols = r.slice(1).map((n) => {
        const name = cleanName(n);
        if (!name || /^total/i.test(name)) return null;
        const a = byFirst.get(name.toLowerCase());
        if (!a) unknown.add(name);
        return a ?? null;
      });
      continue;
    }
    if (/^preferred\s*hours/i.test(first)) { r.slice(1).forEach((v, i) => { const a = cols[i]; if (a && v) prefHours.set(a.id, v); }); continue; }
    if (/^notes?\b/i.test(first)) { r.slice(1).forEach((v, i) => { const a = cols[i]; if (a && v) notes.set(a.id, v); }); continue; }
    if (!day) continue;
    const range = parseTimeRange(first);
    if (!range) continue;
    for (let i = 0; i < cols.length; i++) {
      const a = cols[i]; if (!a) continue;
      const raw = (r[i + 1] ?? "").trim();
      const status = raw === "1" ? "preferred" : raw === "" ? "available" : "busy";
      // a row can be longer than 30 minutes (e.g. 8:00-8:50 STAFF): store each 30-minute block it covers
      for (let b = range[0] - (range[0] % 30); b < range[1]; b += 30) {
        avail.push({ advisor_id: a.id, weekday: day, block_start: hhmm(b), status, raw_cell: raw });
      }
      seen.add(a.id);
    }
  }
  // de-duplicate blocks (keep the busiest reading if two rows overlap)
  const rank = { busy: 2, available: 1, preferred: 0 } as Record<string, number>;
  const key = (x: any) => `${x.advisor_id}|${x.weekday}|${x.block_start}`;
  const best = new Map<string, any>();
  for (const x of avail) { const k = key(x); const cur = best.get(k); if (!cur || rank[x.status] > rank[cur.status]) best.set(k, x); }
  const missing = roster.filter((a) => !seen.has(a.id));
  return { availability: [...best.values()], prefHours, notes, missing, unknown: [...unknown] };
}

// "10-15" -> {min:10,max:15}; "15" -> {min:null,max:15}
export function parseHours(s?: string): { min: number | null; max: number | null } {
  const m = (s || "").match(/(\d+(?:\.\d+)?)\s*(?:[-–to]+\s*(\d+(?:\.\d+)?))?/);
  if (!m) return { min: null, max: null };
  return m[2] ? { min: Number(m[1]), max: Number(m[2]) } : { min: null, max: Number(m[1]) };
}

// ---------------------------------------------------------------- the draft
export function slotsFor(day: number): [number, number][] {
  const close = day === 5 ? toMin("15:00") : toMin("17:00");
  const out: [number, number][] = [];
  for (let s = toMin("08:50"); s + 30 < close; s += 30) out.push([s, s + 30]);
  out[out.length - 1][1] = close; // last slot runs to closing
  return out;
}

type Meeting = { team: string; weekday: number; start_time: string; end_time: string };
type Constraint = { advisor_id: string; weekday: number; start: string | null; end: string | null };

export function buildDraft(opts: {
  roster: Roster[]; availability: any[]; hardBlocks: Map<string, any[]>; softPrefs: Map<string, string[]>;
  hours: Map<string, { min: number; max: number }>; meetings: Meeting[]; constraints: Constraint[];
  minHeadcount: { monThu: number; fri: number };
}) {
  const { roster, availability, hardBlocks, softPrefs, hours, meetings, constraints, minHeadcount } = opts;
  const avail = new Map<string, any>(availability.map((b) => [`${b.advisor_id}|${b.weekday}|${toMin(b.block_start)}`, b]));
  const people = roster.filter((r) => [...avail.keys()].some((k) => k.startsWith(r.id + "|")));
  const worked = new Map(people.map((p) => [p.id, 0]));
  const shifts: { advisor_id: string; first_name: string; weekday: number; start: string; end: string }[] = [];
  const gaps: { weekday: number; start: string; end: string; have: number; need: number }[] = [];

  const free = (p: Roster, day: number, s: number, e: number) => {
    for (let b = s - (s % 30); b < e; b += 30) {
      const blk = avail.get(`${p.id}|${day}|${b}`);
      if (!blk) return false;
      if (blk.status === "busy" && !(blk.raw_cell === "STAFF" && s >= toMin("08:50"))) return false;
    }
    if ((hardBlocks.get(p.id) || []).some((h) => h.weekday === day && !h.date && (!h.start || !h.end || overlaps(toMin(h.start), toMin(h.end), s, e)))) return false;
    if (constraints.some((c) => c.advisor_id === p.id && c.weekday === day && (!c.start || !c.end || overlaps(toMin(c.start), toMin(c.end), s, e)))) return false;
    const teams = [p.team, ...(p.is_lead ? ["Leads"] : [])];
    if (meetings.some((m) => teams.includes(m.team) && m.weekday === day && overlaps(toMin(m.start_time), toMin(m.end_time), s, e))) return false;
    return true;
  };
  const preferred = (p: Roster, day: number, s: number, e: number) => {
    for (let b = s - (s % 30); b < e; b += 30) if (avail.get(`${p.id}|${day}|${b}`)?.status !== "preferred") return false;
    return true;
  };
  const dislikesDay = (p: Roster, day: number) => {
    const d = DAY_NAMES[day].toLowerCase();
    return (softPrefs.get(p.id) || []).some((t) => {
      const s = t.toLowerCase();
      const pair = day === 1 || day === 3 ? ["mon/wed", "m/w"] : day === 2 || day === 4 ? ["tues/thurs", "tue/thu", "t/th"] : [];
      return (s.includes(d) || s.includes(d.slice(0, 3)) || pair.some((x) => s.includes(x)))
        && /\b(no|not|avoid|rather not|don'?t|prefer not)\b/.test(s);
    });
  };

  for (let day = 1; day <= 5; day++) {
    const need = day === 5 ? minHeadcount.fri : minHeadcount.monThu;
    const slots = slotsFor(day);
    const active = new Map<string, number>(); const dayHours = new Map<string, number>();
    const can = (p: Roster, s: number, e: number) => {
      const lim = hours.get(p.id)!;
      return free(p, day, s, e) && (worked.get(p.id)! + (e - s) / 60) <= lim.max && ((dayHours.get(p.id) || 0) + (e - s) / 60) <= 8;
    };
    for (let i = 0; i < slots.length; i++) {
      const [s, e] = slots[i];
      for (const [id, st] of [...active]) {
        const p = people.find((x) => x.id === id)!;
        if (!can(p, s, e)) { shifts.push({ advisor_id: id, first_name: p.first_name, weekday: day, start: hhmm(st), end: hhmm(s) }); active.delete(id); }
      }
      while (active.size > need) {
        const [id, st] = [...active].sort((a, b) => a[1] - b[1])[0];
        if (s - st < 120) break;
        const p = people.find((x) => x.id === id)!;
        shifts.push({ advisor_id: id, first_name: p.first_name, weekday: day, start: hhmm(st), end: hhmm(s) }); active.delete(id);
      }
      while (active.size < need) {
        const nxt = slots[i + 1];
        const cands = people.filter((p) => !active.has(p.id) && can(p, s, e) && (!nxt || can(p, nxt[0], nxt[1])));
        if (!cands.length) break;
        cands.sort((a, b) => {
          const la = hours.get(a.id)!, lb = hours.get(b.id)!;
          const ka = [worked.get(a.id)! >= la.min ? 1 : 0, dislikesDay(a, day) ? 1 : 0, preferred(a, day, s, e) ? 0 : 1, worked.get(a.id)! / la.max];
          const kb = [worked.get(b.id)! >= lb.min ? 1 : 0, dislikesDay(b, day) ? 1 : 0, preferred(b, day, s, e) ? 0 : 1, worked.get(b.id)! / lb.max];
          for (let k = 0; k < ka.length; k++) if (ka[k] !== kb[k]) return ka[k] - kb[k];
          return a.first_name.localeCompare(b.first_name);
        });
        active.set(cands[0].id, s);
      }
      for (const id of active.keys()) { worked.set(id, worked.get(id)! + (e - s) / 60); dayHours.set(id, (dayHours.get(id) || 0) + (e - s) / 60); }
      if (active.size < need) gaps.push({ weekday: day, start: hhmm(s), end: hhmm(e), have: active.size, need });
    }
    for (const [id, st] of active) {
      const p = people.find((x) => x.id === id)!;
      shifts.push({ advisor_id: id, first_name: p.first_name, weekday: day, start: hhmm(st), end: hhmm(slots[slots.length - 1][1]) });
    }
  }
  // drop slivers under 30 minutes that can appear when someone becomes unavailable right after starting
  const clean = shifts.filter((x) => toMin(x.end) - toMin(x.start) >= 30).sort((a, b) => a.weekday - b.weekday || toMin(a.start) - toMin(b.start));
  const hoursOut = roster.filter((r) => hours.has(r.id)).map((r) => ({
    advisor_id: r.id, first_name: r.first_name,
    hours: Math.round(clean.filter((x) => x.advisor_id === r.id).reduce((t, x) => t + (toMin(x.end) - toMin(x.start)) / 60, 0) * 10) / 10,
    min: hours.get(r.id)!.min, max: hours.get(r.id)!.max,
  }));
  return { shifts: clean, gaps, hours: hoursOut };
}
