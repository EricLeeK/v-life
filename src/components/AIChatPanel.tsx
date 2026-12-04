import { readRecordList } from "@/lib/readRecordList";
import { streamPayloads } from "../../supabase/functions/_shared/chatStream";
import { useDelayedBusy } from "@/hooks/useDelayedBusy";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/ui/empty-state";
import { ReadFailure } from "@/components/ui/read-failure";
import { useReadFeedback } from "@/hooks/useReadFeedback";
import { Paragraph } from "@/components/ui/typography";
import { useState, useRef, useEffect, useLayoutEffect, useCallback, useMemo } from "react";
import { AnimatePresence } from "motion/react";
import {
  prefersReducedMotionNow,
  recordOriginElement,
  useShellStepBack,
} from "@/lib/continuity";
import { cssCurve, durationMs } from "@/lib/motion-tokens";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient, useQuery } from "@tanstack/react-query";
import { Bot, X, Loader2, Check, AlertCircle, Image, Plus, History, Trash2, Undo2, Camera, Sparkles } from "lucide-react";
import { KineticSendButton } from "@/components/ui/kinetic-send-button";
import { ShockwaveHaloOverlay } from "./ShockwaveHaloOverlay";
import {
  HALO_OPEN_DELAY_MS,
  PILL_DIP_MS,
  PILL_EDGE_MS,
  PILL_SPRING_MS,
  pillSpringProgress,
  type HaloOrigin,
} from "@/lib/shockwaveHalo";
import { format } from "date-fns";
import { getLocalDateString, useSettings, useAddToToday } from "@/hooks/useData";
import { useLang } from "@/contexts/LanguageContext";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { messageFromAiInvoke } from "@/lib/aiErrors";
import { useClipboardImagePaste } from "@/hooks/useClipboardImagePaste";
import { moduleByKey, tableOf, getModuleLabels, allQueryKeys } from "@modules";
import { chartPalette } from "@/lib/chartTokens";
import { parseAgentChatContent, sanitizeAssistantContent } from "../../supabase/functions/_shared/parseAgentChat";
import { formatOpPreview, normalizeHabitCreate, rewriteCompleteOp } from "@/lib/habitAi";
import { isPersistentKind } from "@/lib/habits";
import { executeSubscriptionChatOperation, preserveUsdExpenseRate } from './subscriptionChatOperations';
import { existingTodayCommand, projectTodayRequest, projectTodayMiss } from "@/lib/projectTodayAgent";
import { CirrusChatThread, ThinkingMatrix } from "./CirrusChatThread";
import { useAuth } from '@/contexts/AuthContext';

type MessageContent = string | Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }>;

type Message = {
  streamed?: boolean;
  role: "user" | "assistant";
  content: string;
  recordId?: string;
  contentRaw?: MessageContent;
  imageUrls?: string[];
  operations?: Operation[];
  status?: "pending" | "executed" | "error" | "preview";
};

// View identity is kept outside the message payload and survives status updates.
const messageIds = new WeakMap<Message, string>();
let nextMessageId = 0;

function messageId(message: Message) {
  if (message.recordId) return message.recordId;
  const existing = messageIds.get(message);
  if (existing) return existing;
  const id = String(++nextMessageId);
  messageIds.set(message, id);
  return id;
}

function reviseMessage(message: Message, changes: Partial<Message>): Message {
  const updated = { ...message, ...changes };
  messageIds.set(updated, messageId(message));
  return updated;
}

type Operation = {
  module: string;
  action: string;
  data: Record<string, any>;
  idempotency_key?: string;
};

// React Query keys invalidated after any write. Single source: the canonical
// module registry (shared with the Supabase edge functions). Previously two
// hand-written lists here disagreed (20 keys vs 16 keys); both now derive
// from the registry plus the shared composite keys below.
const WRITE_QUERY_KEYS = allQueryKeys();
const COMPOSITE_QUERY_KEYS: ReadonlyArray<[string, string]> = [
  ["schedule", "today"],
  ["calories", "today_summary"],
  ["finance", "summary"],
  ["todos", "pending"],
];

/**
 * Resolve a model-supplied name to a foreign-key id, e.g. project_name → project_id.
 * Driven by `executor.resolves` on the module registry entry, so adding a new
 * name-resolved module needs no changes here.
 */
async function resolveByName(
  spec: { targetTable: string; targetField: string },
  value: string,
  throwOnMissing: boolean,
): Promise<string | null> {
  const { data } = await (supabase.from as any)(spec.targetTable)
    .select("id")
    .ilike(spec.targetField, `%${value}%`)
    .limit(1)
    .maybeSingle();
  if (data) return data.id as string;
  if (throwOnMissing) throw new Error(`未找到「${value}」`);
  return null;
}

const MAX_SESSIONS = 30;

function mapOperationToRow(module: string, data: Record<string, any>, exchangeRate?: number): Record<string, any> {
  const today = format(new Date(), "yyyy-MM-dd");
  const jpyRate = exchangeRate || 0.048;

  switch (module) {
    case "finance": {
      const VALID_FINANCE_CATS = ["餐饮","日用","交通","住房","通讯/订阅","医疗","服饰","娱乐","学习","电子","大额","税费","其他"];
      const cat = VALID_FINANCE_CATS.includes(data.category) ? data.category : "其他";
      return {
        name: data.name || data.title || "未命名",
        amount: Number(data.amount) || 0,
        currency: data.currency || "CNY",
        category: cat,
        date: data.date || today,
        amount_cny: data.currency === "JPY" ? Number(data.amount) * jpyRate : Number(data.amount),
        exchange_rate: data.currency === "JPY" ? jpyRate : 1,
        notes: data.notes || null,
      };
    }
    case "calories":
      return {
        food_name: data.food_name || data.name || "未命名",
        calories: Number(data.calories) || 0,
        meal_type: data.meal_type || "lunch",
        date: data.date || today,
        notes: data.notes || null,
      };
    case "schedule": {
      const parseLocalTime = (t: string) => {
        if (!t) return new Date().toISOString();
        if (/[Zz]$/.test(t) || /[+-]\d{2}:\d{2}$/.test(t)) return t;
        const [datePart, timePart] = t.split("T");
        const [y, m, d] = datePart.split("-").map(Number);
        const [h, min, s] = (timePart || "00:00:00").split(":").map(Number);
        return new Date(y, m - 1, d, h || 0, min || 0, s || 0).toISOString();
      };
      return {
        project_task_id: data.project_task_id ?? null,
        todo_id: data.todo_id ?? null,
        title: data.title || "未命名事件",
        start_time: parseLocalTime(data.start_time),
        end_time: parseLocalTime(data.end_time),
        importance: data.importance || "普通",
        status: "未开始",
        notes: data.notes || null,
      };
    }
    case "todo": {
      const habit = normalizeHabitCreate(data);
      return {
        title: habit.title,
        category: habit.category || data.category || "未分类",
        importance: data.importance === "低" ? "低优先" : (data.importance || "普通"),
        detail: data.detail || null,
        is_completed: false,
        kind: habit.kind || "once",
        habit_type: habit.habit_type ?? null,
        habit_target: habit.habit_target ?? null,
        habit_unit: habit.habit_unit ?? null,
        is_paused: habit.is_paused === true,
      };
    }
    case "pantry":
      return {
        name: data.name || "未命名",
        category: data.category || "其他",
        quantity: data.quantity || null,
        expiry_date: data.expiry_date || null,
        purchase_date: today,
        notes: data.notes || null,
      };
    case "thought":
      return {
        title: data.title || null,
        content: data.content || data.title || "",
        tags: data.tags || [],
      };
    case "belongings_daily":
      return {
        name: data.name || "未命名",
        category: data.category || "其他",
        purchase_date: data.purchase_date || today,
        notes: data.notes || null,
      };
    case "belongings_durable":
      return {
        name: data.name || "未命名",
        category: data.category || "其他",
        purchase_price: Number(data.purchase_price) || 0,
        purchase_date: data.purchase_date || today,
        expected_lifespan_days: Number(data.expected_lifespan_days) || 365,
        notes: data.notes || null,
      };
    case "weight":
      return {
        date: data.date || today,
        weight: Number(data.weight) || 0,
        notes: data.notes || null,
      };
    case "measurement":
      return {
        date: data.date || today,
        waist: data.waist ? Number(data.waist) : null,
        hip: data.hip ? Number(data.hip) : null,
        chest: data.chest ? Number(data.chest) : null,
        arm: data.arm ? Number(data.arm) : null,
        thigh: data.thigh ? Number(data.thigh) : null,
        notes: data.notes || null,
      };
    case "goal":
      return {
        title: data.title || "未命名目标",
        type: data.type || "week",
        period_start: data.period_start || today,
        is_completed: data.is_completed || false,
      };
    case "project":
      return {
        cover_preset: data.cover_preset || "auto",
        category: data.category?.trim() || null,
        name: data.name || "未命名项目",
        description: data.description || null,
        status: data.status || "planning",
        priority: data.priority || "medium",
        target_date: data.target_date || null,
      };
    case "project_task":
      return {
        title: data.title || "未命名任务",
        type: data.type || "task",
        status: data.status || "todo",
        description: data.description || null,
        due_date: data.due_date || null,
        weight: data.weight || 1,
      };
    case "learning_course":
      return {
        name: data.name || "未命名课程",
        description: data.description || null,
        color: data.color || chartPalette.blue(),
      };
    case "learning_note":
      return {
        course_id: data.course_id,
        title: data.title || "未命名笔记",
        content: data.content || "",
        tags: data.tags || [],
        note_date: data.note_date || today,
      };
    default:
      return data;
  }
}

