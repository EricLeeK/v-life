import { readTextAnswer } from "@/lib/aiTextStream";
import { getErrorMessage } from "@/lib/errorMessage";
import { Heading, Paragraph } from "@/components/ui/typography";
import { StudyMarkdown } from "@/components/preparation/StudyMarkdown";
import { moduleFigure } from "@/components/concepts/catalog";
import { HairlineFigure } from "@/components/concepts/HairlineFigure";
import { EmptyState } from "@/components/ui/empty-state";
import { useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from "react";
import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { motionTokens } from "@/lib/motion-tokens";
import { format } from "date-fns";
import { DateField } from "@/components/arc/DateField";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import remarkBreaks from "remark-breaks";
import rehypeKatex from "rehype-katex";
import "katex/dist/katex.min.css";
import {
  BookOpen,
  Edit2,
  Eye,
  Plus,
  Trash2,
  Sparkles,
  Wand2,
  FileText,
  Check,
  Copy,
  Loader2,
  RotateCcw,
  ChevronDown,
  GraduationCap,
  Lightbulb,
  ListTree,
  BookMarked,
  Focus,
  Minimize2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ArcScope } from "@/components/arc/ArcScope";
import SegmentedControl from "@/vendor/uiarc/registry/components/segmented-control/segmented-control";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLang } from "@/contexts/LanguageContext";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { messageFromAiInvoke } from "@/lib/aiErrors";
import { noteTextFromAiChat } from "@/lib/aiNoteResponse";
import type { Tables } from "@/integrations/supabase/types";
import { trapTabFocus } from "@/components/zenFocus";
import { captureSharedElement, morphSurfaceOpen, rectOf, useSharedElement, type ContinuityRect } from "@/lib/continuity";
import "./zen-workspace.css";

type LearningCourse = Tables<"learning_courses">;
type LearningNote = Tables<"learning_notes">;
export type LearningNoteCreateValues = Pick<LearningNote, "course_id" | "title" | "content" | "tags" | "note_date">;
export type LearningNoteSaveValues = LearningNoteCreateValues & { id: string };
export type LearningNoteSaveOptions = { source?: "auto" | "manual" };
export type LearningNoteDeleteValues = Pick<LearningNote, "id" | "course_id">;

export interface LearningNotePanelHandle {
  saveBeforeLeave: () => Promise<boolean>;
}

interface LearningNotePanelProps {
  ref?: Ref<LearningNotePanelHandle>;
  initialNoteId?: string;
  onSelectedNoteChange?: (id: string | undefined) => void;
  course: LearningCourse;
  notes: LearningNote[];
  onCreateNote: (values: LearningNoteCreateValues) => Promise<LearningNote | undefined> | LearningNote | undefined;
  onSaveNote: (values: LearningNoteSaveValues, options?: LearningNoteSaveOptions) => Promise<unknown> | unknown;
  onDeleteNote: (values: LearningNoteDeleteValues) => Promise<unknown> | unknown;
}

function todayString() {
  return format(new Date(), "yyyy-MM-dd");
}

function tagsToText(tags: string[] | null | undefined) {
  return (tags || []).join(", ");
}

