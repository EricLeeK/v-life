import { addDays, parseISO } from "date-fns";
import type { QueryClient } from "@tanstack/react-query";

type TimedRow = { id: string; start_time: string; end_time: string };
type Move = Pick<TimedRow, "start_time" | "end_time">;

// A moved event can leave one cached range and enter another.
export function moveCachedEvent(client: QueryClient, id: string, move: Move) {
  const lists = client.getQueriesData<TimedRow[]>({ queryKey: ["schedule"] });
  const source = lists.flatMap(([, rows]) => Array.isArray(rows) ? rows : []).find(row => row.id === id);
  if (!source) return () => {};
  const undo: Array<() => void> = [];
  for (const [key, rows] of lists) {
    if (!Array.isArray(rows)) continue;
    const old = rows.find(row => row.id === id);
    const updated = { ...(old ?? source), ...move };
    let include = Boolean(old);
    const start = Date.parse(move.start_time);
    if (key[1] === "range") include = start < Date.parse(String(key[3])) && Date.parse(move.end_time) > Date.parse(String(key[2]));
    if (key[1] === "today") {
      const day = parseISO(String(key[2]));
      include = start >= day.getTime() && start < addDays(day, 1).getTime();
    }
    if (!include && !old) continue;
    const byTime = (a: TimedRow, b: TimedRow) => Date.parse(a.start_time) - Date.parse(b.start_time);
    const others = rows.filter(row => row.id !== id);
    client.setQueryData(key, include ? [...others, updated].sort(byTime) : others);
    undo.push(() => client.setQueryData<TimedRow[]>(key, current => {
      if (!current) return current;
      const now = current.find(row => row.id === id);
      if (now && (now.start_time !== move.start_time || now.end_time !== move.end_time)) return current;
      const retained = current.filter(row => row.id !== id);
      return old ? [...retained, { ...old, ...now, start_time: old.start_time, end_time: old.end_time }].sort(byTime) : retained;
    }));
  }
  return () => undo.forEach(restore => restore());
}