type CreatedRecord = { table: string; id: string };

function UndoBatch({ records, onFinish, visible }: {
  records: CreatedRecord[];
  onFinish: () => void;
  visible: boolean;
}) {
  const { t } = useLang();
  const { toast } = useToast();
  const { isDemo, deleteRecord } = useDemoMode();
  const qc = useQueryClient();
  const [remaining, setRemaining] = useState(records);
  const [processed, setProcessed] = useState(0);
  const [phase, setPhase] = useState<"ready" | "running" | "retry" | "done">("ready");
  const locked = useRef(false);
  const showProgress = useDelayedBusy(phase === "running");

  useEffect(() => {
    if (phase !== "ready") return;
    const timer = window.setTimeout(() => { if (!locked.current) onFinish(); }, 8000);
    return () => window.clearTimeout(timer);
  }, [phase, onFinish]);

  useEffect(() => {
    if (phase === "done" && !showProgress) onFinish();
  }, [phase, showProgress, onFinish]);

  async function undo() {
    if (locked.current || showProgress || phase === "done") return;
    locked.current = true;
    setPhase("running");
    const failed: CreatedRecord[] = [];
    let count = records.length - remaining.length;
    setProcessed(count);
    for (const record of remaining) {
      try {
        if (isDemo && record.table === "subscriptions") {
          deleteRecord("subscriptions", record.id);
        } else {
          const { error } = await (supabase.from as any)(record.table).delete().eq("id", record.id);
          if (error) throw error;
        }
      } catch {
        failed.push(record);
      }
      setProcessed(++count);
    }
    for (const key of WRITE_QUERY_KEYS) void qc.invalidateQueries({ queryKey: [key] });
    for (const key of COMPOSITE_QUERY_KEYS) void qc.invalidateQueries({ queryKey: key });
    setRemaining(failed);
    if (failed.length) {
      locked.current = false;
      setPhase("retry");
    } else {
      setPhase("done");
      toast({ title: t("已撤销操作", "Operation undone") });
    }
  }

  if (!visible) return null;
  const undone = records.length - remaining.length;
  const busy = phase === "running" || showProgress;
  return (
    <div className="ai-glass-pill w-full max-w-[460px] justify-between px-3 py-1.5" aria-busy={busy}>
      <div className="text-xs text-muted-foreground" role="status">
        {showProgress ? t(`已处理 ${processed}/${records.length}`, `Processed ${processed}/${records.length}`)
          : phase === "retry" ? t(`已撤销 ${undone} 条，${remaining.length} 条失败`, `${undone} undone, ${remaining.length} failed`)
          : t("刚刚执行了操作", "Operation just executed")}
        {showProgress && <Progress className="mt-1 h-1" value={processed / records.length * 100} aria-label={t("撤销进度", "Undo progress")} />}
      </div>
      <Button size="sm" variant="secondary" className="h-7 text-xs" aria-disabled={busy} onClick={undo}>
        <Undo2 className="h-3 w-3 mr-1" /> {phase === "retry" ? t("重试", "Retry") : t("撤销", "Undo")}
      </Button>
    </div>
  );
}

