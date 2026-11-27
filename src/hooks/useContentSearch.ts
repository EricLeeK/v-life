import { QueryClientContext } from "@tanstack/react-query";
import { createDesignFortuneReadings } from "@/lib/designPreview";
import { useContext, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { supabase } from "@/integrations/supabase/client";
import { sources, contentItem, type SearchRow } from "@/lib/contentSearch";

type Result = ReturnType<typeof contentItem>;
export function useContentSearch(
  enabled: boolean,
  hidden: readonly string[] | undefined,
  english: boolean,
) {
  const { user } = useAuth();
  const client = useContext(QueryClientContext);
  const { isDemo, demoData, designPreviewState } = useDemoMode();
  const [state, setState] = useState({
    items: [] as Result[],
    loading: false,
    failed: false,
  });
  useEffect(() => {
    if (!enabled || (!user && !isDemo)) return;
    const abort = new AbortController();
    setState({ items: [], loading: true, failed: false });
    const active = sources.filter((s) => !hidden?.includes(s[1].split("/")[0]));
    void Promise.allSettled(
      active.map(async (source) => {
        const [table, , , , fields] = source;
        if (isDemo && (table === "ai_sessions" || table === "ai_messages"))
          return [];
        if (isDemo)
          return table === "fortune_readings"
            ? (client?.getQueryData<SearchRow[]>(["fortune_readings"]) ??
                (createDesignFortuneReadings(
                  designPreviewState,
                ) as unknown as SearchRow[]))
            : (demoData[table] as unknown as SearchRow[]);
        const rows: SearchRow[] = [];
        for (let offset = 0; !abort.signal.aborted; offset += 500) {
          const { data, error } = await supabase
            .from(table)
            .select("id," + fields.replaceAll(" ", ","))
            .order("id")
            .range(offset, offset + 499)
            .abortSignal(abort.signal);
          if (error) throw error;
          rows.push(...(data as unknown as SearchRow[]));
          if (data.length < 500) break;
        }
        return rows;
      }),
    ).then((results) => {
      if (abort.signal.aborted) return;
      const rows = results.map((r) =>
        r.status === "fulfilled" ? r.value : [],
      );
      const lookup = (table: string) =>
        new Map(
          (rows[active.findIndex((s) => s[0] === table)] ?? []).map((r) => [
            r.id,
            r,
          ]),
        );
      const projectTasks = lookup("project_tasks");
      const todos = lookup("todos"),
        subscriptions = lookup("subscriptions");
      const items = rows.flatMap((list, i) =>
        list.map((row) =>
          contentItem(
            active[i],
            row,
            english,
            todos.get(String(row.todo_id)) ??
              subscriptions.get(String(row.subscription_id)) ??
              projectTasks.get(String(row.task_id)),
          ),
        ),
      );
      setState({
        items,
        loading: false,
        failed: results.some((r) => r.status === "rejected"),
      });
    });
    return () => abort.abort();
  }, [
    enabled,
    user?.id,
    isDemo,
    demoData,
    hidden,
    english,
    client,
    designPreviewState,
  ]);
  return state;
}
