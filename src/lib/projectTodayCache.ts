import type { QueryClient } from "@tanstack/react-query";
import type { Tables } from "@/integrations/supabase/types";
import { projectProgress } from "@/components/projects/board-model";

export type ProjectArrangement = { id: string; projectId: string; action: "add" | "remove" | "complete" | "finish" | "reopen" };
type Task = Tables<"project_tasks">;
type Project = Tables<"projects">;
type Card = Pick<Task, "id" | "project_id" | "status" | "today_date"> & { projects?: Pick<Project,"name" | "status"> };

export function updateArrangementCache(client: QueryClient, change: ProjectArrangement, day: string) {
  const { id, projectId, action } = change;
  const boardKey = ["project_tasks", projectId];
  const board = client.getQueryData<Task[]>(boardKey);
  const projects = client.getQueryData<Project[]>(["projects"]);
  const lists = client.getQueriesData<Card[]>({queryKey:["projects"]}).filter(([key]) => key[1] === "warehouse" || key[1] === "today");
  const source = lists.flatMap(([, rows]) => rows ?? []).find(row => row.id === id) ?? board?.find(row => row.id === id);
  if (!source || (action === "add" && source.status === "done") || (["remove","complete"].includes(action) && source.today_date !== day)) return;
  const patch = action === "add" || action === "remove" ? { today_date: action === "add" ? day : null } : { status: action === "reopen" ? "todo" : "done" };
  const updated = { ...source, ...patch };
  const parent = projects?.find(project => project.id === projectId);
  const card = { ...updated, projects: ("projects" in source && source.projects) || parent };
  const undo: Array<() => void> = [];
  for (const [key, rows] of [...lists, [boardKey,board] as const]) {
    if (!rows) continue;
    const old = rows.find(row => row.id === id);
    const belongs = key[1] !== "today" || updated.today_date === key[2];
    if (!old && (!belongs || key[1] !== "today" || !card.projects)) continue;
    const next = old ? (belongs ? rows.map(row => row.id === id ? { ...row, ...patch } : row) : rows.filter(row => row.id !== id)) : [...rows,card];
    client.setQueryData(key,next);
    undo.push(() => client.setQueryData<Card[]>(key, current => {
      if (!current) return current;
      const item = current.find(row => row.id === id);
      if (!item) return old && !belongs ? [...current,old] : current;
      if (("status" in patch && item.status !== patch.status) || ("today_date" in patch && item.today_date !== patch.today_date)) return current;
      if (!old) return current.filter(row => row.id !== id);
      return current.map(row => row.id !== id ? row : {...row,...("status" in patch ? {status:old.status} : {today_date:old.today_date})});
    }));
  }
  if (board && parent && "status" in patch) {
    const progress = projectProgress(client.getQueryData<Task[]>(boardKey) ?? board);
    client.setQueryData<Project[]>(["projects"], rows => rows?.map(row => row.id === projectId ? {...row,progress} : row));
    undo.push(() => client.setQueryData<Project[]>(["projects"], rows => rows?.map(row => row.id === projectId && row.progress === progress ? {...row,progress:parent.progress} : row)));
  }
  return () => undo.forEach(restore => restore());
}