export function AIChatPanel({ initialOpen = false, initialOrigin, showLauncher = true, requestedSession, requestKey }: { initialOpen?: boolean; initialOrigin?: HaloOrigin; showLauncher?: boolean; requestedSession?: string | null; requestKey?: string }) {
  const { user } = useAuth();
  const [isOpen, setIsOpen] = useState(initialOpen);
  useShellStepBack(isOpen);
  const [messages, setMessages] = useState<Message[]>([]);
  const [hiddenMessages, setHiddenMessages] = useState<Set<string>>(() => new Set());
  const [pendingReply, setPendingReply] = useState(false);
  const [replyAnnouncement,setReplyAnnouncement] = useState("");
  const [replyStages, setReplyStages] = useState<string[]>([]);
  const [replyChunks, setReplyChunks] = useState<string[]>([]);
  const [canStop, setCanStop] = useState(false);
  const generation = useRef<AbortController | null>(null);
  useEffect(() => () => generation.current?.abort(), []);
  const replyInFlightRef = useRef(false);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [sendPulse, setSendPulse] = useState(0);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [undoBatches, setUndoBatches] = useState<CreatedRecord[][]>([]);
  const finishUndo = useCallback(() => setUndoBatches(batches => batches.slice(1)), []);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const pillShellRef = useRef<HTMLDivElement>(null);
  const closingPillRect = useRef<DOMRect | null>(null);
  const metalEdgeRef = useRef<HTMLDivElement>(null);
  const pillRestRef = useRef<HTMLButtonElement>(null);
  const cardOpenRef = useRef<HTMLDivElement>(null);
  const pillAnimRafRef = useRef<number>(0);
  const [haloTriggerId, setHaloTriggerId] = useState(0);
  const [haloOrigin, setHaloOrigin] = useState<HaloOrigin>(initialOrigin ?? { kind: "bottom" });
  const haloOriginRef = useRef<HaloOrigin>(haloOrigin);
  haloOriginRef.current = haloOrigin;
  const [blurSettled, setBlurSettled] = useState(initialOpen);
  const [stageRevealed, setStageRevealed] = useState(initialOpen);
  const operationInFlightRef = useRef(false);
  const [readingSession, setReadingSession] = useState<string | null>(null);
  const showHistoryWait = useDelayedBusy(!!readingSession);
  const [historyFailure, setHistoryFailure] = useState<string | null>(null);
  const historyLoadInFlightRef = useRef(false);
  const conversationSessionRef = useRef<string | null>(null);

  const openPanel = useCallback((trigger?: HTMLElement | null, origin: HaloOrigin = { kind: "bottom" }) => {
    if (trigger) recordOriginElement(trigger);
    setHaloOrigin(origin);
    haloOriginRef.current = origin;
    setIsOpen((prev) => {
      if (prev) return prev;
      setBlurSettled(false);
      setStageRevealed(false);
      return true;
    });
  }, []);

  const closePanel = useCallback(() => {
    closingPillRect.current = pillShellRef.current?.getBoundingClientRect() ?? null;
    window.cancelAnimationFrame(pillAnimRafRef.current);
    setBlurSettled(false);
    setStageRevealed(false);
    setIsOpen(false);
    requestAnimationFrame(() => {
      if (dockRef.current?.dataset.open !== "false") return;
      const returnTarget = (showLauncher ? launcherRef.current : null) ??
        (typeof document !== "undefined" ? document.querySelector<HTMLElement>("[data-ai-chat-origin]") : null);
      returnTarget?.focus({ preventScroll: true });
    });
  }, [showLauncher]);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ origin?: HaloOrigin }>).detail;
      const origin: HaloOrigin = detail?.origin ?? { kind: "bottom" };
      openPanel(
        typeof document !== "undefined" ? document.querySelector<HTMLElement>("[data-ai-chat-origin]") : null,
        origin,
      );
    };
    window.addEventListener("open-ai-chat", handler);
    return () => window.removeEventListener("open-ai-chat", handler);
  }, [openPanel]);

  useEffect(() => {
    const onShortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "j") {
        event.preventDefault();
        if (isOpen) closePanel();
        else openPanel();
      }
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, [isOpen, openPanel, closePanel]);
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: settings } = useSettings();
  const { isDemo, demoData, addRecord, updateRecord, deleteRecord } = useDemoMode();
  const subscriptionDemoRef = useRef({subscriptions:demoData?.subscriptions ?? [],subscription_payments:demoData?.subscription_payments ?? []});
  useEffect(() => {subscriptionDemoRef.current={subscriptions:demoData?.subscriptions ?? [],subscription_payments:demoData?.subscription_payments ?? []};}, [demoData]);
  const aiMode = settings?.ai_mode || "confirm";
  async function findDailyTask(match: Record<string, any>): Promise<string> {
    if (match.id) return match.id;
    let query = (supabase.from as any)("daily_tasks").select("id,todos!inner(title)").eq("task_date", getLocalDateString(new Date(), settings?.day_start_hour || 0));
    if (match.todo_id) query = query.eq("todo_id",match.todo_id);
    else if (match.title) query = query.eq("todos.title",match.title);
    else throw new Error("缺少任务标题或 ID");
    const {data,error} = await query.limit(2);
    if (error) throw error;
    if (!data?.length) throw new Error("未找到今日任务");
    if (data.length > 1) throw new Error("存在同名今日任务，请指定 ID");
    return data[0].id;
  }

  const { t, lang } = useLang();
  const moduleLabels = getModuleLabels(t);
  const firstPromptIndex = messages.findIndex((message) => message.role === "user");

  const sessionQuery = useQuery({
    queryKey: ["ai_sessions"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ai_sessions")
        .select("*")
        .order("updated_at", { ascending: false })
        .limit(MAX_SESSIONS);
      if (error) throw error;
      return data;
    },
    enabled: isOpen && !isDemo,
  });
  const { data: sessions = [], refetch: refetchSessions } = sessionQuery;
  const historyFeedback = useReadFeedback(sessionQuery, "ai_sessions");
  const historyLoading = sessionQuery.data === undefined && (sessionQuery.isLoading || sessionQuery.isPaused) && !historyFeedback.failed;
  const showHistorySkeleton = useDelayedBusy(showHistory && historyLoading, 300, 0);

  useEffect(() => {
    if (isOpen && inputRef.current) {
      inputRef.current.focus();
    }
  }, [isOpen]);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.style.height = "auto";
      inputRef.current.style.height = Math.min(inputRef.current.scrollHeight, 200) + "px";
    }
  }, [input]);

  useEffect(() => {
    if (sessions.length > MAX_SESSIONS) {
      const toDelete = sessions.slice(MAX_SESSIONS).map((s: any) => s.id);
      toDelete.forEach((id: string) => {
        supabase.from("ai_messages").delete().eq("session_id", id).then(() => {
          supabase.from("ai_sessions").delete().eq("id", id);
        });
      });
    }
  }, [sessions]);

  const loadSession = useCallback(async (sessionId: string) => {
    if (loading || historyLoadInFlightRef.current) return;
    if (!navigator.onLine) {
      setHistoryFailure(sessionId);
      return;
    }
    historyLoadInFlightRef.current = true;
    setReadingSession(sessionId);
    setHistoryFailure(current => current === sessionId ? current : null);
    setLoading(true);
    try {
      const msgs = await readRecordList(supabase
        .from("ai_messages")
        .select("*")
        .eq("session_id", sessionId)
        .order("created_at", { ascending: true }));
      setMessages(
        (msgs || []).map((m: any) => ({
          recordId: m.id,
          role: m.role as "user" | "assistant",
          content: m.content,
          imageUrls: m.images || undefined,
          operations: m.actions ? (m.actions as any).operations : undefined,
          status: m.actions ? "executed" : undefined,
        }))
      );
      setHiddenMessages(new Set());
      setCurrentSessionId(sessionId);
      setHistoryFailure(null);
      setShowHistory(false);
    } catch (error) {
      console.error("Could not read conversation", error);
      setHistoryFailure(sessionId);
    } finally {
      setReadingSession(null);
      historyLoadInFlightRef.current = false;
      setLoading(false);
    }
  }, [loading]);

  const handledSearch = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!requestedSession) { handledSearch.current = undefined; return; }
    if (handledSearch.current === requestKey || loading || historyLoadInFlightRef.current) return;
    handledSearch.current = requestKey;
    openPanel();
    setShowHistory(true);
    void loadSession(requestedSession);
  }, [requestedSession,requestKey,loading,loadSession,openPanel]);

  const startNewSession = () => {
    if (loading) return;
    setMessages([]);
    setHiddenMessages(new Set());
    setCurrentSessionId(null);
    setHistoryFailure(null);
    setShowHistory(false);
  };

  const saveMessage = async (sessionId: string, role: string, content: string, images?: string[], actions?: any) => {
    if (isDemo) return;
    await supabase.from("ai_messages").insert({
      session_id: sessionId,
      role,
      content,
      images: images || null,
      actions: actions || null,
    });
    await supabase.from("ai_sessions").update({ updated_at: new Date().toISOString() }).eq("id", sessionId);
  };

  const ensureSession = async (firstMessage: string): Promise<string> => {
    if (currentSessionId) return currentSessionId;
    if (isDemo) {const id=crypto.randomUUID();setCurrentSessionId(id);return id;}
    const title = firstMessage.slice(0, 50);
    const { data, error } = await supabase
      .from("ai_sessions")
      .insert({ title })
      .select()
      .single();
    if (error) throw error;
    setCurrentSessionId(data.id);
    refetchSessions();
    return data.id;
  };

  const addImageFiles = useCallback((files: File[]) => {
    const imageFiles = files.filter(f => f.type.startsWith("image/"));
    if (imageFiles.length === 0) return;
    setImageFiles((prev) => [...prev, ...imageFiles]);
    imageFiles.forEach((file) => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        setImagePreviews((prev) => [...prev, ev.target?.result as string]);
      };
      reader.readAsDataURL(file);
    });
  }, []);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    addImageFiles(files);
    e.target.value = "";
  };

  const handlePaste = useClipboardImagePaste(addImageFiles);

  const removeImage = (index: number) => {
    setImageFiles((prev) => prev.filter((_, i) => i !== index));
    setImagePreviews((prev) => prev.filter((_, i) => i !== index));
  };

  const { mutateAsync: addExistingTodo } = useAddToToday();
  const resolveProjectToday = useCallback((data: { title: string; task_id?: string; project_name?: string }, apply: boolean) =>
    projectTodayRequest(data, apply, isDemo ? {
      data: demoData, day: getLocalDateString(new Date(), settings?.day_start_hour || 0),
      arrange: (id, day) => updateRecord("project_tasks", id, { today_date: day }),
    } : undefined), [demoData, isDemo, settings?.day_start_hour, updateRecord]);

  const executeOperations = useCallback(
    async (operations: Operation[]) => {
      let exchangeRate = 0.048;
      const hasFinanceJpy = operations.some(op => op.module === "finance" && op.data?.currency === "JPY");
      if (hasFinanceJpy) {
        const { data: settingsData } = await supabase.from("settings").select("exchange_rate_jpy_to_cny").limit(1).single();
        if (settingsData?.exchange_rate_jpy_to_cny) {
          exchangeRate = Number(settingsData.exchange_rate_jpy_to_cny);
        }
      }

      const results: string[] = [];
      const createdIds: Array<{ table: string; id: string }> = [];
      let hasError = false;

      const findTodo = async (match: { id?: string; title?: string; todo_id?: string }) => {
        const { data: { user } } = await supabase.auth.getUser();
        if (!user) return null;
        const id = String(match.id || match.todo_id || "").trim();
        const title = String(match.title || "").trim();
        if (id) {
          const { data } = await (supabase.from as any)("todos")
            .select("id,title,kind,habit_type,habit_target,is_archived")
            .eq("id", id)
            .eq("user_id", user.id)
            .maybeSingle();
          if (data) return data;
        }
        if (!title) return null;
        const { data } = await (supabase.from as any)("todos")
          .select("id,title,kind,habit_type,habit_target,is_archived")
          .eq("user_id", user.id)
          .eq("title", title)
          .order("is_archived", { ascending: true })
          .limit(1)
          .maybeSingle();
        return data;
      };

      for (const rawOp of operations) {
        let op: Operation = rawOp;
        if (op.module === "project_today") {
          try {
            if (op.action !== "add") throw new Error("未知的项目安排操作");
            const receipt = await resolveProjectToday({ title: op.data.title, task_id: op.data.task_id, project_name: op.data.project_name }, true);
            if ("candidates" in receipt) throw new Error(projectTodayMiss(receipt));
            results.push(`「${receipt.project_name}」的「${receipt.title}」${receipt.status === "already_arranged" ? "已在今日待办中" : "已加入今天"}。`);
          } catch (error) {
            hasError = true;
            results.push(error instanceof Error ? error.message : "项目安排失败，请重试。");
          }
          continue;
        }
        if (op.module === 'newspaper') {
          hasError = true;
          results.push(t('生活日报已下线。', 'Life newspaper is no longer available.'));
          continue;
        }
        if (op.module === "todo" && op.action === "update" && op.data?.update?.is_completed === true) {
          const parent = await findTodo(op.data.match || { title: op.data.title });
          op = rewriteCompleteOp(op, parent);
        }
        const table = tableOf(op.module);
        if (!table) {
          hasError = true;
          results.push(`${t("未知模块", "Unknown module")}: ${op.module}`);
          continue;
        }
        const mod = moduleByKey[op.module];
        const ex = mod?.executor;
        const label = moduleLabels[op.module] || op.module;
        const itemName = op.data.name || op.data.title || op.data.food_name || op.data.weight || op.data.match?.name || op.data.match?.title || "";
        try {
          if (op.module === 'subscription' || op.module === 'subscription_payment') {
            const result = await executeSubscriptionChatOperation(op, {db:supabase,demo:isDemo?{state:subscriptionDemoRef.current,addRecord,updateRecord,deleteRecord}:undefined});
            if (result.createdId) createdIds.push({table:'subscriptions',id:result.createdId});
            const verb=op.module==='subscription_payment'?t(result.duplicate?'本期付款已记录，未重复记账':'已确认付款','Payment confirmed'):op.action==='delete'?t('已删除','Deleted'):op.action==='update'?t('已更新本地订阅','Updated subscription'):t('已添加','Added');
            results.push(`${label}: ${verb}「${result.row.name || itemName || op.data.subscription_id || ''}」`);
            continue;
          }
          if (op.action === "create") {
            // daily_task（今日待办）：优先用 todo_id 直接引用，否则按标题找/建 todo，再加入今天
            if (op.module === "daily_task") {
              if (isDemo && op.data.todo_id) {
                const original = demoData.todos.find(todo => todo.id === op.data.todo_id);
                if (!original || original.is_archived || original.is_completed || original.kind === "habit") {
                  throw new Error("原待办当前无法加入今天");
                }
                await addExistingTodo({ todo_id: original.id, difficulty: "medium", base_points: 20 });
                results.push(`「${original.title}」已在今日待办中。`);
                continue;
              }
              const payload: Record<string, unknown> = {task_date: getLocalDateString(new Date(), settings?.day_start_hour || 0)};
              for (const key of ["todo_id","title","kind","category","importance","detail","difficulty","base_points","complete"]) {
                if (op.data[key] !== undefined) payload[key] = op.data[key];
              }
              const {data: result, error} = await (supabase.rpc as any)("daily_task_mutate", {p_operation:"create",p_payload:payload});
              if (error) throw error;
              const row = result.data;
              if (row._todo_created) createdIds.push({table:"todos",id:row.todo_id});
              if (row._created) createdIds.push({table:"daily_tasks",id:row.id});
              results.push(`${label}: ${op.data.complete === true ? t("已完成今日任务", "Completed today's task") : t("已加入今日待办", "Added to today")}「${op.data.title || itemName}」`);
              continue;
            }

            if (op.module === "habit_log") {
              const { data: { user: logUser } } = await supabase.auth.getUser();
              if (!logUser) throw new Error("未登录");
              const habit = await findTodo({ id: op.data.todo_id, title: op.data.title });
              if (!habit || habit.kind !== "habit") throw new Error(`未找到习惯「${op.data.title || ""}」`);
              const logDate = new Date().toISOString().split("T")[0];
              const value = op.data.value != null ? Number(op.data.value) : 1;
              const { error: logErr } = await (supabase.from as any)("todo_habit_logs").upsert(
                {
                  user_id: logUser.id,
                  todo_id: habit.id,
                  log_date: logDate,
                  value,
                  broken: false,
                },
                { onConflict: "todo_id,log_date" },
              ).select().single();
              if (logErr) throw logErr;
              results.push(`${label}: ${t("已记录打卡", "Logged check-in")}「${habit.title}」`);
              continue;
            }

            const row = mapOperationToRow(op.module, op.data, exchangeRate);

            if (op.module === "todo" && isPersistentKind(row.kind)) {
              const { data: { user: todoUser } } = await supabase.auth.getUser();
              if (todoUser) {
                const { data: dup } = await (supabase.from as any)("todos")
                  .select("id")
                  .eq("user_id", todoUser.id)
                  .eq("title", row.title)
                  .eq("kind", row.kind)
                  .eq("is_archived", false)
                  .limit(1)
                  .maybeSingle();
                if (dup) {
                  results.push(`${label}: 「${row.title}」${t("已存在，未重复创建", "already exists, skipped")}`);
                  continue;
                }
              }
            }

            if (ex?.needsUserId) {
              const { data: { user } } = await supabase.auth.getUser();
              if (!user) throw new Error("未登录");
              row.user_id = user.id;
            }

            // Foreign-key-by-name resolution (project_name → project_id, course_name → course_id, …)
            if (ex?.resolves) {
              const r = ex.resolves;
              const val = op.data[r.from];
              if (val == null || val === "") {
                if (r.required) throw new Error(`缺少${r.from}`);
              } else {
                const id = await resolveByName(r, String(val), !!r.required);
                if (id) row[r.toColumn] = id;
              }
            }

            const conflict = ex?.upsert;
            const { data: inserted, error } = conflict
              ? await (supabase.from as any)(table).upsert(row, { onConflict: conflict.join(",") }).select().single()
              : await (supabase.from as any)(table).insert(row).select().single();
            if (error) throw error;
            // An upsert may have updated an existing record. Only new inserts are safe to delete.
            if (!conflict && inserted?.id) createdIds.push({ table, id: inserted.id });
            results.push(`${label}: ${t("已添加", "Added")}「${itemName}」`);
          } else if (op.action === "delete") {
            // daily_task：按标题找到今天的任务并移出今日待办
            if (op.module === "daily_task") {
              const dailyId = await findDailyTask(op.data.match || op.data);
              const {error} = await (supabase.rpc as any)("daily_task_mutate", {p_operation:"delete",p_record_id:dailyId});
              if (error) throw error;
              results.push(`${label}: ${t("已移出今日待办", "Removed from today")}「${itemName}」`);
              continue;
            }
            const match = op.data.match || {};
            const matchEntries = Object.entries(match).filter(([_, v]) => v !== undefined && v !== null && v !== "");

            if (ex?.resolves && match[ex.resolves.from] != null) {
              const id = await resolveByName(ex.resolves, String(match[ex.resolves.from]), false);
              if (id) match[ex.resolves.toColumn] = id;
              delete match[ex.resolves.from];
            }

            if (matchEntries.length === 0) {
              const searchName = op.data.name || op.data.title || op.data.food_name || "";
              if (!searchName) throw new Error("删除操作缺少匹配条件");
              const nameField = ex?.nameField ?? "title";
              const { data: found } = await (supabase.from as any)(table).select("id").ilike(nameField, `%${searchName}%`).limit(1).single();
              if (!found) throw new Error(`未找到匹配「${searchName}」的记录`);
              const { error } = await (supabase.from as any)(table).delete().eq("id", found.id);
              if (error) throw error;
            } else {
              if (match.id) {
                const { error } = await (supabase.from as any)(table).delete().eq("id", match.id);
                if (error) throw error;
              } else {
                let searchQuery = (supabase.from as any)(table).select("id");
                for (const [key, val] of Object.entries(match)) {
                  if (key.endsWith("_id")) {
                    searchQuery = searchQuery.eq(key, val);
                  } else {
                    searchQuery = searchQuery.ilike(key, `%${val}%`);
                  }
                }
                const { data: found } = await searchQuery.limit(1).single();
                if (!found) throw new Error(`未找到匹配的记录`);
                const { error } = await (supabase.from as any)(table).delete().eq("id", found.id);
                if (error) throw error;
              }
            }
            results.push(`${label}: ${t("已删除", "Deleted")}「${itemName}」`);
          } else if (op.action === "update" && op.data.match && op.data.update) {
            if (op.module === "daily_task") {
              const dailyId = await findDailyTask(op.data.match);
              const {error} = await (supabase.rpc as any)("daily_task_mutate", {p_operation:"update",p_record_id:dailyId,p_payload:op.data.update});
              if (error) throw error;
              results.push(`${label}: ${t("已更新", "Updated")}「${itemName}」`);
              continue;
            }
            if (op.module === "todo") {
              const parent = await findTodo(op.data.match);
              if (isPersistentKind(parent?.kind) && Object.prototype.hasOwnProperty.call(op.data.update, "is_completed")) {
                const { is_completed: _ignored, ...rest } = op.data.update;
                if (Object.keys(rest).length === 0) {
                  results.push(`${label}: ${t("习惯/例行不能勾完成母卡", "Cannot complete habit/routine cards")}`);
                  continue;
                }
                op = { ...op, data: { ...op.data, update: rest } };
              }
            }
            const match = { ...op.data.match };

            if (ex?.resolves && match[ex.resolves.from] != null) {
              const id = await resolveByName(ex.resolves, String(match[ex.resolves.from]), false);
              if (id) match[ex.resolves.toColumn] = id;
              delete match[ex.resolves.from];
            }

            let searchQuery = (supabase.from as any)(table).select(op.module==='finance'?'id,currency,exchange_rate':'id');
            for (const [key, val] of Object.entries(match)) {
              if (key.endsWith("_id")) {
                searchQuery = searchQuery.eq(key, val);
              } else {
                searchQuery = searchQuery.ilike(key, `%${val}%`);
              }
            }
            const { data: found } = await searchQuery.limit(1).single();
            if (!found) throw new Error(`未找到匹配的记录`);
            const updates=op.module==='finance'?preserveUsdExpenseRate(found,op.data.update):op.data.update;
            const { error } = await (supabase.from as any)(table).update(updates).eq("id", found.id);
            if (error) throw error;
            results.push(`${label}: ${t("已更新", "Updated")}「${itemName}」`);
          } else {
            // Non-CRUD actions (e.g. a stray read_data the model misrouted) —
            // the edge function should have fulfilled reads server-side; silently
            // skip anything that isn't create/update/delete instead of erroring.
            continue;
          }
        } catch (e: any) {
          hasError = true;
          results.push(`${label}: ${e.message}`);
        }
      }

      for (const key of WRITE_QUERY_KEYS) {
        qc.invalidateQueries({ queryKey: [key] });
      }
      for (const key of COMPOSITE_QUERY_KEYS) {
        qc.invalidateQueries({ queryKey: key });
      }

      return { results, createdIds, hasError };
    },
    [qc, t, resolveProjectToday, addExistingTodo, demoData, isDemo, user?.id, addRecord, updateRecord, deleteRecord, settings?.day_start_hour]
  );



  const handleSend = async () => {
    const text = input.trim();
    if ((!text && imageFiles.length === 0) || loading || replyInFlightRef.current) return;
    setInput("");
    if (inputRef.current) inputRef.current.style.height = "auto";

    const currentImages = [...imagePreviews];
    let contentRaw: MessageContent;
    if (currentImages.length > 0) {
      const parts: Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }> = [];
      if (text) parts.push({ type: "text", text });
      currentImages.forEach((url) => {
        parts.push({ type: "image_url", image_url: { url } });
      });
      contentRaw = parts;
    } else {
      contentRaw = text;
    }

    const userMsg: Message = {
      role: "user",
      content: text || "(图片)",
      contentRaw,
      imageUrls: currentImages.length > 0 ? currentImages : undefined,
    };
    setMessages((prev) => [...prev, userMsg]);
    setSendPulse((n) => n + 1);
    setImageFiles([]);
    setImagePreviews([]);
    await generateReply([...messages, userMsg], userMsg, { text, savePrompt: true });
  };

  async function generateReply(
    history: Message[],
    prompt: Message,
    { text, savePrompt }: { text: string; savePrompt: boolean },
  ) {
    const controller = new AbortController();
    generation.current = controller;
    let partial = "";
    let streamed = false;
    const stopTimer = window.setTimeout(() => setCanStop(true), 10000);
    setCanStop(false);
    setReplyAnnouncement("");
    setReplyChunks([]);
    setReplyStages(["Thinking"]);
    replyInFlightRef.current = true;
    setLoading(true);
    setPendingReply(true);
    const appendReply = (reply: Message) => {
      setPendingReply(false);
      setMessages((previous) => [...previous, { ...reply, streamed: reply.streamed ?? streamed }]);
    };

    try {
      const sessionId = await ensureSession(text || "图片输入");
      conversationSessionRef.current = sessionId;
      if (savePrompt) await saveMessage(sessionId, "user", prompt.content, prompt.imageUrls);

      const command = savePrompt && !prompt.imageUrls?.length ? existingTodayCommand(text) : null;
      const parsed = await (async () => {
        if (command) {
          const found = await resolveProjectToday(command, false);
          if (!("candidates" in found)) return {
            operations: [{ module: "project_today", action: "add", data: { title: found.title, task_id: found.id, project_name: found.project_name } }],
            summary: `匹配到「${found.project_name}」中的任务「${found.title}」。`,
          };
          if (found.status === "not_found" && !command.project_name) {
            const existing = isDemo ? demoData.todos.filter(row => row.title === command.title && !row.is_archived && !row.is_completed) :
              await (async () => {
                const {data,error} = await supabase.from("todos").select("id,kind").eq("title", command.title)
                  .eq("is_completed", false).eq("is_archived", false).limit(2);
                if (error) throw error;
                return data;
              })();
            if (existing.length === 1 && existing[0].kind !== "habit") return {
              operations: [{module:"daily_task", action:"create", data:{todo_id:existing[0].id, title:command.title}}],
              summary: `匹配到已有待办「${command.title}」。`,
            };
            if (existing.length > 0) return {operations:[], summary:existing.length > 1 ? "有多个同名待办，请指定具体记录。" : "这个习惯已在今日习惯区。"};
          }
          return { operations: [], summary: projectTodayMiss(found) };
        }
        if (controller.signal.aborted) throw new DOMException("Aborted","AbortError");
        const { data, error } = await supabase.functions.invoke("ai-chat", {
          signal: controller.signal,
          body: {
            stream: true,
            messages: history.map((m) => ({
              role: m.role,
              content: m.contentRaw || (m.imageUrls?.length && !savePrompt
                ? [
                  { type: "text", text: m.content },
                  ...m.imageUrls.map((url) => ({ type: "image_url", image_url: { url } })),
                ]
                : m.content),
            })),
            session_id: sessionId,
            ...(isDemo ? {demo_subscription_snapshot:{subscriptions:[...subscriptionDemoRef.current.subscriptions],subscription_payments:[...subscriptionDemoRef.current.subscription_payments]}} : {}),
          },
        });

        const invokeMsg = await messageFromAiInvoke(data, error);
        if (invokeMsg) throw new Error(invokeMsg);

        if (data instanceof Response) {
          streamed = true;
          for await (const payload of streamPayloads(data)) {
            if (controller.signal.aborted) throw new DOMException("Aborted","AbortError");
            const event = JSON.parse(payload);
            if (event.type === "stage") {
              const stage = event.stage === "context" ? t("正在读取分类和标签","Reading categories and tags") : event.stage === "reading" ? t("正在读取记录", "Reading records") : t("正在生成回复", "Writing reply");
              setReplyStages(previous => previous.at(-1) === stage ? previous : [...previous, stage]);
              partial = "";
              setReplyChunks([]);
            } else if (event.type === "delta" && typeof event.text === "string") {
              partial += event.text;
              setReplyChunks(previous => [...previous,event.text]);
            } else if (event.type === "done" && event.result) {
              return parseAgentChatContent({result:event.result});
            } else if (event.type === "error") throw new Error(event.message);
          }
          throw new Error(t("回复中断，请重试", "Reply interrupted. Try again."));
        }
        return parseAgentChatContent({ result: data?.result, raw: data?.raw });
      })();
      if (controller.signal.aborted) throw new DOMException("Aborted","AbortError");
      window.clearTimeout(stopTimer);
      setCanStop(false);
      if (conversationSessionRef.current !== sessionId) return;
      const operations: Operation[] = parsed.operations || [];
      const summary: string = parsed.summary || "无法理解请求";

      if (operations.length > 0) {
        if (aiMode === "direct" && savePrompt) {
          const { results: execResults, createdIds, hasError } = await executeOperations(operations);
          const assistantMsg: Message = {
            role: "assistant",
            content: `${summary}\n\n${execResults.join("\n")}`,
            operations,
            status: hasError ? "error" : "executed",
          };
          appendReply(assistantMsg);
          await saveMessage(sessionId, "assistant", assistantMsg.content, undefined, { operations });

          if (createdIds.length > 0) {
            setUndoBatches(batches => [...batches, [...createdIds].reverse()]);
          }

          toast({ title: hasError ? t("操作未全部完成", "Some actions failed") : t("AI 操作完成", "AI operation complete"), description: execResults.join(" · ") });
        } else {
          const previewLines = operations.map((op) => {
            if (op.module === "project_today") return `• 安排到今天：${op.data.project_name ? op.data.project_name + " · " : ""}${op.data.title}`;
            const label = moduleLabels[op.module] || op.module;
            const action = { create: t("新增", "Create"), update: t("更新", "Update"), delete: t("删除", "Delete") }[op.action] || op.action;
            if ((op.module === "todo" && (op.data.kind === "habit" || op.data.kind === "routine")) || op.module === "habit_log") {
              return `• ${formatOpPreview(op, action, label)}`;
            }
            const name = op.data.name || op.data.title || op.data.food_name || op.data.match?.name || op.data.match?.title || "";
            return `• ${action} ${label}「${name}」`;
          });
          const assistantMsg: Message = {
            role: "assistant",
            content: `${summary}\n\n${t("将执行以下操作：", "Will execute:")}\n${previewLines.join("\n")}`,
            operations,
            status: "preview",
          };
          appendReply(assistantMsg);
          await saveMessage(sessionId, "assistant", assistantMsg.content, undefined, { operations, preview: true });
        }
      } else {
        const assistantMsg: Message = { role: "assistant", content: summary };
        appendReply(assistantMsg);
        await saveMessage(sessionId, "assistant", summary);
      }

      setReplyAnnouncement(t("回复已完成","Reply complete"));
      if (!isDemo) refetchSessions();
    } catch (e: any) {
      const reason = controller.signal.aborted ? t("已停止回复", "Reply stopped") : e.message;
      setReplyAnnouncement(reason);
      appendReply({ role: "assistant", content: [partial,reason].filter(Boolean).join("\n\n"), streamed:true });
    } finally {
      window.clearTimeout(stopTimer);
      generation.current = null;
      setCanStop(false);
      conversationSessionRef.current = null;
      replyInFlightRef.current = false;
      setPendingReply(false);
      setLoading(false);
    }
  }

  const handleThreadAction = async (action: "copy" | "regenerate" | "speak" | "delete", id: string) => {
    const index = messages.findIndex((message) => messageId(message) === id);
    if (index < 0) return;
    const message = messages[index];
    const text = sanitizeAssistantContent(message.content);
    switch (action) {
      case "copy":
        try {
          await navigator.clipboard.writeText(text);
          toast({ title: t("已复制", "Copied") });
        } catch {
          toast({ title: t("无法复制消息", "Could not copy message"), variant: "destructive" });
        }
        break;
      case "speak":
        if (typeof window.speechSynthesis?.speak !== "function" || typeof SpeechSynthesisUtterance !== "function") {
          toast({ title: t("当前浏览器不支持朗读", "Read aloud is unavailable in this browser") });
          break;
        }
        window.speechSynthesis.cancel();
        const speech = new SpeechSynthesisUtterance(text);
        speech.lang = /\p{Script=Han}/u.test(text) ? "zh-CN" : "en";
        window.speechSynthesis.speak(speech);
        break;
      case "delete":
        if (!loading && !replyInFlightRef.current && !operationInFlightRef.current) {
          setHiddenMessages((previous) => new Set(previous).add(id));
        }
        break;
      case "regenerate": {
        if (loading || replyInFlightRef.current || operationInFlightRef.current) return;
        let promptIndex = index;
        while (promptIndex >= 0 && messages[promptIndex].role !== "user") promptIndex--;
        if (promptIndex < 0) return;
        const prompt = messages[promptIndex];
        await generateReply(messages.slice(0, promptIndex + 1), prompt, { text: prompt.content, savePrompt: false });
        break;
      }
    }
  };

  const handleConfirmExecute = async (msgIndex: number) => {
    const msg = messages[msgIndex];
    if (!msg?.operations || operationInFlightRef.current || replyInFlightRef.current || loading) return;
    operationInFlightRef.current = true;
    setLoading(true);
    try {
      const { results: execResults, hasError } = await executeOperations(msg.operations);
      const updatedMsg = reviseMessage(msg, {
        content: `${sanitizeAssistantContent(msg.content.split(/\n\n将执行以下操作|\n\nWill execute:/)[0])}\n\n${execResults.join("\n")}`,
        status: hasError ? "error" : "executed",
      });
      setMessages((prev) => prev.map((m) => m === msg ? updatedMsg : m));
      toast({ title: hasError ? t("操作未全部完成", "Some actions failed") : t("操作已执行", "Operation executed") });
    } catch (e: any) {
      toast({ title: t("执行失败", "Execution failed"), description: e.message, variant: "destructive" });
    } finally {
      operationInFlightRef.current = false;
      setLoading(false);
    }
  };

  const deleteSession = async (sessionId: string) => {
    await supabase.from("ai_messages").delete().eq("session_id", sessionId);
    await supabase.from("ai_sessions").delete().eq("id", sessionId);
    if (currentSessionId === sessionId) {
      startNewSession();
    }
    if (!isDemo) refetchSessions();
  };

  // Focus trap and Escape handling for accessible dialog navigation
  const dialogRef = useRef<HTMLDivElement>(null);

  // Keep the chat thread above the floating composer dock regardless of input lines, previews, or undo bar.
  useLayoutEffect(() => {
    const stage = dialogRef.current;
    const dock = dockRef.current;
    if (!isOpen || !stage || !dock) return;

    const syncClearance = () => {
      const bottom = parseFloat(window.getComputedStyle(dock).bottom) || 0;
      const clearance = Math.ceil(bottom + dock.offsetHeight + 16);
      stage.style.setProperty("--ai-dock-clearance", `${clearance}px`);
    };

    syncClearance();
    const observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(syncClearance);
    observer?.observe(dock);
    window.addEventListener("resize", syncClearance);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", syncClearance);
    };
  }, [isOpen, input, imagePreviews.length, undoBatches.length]);

  useLayoutEffect(() => {
    if (!input && inputRef.current) {
      inputRef.current.style.height = "";
    }
  }, [input]);

  // Trigger fullscreen shockwave halo + GPU-only pill-to-card spring (zero per-frame layout thrash)
  useLayoutEffect(() => {
    const shell = pillShellRef.current;
    const edge = metalEdgeRef.current;
    const card = cardOpenRef.current;

    window.cancelAnimationFrame(pillAnimRafRef.current);

    if (!isOpen) {
      const from = closingPillRect.current;
      closingPillRect.current = null;
      if (shell) {
        shell.style.transform = "";
        shell.style.borderRadius = "";
      }
      if (edge) edge.style.opacity = "0";
      if (shell && from && !prefersReducedMotionNow() && typeof shell.animate === "function") {
        const to = shell.getBoundingClientRect();
        if (to.width && to.height) {
          const animation = shell.animate([
            { transformOrigin: "0 0", transform: `translate(${from.x - to.x}px,${from.y - to.y}px) scale(${from.width / to.width},${from.height / to.height})` },
            { transformOrigin: "0 0", transform: "none" },
          ], { duration: durationMs.directional, easing: cssCurve.outStrong });
          return () => animation.cancel();
        }
      }
      return;
    }

    if (prefersReducedMotionNow()) {
      if (shell) shell.style.transform = "";
      if (card) card.style.opacity = "1";
      setHaloTriggerId((n) => n + 1);
      setStageRevealed(true);
      setBlurSettled(true);
      return;
    }

    const targetW = Math.min(460, Math.max(300, (typeof window !== "undefined" ? window.innerWidth : 720) - 24));
    const minSx = 300 / targetW;
    const minSy = 44 / 100;
    const t0 = performance.now();
    const isPointOrigin = haloOriginRef.current.kind === "point";
    let haloFired = false;

    if (isPointOrigin) {
      haloFired = true;
      setHaloTriggerId((n) => n + 1);
    }

    const animateOpen = (now: number) => {
      const elapsed = now - t0;

      if (!isPointOrigin && elapsed < PILL_DIP_MS) {
        const k = elapsed / PILL_DIP_MS;
        const dip = 1 - 0.03 * Math.sin(k * Math.PI * 0.5);
        if (shell) {
          shell.style.transform = `scale(${(minSx * dip).toFixed(4)}, ${(minSy * dip).toFixed(4)})`;
        }
        if (card) card.style.opacity = "0";
        pillAnimRafRef.current = window.requestAnimationFrame(animateOpen);
        return;
      }

      const se = isPointOrigin ? elapsed : elapsed - PILL_DIP_MS;
      if (!haloFired && se >= HALO_OPEN_DELAY_MS) {
        haloFired = true;
        setHaloTriggerId((n) => n + 1);
      }

      const st = Math.min(1, se / PILL_SPRING_MS);
      const p = pillSpringProgress(st);

      if (shell) {
        const sx = minSx + (1 - minSx) * p;
        const sy = minSy + (1 - minSy) * p;
        shell.style.transform = st < 1 ? `scale(${sx.toFixed(4)}, ${sy.toFixed(4)})` : "";
      }

      if (card) {
        const contentAlpha = st < 0.3 ? 0 : Math.min(1, (st - 0.3) / 0.45);
        card.style.opacity = contentAlpha.toFixed(3);
      }

      const et = Math.min(1, se / PILL_EDGE_MS);
      if (edge) {
        const easeOut = 1 - Math.pow(1 - et, 3);
        const angle = -60 + 360 * easeOut;
        edge.style.setProperty("--edge-angle", `${angle.toFixed(1)}deg`);
        edge.style.opacity = (Math.sin(Math.PI * et) * 0.75).toFixed(3);
      }

      if (se < Math.max(PILL_SPRING_MS, PILL_EDGE_MS)) {
        pillAnimRafRef.current = window.requestAnimationFrame(animateOpen);
      } else {
        if (edge) edge.style.opacity = "0";
        if (shell) shell.style.transform = "";
        if (card) card.style.opacity = "1";
      }
    };

    pillAnimRafRef.current = window.requestAnimationFrame(animateOpen);
    return () => {
      window.cancelAnimationFrame(pillAnimRafRef.current);
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const container = dialogRef.current;
    if (!container) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) {
        e.preventDefault();
        closePanel();
        return;
      }
      if (e.key !== "Tab") return;
      const currentFocusables = Array.from(
        container.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => !el.hasAttribute("disabled") && el.offsetParent !== null);

      if (currentFocusables.length === 0) return;
      const first = currentFocusables[0];
      const last = currentFocusables[currentFocusables.length - 1];

      if (e.shiftKey) {
        if (document.activeElement === first) {
          last.focus();
          e.preventDefault();
        }
      } else {
        if (document.activeElement === last) {
          first.focus();
          e.preventDefault();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, showHistory, closePanel]);

  const tipExamples = [
    t("午饭吃了拉面，花了30元，大概600卡", "Had ramen for lunch, 30 CNY, ~600 kcal"),
    t("明天下午3点开会，大概1小时", "Meeting tomorrow at 3 PM for 1 hour"),
  ];

  return (
    <div data-ai-overlay-root="">
      {/* Fullscreen WebGL2 Shockwave Halo (hidden at rest, 0 GPU cost) */}
      <ShockwaveHaloOverlay
        triggerId={haloTriggerId}
        origin={haloOrigin}
        palette="aurora"
        onWaveReveal={() => {
          setStageRevealed(true);
          setBlurSettled(true);
        }}
        onSweepComplete={() => {
          setStageRevealed(true);
          setBlurSettled(true);
        }}
      />

      {/* Fullscreen blurred backdrop (takes over cleanly after shockwave sweep) */}
      {isOpen && (
        <div
          ref={backdropRef}
          className="ai-fullscreen-blur"
          data-open={blurSettled ? "true" : "false"}
          onClick={closePanel}
        />
      )}

      {/* Fullscreen floating AI conversation & history stage */}
      {isOpen && (
        <div
          ref={dialogRef}
          className="ai-fullscreen-stage"
          data-revealed={stageRevealed ? "true" : "false"}
          role="dialog"
          aria-modal="true"
          aria-label={t("AI 助手", "AI Assistant")}
        >
          {/* Floating top bar */}
          <div className={`ai-fullscreen-header ${isDemo ? "!pt-14" : ""}`} onClick={(e) => e.stopPropagation()}>
            <div className="ai-glass-pill">
              <Bot className="h-4 w-4 text-primary" />
              <span data-search-id={isOpen && !showHistory ? currentSessionId : undefined} className="font-medium text-sm text-foreground">{t("AI 助手", "AI Assistant")}</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground">
                {aiMode === "direct" ? t("直接模式", "Direct mode") : t("确认模式", "Confirm mode")}
              </span>
            </div>
            <div className="ai-glass-pill gap-1 py-1 px-1.5">
              <Button
                variant="ghost"
                size="icon"
                disabled={loading}
                className="h-7 w-7 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted"
                onClick={() => setShowHistory(!showHistory)}
                aria-label={t("历史会话", "History")}
                title={t("历史会话", "History")}
              >
                <History className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                disabled={loading || !!readingSession}
                className="h-7 w-7 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted"
                onClick={startNewSession}
                aria-label={t("新对话", "New chat")}
                title={t("新对话", "New chat")}
              >
                <Plus className="h-4 w-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted"
                onClick={closePanel}
                aria-label={t("关闭", "Close")}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          </div>

          <div className="ai-fullscreen-body" onClick={(e) => e.stopPropagation()}>
            {showHistory ? (
              <div className="ai-history-surface relative space-y-1">
                <Paragraph className="text-xs text-muted-foreground mb-2">
                  {sessionQuery.data === undefined && !isDemo
                    ? t("历史会话", "Conversation history")
                    : t(`最近 ${sessions.length} 个会话`, `${sessions.length} recent sessions`)}
                </Paragraph>
                {historyLoading && (
                  <div role="status" aria-busy="true" aria-label={t("正在读取历史会话", "Loading conversation history")} className="flex min-h-12 flex-col justify-center gap-2 px-2">
                    {showHistorySkeleton && <><Skeleton aria-hidden="true" className="h-4 w-2/3" /><Skeleton aria-hidden="true" className="h-2 w-16" /></>}
                  </div>
                )}
                <AnimatePresence mode="popLayout">
                  {historyFeedback.failed && <ReadFailure key="history-failure" size="card" title={t("历史会话暂时无法读取", "Couldn't load conversation history")} {...historyFeedback} />}
                </AnimatePresence>
                {sessions.map((s: any) => (
                  <div key={s.id}>
                    <div className={`flex items-center justify-between rounded-lg p-2 hover:bg-muted/70 ${currentSessionId === s.id ? "bg-muted/80 font-medium" : ""}`}>
                      <button
                        type="button"
                        className="min-w-0 flex-1 rounded text-left focus-visible:ring-1 focus-visible:ring-primary"
                        aria-label={s.title || t("无标题", "Untitled")}
                        aria-busy={readingSession === s.id}
                        aria-disabled={!!readingSession}
                        onClick={() => void loadSession(s.id)}
                      >
                        <span className="block truncate text-sm text-foreground">{s.title || t("无标题", "Untitled")}</span>
                        <span className="flex h-4 items-center text-[10px] text-muted-foreground">
                          {readingSession === s.id && showHistoryWait && historyFailure !== s.id
                            ? <span role="status" aria-label={t("正在读取会话", "Loading conversation")}><Skeleton className="h-2 w-16" /></span>
                            : format(new Date(s.updated_at), "MM/dd HH:mm")}
                        </span>
                      </button>
                      <Button
                        variant="ghost"
                        size="icon"
                        disabled={!!readingSession}
                        aria-label={t("删除会话", "Delete session")}
                        className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        onClick={() => void deleteSession(s.id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                    {historyFailure === s.id && (
                      <ReadFailure
                        className="px-2"
                        size="row"
                        title={t("这条会话暂时无法打开", "Couldn't open this conversation")}
                        offline={!navigator.onLine}
                        retry={() => loadSession(s.id)}
                        retrying={readingSession === s.id}
                      />
                    )}
                  </div>
                ))}
                {!historyLoading && !historyFeedback.failed && sessions.length === 0 && (
                  <EmptyState size="row" title={t("暂无历史会话", "No history")} className="min-h-12 px-2" />
                )}
              </div>
            ) : (
              <div className="flex-1 min-h-0 flex flex-col">
                <span role="status" className="sr-only">{replyAnnouncement}</span>
                <CirrusChatThread
                  transparent
                  pendingReply={pendingReply}
                  pendingContent={
                    replyChunks.length === 0 ? (
                      <div data-glass="" className="cirrus-thinking-pill">
                        <ThinkingMatrix />
                        <div role="status" className="cirrus-thinking-copy">
                          <span className="cirrus-thinking-label">{replyStages.at(-1) || "Thinking"}</span>
                        </div>
                        {canStop && (
                          <Button size="sm" variant="ghost" className="h-6 px-2 text-xs text-[color:var(--glass-ink-2)] hover:text-[color:var(--glass-ink)]" onClick={() => generation.current?.abort()}>
                            {t("停止回复", "Stop reply")}
                          </Button>
                        )}
                      </div>
                    ) : (
                      <div data-glass="" className="cirrus-stream-card">
                        <div role="status" className="cirrus-stream-stages">
                          <ThinkingMatrix size="sm" />
                          <div className="space-y-0.5 text-xs">
                            {replyStages.map((step, i) => (
                              <div key={i} className={i === replyStages.length - 1 ? "cirrus-thinking-label" : "opacity-65"}>
                                {i < replyStages.length - 1 ? "✓ " : ""}{step}
                              </div>
                            ))}
                          </div>
                        </div>
                        <p aria-live="off" className="cirrus-stream-text">{replyChunks.map((chunk, i) => <span key={i}>{chunk}</span>)}<i aria-hidden="true" /></p>
                        {canStop && <Button size="sm" variant="ghost" className="mt-1 h-7 px-2 text-xs" onClick={() => generation.current?.abort()}>{t("停止回复", "Stop reply")}</Button>}
                      </div>
                    )
                  }
                  busy={loading}
                  lang={lang}
                  t={t}
                  onAction={handleThreadAction}
                  empty={
                    <div className="text-center text-sm py-10 space-y-3">
                      <Paragraph className="text-xs font-medium text-muted-foreground">{t("试试直接说：", "Try saying:")}</Paragraph>
                      <div className="flex flex-wrap justify-center gap-2">
                        {tipExamples.map((tip) => (
                          <button
                            key={tip}
                            type="button"
                            className="ai-tip-chip"
                            onClick={() => {
                              setInput(tip);
                              inputRef.current?.focus();
                            }}
                          >
                            {tip}
                          </button>
                        ))}
                        <button
                          type="button"
                          className="ai-tip-chip inline-flex items-center gap-1.5"
                          onClick={() => fileInputRef.current?.click()}
                        >
                          <Camera className="h-3.5 w-3.5 shrink-0" />
                          {t("拍小票自动识别记账", "Snap receipt for auto-expense")}
                        </button>
                      </div>
                    </div>
                  }
                  messages={messages.flatMap((msg, index) => {
                    const id = messageId(msg);
                    if (hiddenMessages.has(id)) return [];
                    return [{
                      id,
                      role: msg.role,
                      streamed:msg.streamed,
                      text: sanitizeAssistantContent(msg.content),
                      canRegenerate: firstPromptIndex >= 0 && firstPromptIndex <= index,
                      before: Boolean(msg.imageUrls?.length) && (
                        <div className="flex gap-1 mb-1 flex-wrap">
                          {msg.imageUrls?.map((url, idx) => (
                            <img key={idx} src={url} alt="上传图片" className="h-16 w-16 object-cover rounded" />
                          ))}
                        </div>
                      ),
                      after: (
                        <>
                          {msg.streamed && <div className="flex gap-2">
                            <Button variant="ghost" size="sm" onClick={() => void handleThreadAction("copy",id)}>{t("复制","Copy")}</Button>
                            <Button variant="ghost" size="sm" disabled={loading} onClick={() => void handleThreadAction("regenerate",id)}>{t("重新生成","Retry")}</Button>
                          </div>}
                          {msg.status === "executed" && (
                            <div data-chat-status="executed" className="flex items-center gap-1 mt-1 text-xs">
                              <Check className="h-3 w-3" /> {t("已执行", "Executed")}
                            </div>
                          )}
                          {msg.status === "error" && (
                            <div data-chat-status="error" className="flex items-center gap-1 mt-1 text-xs">
                              <AlertCircle className="h-3 w-3" /> {t("部分失败", "Partial failure")}
                            </div>
                          )}
                          {msg.status === "preview" && (
                            <div className="mt-2 flex flex-wrap gap-2">
                              <Button size="sm" className="h-7 text-xs bg-accent hover:bg-accent/90 text-accent-foreground" onClick={() => handleConfirmExecute(index)} disabled={loading}>
                                <Check className="h-3 w-3 mr-1" /> {t("确认执行", "Confirm")}
                              </Button>
                              <Button data-glass-secondary variant="ghost" size="sm" className="h-7 text-xs text-[color:var(--glass-ink-2)] hover:bg-[var(--glass-row-hover)] hover:text-[color:var(--glass-ink)]" disabled={loading} onClick={() => {
                                setMessages((previous) => previous.map((entry) => entry === msg
                                  ? reviseMessage(entry, { status: undefined, content: entry.content + `\n\n${t("已取消", "Cancelled")}` })
                                  : entry));
                              }}>
                                {t("取消", "Cancel")}
                              </Button>
                            </div>
                          )}
                        </>
                      ),
                    }];
                  })}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Bottom-centered Springing AI Pill -> Card (always mounted when showLauncher or open) */}
      {(showLauncher || isOpen || undoBatches.length > 0) && (
        <div ref={dockRef} className="ai-pill-dock" style={!showLauncher && !isOpen ? { display: "none" } : undefined} data-open={isOpen ? "true" : "false"} onClick={(e) => e.stopPropagation()}>
          {/* Floating Undo Bar above the card */}
          {undoBatches[0] && (
            <UndoBatch key={undoBatches[0][0].id} records={undoBatches[0]} visible={isOpen} onFinish={finishUndo} />
          )}

          {/* Floating Image Previews above the card */}
          {isOpen && imagePreviews.length > 0 && (
            <div className="ai-glass-pill w-full max-w-[460px] flex-wrap gap-1.5 rounded-2xl p-2">
              {imagePreviews.map((url, i) => (
                <div key={i} className="relative">
                  <img src={url} alt="" className="h-12 w-12 object-cover rounded-lg" />
                  <button
                    type="button"
                    className="absolute -top-1 -right-1 bg-destructive text-destructive-foreground rounded-full h-5 w-5 flex items-center justify-center text-[10px]"
                    onClick={() => removeImage(i)}
                    aria-label={t("移除图片", "Remove image")}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}

          <div ref={pillShellRef} className="ai-pill-shell" data-open={isOpen ? "true" : "false"}>
            <div ref={metalEdgeRef} className="ai-metal-edge" aria-hidden="true" />

            {!isOpen ? (
              <button
                ref={(el) => {
                  pillRestRef.current = el;
                  launcherRef.current = el;
                }}
                type="button"
                className="ai-pill-rest"
                onClick={(e) => openPanel(e.currentTarget)}
                aria-label={t("打开 AI 助手", "Open AI Assistant")}
              >
                <Sparkles className="h-4 w-4 shrink-0 text-foreground" />
                <span className="truncate">{t("问 AI 或快速记录…", "Ask AI or quick capture…")}</span>
                <kbd className="ml-auto font-mono text-[11px] opacity-60">⌘J</kbd>
              </button>
            ) : (
              <div ref={cardOpenRef} className="ai-card-open">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={handleImageSelect}
                />
                <div className="ai-card-input-wrap">
                  <textarea
                    ref={inputRef}
                    value={input}
                    onChange={(e) => {
                      setInput(e.target.value);
                      const el = e.target;
                      el.style.height = "auto";
                      el.style.height = Math.min(el.scrollHeight, 160) + "px";
                    }}
                    onPaste={handlePaste}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
                        e.preventDefault();
                        handleSend();
                      }
                    }}
                    placeholder={t("描述你要记录的内容...（可粘贴图片）", "Describe what to record... (paste images)")}
                    className="ai-card-textarea"
                    rows={1}
                    disabled={loading}
                    aria-label={t("消息输入", "Message input")}
                  />
                </div>
                <div className="ai-card-divider" />
                <div className="ai-card-toolbar">
                  <button
                    type="button"
                    className="ai-card-tool-btn"
                    onClick={() => fileInputRef.current?.click()}
                    aria-label={t("添加图片", "Attach image")}
                    title={t("添加图片", "Attach image")}
                  >
                    <Image className="h-4 w-4" />
                  </button>
                  <span className="h-4 w-px bg-border mx-0.5" aria-hidden="true" />
                  <span className="ai-card-mode-chip">
                    {aiMode === "direct" ? t("直接模式", "Direct mode") : t("确认模式", "Confirm mode")}
                  </span>
                  <KineticSendButton
                    launchKey={sendPulse}
                    hasContent={Boolean(input.trim() || imageFiles.length > 0)}
                    disabled={loading}
                    className="ai-card-send-btn"
                    onClick={handleSend}
                    aria-label={t("发送", "Send")}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
