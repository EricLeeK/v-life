import { useQuery } from "@tanstack/react-query";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { useLang } from "@/contexts/LanguageContext";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { CollectionFeedback } from "@/components/concepts/CollectionFeedback";

export function PastTaskSearchResult({ id }: { id: string }) {
  const { isDemo, demoData } = useDemoMode();
  const { t } = useLang();
  const query = useQuery({
    queryKey: ["daily_tasks", "record", id],
    enabled: !isDemo,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("daily_tasks")
        .select("id,task_date,is_completed,todos(title,detail)")
        .eq("id", id)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
  });
  const daily = isDemo
    ? demoData.daily_tasks.find((task) => task.id === id)
    : undefined;
  const record = daily
    ? {
        ...daily,
        todos: demoData.todos.find((todo) => todo.id === daily.todo_id),
      }
    : query.data;
  if (!record)
    return (
      <CollectionFeedback
        loading={!isDemo && query.isLoading}
        error={query.error}
        retry={query.refetch}
      >
        <p>
          {t(
            "这条任务记录已不存在。",
            "This task record is no longer available.",
          )}
        </p>
      </CollectionFeedback>
    );
  return (
    <Card data-search-id={record.id}>
      <CardContent className="p-4">
        <p className="text-xs text-muted-foreground">
          {record.task_date} ·{" "}
          {record.is_completed
            ? t("已完成", "Completed")
            : t("未完成", "Incomplete")}
        </p>
        <p className="font-medium">{record.todos?.title}</p>
        {record.todos?.detail && (
          <p className="text-sm text-muted-foreground">{record.todos.detail}</p>
        )}
      </CardContent>
    </Card>
  );
}
