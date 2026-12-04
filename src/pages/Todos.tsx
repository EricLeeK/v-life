import { HabitSearchRecord } from "@/components/HabitSearchRecord";
import { useSearchTarget } from "@/components/SearchFocus";
import { useDelayedBusy } from "@/hooks/useDelayedBusy";
import { getErrorMessage } from "@/lib/errorMessage";
import { ProjectIcon } from "@/components/projects/ProjectIcon";
import { projectCoverAccent } from "@/components/projects/board-model";
import "@/components/projects/project-board.css";
import { CategoryInput } from "@/components/TaskCategoryInput";
import {
  TASK_CATEGORY_COLOR_PRESETS,
  getCategoryFolderColor,
  taskCategories,
  taskCategory,
  useTaskCategoryColors,
} from "@/lib/taskCategories";
import { Paragraph } from "@/components/ui/typography";
import { moduleFigure } from "@/components/concepts/catalog";
import { CollectionFeedback } from "@/components/concepts/CollectionFeedback";
import { useState, useRef, useLayoutEffect } from "react";
import { motion, useReducedMotion } from "motion/react";
import { motionTokens } from "@/lib/motion-tokens";
import { Link, useLocation } from "react-router-dom";
import { AppLayout } from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { InFlowReveal } from "@/components/ui/in-flow-reveal";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import BottomSheet from "@/components/arc/OriginSheet";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { ClipboardList } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Plus,
  Trash2,
  Archive,
  Pencil,
  ChevronDown,
  ChevronRight,
  MoreHorizontal,
  Check,
  AlignLeft,
  X,
  ArchiveRestore,
  Folder,
  Repeat,
  Sliders,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import { SortableList, SortableHandle } from "@/components/sortable/SortableList";
import { CalendarClock, CalendarPlus } from "lucide-react";
import { useWarehouseProjectTasks, useProjectTodayAction } from "@/hooks/useProjectToday";
import { getLocalDateString, useSettings, todoHooks } from "@/hooks/useData";
import { useAuth } from "@/contexts/AuthContext";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { isPersistentKind } from "@/lib/habits";
import { useToast } from "@/hooks/use-toast";
import { useLang } from "@/contexts/LanguageContext";
import { ArcScope } from "@/components/arc/ArcScope";
import SegmentedControl from "@/vendor/uiarc/registry/components/segmented-control/segmented-control";
import ConfirmMorph, { type ConfirmMorphState } from "@/vendor/uiarc/registry/components/confirm-morph/confirm-morph";
import FilterToolbar, { type FilterChip, type FilterField, type FilterOption } from "@/vendor/uiarc/registry/components/filter-toolbar/filter-toolbar";
import InlineEdit from "@/vendor/uiarc/registry/components/inline-edit/inline-edit";

const IMPORTANCE_LEVELS = [
  { key: "紧急", labelEn: "Urgent", variant: "tint-destructive" as const },
  { key: "重要", labelEn: "Important", variant: "tint-accent" as const },
  { key: "普通", labelEn: "Normal", variant: "tint-info" as const },
  { key: "低优先", labelEn: "Low", variant: "tint" as const },
] as const;

const IMPORTANCE_MAP: Record<string, { labelZh: string; labelEn: string; variant: (typeof IMPORTANCE_LEVELS)[number]["variant"] }> = {
  urgent: { labelZh: "紧急", labelEn: "Urgent", variant: "tint-destructive" },
  紧急: { labelZh: "紧急", labelEn: "Urgent", variant: "tint-destructive" },
  important: { labelZh: "重要", labelEn: "Important", variant: "tint-accent" },
  重要: { labelZh: "重要", labelEn: "Important", variant: "tint-accent" },
  normal: { labelZh: "普通", labelEn: "Normal", variant: "tint-info" },
  普通: { labelZh: "普通", labelEn: "Normal", variant: "tint-info" },
  low: { labelZh: "低优先", labelEn: "Low", variant: "tint" },
  低优先: { labelZh: "低优先", labelEn: "Low", variant: "tint" },
};

type WarehouseCard = NonNullable<ReturnType<typeof useWarehouseProjectTasks>["data"]>[number];

const CATEGORY_FILTER_ID = "category";
const COMPLETION_FILTER_ID = "completion";
const ARCHIVE_FILTER_ID = "archive";
const UNCATEGORIZED_FILTER_VALUE = "__uncategorized__";

type AppliedFilter = { id: string; value: string };

const DEFAULT_TODO_CATEGORY = "未分类";
const EMPTY_TODO_FORM = {
  title: "",
  detail: "",
  importance: "普通",
  category: "",
  kind: "once",
  habit_type: "checkin",
  habit_target: "",
  habit_unit: "",
};

