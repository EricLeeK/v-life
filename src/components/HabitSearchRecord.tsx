import { useQuery } from "@tanstack/react-query";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { useLang } from "@/contexts/LanguageContext";
import { supabase } from "@/integrations/supabase/client";
import { CollectionFeedback } from "@/components/concepts/CollectionFeedback";

type Log = {
  id: string;
  log_date: string;
  value?: number | null;
  broken?: boolean;
};
export function HabitSearchRecord({
  id,
  project = false,
}: {
  id: string;
  project?: boolean;
}) {
  const table = project ? "habit_logs" : "todo_habit_logs";
  const { isDemo, demoData } = useDemoMode();
  const { t } = useLang();
  const query = useQuery({
    queryKey: [table, "record", id],
    enabled: !isDemo,
    queryFn: async () => {
      const { data, error } = await supabase
        .from(table)
        .select("*")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data as Log | null;
    },
  });
  const log: Log | undefined | null = isDemo
    ? demoData[table].find((row) => row.id === id)
    : query.data;
  if (!log)
    return (
      <CollectionFeedback
        loading={!isDemo && query.isLoading}
        error={query.error}
        retry={query.refetch}
      >
        {null}
      </CollectionFeedback>
    );
  return (
    <p data-search-id={id} className="rounded-md px-2 py-1 text-sm">
      {log.log_date} ·{" "}
      {log.broken ? t("中断", "Missed") : t("打卡", "Check-in")}
      {log.value != null && ` · ${log.value}`}
    </p>
  );
}