function textToTags(value: string) {
  return value
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

const NO_EMOJI = "禁止使用任何 emoji、表情符号或装饰性符号，只用纯文字与 Markdown。";

const POLISH_PROMPTS = {
  academic: `请对以下学习笔记内容进行【学术与技术规范化润色】。要求：1. 纠正错别字与语法错误；2. 规范学术/技术专业术语；3. 采用严谨、流畅、客观的学术表达；4. 严禁改变或遗漏原始笔记中的核心知识点与结论。保持 Markdown 格式不变。${NO_EMOJI}`,
  accessible: `请对以下学习笔记内容进行【通俗易懂化重写】。要求：1. 用生动清晰、通俗易懂的语言解释复杂概念；2. 适当使用直观比喻或生活化场景帮助理解；3. 保持结构层次清晰；4. 保持核心知识点准确。保持 Markdown 格式不变。${NO_EMOJI}`,
  concise: `请对以下学习笔记内容进行【逻辑提炼与精简】。要求：1. 提取核心干货与要点；2. 去除废话与冗余修饰；3. 采用清晰的层次结构与列表展现；4. 保留所有关键数据与结论。保持 Markdown 格式不变。${NO_EMOJI}`,
  elaborate: `请对以下学习笔记内容进行【专业深度扩充】。要求：1. 在保留原笔记全部内容的基础上，补充相关的背景知识、核心定义释义；2. 对关键推导或原理进行进一步说明；3. 补充易错点提示或总结。保持 Markdown 格式不变。${NO_EMOJI}`,
};

const FORMAT_PROMPT = `你是一位精通 Markdown 和 Obsidian 知识管理的排版专家。请对以下学习笔记进行【Obsidian 级别的 Markdown 格式排版优化】。

优化规则：
1. **层级标题**：根据内容逻辑结构，合理添加或调整 Markdown 标题 (#, ##, ###)，使大纲一目了然。
2. **段落与空行**：段落、标题、公式块、代码块之间增加合理空行，保持良好呼吸感。
3. **列表与缩进**：适合列举的内容改写为无序列表 (- ) 或有序列表 (1. )，嵌套要点保持 2~4 空格缩进。
4. **重点高亮**：对核心概念、关键术语、核心结论进行 **加粗** 或 \`行内代码\` 强调。
5. **数学公式标准化**：自动识别数学表达式，将其规范书写为标准 LaTeX 格式（行内公式用 $ ... $，独立块公式用 $$ ... $$）。
6. **引用块**：将核心直觉、总结、重要提醒提炼为引用块 (> )。
7. **代码块**：包含代码时使用带有语言标识的代码块 (\`\`\`python, \`\`\`js 等)。
8. **忠实原文**：绝不改变或删减笔记原本的思想、事实与知识点内容，只重构排版视觉体验。
9. **${NO_EMOJI}**

只直接返回优化后的 Markdown 文本，不要包含任何前言或总结废话。`;

export function LearningNotePanel({ ref, course, notes, onCreateNote, onSaveNote, onDeleteNote, initialNoteId, onSelectedNoteChange }: LearningNotePanelProps) {
  const { t } = useLang();
  const { toast } = useToast();
  const reduced = useReducedMotion();
  const noteListGroupId = useId();
  const [selectedNoteId, setSelectedNoteId] = useState<string | undefined>(() => notes[0]?.id);
  const [noteSwitchDir, setNoteSwitchDir] = useState<-1 | 0 | 1>(0);
  const [draftNoteId, setDraftNoteId] = useState<string | undefined>(() => notes[0]?.id);
  const draftIdRef = useRef(draftNoteId);
  draftIdRef.current = draftNoteId;
  const [activeTab, setActiveTab] = useState<"preview" | "edit">("preview");
  const previewTitleRef = useRef<HTMLHeadingElement>(null);
  const editTitleRef = useRef<HTMLInputElement>(null);
  useSharedElement("learning-note-preview-title", previewTitleRef, { kind: "inScreen", uniformScale: true });
  useSharedElement("learning-note-edit-title", editTitleRef, { kind: "inScreen", uniformScale: true });

  const switchNoteTab = (next: "preview" | "edit") => {
    if (next === activeTab) return;
    if (next === "edit" && previewTitleRef.current) {
      captureSharedElement("learning-note-edit-title", previewTitleRef.current);
    } else if (next === "preview" && editTitleRef.current) {
      captureSharedElement("learning-note-preview-title", editTitleRef.current);
    }
    setActiveTab(next);
  };
  const [isDirty, setIsDirty] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"saved" | "unsaved" | "saving" | "error">("saved");
  const zenToggleRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const zenBeforeRectRef = useRef<ContinuityRect | null>(null);
  const wasZenMode = useRef(false);
  const [form, setForm] = useState(() => ({
    title: notes[0]?.title || "",
    content: notes[0]?.content || "",
    tagsText: tagsToText(notes[0]?.tags),
    note_date: notes[0]?.note_date || todayString(),
  }));

  // AI Note Assistant Dialog State
  const [isAiDialogOpen, setIsAiDialogOpen] = useState(false);
  const [aiToolMode, setAiToolMode] = useState<"polish" | "format">("polish");
  const [polishStyle, setPolishStyle] = useState<"academic" | "accessible" | "concise" | "elaborate">("academic");
  const [customPrompt, setCustomPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const aiRequest = useRef<AbortController | null>(null);
  const [aiPartial, setAiPartial] = useState("");
  const [aiFailure, setAiFailure] = useState("");
  const [generatedResult, setGeneratedResult] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const selectedNote = useMemo(
    () => notes.find((note) => note.id === selectedNoteId) || notes[0],
    [notes, selectedNoteId],
  );

  const formRef = useRef(form);
  formRef.current = form;
  const dirtyRef = useRef(isDirty);
  dirtyRef.current = isDirty;
  const availableInitialNoteId = notes.find(note => note.id === initialNoteId)?.id;
  useEffect(() => { if (availableInitialNoteId) setSelectedNoteId(availableInitialNoteId); }, [availableInitialNoteId]);
  useEffect(() => { onSelectedNoteChange?.(selectedNote?.id); }, [selectedNote?.id, onSelectedNoteChange]);
  const selectedNoteRef = useRef(selectedNote);
  selectedNoteRef.current = selectedNote;
  const onSaveNoteRef = useRef(onSaveNote);
  onSaveNoteRef.current = onSaveNote;
  const savingRef = useRef(false);
  const pendingSavesRef = useRef(0);
  const saveQueueRef = useRef<Promise<void>>(Promise.resolve());
  const confirmDeleteTimer = useRef<number | null>(null);
  const deletingId = useRef<string | null>(null);
  const [busyDelete, setBusyDelete] = useState<string | null>(null);
  const [deleteFailure, setDeleteFailure] = useState<{ id: string; reason: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!zenMode || isAiDialogOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      event.preventDefault();
      zenBeforeRectRef.current = rectOf(panelRef.current);
      setZenMode(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [zenMode, isAiDialogOpen]);

  useLayoutEffect(() => {
    if (zenBeforeRectRef.current && panelRef.current) {
      morphSurfaceOpen(
        panelRef.current,
        { rect: zenBeforeRectRef.current, borderRadius: 0 },
        // Same content before and after: it keeps its real size while the frame grows or shrinks around it.
        { kind: "fullscreen", targetBorderRadius: 0, fadeDirectChildren: true, content: "reveal" },
      );
      zenBeforeRectRef.current = null;
    }
    if (wasZenMode.current && !zenMode) zenToggleRef.current?.focus();
    wasZenMode.current = zenMode;
  }, [zenMode]);

  const markDirty = () => {
    setIsDirty(true);
    setSaveStatus("unsaved");
  };

  const clearConfirmDeleteTimer = () => {
    if (confirmDeleteTimer.current != null) {
      window.clearTimeout(confirmDeleteTimer.current);
      confirmDeleteTimer.current = null;
    }
  };

  const persist = async (
    source: "auto" | "manual",
    override?: Partial<typeof form>,
  ) => {
    const note = selectedNoteRef.current;
    if (!note || deletingId.current === note.id) return;
    const next = { ...formRef.current, ...override };
    pendingSavesRef.current += 1;
    savingRef.current = true;
    setSaveStatus("saving");
    const queuedSave = saveQueueRef.current.catch(() => {}).then(async () => {
      try {
        await onSaveNoteRef.current(
          {
            id: note.id,
            course_id: course.id,
            title: next.title.trim() || t("未命名笔记", "Untitled Note"),
            content: next.content,
            tags: textToTags(next.tagsText),
            note_date: next.note_date || null,
          },
          { source },
        );
        const unchanged = JSON.stringify(formRef.current) === JSON.stringify(next);
        if (unchanged && pendingSavesRef.current === 1) {
          dirtyRef.current = false;
          setIsDirty(false);
          setSaveStatus("saved");
        }
      } catch (error) {
        setSaveStatus("error");
        throw error;
      } finally {
        pendingSavesRef.current -= 1;
        savingRef.current = pendingSavesRef.current > 0;
        if (savingRef.current) setSaveStatus("saving");
      }
    });
    saveQueueRef.current = queuedSave.then(() => {}, () => {});
    return queuedSave;
  };

  useImperativeHandle(ref, () => ({
    saveBeforeLeave: async () => {
      try {
        if (dirtyRef.current) await persist("auto");
        await saveQueueRef.current;
        return !dirtyRef.current;
      } catch {
        return false;
      }
    },
  }));

  useEffect(() => {
    if (!selectedNote && notes.length === 0) {
      setSelectedNoteId(undefined);
      setDraftNoteId(undefined);
      setForm({ title: "", content: "", tagsText: "", note_date: todayString() });
      setIsDirty(false);
      setSaveStatus("saved");
      return;
    }

    // 新建笔记后 notes 可能尚未包含新笔记：保留 handleCreate 设置的选择与表单，等数据到达再同步
    if (
      selectedNoteId &&
      draftNoteId === selectedNoteId &&
      !notes.some((note) => note.id === selectedNoteId)
    ) {
      return;
    }

    if (selectedNote && selectedNote.id !== selectedNoteId) {
      setSelectedNoteId(selectedNote.id);
    }

    if (selectedNote && (draftNoteId !== selectedNote.id || !isDirty)) {
      setForm({
        title: selectedNote.title || "",
        content: selectedNote.content || "",
        tagsText: tagsToText(selectedNote.tags),
        note_date: selectedNote.note_date || todayString(),
      });
      setDraftNoteId(selectedNote.id);
      setIsDirty(false);
      setSaveStatus("saved");
    }
  }, [notes, selectedNote, selectedNoteId, draftNoteId, isDirty]);

  useEffect(() => {
    if (!isDirty || !selectedNote) return;
    const timer = window.setTimeout(() => {
      void persist("auto").catch(() => {});
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [form, isDirty, selectedNote?.id]);

  useEffect(() => {
    const flush = () => {
      if (dirtyRef.current && selectedNoteRef.current) {
        void persist("auto").catch(() => {});
      }
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };
    window.addEventListener("pagehide", flush);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("pagehide", flush);
      document.removeEventListener("visibilitychange", onVisibility);
      flush();
    };
  }, []);

  const handleSelectNote = async (id: string) => {
    if (id === selectedNoteId) return;
    if (dirtyRef.current) {
      try {
        await persist("auto");
      } catch {
        return;
      }
      if (dirtyRef.current) return;
    }
    clearConfirmDeleteTimer();
    setConfirmDelete(false);
    const prevIdx = notes.findIndex((n) => n.id === selectedNote?.id);
    const nextIdx = notes.findIndex((n) => n.id === id);
    if (prevIdx !== -1 && nextIdx !== -1) setNoteSwitchDir(nextIdx > prevIdx ? 1 : -1);
    setSelectedNoteId(id);
    setActiveTab("preview");
  };

  const handleCreate = async () => {
    if (dirtyRef.current) {
      try {
        await persist("auto");
      } catch {
        return;
      }
      if (dirtyRef.current) return;
    }
    const created = await onCreateNote({
      course_id: course.id,
      title: t("新笔记", "New Note"),
      content: "",
      tags: [],
      note_date: todayString(),
    });
    if (created?.id) {
      setSelectedNoteId(created.id);
      setDraftNoteId(created.id);
      setForm({
        title: created.title || t("新笔记", "New Note"),
        content: created.content || "",
        tagsText: tagsToText(created.tags),
        note_date: created.note_date || todayString(),
      });
      setIsDirty(false);
      setSaveStatus("saved");
      setActiveTab("edit");
    }
  };

  const handleDelete = async () => {
    if (!selectedNote || deletingId.current) return;
    const id = selectedNote.id;
    deletingId.current = id;
    setBusyDelete(id);
    setDeleteFailure(null);
    try {
      await saveQueueRef.current;
      await onDeleteNote({ id, course_id: course.id });
      if (draftIdRef.current && draftIdRef.current !== id) return;
      const remaining = notes.filter(note => note.id !== id);
      setSelectedNoteId(remaining[0]?.id);
      setDraftNoteId(remaining[0]?.id);
      setIsDirty(false);
      setActiveTab("preview");
    } catch (error) {
      setDeleteFailure({ id, reason: getErrorMessage(error) });
    } finally {
      deletingId.current = null;
      setBusyDelete(null);
    }
  };

  // 删除需两次点击确认：第一次进入待确认状态，3 秒内再次点击才执行删除
  const deleteFailed = !!selectedNote && deleteFailure?.id === selectedNote.id;
  const requestDelete = () => {
    if (deletingId.current) return;
    if (!confirmDelete && !deleteFailed) {
      setConfirmDelete(true);
      clearConfirmDeleteTimer();
      confirmDeleteTimer.current = window.setTimeout(() => setConfirmDelete(false), 3000);
      return;
    }
    clearConfirmDeleteTimer();
    setConfirmDelete(false);
    void handleDelete();
  };

  useEffect(
    () => () => {
      if (confirmDeleteTimer.current != null) {
        window.clearTimeout(confirmDeleteTimer.current);
      }
    },
    [],
  );

  // 待确认状态下点击其他区域或按 Esc 立即取消，无需等 3 秒超时
  useEffect(() => {
    if (!confirmDelete) return;
    const cancel = () => {
      clearConfirmDeleteTimer();
      setConfirmDelete(false);
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-delete-confirm]")) return;
      cancel();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") cancel();
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [confirmDelete]);

  useEffect(() => {
    setIsGenerating(false);
    setAiPartial("");
    setAiFailure("");
    setGeneratedResult(null);
    return () => { aiRequest.current?.abort(); aiRequest.current = null; };
  }, [selectedNote?.id,isAiDialogOpen,aiToolMode]);

  const handleOpenAiDialog = (mode: "polish" | "format" = "polish") => {
    setAiToolMode(mode);
    setGeneratedResult(null);
    setCopied(false);
    setIsAiDialogOpen(true);
  };

  const handleRunAi = async () => {
    if (!form.content.trim()) {
      toast({
        title: t("笔记内容为空", "Note content is empty"),
        description: t("请先在笔记中输入内容，再使用 AI 优化助手。", "Please enter note content first."),
        variant: "destructive",
      });
      return;
    }
    if (aiRequest.current) return;
    const controller = new AbortController();
    aiRequest.current = controller;
    setAiPartial("");
    setAiFailure("");
    setIsGenerating(true);

    try {
      let systemInstruction = "";
      if (aiToolMode === "format") {
        systemInstruction = FORMAT_PROMPT;
      } else {
        if (customPrompt.trim()) {
          systemInstruction = `你是一位专业的内容编辑。请对学习笔记进行优化，具体要求：${customPrompt.trim()}。请保持知识点准确，按 Markdown 格式直接输出结果，不要包含任何对话废话。禁止使用任何 emoji、表情符号或装饰性符号。`;
        } else {
          systemInstruction = POLISH_PROMPTS[polishStyle];
        }
      }

      const { data, error } = await supabase.functions.invoke("ai-chat", {
        signal:controller.signal,
        body: {
          stream:true,
          messages: [
            { role: "system", content: systemInstruction },
            { role: "user", content: form.content },
          ],
          mode: "note",
        },
      });

      const errText = await messageFromAiInvoke(data, error);
      if (errText) throw new Error(errText);
      const answer = await readTextAnswer(data,text => { if (aiRequest.current === controller) setAiPartial(text); });
      if (aiRequest.current !== controller || controller.signal.aborted) return;
      const content = noteTextFromAiChat(answer);
      if (!content) throw new Error(t("没有收到可用的文本结果，请重试。", "No usable text was returned. Try again."));
      setAiPartial("");
      setGeneratedResult(content);
      toast({ title: t("AI 优化成功", "AI Optimization Complete") });
    } catch (error: unknown) {
      if (aiRequest.current === controller) setAiFailure(controller.signal.aborted ? t("已停止生成","Generation stopped") : error instanceof Error ? error.message : String(error));
    } finally {
      if (aiRequest.current === controller) { aiRequest.current=null; setIsGenerating(false); }
    }
  };

  const handleApplyAiResult = async () => {
    if (!generatedResult) return;
    const next = { ...formRef.current, content: generatedResult };
    setForm(next);
    formRef.current = next;
    dirtyRef.current = true;
    try {
      await persist("manual", { content: generatedResult });
      setIsAiDialogOpen(false);
      setActiveTab("preview");
    } catch {
      setIsDirty(true);
    }
  };

  const handleCopyResult = () => {
    if (!generatedResult) return;
    navigator.clipboard.writeText(generatedResult);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast({ title: t("已复制到剪贴板", "Copied to clipboard") });
  };

  return (
    <div
      ref={panelRef}
      className={`h-full min-h-0 flex flex-col bg-background ${zenMode ? "learning-note-panel--zen" : ""}`}
      role={zenMode ? "dialog" : undefined}
      aria-modal={zenMode ? true : undefined}
      aria-label={zenMode ? t("专注学习工作区", "Focused learning workspace") : undefined}
      onKeyDown={trapTabFocus}
    >
      <div data-search-id={course.id} className="learning-note-panel__header border-b border-border bg-card px-4 py-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              {notes.length > 0 && <HairlineFigure name={moduleFigure.learning} className="workbench-mark" surface="card" />}
              <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: course.color || "hsl(var(--cat-blue))" }} />
              <Heading as="h2" className="text-lg font-semibold text-foreground truncate">{course.name}</Heading>
            </div>
            {course.description && <Paragraph className="mt-1 text-sm text-muted-foreground">{course.description}</Paragraph>}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {zenMode && (
              <>
                <span className="text-xs text-muted-foreground" role="status" aria-live="polite">
                  {saveStatus === "saving" ? t("正在保存…", "Saving…")
                    : saveStatus === "unsaved" ? t("尚未保存", "Unsaved")
                      : saveStatus === "error" ? t("保存失败", "Save failed")
                        : t("已保存", "Saved")}
                </span>
                <Button type="button" variant="outline" size="sm" disabled={!isDirty || saveStatus === "saving"} onClick={() => { void persist("manual").catch(() => {}); }}>
                  {saveStatus === "saving" ? <Loader2 className="mr-1.5 h-4 w-4 animate-spin" /> : <Check className="mr-1.5 h-4 w-4" />}
                  {t("保存", "Save")}
                </Button>
              </>
            )}
            <Button
              ref={zenToggleRef}
              type="button"
              variant={zenMode ? "outline" : "secondary"}
              size="sm"
              aria-pressed={zenMode}
              onClick={() => {
                zenBeforeRectRef.current = rectOf(panelRef.current);
                setZenMode((value) => !value);
              }}
            >
              {zenMode ? <Minimize2 className="mr-1.5 h-4 w-4" /> : <Focus className="mr-1.5 h-4 w-4" />}
              {zenMode ? t("退出专注", "Exit focus") : t("专注学习", "Focus learning")}
            </Button>
            <Button onClick={handleCreate} size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground">
              <Plus className="h-4 w-4 mr-1" />
              {t("新建笔记", "New Note")}
            </Button>
          </div>
        </div>
      </div>

      {notes.length === 0 ? (
        <EmptyState figure={moduleFigure.learning} className="flex-1" title={t("这个课程还没有笔记", "No notes in this course yet")}
          hint={t("写下今天弄懂的第一个问题。", "Start with one thing you understood today.")}
          action={<Button onClick={handleCreate}>{t("新建笔记", "New Note")}</Button>} />
      ) : (
        <div className="learning-note-panel__body flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[260px_1fr]">
          <aside className="min-h-0 border-b lg:border-b-0 lg:border-r border-border bg-card">
            <LayoutGroup id={noteListGroupId}>
            <div className="max-h-56 lg:max-h-none lg:h-full overflow-y-auto [scrollbar-gutter:stable] p-3 space-y-2">
              {notes.map((note) => {
                const isSelected = selectedNote?.id === note.id;
                return (
                <button
                  key={note.id}
                  type="button"
                  onClick={() => handleSelectNote(note.id)}
                  className={`relative isolate w-full text-left rounded-xl border px-3 py-2 transition-colors ${
                    isSelected
                      ? "border-primary/30"
                      : "border-border bg-card hover:bg-muted/50"
                  }`}
                >
                  {isSelected && (
                    <motion.span
                      aria-hidden="true"
                      layoutId="learning-note-selected"
                      className="pointer-events-none absolute inset-0 z-0 rounded-[inherit] bg-muted"
                      transition={reduced ? { duration: 0 } : motionTokens.transition.indicator}
                    />
                  )}
                  <span className="relative z-10 block text-sm font-medium text-foreground truncate">{note.title}</span>
                  <span className="relative z-10 block mt-1 text-[11px] text-muted-foreground">
                    {note.note_date ? format(new Date(`${note.note_date}T00:00:00`), "yyyy/MM/dd") : t("未设置日期", "No date")}
                  </span>
                  {(note.tags || []).length > 0 && (
                    <span className="relative z-10 mt-2 flex flex-wrap gap-1">
                      {(note.tags || []).slice(0, 2).map((tag: string) => (
                        <Badge key={tag} variant="secondary" className="text-[10px] px-1.5 py-0">
                          {tag}
                        </Badge>
                      ))}
                    </span>
                  )}
                </button>
                );
              })}
            </div>
            </LayoutGroup>
          </aside>

          <section className="min-h-0 flex flex-col p-4">
            <div className="min-h-0 flex-1 flex flex-col">
              <div className="flex flex-wrap items-center gap-2 justify-between mb-3">
                <ArcScope>
                  <SegmentedControl
                    label={t("笔记视图", "Note view")}
                    value={activeTab}
                    onValueChange={(val) => switchNoteTab(val as "preview" | "edit")}
                    options={[
                      { value: "preview", label: t("预览", "Preview") },
                      { value: "edit", label: t("编辑", "Edit") },
                    ]}
                  />
                </ArcScope>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  {/* AI Assistant Menu Button */}
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button
                        variant="outline"
                        size="sm"
                        className="border-border text-foreground hover:bg-muted text-xs h-8"
                      >
                        <Sparkles className="h-3.5 w-3.5 mr-1.5 text-muted-foreground" />
                        {t("AI 助手", "AI Assistant")}
                        <ChevronDown className="h-3 w-3 ml-1 opacity-60" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="z-[140] w-52">
                      <DropdownMenuItem
                        onClick={() => handleOpenAiDialog("polish")}
                        className="cursor-pointer text-xs py-2"
                      >
                        <Wand2 className="h-4 w-4 mr-2 text-muted-foreground" />
                        <span>{t("内容润色", "Content Polish")}</span>
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={() => handleOpenAiDialog("format")}
                        className="cursor-pointer text-xs py-2"
                      >
                        <FileText className="h-4 w-4 mr-2 text-muted-foreground" />
                        <span>{t("格式排版优化", "Format Optimization")}</span>
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>

                  <Button
                    variant="outline"
                    size="sm"
                    aria-busy={!!busyDelete}
                    aria-disabled={!!busyDelete}
                    data-delete-confirm
                    onClick={requestDelete}
                    aria-label={deleteFailed ? t("重试删除", "Retry delete") : confirmDelete ? t("再次点击确认删除", "Click again to confirm delete") : t("删除笔记", "Delete note")}
                    title={confirmDelete ? t("再次点击确认删除", "Click again to confirm delete") : t("删除笔记", "Delete note")}
                    className={`h-8 ${deleteFailed ? "px-2 text-destructive" : "w-8 p-0"} ${
                      confirmDelete
                        ? "border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive/20 hover:text-destructive"
                        : "border-border text-muted-foreground hover:bg-muted hover:text-destructive"
                    }`}
                  >
                    {deleteFailed ? t("重试", "Retry") : <Trash2 className="h-4 w-4" />}
                  </Button>
                </div>
              </div>

              {deleteFailed && <p role="alert" className="text-sm text-destructive">{t("删除失败", "Delete failed")} · {deleteFailure?.reason}</p>}
              {activeTab === "preview" && (
                <div data-search-id={selectedNote?.id} key={`preview:${selectedNote?.id ?? "draft"}`} className={`mt-0 min-h-0 flex-1 ${noteSwitchDir > 0 ? "continuity-slide-up" : noteSwitchDir < 0 ? "continuity-slide-down" : "continuity-slide-left"}`}>
                  <div className="h-full min-h-[360px] overflow-y-auto [scrollbar-gutter:stable] rounded-2xl border border-border bg-card p-6">
                  <div className="mb-6 border-b border-border pb-4 flex items-start justify-between gap-4">
                    <div>
                      <Heading ref={previewTitleRef} as="h3" className="text-2xl font-bold text-foreground tracking-tight inline-block">{form.title || t("未命名笔记", "Untitled Note")}</Heading>
                      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        {form.note_date && <span className="font-mono bg-muted/60 px-2 py-0.5 rounded-md">{format(new Date(`${form.note_date}T00:00:00`), "yyyy/MM/dd")}</span>}
                        {textToTags(form.tagsText).map((tag) => (
                          <Badge key={tag} variant="secondary" className="text-[11px] px-2 py-0.5">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => switchNoteTab("edit")}
                      className="text-xs text-muted-foreground hover:text-foreground hover:bg-muted shrink-0"
                    >
                      <Edit2 className="h-3.5 w-3.5 mr-1" />
                      {t("编辑", "Edit")}
                    </Button>
                  </div>
                  <div className="obsidian-markdown">
                    <StudyMarkdown>
                      {form.content || t("*(尚无内容)*", "*(No content yet)*")}
                    </StudyMarkdown>
                  </div>
                  </div>
                </div>
              )}

              {activeTab === "edit" && (
                <div key={`edit:${selectedNote?.id ?? "draft"}`} className="mt-0 min-h-0 flex-1 continuity-slide-right">
                  <div className="h-full min-h-0 flex flex-col gap-3 rounded-2xl border border-border bg-card p-4">
                  <div className="grid min-w-0 gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,13rem)]">
                    <div className="min-w-0">
                      <Label htmlFor="learning-note-title" className="text-foreground text-sm">{t("标题", "Title")}</Label>
                      <Input
                        ref={editTitleRef}
                        id="learning-note-title"
                        value={form.title}
                        onChange={(e) => { setForm({ ...form, title: e.target.value }); markDirty(); }}
                        className="border-border text-foreground"
                      />
                    </div>
                    <div className="min-w-0">
                      <Label htmlFor="learning-note-date" className="text-foreground text-sm">{t("日期", "Date")}</Label>
                      <DateField
                        id="learning-note-date"
                        label={t("日期", "Date")}
                        value={form.note_date}
                        onChange={(note_date) => { setForm({ ...form, note_date }); markDirty(); }}
                      />
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="learning-note-tags" className="text-foreground text-sm">{t("标签（逗号分隔）", "Tags (comma separated)")}</Label>
                    <Input
                      id="learning-note-tags"
                      value={form.tagsText}
                      onChange={(e) => { setForm({ ...form, tagsText: e.target.value }); markDirty(); }}
                      placeholder={t("例如：lecture, 重点", "e.g. lecture, important")}
                      className="border-border text-foreground"
                    />
                  </div>
                  <div className="min-h-0 flex-1 flex flex-col">
                    <div className="flex items-center justify-between mb-1">
                      <Label htmlFor="learning-note-content" className="text-foreground text-sm">{t("内容", "Content")} (Markdown + LaTeX)</Label>
                      <span className="text-[11px] text-muted-foreground font-mono">支持 $E=mc^2$, $$\int f(x)dx$$, - [ ] 列表</span>
                    </div>
                    <Textarea
                      id="learning-note-content"
                      value={form.content}
                      onChange={(e) => { setForm({ ...form, content: e.target.value }); markDirty(); }}
                      className="min-h-[300px] flex-1 resize-none [scrollbar-gutter:stable] border-border text-foreground font-mono text-sm leading-relaxed p-3"
                    />
                  </div>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* AI Note Assistant Dialog */}
      <Dialog open={isAiDialogOpen} onOpenChange={setIsAiDialogOpen}>
        <DialogContent className="z-[130] max-w-3xl max-h-[90vh] flex flex-col">
          <DialogHeader className="pb-2 border-b border-border flex flex-row items-center justify-between">
            <DialogTitle className="text-base font-semibold flex items-center gap-2 text-foreground">
              <Sparkles className="h-5 w-5 text-primary" />
              {t("AI 笔记优化助手", "AI Note Assistant")}
            </DialogTitle>
          </DialogHeader>

          <div className="flex-1 min-h-0 overflow-y-auto py-4 space-y-5">
            {/* Mode Switcher */}
            <ArcScope>
              <SegmentedControl
                label={t("AI 工具模式", "AI tool mode")}
                value={aiToolMode}
                onValueChange={(value) => {
                  setAiToolMode(value as "polish" | "format");
                  setGeneratedResult(null);
                }}
                options={[
                  { value: "polish", label: t("内容润色", "Content Polish") },
                  { value: "format", label: t("格式排版优化", "Format Optimization") },
                ]}
              />
            </ArcScope>

            {/* Mode 1: Polish Options */}
            {aiToolMode === "polish" && (
              <div className="space-y-4">
                <div>
                  <Label className="text-xs font-medium text-foreground mb-2 block">{t("选择预设润色风格", "Select Preset Style")}</Label>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {[
                      { key: "academic", icon: GraduationCap, label: t("学术规范", "Academic"), desc: t("规范学术术语与严谨口吻", "Formal academic tone") },
                      { key: "accessible", icon: Lightbulb, label: t("通俗易懂", "Accessible"), desc: t("生动比喻与浅显表达拆解难点", "Clear analogies for hard ideas") },
                      { key: "concise", icon: ListTree, label: t("逻辑精简", "Concise"), desc: t("提炼核心干货并去除冗余", "Keep the core, drop the fluff") },
                      { key: "elaborate", icon: BookMarked, label: t("专业扩充", "Elaborate"), desc: t("补充定义背景与延伸推导", "Add definitions and context") },
                    ].map((item) => (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => { setPolishStyle(item.key as typeof polishStyle); setCustomPrompt(""); }}
                        className={`text-left p-3 rounded-xl border text-xs transition-colors ${
                          polishStyle === item.key && !customPrompt.trim()
                            ? "border-primary/30 bg-muted text-foreground"
                            : "border-border bg-card hover:bg-muted/50 text-foreground"
                        }`}
                      >
                        <span className="font-medium flex items-center gap-1.5">
                          <item.icon className={`h-3.5 w-3.5 shrink-0 ${polishStyle === item.key && !customPrompt.trim() ? "text-foreground" : "text-muted-foreground"}`} />
                          {item.label}
                        </span>
                        <span className="text-[11px] text-muted-foreground mt-1 block leading-tight">{item.desc}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <Label htmlFor="custom-polish-prompt" className="text-xs font-medium text-foreground">{t("个性化提示词（可选）", "Custom Instruction (Optional)")}</Label>
                  <Input
                    id="custom-polish-prompt"
                    value={customPrompt}
                    onChange={(e) => setCustomPrompt(e.target.value)}
                    placeholder={t("例如：用高中理科生听得懂的口吻解释，并在末尾总结核心要点...", "e.g., Explain in a simple tone and summarize key points at the end...")}
                    className="mt-1 text-xs h-9"
                  />
                </div>
              </div>
            )}

            {/* Mode 2: Format Rules Explanation */}
            {aiToolMode === "format" && (
              <div className="bg-muted/50 border border-border rounded-xl p-4 text-xs text-muted-foreground space-y-2">
                <Paragraph className="font-medium text-foreground flex items-center gap-1.5">
                  <FileText className="h-4 w-4 text-muted-foreground" />
                  {t("Obsidian 级别 Markdown 排版优化规则", "Obsidian Markdown Optimization Rules")}
                </Paragraph>
                <ul className="list-disc pl-4 space-y-1">
                  <li>{t("自动构建清晰的标题层级（H1 / H2 / H3）", "Auto-structure title hierarchy (H1/H2/H3)")}</li>
                  <li>{t("调整段落、列表、代码块与公式块的呼吸感空行", "Add proper breathing space and empty lines between sections")}</li>
                  <li>{t("黑体高亮核心术语与关键结论，强化视读体验", "Bold highlight key terms and core conclusions")}</li>
                  <li>{t("自动规范数学公式为 标准 LaTeX 格式 ($...$ 与 $$...$$)", "Normalize math equations into standard LaTeX ($...$ & $$...$$)")}</li>
                  <li>{t("提炼核心直觉为 Markdown 引用块 (> )", "Extract core insights into blockquotes (> )")}</li>
                </ul>
              </div>
            )}

            {/* Generate Action Button */}
            {(isGenerating || aiPartial || aiFailure) && <div className="min-h-24 space-y-2 rounded-xl border p-3">
              <p role="status" className="text-xs text-muted-foreground">{aiFailure || t("正在生成候选稿", "Writing a draft")}</p>
              <p className="whitespace-pre-wrap text-sm">{aiPartial}</p>
              {isGenerating && <Button variant="ghost" size="sm" onClick={()=>aiRequest.current?.abort()}>{t("停止","Stop")}</Button>}
            </div>}
            {!generatedResult && (
              <div className="pt-2 flex justify-end">
                <Button
                  type="button"
                  onClick={handleRunAi}
                  disabled={isGenerating || !form.content.trim()}
                  className="text-xs px-5 h-9"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      {t("AI 正在思考处理中...", "AI is processing...")}
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4 mr-1.5" />
                      {aiToolMode === "format" ? t("一键智能排版", "Run Auto Formatting") : t("一键内容润色", "Run Polish")}
                    </>
                  )}
                </Button>
              </div>
            )}

            {/* Result Preview & Diff */}
            {generatedResult && (
              <div className="space-y-3 pt-3 border-t border-border">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-medium text-foreground flex items-center gap-1.5">
                    <Check className="h-4 w-4 text-cat-green" />
                    {t("AI 优化生成结果预览", "AI Result Preview")}
                  </h4>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleRunAi}
                    disabled={isGenerating}
                    className="text-xs text-muted-foreground hover:text-foreground"
                  >
                    <RotateCcw className="h-3.5 w-3.5 mr-1" />
                    {t("重新生成", "Regenerate")}
                  </Button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Original Content */}
                  <div className="border border-border rounded-xl p-3 bg-muted/40 flex flex-col max-h-[300px]">
                    <span className="text-[11px] font-medium text-muted-foreground mb-2">{t("原文", "Original")}</span>
                    <div className="overflow-y-auto flex-1 font-mono text-xs text-muted-foreground whitespace-pre-wrap">
                      {form.content}
                    </div>
                  </div>

                  {/* AI Optimized Markdown Preview */}
                  <div className="border border-border rounded-xl p-3 bg-card flex flex-col max-h-[300px]">
                    <span className="text-[11px] font-medium text-foreground mb-2">{t("AI 优化效果预览", "AI Optimized Preview")}</span>
                    <div className="overflow-y-auto flex-1 obsidian-markdown text-xs">
                      <StudyMarkdown>
                        {generatedResult}
                      </StudyMarkdown>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleCopyResult}
                    className="text-xs h-9"
                  >
                    {copied ? <Check className="h-4 w-4 mr-1 text-cat-green" /> : <Copy className="h-4 w-4 mr-1 text-muted-foreground" />}
                    {copied ? t("已复制", "Copied") : t("复制优化内容", "Copy Content")}
                  </Button>
                  <Button
                    type="button"
                    disabled={isGenerating} onClick={handleApplyAiResult}
                    className="text-xs h-9 px-4"
                  >
                    <Check className="h-4 w-4 mr-1.5" />
                    {t("覆盖并保存", "Replace & Save")}
                  </Button>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