export default function TodosPage() {
  const { t } = useLang();
  const reduceMotion = useReducedMotion();
  const { user } = useAuth();
  const { isDemo } = useDemoMode();
  const categoryScope = isDemo ? "demo" : user?.id ?? "anonymous";
  const categoryOrderKey = `vlife-todo-category-order:${categoryScope}`;
  const { colors: categoryColors, setCategoryColor, resetCategoryColors, randomizeCategoryColors } = useTaskCategoryColors(categoryScope);
  const [categorySettingsOpen, setCategorySettingsOpen] = useState(false);
  const [categoryOrder, setCategoryOrder] = useState<string[]>(() => {
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(categoryOrderKey) ?? "[]");
      return Array.isArray(saved) ? saved.filter((value): value is string => typeof value === "string") : [];
    } catch { return []; }
  });
  const reorderCategories = (ids: string[]) => {
    // Keep filtered-out categories in their saved slots.
    let index = 0;
    const next = categoryOrder.map(id => ids.includes(id) ? ids[index++] : id);
    next.push(...ids.filter(id => !next.includes(id)));
    setCategoryOrder(next);
    try { localStorage.setItem(categoryOrderKey, JSON.stringify(next)); } catch { /* Ordering still works for this visit. */ }
  };
  const location = useLocation();
  const cards = useWarehouseProjectTasks();
  const projectWait = useDelayedBusy(Boolean(cards.isLoading));
  const { data: settings } = useSettings();
  const day = getLocalDateString(new Date(), settings?.day_start_hour || 0);
  const changeCard = useProjectTodayAction(day);
  const openCreateFromDashboard = new URLSearchParams(location.search).get("new") === "1";
  const target = useSearchTarget();
  const [filters, setFilters] = useState<AppliedFilter[]>([]);
  const [searchOwner, setSearchOwner] = useState(() =>
    target.get("parent") ?? target.get("habit") ?? target.get("focus")
  );
  const [archivedBatch, setArchivedBatch] = useState<string[]>([]);
  const [archivePending, setArchivePending] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(openCreateFromDashboard);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const deleteLock = useRef(false);
  const [deleteFailure, setDeleteFailure] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<{ id: string; title: string } | null>(null);
  
  // Forms
  const [form, setForm] = useState({ ...EMPTY_TODO_FORM });
  const [editingTodo, setEditingTodo] = useState<any>(null);
  const [editForm, setEditForm] = useState({ ...EMPTY_TODO_FORM, is_paused: false });

  // Subtask Quick Add Inline State
  const [addingSubtaskFor, setAddingSubtaskFor] = useState<string | null>(null);
  const [newSubtaskTitle, setNewSubtaskTitle] = useState("");

  // Subtask Note Modal State
  const [noteEditTodo, setNoteEditTodo] = useState<any>(null);
  const [noteContent, setNoteContent] = useState("");

  // Subtask Reorder Local State
  const [subtaskOrders, setSubtaskOrders] = useState<Record<string, string[]>>({});

  // Category Collapse State
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({});

  // Expanded Tasks State (default ARIS expanded)
  const [expandedTasks, setExpandedTasks] = useState<Record<string, boolean>>({
    "demo-t-ai-04": true,
    ...(target.get("parent") ? {[target.get("parent")!]:true} : {}),
  });

  // Lock element position under mouse cursor upon expand/collapse
  const pendingLockRef = useRef<{ element: HTMLElement; initialTop: number } | null>(null);

  useLayoutEffect(() => {
    if (pendingLockRef.current) {
      const { element, initialTop } = pendingLockRef.current;
      const newTop = element.getBoundingClientRect().top;
      const delta = newTop - initialTop;
      if (Math.abs(delta) > 0.5) {
        window.scrollBy(0, delta);
      }
      pendingLockRef.current = null;
    }
  }, [collapsedCategories, expandedProjects, expandedTasks]);

  const handleCategoryToggleClick = (e: React.MouseEvent, group: string) => {
    const targetEl = e.currentTarget as HTMLElement;
    const initialTop = targetEl.getBoundingClientRect().top;
    pendingLockRef.current = {
      element: targetEl,
      initialTop,
    };
    setCollapsedCategories((prev) => ({
      ...prev,
      [group]: !prev[group],
    }));
  };

  const handleProjectToggleClick = (event: React.MouseEvent<HTMLButtonElement>, id: string) => {
    const element = event.currentTarget;
    pendingLockRef.current = { element, initialTop: element.getBoundingClientRect().top };
    setExpandedProjects(current => ({ ...current, [id]: !current[id] }));
  };

  const handleTaskToggleClick = (e: React.MouseEvent, taskId: string) => {
    const targetEl = (e.currentTarget.closest(".space-y-2") || e.currentTarget) as HTMLElement;
    if (targetEl) {
      const initialTop = targetEl.getBoundingClientRect().top;
      pendingLockRef.current = {
        element: targetEl,
        initialTop,
      };
    }
    setExpandedTasks((prev) => ({
      ...prev,
      [taskId]: !prev[taskId],
    }));
  };

  const { toast } = useToast();

  const { data: todos = [], isLoading, error, refetch } = todoHooks.useList();
  const personalWait = useDelayedBusy(Boolean(isLoading));

  const existingCategories = taskCategories(todos, (cards.data ?? []).map(card => card.projects));

  const createMutation = todoHooks.useCreate();
  const updateMutation = todoHooks.useUpdate();
  const deleteMutation = todoHooks.useDelete();

  // Separate parent and child tasks
  const parentTodos = todos.filter((t: any) => !t.parent_id);
  const childTodos = todos.filter((t: any) => t.parent_id);

  // Resolve the destination from live data before committing the list. After
  // this visit's first match, edits and filters belong entirely to the user.
  if (searchOwner) {
    const owner = parentTodos.find((todo) => todo.id === searchOwner);
    if (owner) {
      setSearchOwner(null);
      if (owner.is_archived) setFilters([{ id: ARCHIVE_FILTER_ID, value: "archived" }]);
    }
  }

  // Filters apply to parent todos before the existing habit pinning and view grouping.
  const categoryFilter = filters.find((filter) => filter.id === CATEGORY_FILTER_ID)?.value;
  const completionFilter = filters.find((filter) => filter.id === COMPLETION_FILTER_ID)?.value;
  const archiveFilter = filters.find((filter) => filter.id === ARCHIVE_FILTER_ID)?.value;
  const projectRows = (cards.data ?? []).filter(card => {
    const archived = card.projects.status === "archived";
    if (archiveFilter !== "all" && archived !== (archiveFilter === "archived")) return false;
    if (categoryFilter && (taskCategory(card.projects.category) === "未分类" ? UNCATEGORIZED_FILTER_VALUE : taskCategory(card.projects.category)) !== categoryFilter) return false;
    if (completionFilter === "completed") return card.status === "done";
    if (completionFilter === "incomplete") return card.status !== "done";
    return true;
  });
  const nonArchivedParents = parentTodos.filter((t: any) => !t.is_archived);
  const hasCompletedNonArchived = nonArchivedParents.some((t: any) => t.is_completed);
  const filteredParents = parentTodos.filter((todo: any) => {
    if (archiveFilter === "archived") {
      if (!todo.is_archived) return false;
    } else if (archiveFilter !== "all" && todo.is_archived) {
      return false;
    }

    if (completionFilter === "completed" && !todo.is_completed) return false;
    if (completionFilter === "incomplete" && todo.is_completed) return false;

    if (categoryFilter) {
      const category = todo.category?.trim() || "";
      const normalizedCategory = category === "" || category === "未分类" || category === "Uncategorized"
        ? UNCATEGORIZED_FILTER_VALUE
        : category;
      if (normalizedCategory !== categoryFilter) return false;
    }

    return true;
  });

  // Importance rank for sorting
  const importanceOrder: Record<string, number> = { "urgent": 0, "紧急": 0, "important": 1, "重要": 1, "normal": 2, "普通": 2, "low": 3, "低优先": 3 };
  const sortedParents = [...filteredParents].sort((a: any, b: any) => {
    if (a.is_archived !== b.is_archived) return a.is_archived ? 1 : -1;
    if (a.is_completed !== b.is_completed) return a.is_completed ? 1 : -1;
    return (importanceOrder[a.importance] ?? 2) - (importanceOrder[b.importance] ?? 2);
  });

  const handleArchiveAllCompleted = async () => {
    const completedIds = nonArchivedParents.filter((todo: any) => todo.is_completed).map((todo: any) => todo.id);
    setArchivePending(true);
    try {
      const results = await Promise.allSettled(
        completedIds.map((id: string) => updateMutation.mutateAsync({ id, is_archived: true })),
      );
      const archivedIds = completedIds.filter((_, index) => results[index].status === "fulfilled");
      setArchivedBatch((current) => [...new Set([...current, ...archivedIds])]);
      const failure = results.find((result): result is PromiseRejectedResult => result.status === "rejected");
      if (failure) throw failure.reason;
    } finally {
      setArchivePending(false);
    }
  };

  const handleRestoreArchivedBatch = async () => {
    const ids = archivedBatch;
    const results = await Promise.allSettled(ids.map((id) => updateMutation.mutateAsync({ id, is_archived: false })));
    const remainingIds = ids.filter((_, index) => results[index].status === "rejected");
    setArchivedBatch(remainingIds);
    const failure = results.find((result): result is PromiseRejectedResult => result.status === "rejected");
    if (failure) throw failure.reason;
  };

  const filterFields: FilterField[] = [
    {
      id: CATEGORY_FILTER_ID,
      label: t("分类", "Category"),
      options: [
        ...existingCategories.map((category): FilterOption => ({ value: category, label: category })),
        { value: UNCATEGORIZED_FILTER_VALUE, label: t("未分类", "Uncategorized") },
      ],
    },
    {
      id: COMPLETION_FILTER_ID,
      label: t("完成状态", "Completion"),
      options: [
        { value: "incomplete", label: t("未完成", "Incomplete") },
        { value: "completed", label: t("已完成", "Completed") },
      ],
    },
    {
      id: ARCHIVE_FILTER_ID,
      label: t("归档状态", "Archive status"),
      options: [
        { value: "active", label: t("未归档", "Not archived") },
        { value: "archived", label: t("已归档", "Archived") },
        { value: "all", label: t("包含已归档", "Include archived") },
      ],
    },
  ];

  const handleAddFilter = (filter: FilterChip, field: FilterField) => {
    const selectedOption = field.options
      .map((option) => typeof option === "string" ? { value: option } : option)
      .find((option) => (option.label ?? option.value) === filter.value);
    if (!selectedOption) return;

    if (filter.id === ARCHIVE_FILTER_ID && selectedOption.value === "active") {
      setFilters((current) => current.filter((entry) => entry.id !== filter.id));
      return;
    }
    setFilters((current) => [
      ...current.filter((entry) => entry.id !== filter.id),
      { id: filter.id, value: selectedOption.value },
    ]);
  };

  const displayFilters: FilterChip[] = filters.map((filter) => {
    const field = filterFields.find((entry) => entry.id === filter.id);
    const option = field?.options
      .map((entry) => typeof entry === "string" ? { value: entry } : entry)
      .find((entry) => entry.value === filter.value);
    return {
      id: filter.id,
      label: field?.label ?? filter.id,
      value: option?.label ?? option?.value ?? filter.value,
    };
  });

  // Project cards join the same category buckets without becoming copied todos.
  const projectEntries = projectRows.map(card => ({
    id: `project:${card.id}`,
    title: card.title,
    category: taskCategory(card.projects.category),
    importance: "普通",
    is_completed: card.status === "done",
    projectCard: card,
  }));
  const grouped: Record<string, any[]> = Object.create(null);
  for (const item of [...sortedParents, ...projectEntries]) {
    const category = taskCategory(item.category);
    (grouped[category] ??= []).push(item);
  }
  const groupedEntries = Object.entries(grouped).sort(([a], [b]) => {
    const aIndex = categoryOrder.indexOf(a), bIndex = categoryOrder.indexOf(b);
    if (aIndex >= 0 || bIndex >= 0) return (aIndex < 0 ? Infinity : aIndex) - (bIndex < 0 ? Infinity : bIndex);
    if (a === "习惯") return -1;
    if (b === "习惯") return 1;
    if (a === "未分类") return 1;
    if (b === "未分类") return -1;
    return a.localeCompare(b);
  });
  for (const [, rows] of groupedEntries) rows.sort((a, b) => Number(a.is_completed) - Number(b.is_completed));

  const handleSaveMainTask = async () => {
    if (!form.title) { toast({ title: t("请填写标题", "Please fill title"), variant: "destructive" }); return; }
    try {
      await createMutation.mutateAsync({
        title: form.title,
        detail: form.detail || null,
        importance: form.importance,
        category: form.kind === "habit" ? "习惯" : (form.category.trim() || DEFAULT_TODO_CATEGORY),
        kind: form.kind,
        habit_type: form.kind === "habit" ? form.habit_type : null,
        habit_target: form.kind === "habit" && (form.habit_type === "count" || form.habit_type === "duration")
          ? Number(form.habit_target) || (form.habit_type === "duration" ? 30 : 1)
          : null,
        habit_unit: form.kind === "habit" ? (form.habit_unit || (form.habit_type === "duration" ? "分钟" : "次")) : null,
        is_paused: false,
        is_completed: false,
        is_archived: false,
      });
      setDialogOpen(false);
      setForm({ ...EMPTY_TODO_FORM });
      toast({ title: t("主任务已添加", "Task added") });
    } catch (e: any) {
      toast({ title: t("保存失败", "Save failed"), description: e.message, variant: "destructive" });
    }
  };

  const handleOpenEdit = (item: any) => {
    setEditingTodo(item);
    setEditForm({
      title: item.title,
      detail: item.detail || "",
      importance: item.importance || "普通",
      category: item.category || "",
      kind: item.kind || "once",
      habit_type: item.habit_type || "checkin",
      habit_target: item.habit_target != null ? String(item.habit_target) : "",
      habit_unit: item.habit_unit || "",
      is_paused: !!item.is_paused,
    });
    setEditDialogOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editForm.title || !editingTodo) { toast({ title: t("请填写标题", "Please fill title"), variant: "destructive" }); return; }
    try {
      await updateMutation.mutateAsync({
        id: editingTodo.id,
        title: editForm.title,
        detail: editForm.detail || null,
        importance: editForm.importance,
        category: editForm.kind === "habit" ? "习惯" : editForm.category,
        kind: editForm.kind,
        habit_type: editForm.kind === "habit" ? editForm.habit_type : null,
        habit_target: editForm.kind === "habit" && (editForm.habit_type === "count" || editForm.habit_type === "duration")
          ? Number(editForm.habit_target) || (editForm.habit_type === "duration" ? 30 : 1)
          : null,
        habit_unit: editForm.kind === "habit" ? (editForm.habit_unit || (editForm.habit_type === "duration" ? "分钟" : "次")) : null,
        is_paused: editForm.is_paused,
      });
      setEditDialogOpen(false);
      setEditingTodo(null);
      toast({ title: t("修改成功", "Updated successfully") });
    } catch (e: any) {
      toast({ title: t("保存失败", "Save failed"), description: e.message, variant: "destructive" });
    }
  };

  const toggleComplete = (item: any) => {
    if (isPersistentKind(item.kind)) return;
    updateMutation.mutate({ id: item.id, is_completed: !item.is_completed });
  };

  const handleAddSubtaskSubmit = async (parentId: string, parentCategory: string, parentImportance: string) => {
    const title = newSubtaskTitle.trim();
    if (!title) return;

    try {
      // Append at the end of the manual order (sort_order 0..n-1 once dragged).
      const siblings = childTodos.filter((t) => t.parent_id === parentId);
      const nextOrder = siblings.reduce((m: number, s) => Math.max(m, s.sort_order ?? 0), -1) + 1;
      await createMutation.mutateAsync({
        title,
        parent_id: parentId,
        category: parentCategory,
        importance: parentImportance,
        is_completed: false,
        is_archived: false,
        sort_order: nextOrder,
      });
      setNewSubtaskTitle("");
      setAddingSubtaskFor(null);
      setExpandedTasks((prev) => ({ ...prev, [parentId]: true }));
      toast({ title: t("子任务已添加", "Subtask added") });
    } catch (e: any) {
      toast({ title: t("添加子任务失败", "Add subtask failed"), description: e.message, variant: "destructive" });
    }
  };

  const handleSaveSubtaskNote = async () => {
    if (!noteEditTodo) return;
    try {
      await updateMutation.mutateAsync({
        id: noteEditTodo.id,
        detail: noteContent.trim() || null,
      });
      setNoteEditTodo(null);
      toast({ title: t("备注已保存", "Note saved") });
    } catch (e: any) {
      toast({ title: t("保存备注失败", "Failed to save note"), description: e.message, variant: "destructive" });
    }
  };

  const persistSubtaskOrder = (parentId: string, orderedIds: string[]) => {
    // Optimistic local override, then re-index the siblings 0..n-1 in the DB.
    setSubtaskOrders((prev) => ({ ...prev, [parentId]: orderedIds }));
    orderedIds.forEach((id, idx) => {
      const sub = childTodos.find((st) => st.id === id);
      if (sub && (sub.sort_order ?? 0) !== idx) {
        updateMutation.mutate({ id, sort_order: idx });
      }
    });
  };

  const renderTodoItem = (item: any, index: number = 0) => {
    const impInfo = IMPORTANCE_MAP[item.importance] || IMPORTANCE_MAP["普通"];
    const impLabel = t(impInfo.labelZh, impInfo.labelEn);
    const rawSubtasks = childTodos.filter((t: any) => t.parent_id === item.id);

    // Base order: manual sort_order first (drag writes 0..n-1), newest tie-break;
    // subtaskOrders is the optimistic override until the refetch lands.
    const base = [...rawSubtasks].sort(
      (a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || b.created_at.localeCompare(a.created_at)
    );
    const orders = subtaskOrders[item.id];
    const itemSubtasks =
      orders && orders.length > 0
        ? [
            ...orders.map((id: string) => base.find((s) => s.id === id)).filter(Boolean),
            ...base.filter((s) => !orders.includes(s.id)),
          ]
        : base;

    const completedSubtasksCount = itemSubtasks.filter((s: any) => s.is_completed).length;
    const totalSubtasksCount = itemSubtasks.length;
    const progressPercent = totalSubtasksCount > 0 ? Math.round((completedSubtasksCount / totalSubtasksCount) * 100) : 0;

    const hasDetailsOrSubtasks = !!item.detail || totalSubtasksCount > 0;
    const isExpanded = !!expandedTasks[item.id];

    return (
      <div key={item.id} data-search-id={item.id} style={{ ['--i' as any]: index }} className="enter-up space-y-2 mb-2.5">
        <div
          data-continuity-origin
          className={`bg-card rounded-lg border border-border transition-all duration-press p-3.5 hover:border-[var(--line-strong)] ${
            item.is_completed ? "opacity-60 bg-muted/40" : ""
          }`}
        >
          <div className="grid grid-cols-[auto_auto_minmax(0,1fr)] items-center gap-x-3">
            {/* Left toggle button: Chevron for tasks with subtasks, Solid Dot for tasks without subtasks */}
            <button
              type="button"
              onClick={(e) => handleTaskToggleClick(e, item.id)}
              aria-expanded={isExpanded}
              aria-label={isExpanded ? t("收起任务详情", "Collapse task") : t("展开任务详情", "Expand task")}
              className="rounded-md text-muted-foreground hover:text-muted-foreground transition-colors cursor-pointer flex items-center justify-center w-5 h-5"
            >
              {totalSubtasksCount > 0 ? (
                isExpanded ? (
                  <ChevronDown className="h-4 w-4 text-cat-blue stroke-[2.5]" />
                ) : (
                  <ChevronRight className="h-4 w-4 stroke-[2]" />
                )
              ) : (
                <span
                  className={`w-1.5 h-1.5 rounded-full transition-all ${
                    isExpanded ? "bg-cat-blue scale-125 shadow-2xs" : "bg-muted-foreground/40 hover:bg-cat-blue"
                  }`}
                />
              )}
            </button>

            {/* Checkbox — not for habits or routines */}
            {isPersistentKind(item.kind) ? (
              <span className="h-5 w-5 rounded-full border-2 border-border bg-muted/40 flex items-center justify-center" aria-hidden="true">
                <Repeat className="h-3 w-3 text-cat-orange" />
              </span>
            ) : (
            <button
              type="button"
              onClick={() => toggleComplete(item)}
              aria-label={item.is_completed ? t("标记为未完成", "Mark incomplete") : t("标记为已完成", "Mark complete")}
              aria-pressed={!!item.is_completed}
              className={`h-5 w-5 rounded-full border-2 transition-all flex items-center justify-center ${
                item.is_completed
                  ? "bg-cat-blue border-cat-blue text-white"
                  : "border-border hover:border-cat-blue bg-card"
              }`}
            >
              {item.is_completed && <Check className="h-3 w-3 stroke-[3]" />}
            </button>
            )}

            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                data-continuity-title
                className={`min-w-0 max-w-full truncate text-left text-sm font-medium text-foreground leading-snug cursor-pointer bg-transparent border-0 p-0 ${
                  item.is_completed ? "line-through text-muted-foreground" : ""
                }`}
                onClick={(e) => handleTaskToggleClick(e, item.id)}
              >
                {item.title}
              </button>

              {/* Right side status & controls (ALWAYS includes Priority Badge at top right) */}
              <div className="flex items-center gap-2 shrink-0 ml-auto">
                {/* Collapsed view mini subtask progress indicator (ONLY if subtasks exist, FIXED width for single & double digits e.g. 4/4 vs 15/99) */}
                {!isExpanded && totalSubtasksCount > 0 && (
                  <div className="flex items-center justify-between w-[86px] shrink-0 mr-1 bg-muted px-2 py-0.5 rounded-md border border-border">
                    <div className="h-1.5 w-9 bg-background rounded-full overflow-hidden shrink-0 hidden sm:block">
                      <div
                        className="h-full bg-cat-yellow rounded-full transition-all duration-md ease-linear"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-medium text-muted-foreground font-mono tabular-nums w-[36px] text-right shrink-0">
                      {completedSubtasksCount}/{totalSubtasksCount}
                    </span>
                  </div>
                )}

                {item.kind === "routine" && (
                  <Badge variant="outline" className="text-xs px-2 py-0.5 rounded-full shrink-0 text-muted-foreground border-border">
                    {t("例行", "Routine")}
                  </Badge>
                )}
                {item.kind === "habit" && item.is_paused && (
                  <Badge variant="outline" className="text-xs px-2 py-0.5 rounded-full shrink-0 text-muted-foreground border-border">
                    {t("已暂停", "Paused")}
                  </Badge>
                )}
                {/* Priority Badge - ALWAYS at top right */}
                <Badge variant={impInfo.variant} className="text-xs px-2.5 py-0.5 rounded-full shrink-0">
                  {impLabel}
                </Badge>

                {/* Action Menu */}
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      aria-label={t("任务操作菜单", "Task actions")}
                      className="p-1 rounded-md text-muted-foreground hover:text-muted-foreground hover:bg-muted/40 transition-colors shrink-0"
                    >
                      <MoreHorizontal className="h-4 w-4" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-36 rounded-lg border border-border shadow-md">
                    {isPersistentKind(item.kind) && (
                      <DropdownMenuItem
                        onClick={() => updateMutation.mutate({ id: item.id, is_paused: !item.is_paused })}
                        className="text-xs cursor-pointer"
                      >
                        {item.is_paused ? t("恢复", "Resume") : t("暂停", "Pause")}
                      </DropdownMenuItem>
                    )}
                    {!isPersistentKind(item.kind) && (
                    <DropdownMenuItem
                      onClick={() => {
                        setAddingSubtaskFor(item.id);
                        setExpandedTasks((prev) => ({ ...prev, [item.id]: true }));
                      }}
                      className="text-xs cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5 mr-2 text-muted-foreground" />
                      {t("添加子任务", "Add Subtask")}
                    </DropdownMenuItem>
                    )}
                    <DropdownMenuItem onClick={() => handleOpenEdit(item)} className="text-xs cursor-pointer">
                      <Pencil className="h-3.5 w-3.5 mr-2 text-muted-foreground" />
                      {t("编辑任务", "Edit Task")}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={() => updateMutation.mutate({ id: item.id, is_archived: !item.is_archived })}
                      className="text-xs cursor-pointer"
                    >
                      {item.is_archived ? (
                        <>
                          <ArchiveRestore className="h-3.5 w-3.5 mr-2 text-muted-foreground" />
                          {t("取消归档", "Unarchive")}
                        </>
                      ) : (
                        <>
                          <Archive className="h-3.5 w-3.5 mr-2 text-muted-foreground" />
                          {t("归档任务", "Archive")}
                        </>
                      )}
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => setPendingDelete({ id: item.id, title: item.title })}
                      className="text-xs text-rose-600 focus:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5 mr-2 text-rose-500" />
                      {t("删除", "Delete")}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>

            {target.get("habit") === item.id && target.get("focus") && <HabitSearchRecord id={target.get("focus")!} />}
            {/* Expanded task details; priority remains at the top right. */}
            <InFlowReveal open={isExpanded} className="col-start-3 min-w-0">
            {isExpanded && (
              <div className="pt-2">
              <div className="flex flex-wrap items-center gap-3 border-t border-border pt-1.5 text-xs text-muted-foreground">
                <div className="w-full text-muted-foreground italic mt-1 bg-muted/40 p-2 rounded-md text-xs">
                  <ArcScope className="block">
                    <InlineEdit
                      value={item.detail ?? ""}
                      label={t("详细说明", "Details")}
                      variant="body"
                      multiline
                      placeholder={t("添加详细说明...", "Add details...")}
                      onSave={async (detail) => updateMutation.mutateAsync({ id: item.id, detail: detail.trim() || null })}
                    />
                  </ArcScope>
                </div>
              </div>
              </div>
            )}
            </InFlowReveal>
          </div>

          {/* Expanded Subtasks Container */}
          <InFlowReveal open={isExpanded}>
          {isExpanded && (
            totalSubtasksCount > 0 ? (
              <div className="bg-muted/40 border border-border rounded-lg p-3.5 mt-3 space-y-3">
                {/* Subtask Section Header */}
                <div className="flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="font-semibold text-foreground">{t("子任务", "Subtasks")}</span>
                    <span className="text-muted-foreground font-medium">{completedSubtasksCount}/{totalSubtasksCount}</span>
                  </div>

                  {/* Progress bar line */}
                  <div className="flex-1 flex items-center max-w-xs sm:max-w-md mx-2">
                    <div className="h-1.5 w-full bg-background rounded-full overflow-hidden">
                      <div
                        className="h-full bg-cat-yellow rounded-full transition-all duration-md ease-linear"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                    <span className="text-[11px] text-muted-foreground font-normal ml-2 shrink-0">{progressPercent}%</span>
                  </div>

                  {/* Add subtask button */}
                  <button
                    type="button"
                    onClick={() => setAddingSubtaskFor(addingSubtaskFor === item.id ? null : item.id)}
                    className="bg-card hover:bg-muted/40 text-foreground border border-border rounded-md px-2.5 min-h-8 text-xs font-medium flex items-center gap-1 shrink-0 transition-colors cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>{t("添加子任务", "Add Subtask")}</span>
                  </button>
                </div>

                {/* Inline Quick Add Subtask Input */}
                {addingSubtaskFor === item.id && (
                  <div className="flex items-center gap-2 p-2 bg-card rounded-lg border border-cat-yellow/50 animate-in fade-in duration-150">
                    <Input
                      value={newSubtaskTitle}
                      onChange={(e) => setNewSubtaskTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleAddSubtaskSubmit(item.id, item.category, item.importance);
                        if (e.key === "Escape") setAddingSubtaskFor(null);
                      }}
                      placeholder={t("输入子任务名称...", "Enter subtask title...")}
                      className="h-8 text-xs bg-card border border-border focus-visible:ring-1 focus-visible:ring-cat-yellow focus-visible:border-cat-yellow flex-1 placeholder:text-muted-foreground"
                      autoFocus
                    />
                    <Button
                      size="sm"
                      onClick={() => handleAddSubtaskSubmit(item.id, item.category, item.importance)}
                      className="h-8 px-3 text-xs"
                    >
                      {t("添加", "Add")}
                    </Button>
                    <button
                      type="button"
                      onClick={() => setAddingSubtaskFor(null)}
                      className="p-1 text-muted-foreground hover:text-muted-foreground rounded-md"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}

                {/* Subtask Items List with Drag & Drop */}
                <SortableList
                  items={itemSubtasks}
                  itemId={(sub) => sub.id}
                  onReorder={(ids) => persistSubtaskOrder(item.id, ids)}
                  className="space-y-2"
                  ariaLabel={t("子任务列表", "Subtasks")}
                  labelItem={(sub) => sub.title}
                  renderItem={(sub) => (
                    <div data-search-id={sub.id}
                      className={`bg-card hover:bg-muted/40 border border-border rounded-md px-3 py-2.5 flex items-center gap-2.5 text-xs text-foreground transition-colors duration-150 ${
                        sub.is_completed ? "opacity-90" : ""
                      }`}
                    >
                      <SortableHandle />

                                {/* Golden/Tan Checkbox when completed matching image */}
                                <button
                                  type="button"
                                  onClick={() => toggleComplete(sub)}
                                  aria-label={sub.is_completed ? t(`标记“${sub.title}”为未完成`, `Mark “${sub.title}” incomplete`) : t(`标记“${sub.title}”为已完成`, `Mark “${sub.title}” complete`)}
                                  className={`h-4 w-4 rounded flex items-center justify-center shrink-0 transition-all ${
                                    sub.is_completed
                                      ? "bg-cat-yellow text-white"
                                      : "border-2 border-border hover:border-cat-yellow bg-card"
                                  }`}
                                >
                                  {sub.is_completed && <Check className="h-3 w-3 stroke-[3]" />}
                                </button>

                                {/* Subtask Title */}
                                <span
                                  className={`flex-1 min-w-0 font-medium text-foreground leading-snug cursor-pointer ${
                                    sub.is_completed ? "text-muted-foreground" : ""
                                  }`}
                                  onClick={() => toggleComplete(sub)}
                                >
                                  {sub.title}
                                </span>

                                {/* Right Subtask Actions */}
                                <div className="flex items-center gap-1.5 shrink-0">
                                  {/* ≡ 备注 Button */}
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setNoteEditTodo(sub);
                                      setNoteContent(sub.detail || "");
                                    }}
                                    className={`px-2 py-0.5 rounded flex items-center gap-1 font-medium text-[11px] transition-colors cursor-pointer ${
                                      sub.detail
                                        ? "bg-muted text-foreground hover:bg-muted/80"
                                        : "bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground"
                                    }`}
                                  >
                                    <AlignLeft className="h-3 w-3 text-muted-foreground" />
                                    <span>{t("备注", "Note")}</span>
                                  </button>

                                  {/* Subtask Three-dots menu */}
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild>
                                      <button
                                        type="button"
                                        className="p-1 rounded-md text-muted-foreground hover:text-muted-foreground hover:bg-muted/40 transition-colors"
                                        aria-label={t(`子任务“${sub.title}”操作菜单`, `Actions for subtask “${sub.title}”`)}
                                      >
                                        <MoreHorizontal className="h-3.5 w-3.5" />
                                      </button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end" className="w-32 rounded-lg border border-border shadow-md">
                                      <DropdownMenuItem
                                        onClick={() => {
                                          setNoteEditTodo(sub);
                                          setNoteContent(sub.detail || "");
                                        }}
                                        className="text-xs cursor-pointer"
                                      >
                                        <Pencil className="h-3.5 w-3.5 mr-2 text-muted-foreground" />
                                        {t("编辑备注", "Edit Note")}
                                      </DropdownMenuItem>
                                      <DropdownMenuSeparator />
                                      <DropdownMenuItem
                                        onClick={() => setPendingDelete({ id: sub.id, title: sub.title })}
                                        className="text-xs text-rose-600 focus:text-rose-600 cursor-pointer"
                                      >
                                        <Trash2 className="h-3.5 w-3.5 mr-2 text-rose-500" />
                                        {t("删除", "Delete")}
                                      </DropdownMenuItem>
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                </div>
                              </div>
                            )}
                />

              </div>
            ) : (
              /* Slim, low-height compact row for tasks without subtasks */
              <div className="bg-muted/40 border border-border rounded-lg p-2 mt-2.5 flex items-center gap-2 animate-in fade-in duration-150">
                <Input
                  value={addingSubtaskFor === item.id ? newSubtaskTitle : ""}
                  onChange={(e) => {
                    setAddingSubtaskFor(item.id);
                    setNewSubtaskTitle(e.target.value);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") handleAddSubtaskSubmit(item.id, item.category, item.importance);
                  }}
                  placeholder={t("添加首个子任务...", "Add subtask...")}
                  className="h-7 text-xs bg-card border border-border focus-visible:ring-1 focus-visible:ring-cat-yellow focus-visible:border-cat-yellow flex-1 placeholder:text-muted-foreground"
                />
                <Button
                  size="sm"
                  onClick={() => handleAddSubtaskSubmit(item.id, item.category, item.importance)}
                  className="h-7 px-3 text-xs shrink-0 flex items-center gap-1"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{t("添加", "Add")}</span>
                </Button>
              </div>
            )
          )}
          </InFlowReveal>
        </div>
      </div>
    );
  };

  const addTaskForm = (
    <div className="space-y-4">
      <div>
        <Label htmlFor="todo-title" className="text-xs font-medium text-foreground">{t("任务标题", "Task Title")} *</Label>
        <Input
          id="todo-title"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          placeholder={t("例如：预约下周体检", "e.g. Book a checkup")}
          className="mt-1 h-9 text-sm"
        />
      </div>
      <div>
        <Label htmlFor="todo-detail" className="text-xs font-medium text-foreground">{t("详细说明", "Details")}</Label>
        <Input
          id="todo-detail"
          value={form.detail}
          onChange={(e) => setForm({ ...form, detail: e.target.value })}
          placeholder={t("例如：下班路上顺便处理", "e.g. Handle it on the way home")}
          className="mt-1 h-9 text-sm"
        />
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs font-medium text-foreground">{t("种类", "Kind")}</Label>
        <div>
          <ArcScope>
            <SegmentedControl
              label={t("种类", "Kind")}
              value={form.kind}
              onValueChange={(kind) => {
                setForm({
                  ...form,
                  kind,
                  category: kind === "habit" ? "习惯" : form.category === "习惯" ? "" : form.category,
                });
              }}
              options={[
                { value: "once", label: t("一次性", "Once") },
                { value: "routine", label: t("例行", "Routine") },
                { value: "habit", label: t("习惯", "Habit") },
              ]}
            />
          </ArcScope>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="todo-importance" className="text-xs font-medium text-foreground">{t("重要性", "Priority")}</Label>
          <select
            id="todo-importance"
            value={form.importance}
            onChange={(e) => setForm({ ...form, importance: e.target.value })}
            className="native-select mt-1 block w-full rounded-md border border-border bg-card px-3 text-base text-foreground"
          >
            {IMPORTANCE_LEVELS.map((l) => (
              <option key={l.key} value={l.key}>
                {l.key} ({l.labelEn})
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="todo-category" className="text-xs font-medium text-foreground">{t("分类", "Category")}</Label>
          <CategoryInput
            id="todo-category"
            value={form.category}
            onChange={(v) => setForm({ ...form, category: v })}
            existingCategories={existingCategories}
            placeholder={t("例如：生活", "e.g. Life")}
          />
        </div>
      </div>
      {form.kind === "habit" && (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label className="text-xs font-medium text-foreground">{t("形态", "Type")}</Label>
            <div>
              <ArcScope>
                <SegmentedControl
                  label={t("形态", "Type")}
                  value={form.habit_type}
                  onValueChange={(habit_type) => setForm({ ...form, habit_type })}
                  options={[
                    { value: "checkin", label: t("打卡", "Check-in") },
                    { value: "count", label: t("计数", "Count") },
                    { value: "duration", label: t("时长", "Duration") },
                    { value: "avoidance", label: t("克制", "Avoidance") },
                  ]}
                />
              </ArcScope>
            </div>
          </div>
          {(form.habit_type === "count" || form.habit_type === "duration") && (
            <div>
              <Label htmlFor="todo-habit-target" className="text-xs font-medium text-foreground">{t("目标", "Target")}</Label>
              <Input
                id="todo-habit-target"
                value={form.habit_target}
                onChange={(e) => setForm({ ...form, habit_target: e.target.value })}
                placeholder={form.habit_type === "duration" ? "30" : "8"}
                className="mt-1 h-9 text-sm"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );

  const editTaskForm = (
    <div className="space-y-4">
      <div>
        <Label htmlFor="edit-title" className="text-xs font-medium text-foreground">{t("任务标题", "Task Title")} *</Label>
        <Input
          id="edit-title"
          data-continuity-title
          value={editForm.title}
          onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
          className="mt-1 h-9 text-sm"
        />
      </div>
      <div>
        <Label htmlFor="edit-detail" className="text-xs font-medium text-foreground">{t("详细说明", "Details")}</Label>
        <Input
          id="edit-detail"
          value={editForm.detail}
          onChange={(e) => setEditForm({ ...editForm, detail: e.target.value })}
          className="mt-1 h-9 text-sm"
        />
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs font-medium text-foreground">{t("种类", "Kind")}</Label>
        <div>
          <ArcScope>
            <SegmentedControl
              label={t("种类", "Kind")}
              value={editForm.kind}
              onValueChange={(kind) => setEditForm({ ...editForm, kind })}
              options={[
                { value: "once", label: t("一次性", "Once") },
                { value: "routine", label: t("例行", "Routine") },
                { value: "habit", label: t("习惯", "Habit") },
              ]}
            />
          </ArcScope>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <Label htmlFor="edit-importance" className="text-xs font-medium text-foreground">{t("重要性", "Priority")}</Label>
          <select
            id="edit-importance"
            value={editForm.importance}
            onChange={(e) => setEditForm({ ...editForm, importance: e.target.value })}
            className="native-select mt-1 block w-full rounded-md border border-border bg-card px-3 text-base text-foreground"
          >
            {IMPORTANCE_LEVELS.map((l) => (
              <option key={l.key} value={l.key}>
                {l.key} ({l.labelEn})
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="edit-category" className="text-xs font-medium text-foreground">{t("分类", "Category")}</Label>
          <CategoryInput
            id="edit-category"
            value={editForm.category}
            onChange={(v) => setEditForm({ ...editForm, category: v })}
            existingCategories={existingCategories}
          />
        </div>
      </div>
    </div>
  );

  const renderProjectGroup = (projectCards: WarehouseCard[]) => {
    const project = projectCards[0].projects;
    const projectId = projectCards[0].project_id;
    const collapsed = !expandedProjects[projectId];
    const completed = projectCards.filter(card => card.status === "done").length;
    return (
      <section className="warehouse-project-group mb-2.5" aria-label={t(`来自项目 · ${project.name}`, `From project · ${project.name}`)}>
        <button type="button" className="warehouse-project-head"
          aria-expanded={!collapsed} aria-controls={`warehouse-project-${projectId}`}
          aria-label={t(`${collapsed ? "展开" : "收起"}项目: ${project.name}`, `${collapsed ? "Expand" : "Collapse"} project: ${project.name}`)}
          onClick={event => handleProjectToggleClick(event, projectId)}>
          {project.cover_preset !== "none" && <div className="project-cover" data-preset={projectCoverAccent(projectId, project.cover_preset)} aria-hidden="true" />}
          <ChevronDown size={14} className="warehouse-project-chevron" style={{ transform: collapsed ? "rotate(-90deg)" : undefined }} />
          <ProjectIcon name={project.name} svg={project.icon_svg} />
          <span className="warehouse-project-name">{project.name}</span>
          <span className="warehouse-project-label">{t("项目", "Project")}</span>
          <span className="warehouse-project-count" title={t(`已完成 ${completed} 项，共 ${projectCards.length} 项`, `${completed} completed out of ${projectCards.length}`)}>{completed}/{projectCards.length}</span>
        </button>
        <div id={`warehouse-project-${projectId}`} className="warehouse-project-list" data-collapsed={collapsed || undefined} inert={collapsed || undefined}>
          <div>
            {projectCards.map(card => {
              const done = card.status === "done";
              const arranged = card.today_date === day;
              const pending = changeCard.isPending && changeCard.variables?.id === card.id;
              const identity = { id: card.id, projectId };
              return (
                <div key={card.id} data-project-task={card.id} className="warehouse-project-row">
                  <button type="button" disabled={pending}
                    aria-label={t(`${done ? "重新打开" : "完成"}${card.title}`, `${done ? "Reopen" : "Complete"} ${card.title}`)}
                    aria-pressed={done}
                    className={`warehouse-project-check ${done ? "is-complete" : ""}`}
                    onClick={() => changeCard.mutate({ ...identity, action: done ? "reopen" : "finish" })}>
                    {done && <Check size={11} strokeWidth={3} />}
                  </button>
                  <span className={`warehouse-project-task-title ${done ? "is-complete" : ""}`}>{card.title}</span>
                  <div className="warehouse-row-actions flex shrink-0 items-center gap-1 text-muted-foreground">
                    {!done && <Button size="icon" variant="ghost" className="h-8 w-8" disabled={arranged || pending}
                      title={arranged ? t("已加入今天", "On today") : t("加入今天", "Add to today")}
                      aria-label={t(`加入今天：${card.title}`, `Add to today: ${card.title}`)}
                      onClick={() => changeCard.mutate({ ...identity, action: "add" })}>{arranged ? <Check size={14} /> : <CalendarPlus size={14} />}</Button>}
                    {!done && <Button size="icon" variant="ghost" className="h-8 w-8" asChild>
                      <Link to="/schedule?new=1" state={{ source: { kind: "project", id: card.id, title: card.title, label: project.name } }}
                        title={t("安排时间", "Schedule time")} aria-label={t(`安排时间：${card.title}`, `Schedule time: ${card.title}`)}><CalendarClock size={14} /></Link>
                    </Button>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    );
  };

  const subtaskNoteForm = (
    <div className="space-y-3">
      <Paragraph className="text-xs text-muted-foreground font-medium line-clamp-2 bg-muted/40 p-2 rounded-md border border-border">
        {noteEditTodo?.title}
      </Paragraph>
      <div>
        <Label htmlFor="subtask-note" className="text-xs text-muted-foreground font-medium">{t("备注详情 / 说明", "Note details")}</Label>
        <textarea
          id="subtask-note"
          value={noteContent}
          onChange={(e) => setNoteContent(e.target.value)}
          placeholder={t("输入备注内容或补充说明...", "Add a note or extra context...")}
          rows={4}
          className="mt-1 w-full rounded-md border border-border bg-muted/40 p-2.5 text-sm text-foreground focus:bg-card focus:border-cat-yellow focus:outline-none focus:ring-1 focus:ring-cat-yellow"
        />
      </div>
      <div className="flex gap-2 justify-end pt-1">
        <Button variant="outline" size="sm" onClick={() => setNoteEditTodo(null)} className="h-8 text-xs">
          {t("取消", "Cancel")}
        </Button>
        <Button size="sm" onClick={handleSaveSubtaskNote} className="h-8 text-xs px-4">
          {t("保存备注", "Save Note")}
        </Button>
      </div>
    </div>
  );

  return (
    <AppLayout title={t("代办仓库", "Task Library")} description={t("个人待办和项目任务，都在这里。", "Your personal to-dos and project tasks, together.")} concept={todos.length > 0 ? moduleFigure.todos : undefined}>
      <div className="space-y-5 max-w-6xl mx-auto">
        {/* Top Control Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-card p-2 rounded-lg border border-border">
          <div className="min-w-0 flex-1">
            <ArcScope className="flex flex-wrap items-center gap-2">
              <div className="todo-filter-fit">
              <FilterToolbar
                filters={displayFilters}
                onRemove={(id) => setFilters((current) => current.filter((filter) => filter.id !== id))}
                onClearAll={() => setFilters([])}
                label={t("任务筛选", "Task filters")}
                addFilter={{ fields: filterFields, onAdd: handleAddFilter, label: t("添加筛选", "Add filter"), align: "start" }}
              />
              </div>
              {(hasCompletedNonArchived || archivedBatch.length > 0 || archivePending) && (
                <ConfirmMorph
  className="confirm-quiet"
                  icon={<Archive className="h-4 w-4" />}
                  label={t("归档已完成", "Archive completed")}
                  prompt={t("归档所有已完成任务？", "Archive all completed tasks?")}
                  confirmLabel={t("确认归档", "Archive")}
                  cancelLabel={t("取消", "Cancel")}
                  pendingLabel={t("正在归档…", "Archiving…")}
                  doneLabel={t("归档完成", "Archived")}
                  errorLabel={t("归档失败", "Archive failed")}
                  retryLabel={t("重试", "Retry")}
                  undoLabel={t("撤销归档", "Undo archive")}
                  undoingLabel={t("正在撤销…", "Undoing…")}
                  tone="neutral"
                  onConfirm={handleArchiveAllCompleted}
                  onUndo={archivedBatch.length > 0 ? handleRestoreArchivedBatch : undefined}
                  onStateChange={(state: ConfirmMorphState) => {
                    if (state === "confirming") setArchivedBatch([]);
                  }}
                />
              )}
            </ArcScope>
          </div>

          {/* Right Action Buttons */}
          <div className="flex items-center gap-2 ml-auto">
            <Button
              variant="outline"
              onClick={() => setCategorySettingsOpen(true)}
              className="h-9"
            >
              <Sliders className="h-4 w-4" />
              <span>{t("分类设置", "Categories")}</span>
            </Button>
            <Button
              onClick={() => setDialogOpen(true)}
              className="h-9"
            >
              <Plus className="h-4 w-4" />
              <span>{t("添加主任务", "Add To-Do")}</span>
            </Button>
          </div>
        </div>

        {projectWait && <CollectionFeedback loading>{null}</CollectionFeedback>}
        {(personalWait || error) && <CollectionFeedback loading={personalWait && !error} error={error} retry={refetch}>{null}</CollectionFeedback>}
        {cards.error && <div role="alert" className="flex items-center gap-2 text-sm text-muted-foreground">
          {t("暂时无法读取项目任务", "Project tasks unavailable")}
          <Button variant="ghost" size="sm" onClick={() => void cards.refetch()}>{t("重试", "Retry")}</Button>
        </div>}
        {/* Task List Grouped */}
        {groupedEntries.length === 0 && projectRows.length === 0 && !isLoading && !personalWait && !error && !cards.isLoading && !projectWait && !cards.error ? (
          <CollectionFeedback loading={isLoading} error={error} retry={refetch}>
            <EmptyState figure={moduleFigure.todos}
              title={filters.length > 0 ? t("没有符合筛选的待办", "No matching to-dos") : t("给下一件事留个位置", "A place for your next task")}
              hint={filters.length > 0 ? t("调整筛选条件，找回要做的事。", "Adjust your filters to find your tasks.") : t("从一条主任务开始，子任务和进度会跟着长出来。", "Start with one task; subtasks and progress grow from there.")}
              action={<Button variant={filters.length > 0 ? "outline" : "default"} onClick={() => filters.length > 0 ? setFilters([]) : setDialogOpen(true)}>{filters.length > 0 ? t("清除筛选", "Clear filters") : t("添加主任务", "Add To-Do")}</Button>}
            />
          </CollectionFeedback>
        ) : (
          <SortableList
            items={groupedEntries}
            itemId={([group]) => group}
            labelItem={([group]) => group}
            itemDisabled={([group]) => !collapsedCategories[group]}
            onReorder={reorderCategories}
            ariaLabel={t("待办分类排序", "To-do category order")}
            className="gap-5 todo-category-sortable"
            renderItem={([group, items]) => {
            const isCategoryCollapsed = !!collapsedCategories[group];
            const rows = items as any[];
            const groupLabel = group === "未分类"
              ? t("未分类", "Uncategorized")
              : group;
            const unfinished = rows.filter((row) => !row.is_completed);
            const completed = rows.length - unfinished.length;

            const projectBuckets = new Map<string, WarehouseCard[]>();
            const entries: Array<{ id: string; item?: any; projectCards?: WarehouseCard[] }> = [];
            for (const item of rows) {
              if (!item.projectCard) {
                entries.push({ id: item.id, item });
                continue;
              }
              const card: WarehouseCard = item.projectCard;
              const bucket = projectBuckets.get(card.project_id);
              if (bucket) bucket.push(card);
              else {
                const projectCards = [card];
                projectBuckets.set(card.project_id, projectCards);
                entries.push({ id: `project:${card.project_id}`, projectCards });
              }
            }

            const taskList = (
              <div className="space-y-1 pt-2">
                {entries.map((entry) => (
                  <motion.div key={entry.id} layout={reduceMotion ? false : "position"} transition={motionTokens.transition.reflow}>
                    {entry.projectCards ? renderProjectGroup(entry.projectCards) : renderTodoItem(entry.item)}
                  </motion.div>
                ))}
              </div>
            );

            return (
              <div key={group}>
                {(
                  <div className="todo-fold" data-folded={isCategoryCollapsed || undefined}>
                    <button
                      type="button"
                      onClick={(e) => handleCategoryToggleClick(e, group)}
                      aria-expanded={!isCategoryCollapsed}
                      aria-label={`${isCategoryCollapsed ? t("展开分类", "Expand category") : t("收起分类", "Collapse category")}: ${groupLabel}`}
                      className="todo-fold-head flex w-full min-w-0 items-center gap-2 px-3 py-2.5 text-left"
                      data-sortable-handle={isCategoryCollapsed ? "" : undefined}
                    >
                      <ChevronDown className="todo-fold-chevron h-4 w-4 shrink-0 text-muted-foreground" />
                      <Folder
                        color={getCategoryFolderColor(group, categoryColors)}
                        className="h-4 w-4 shrink-0"
                      />
                      <span className="shrink-0 text-sm font-medium leading-5 text-foreground">{groupLabel}</span>
                      <span className="shrink-0 font-mono text-xs tabular-nums text-muted-foreground" title={t(`已完成 ${completed} 项，共 ${rows.length} 项`, `${completed} completed out of ${rows.length}`)}>{completed}/{rows.length}</span>
                      {isCategoryCollapsed && unfinished[0] && (
                        <span className="min-w-0 truncate text-xs text-muted-foreground">· {unfinished[0].title}</span>
                      )}
                    </button>
                    <div className="todo-fold-list" inert={isCategoryCollapsed || undefined}>
                      <div>{taskList}</div>
                    </div>
                  </div>
                )}
              </div>
            );
          }} />
        )}
      </div>

      {/* Keep actions visible while the form scrolls. */}
      <BottomSheet
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        title={t("添加待办主任务", "Add To-Do Task")}
        footer={<Button onClick={handleSaveMainTask} className="w-full h-9">{t("保存添加", "Add Task")}</Button>}
        description={t("填写任务内容与优先级，创建新的待办事项。", "Add the task details and priority.")}
        detents={[0.72, 0.94]}
        initialDetent={0}
        className="arc-runtime"
        closeLabel={t("关闭", "Close")}
      >
        {addTaskForm}
      </BottomSheet>

      <BottomSheet
        open={editDialogOpen}
        onOpenChange={(o) => { setEditDialogOpen(o); if (!o) setEditingTodo(null); }}
        title={t("编辑待办任务", "Edit Task")}
        footer={<Button onClick={handleSaveEdit} className="w-full h-9">{t("保存修改", "Save Changes")}</Button>}
        description={t("修改标题、优先级和分类。", "Change the title, priority, and category.")}
        detents={[0.72, 0.94]}
        initialDetent={0}
        className="arc-runtime"
        closeLabel={t("关闭", "Close")}
      >
        {editTaskForm}
      </BottomSheet>

      {/* Subtask notes share the same comfortable opening height. */}
      <BottomSheet
        open={!!noteEditTodo}
        onOpenChange={(o) => { if (!o) setNoteEditTodo(null); }}
        title={t("编辑子任务备注", "Edit Subtask Note")}
        description={noteEditTodo?.title || t("补充这条子任务的说明。", "Add a note for this subtask.")}
        detents={[0.72, 0.82]}
        initialDetent={0}
        className="arc-runtime"
        closeLabel={t("关闭", "Close")}
      >
        {subtaskNoteForm}
      </BottomSheet>

      {/* Category folder color settings */}
      <Dialog open={categorySettingsOpen} onOpenChange={setCategorySettingsOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("分类设置", "Category Settings")}</DialogTitle>
            <DialogDescription>
              {t("为每个待办分类选择文件夹颜色，即时生效。", "Choose a folder color for each to-do category.")}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2.5 max-h-[60vh] overflow-y-auto pr-1">
            {[...existingCategories, DEFAULT_TODO_CATEGORY].map((cat) => {
              const currentColor = getCategoryFolderColor(cat, categoryColors);
              const label = cat === DEFAULT_TODO_CATEGORY ? t("未分类", "Uncategorized") : cat;
              return (
                <div key={cat} className="flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-2.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <Folder color={currentColor} className="h-4 w-4 shrink-0" />
                    <span className="truncate text-sm font-medium text-foreground">{label}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {TASK_CATEGORY_COLOR_PRESETS.map((preset) => {
                      const active = currentColor.toLowerCase() === preset.hex.toLowerCase();
                      return (
                        <button
                          key={preset.hex}
                          type="button"
                          onClick={() => setCategoryColor(cat, preset.hex)}
                          aria-label={`${label} - ${t(preset.zh, preset.en)}`}
                          title={t(preset.zh, preset.en)}
                          className={`h-5 w-5 rounded-full transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 ${active ? "ring-2 ring-foreground ring-offset-1 scale-110" : ""}`}
                          style={{ backgroundColor: preset.hex }}
                        />
                      );
                    })}
                    <label
                      className="relative inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border border-border bg-muted text-[10px] text-muted-foreground hover:text-foreground"
                      title={t("自定义颜色", "Custom color")}
                    >
                      +
                      <input
                        type="color"
                        value={currentColor}
                        onChange={(e) => setCategoryColor(cat, e.target.value)}
                        aria-label={`${label} - ${t("自定义颜色", "Custom color")}`}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => randomizeCategoryColors([...existingCategories, DEFAULT_TODO_CATEGORY])}
              className="text-xs"
            >
              <Sparkles className="h-3.5 w-3.5 mr-1" />
              {t("一键随机配色", "Randomize colors")}
            </Button>
            {Object.keys(categoryColors).length > 0 && (
              <Button variant="ghost" size="sm" onClick={resetCategoryColors} className="text-xs text-muted-foreground">
                <RotateCcw className="h-3.5 w-3.5 mr-1" />
                {t("重置默认颜色", "Reset default colors")}
              </Button>
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Destructive confirmation for task / subtask deletes */}
      <AlertDialog open={!!pendingDelete} onOpenChange={(open) => { if (!open && !deleteLock.current) { setPendingDelete(null); setDeleteFailure(""); } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("删除这条任务？", "Delete this task?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(`「${pendingDelete?.title ?? ""}」将被删除，且无法恢复。`, `“${pendingDelete?.title ?? ""}” will be deleted and cannot be undone.`)}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteFailure && <p role="alert" className="text-sm text-destructive">{deleteFailure}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>{t("取消", "Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              aria-busy={isDeleting}
              aria-disabled={isDeleting}
              onClick={async (event) => {
                event.preventDefault();
                if (!pendingDelete || deleteLock.current) return;
                deleteLock.current = true;
                setIsDeleting(true);
                setDeleteFailure("");
                try {
                  await deleteMutation.mutateAsync(pendingDelete.id);
                  setPendingDelete(null);
                } catch (error) {
                  setDeleteFailure(t("删除失败", "Delete failed") + " · " + getErrorMessage(error));
                } finally {
                  deleteLock.current = false;
                  setIsDeleting(false);
                }
              }}
              className="bg-destructive text-white hover:bg-destructive/90"
            >
              {deleteFailure ? t("重试", "Retry") : t("删除", "Delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}
