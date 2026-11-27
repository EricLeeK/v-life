import { format } from "date-fns";

export const sources = [
  ["ai_sessions", "", "AI 会话", "AI chats", "title updated_at"],
  [
    "ai_messages",
    "",
    "AI 消息",
    "AI messages",
    "content role created_at session_id",
  ],
  [
    "todos",
    "todos",
    "待办",
    "Todos",
    "title detail category importance kind parent_id",
  ],
  [
    "todo_habit_logs",
    "todos",
    "习惯打卡",
    "Habit check-ins",
    "log_date value todo_id",
  ],
  [
    "habit_logs",
    "projects",
    "项目习惯打卡",
    "Project check-ins",
    "log_date task_id",
  ],
  ["daily_tasks", "today", "每日任务", "Daily tasks", "task_date todo_id"],
  ["schedule_events", "schedule", "日程", "Schedule", "title notes start_time"],
  [
    "finance_records",
    "finance",
    "账目",
    "Expenses",
    "name notes category currency amount date",
  ],
  [
    "pantry_items",
    "pantry",
    "食材",
    "Pantry",
    "name notes category quantity expiry_date purchase_date",
  ],
  [
    "belongings_daily",
    "belongings",
    "日用品",
    "Daily goods",
    "name notes category purchase_date",
  ],
  [
    "belongings_durable",
    "belongings",
    "耐用品",
    "Durable goods",
    "name notes category purchase_date purchase_price",
  ],
  [
    "subscriptions",
    "belongings",
    "订阅",
    "Subscriptions",
    "name plan notes category amount currency next_date account url management_url",
  ],
  [
    "subscription_payments",
    "belongings",
    "订阅付款",
    "Subscription payments",
    "paid_on amount currency subscription_id",
  ],
  [
    "calorie_records",
    "calories",
    "饮食记录",
    "Meals",
    "food_name calories meal_type date notes",
  ],
  [
    "projects",
    "projects",
    "项目",
    "Projects",
    "name description category status",
  ],
  [
    "project_tasks",
    "projects",
    "项目任务",
    "Project tasks",
    "title description status type due_date project_id",
  ],
  ["goals", "goals", "目标", "Goals", "title type period_start"],
  ["thoughts", "thoughts", "随想", "Thoughts", "title content tags"],
  ["learning_courses", "learning-notes", "课程", "Courses", "name description"],
  [
    "learning_notes",
    "learning-notes",
    "学习笔记",
    "Learning notes",
    "title content tags note_date course_id",
  ],
  ["weight_records", "weight-loss", "体重", "Weight", "weight date notes"],
  [
    "measurement_records",
    "weight-loss",
    "围度",
    "Measurements",
    "date waist hip chest arm thigh notes",
  ],
  [
    "fortune_readings",
    "fortune/history",
    "占卜记录",
    "Readings",
    "question reading type created_at",
  ],
] as const satisfies readonly (readonly [
  keyof import("@/integrations/supabase/types").Database["public"]["Tables"],
  string,
  string,
  string,
  string,
])[];
export type Source = (typeof sources)[number];
export type SearchRow = Record<string, unknown> & { id: string };
export function contentItem(
  source: Source,
  row: SearchRow,
  english: boolean,
  related?: SearchRow,
) {
  const [table, route, zh, en, fields] = source;
  const group = english ? en : zh;
  const params = new URLSearchParams({ focus: row.id });
  const set = (key: string, value: unknown) => {
    if (value) params.set(key, String(value));
  };
  if (table === "ai_sessions" || table === "ai_messages")
    set("chat", row.session_id ?? row.id);
  if (table === "schedule_events")
    set("date", format(new Date(String(row.start_time)), "yyyy-MM-dd"));
  if (table === "finance_records" || table === "calorie_records")
    set("date", row.date);
  if (table === "projects" || table === "project_tasks")
    set("project", row.project_id ?? row.id);
  if (table === "learning_courses" || table === "learning_notes")
    set("course", row.course_id ?? row.id);
  if (table === "learning_notes") set("note", row.id);
  if (table === "goals") set("periodType", row.type);
  if (table === "todo_habit_logs" || table === "habit_logs") {
    set("habit", row.todo_id ?? row.task_id);
    set("project", related?.project_id);
  }
  if (table === "daily_tasks") set("day", row.task_date);
  set("parent", row.parent_id ?? related?.parent_id);
  if (route === "belongings")
    set(
      "tab",
      table === "belongings_daily"
        ? "daily"
        : table === "belongings_durable"
          ? "durable"
          : "subscriptions",
    );
  set("subscription", row.subscription_id);
  const values = fields
    .split(" ")
    .filter((key) => !key.endsWith("_id"))
    .map((key) => String(row[key] ?? "").trim())
    .filter(Boolean);
  const name = String(related?.title || related?.name || values[0] || group);
  const label = table === "weight_records" ? name + " kg" : name.slice(0, 100);
  const detail = values.filter((value) => value !== label).join(" · ");
  return {
    table,
    // A body preview can serve as the display label for an untitled note.
    // Keep the authored title separate so the preview never earns a title match.
    searchTitle: table === "learning_notes" || table === "thoughts" ? String(row.title ?? "").trim() : name,
    body: String(row.content ?? ""),
    tags: Array.isArray(row.tags) ? row.tags.map(String) : [],
    id: table + "/" + row.id,
    label,
    group,
    description: detail.slice(0, 120),
    keywords: [...values, zh, en],
    href: "/" + route + "?" + params,
  };
}
