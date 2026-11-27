import type { QueryClient, QueryKey } from "@tanstack/react-query";

type Row = Record<string, any>;

// Keep the edited fields in the source list and the copies used by today's dashboard.
export async function patchTaskFields(client: QueryClient, id: string, fields: Row, projectId?: string) {
  const prefixes: QueryKey[] = projectId
    ? [["project_tasks",projectId], ["projects","warehouse"], ["projects","today"]]
    : [["todos"], ["daily_tasks"]];
  await Promise.all(prefixes.map(queryKey => client.cancelQueries({queryKey})));
  const undo: Array<() => void> = [];
  for (const prefix of prefixes) {
    for (const [key, rows] of client.getQueriesData<Row[]>({queryKey:prefix})) {
      if (!Array.isArray(rows)) continue;
      const nested = key[0] === "daily_tasks";
      const matches = (row: Row) => nested ? row.todo_id === id && row.todos : row.id === id;
      const old = rows.filter(matches);
      if (!old.length) continue;
      client.setQueryData(key, rows.map(row => !matches(row) ? row : nested
        ? {...row,todos:{...row.todos,...fields}} : {...row,...fields}));
      undo.push(() => client.setQueryData<Row[]>(key, current => current?.map(row => {
        const previous = old.find(item => item.id === row.id);
        if (!previous) return row;
        const value = nested ? row.todos : row;
        if (!value) return row;
        const restored = {...value};
        for (const [name, applied] of Object.entries(fields)) {
          if (value[name] === applied) restored[name] = (nested ? previous.todos : previous)[name];
        }
        return nested ? {...row,todos:restored} : restored;
      })));
    }
  }
  return () => undo.forEach(restore => restore());
}
