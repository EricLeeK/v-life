import { useSearchTarget } from "@/components/SearchFocus";
import { useSearchParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useDemoMode } from '@/contexts/DemoModeContext';
import { moduleFigure } from "@/components/concepts/catalog";
import { EmptyState } from "@/components/ui/empty-state";
import { CollectionFeedback } from "@/components/concepts/CollectionFeedback";
import { Button } from "@/components/ui/button";
import { useEffect, useMemo, useRef, useState } from "react";
import { AppLayout } from "@/components/AppLayout";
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
import { LearningCourseModal, type LearningCourseFormValues } from "@/components/LearningCourseModal";
import { LearningCourseSidebar } from "@/components/LearningCourseSidebar";
import {
  LearningNotePanel,
  type LearningNotePanelHandle,
  type LearningNoteCreateValues,
  type LearningNoteSaveOptions,
  type LearningNoteSaveValues,
} from "@/components/LearningNotePanel";
import {
  useCreateLearningCourse,
  useCreateLearningNote,
  useDeleteLearningCourse,
  useDeleteLearningNote,
  useLearningCourses,
  useLearningNotes,
  useUpdateLearningCourse,
  useUpdateLearningNote,
} from "@/hooks/useData";
import { useToast } from "@/hooks/use-toast";
import { useLang } from "@/contexts/LanguageContext";
import type { Tables } from "@/integrations/supabase/types";
import { getErrorMessage } from "@/lib/errorMessage";

type LearningCourse = Tables<"learning_courses">;
type LearningNote = Tables<"learning_notes">;

const COURSE_ORDER_KEY = "vlife-learning-course-order";

function loadCourseOrder(): string[] {
  try {
    const raw = localStorage.getItem(COURSE_ORDER_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
}

export default function LearningNotesPage() {
  const { data: coursesData = [], isLoading, error, refetch } = useLearningCourses();
  const courses = coursesData as LearningCourse[];
  const { toast } = useToast();
  const { t } = useLang();

  const target = useSearchTarget();
  const [selectedId, setSelectedId] = useState(target.get("course") ?? undefined);
  const [courseDir, setCourseDir] = useState<-1 | 0 | 1>(0);
  const [courseOrder, setCourseOrder] = useState<string[]>(loadCourseOrder);
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<LearningCourse | null>(null);
  const [courseToDelete, setCourseToDelete] = useState<LearningCourse | null>(null);

  const [params, setParams] = useSearchParams();
  const notePanelRef = useRef<LearningNotePanelHandle>(null);
  const courseSwitchRequest = useRef(0);
  const requestedNote = params.get('note');
  const {isDemo,demoData} = useDemoMode();
  useEffect(()=>{let cancelled=false;if(!requestedNote)return;
    if(isDemo){const note=demoData.learning_notes.find(n=>n.id===requestedNote);if(note)setSelectedId(note.course_id);return;}
    void supabase.from('learning_notes').select('course_id').eq('id',requestedNote).maybeSingle().then(({data})=>{if(data&&!cancelled)setSelectedId(data.course_id);});
    return()=>{cancelled=true;};
  },[requestedNote,isDemo,demoData.learning_notes]);
  const fallbackCourse = courses[0];
  const selectedCourse = courses.find((course) => course.id === selectedId) ?? fallbackCourse;
  const effectiveSelectedId = selectedCourse?.id;
  const { data: notesData = [], isLoading: notesLoading, error: notesError, refetch: reloadNotes } = useLearningNotes(selectedCourse?.id);
  const notes = notesData as LearningNote[];

  // 已保存的拖拽排序优先；新增课程（未在排序中）排在最前
  const orderedCourses = useMemo(() => {
    if (courseOrder.length === 0) return courses;
    const inOrder = courseOrder
      .map((id) => courses.find((course) => course.id === id))
      .filter((course): course is LearningCourse => Boolean(course));
    const fresh = courses.filter((course) => !courseOrder.includes(course.id));
    return [...fresh, ...inOrder];
  }, [courses, courseOrder]);

  const handleReorderCourses = (reordered: LearningCourse[]) => {
    const ids = reordered.map((course) => course.id);
    setCourseOrder(ids);
    try {
      localStorage.setItem(COURSE_ORDER_KEY, JSON.stringify(ids));
    } catch {
      // localStorage 不可用时仅保留本次会话内的排序
    }
  };

  const createCourse = useCreateLearningCourse();
  const updateCourse = useUpdateLearningCourse();
  const deleteCourse = useDeleteLearningCourse();
  const createNote = useCreateLearningNote();
  const updateNote = useUpdateLearningNote();
  const deleteNote = useDeleteLearningNote();

  useEffect(() => {
    if (courses.length > 0 && !selectedId) {
      setSelectedId(courses[0].id);
    }
    if (selectedId && courses.length > 0 && !courses.some((course) => course.id === selectedId)) {
      setSelectedId(courses[0].id);
    }
  }, [courses, selectedId]);

  const handleSelectCourse = async (id: string) => {
    const request = ++courseSwitchRequest.current;
    if (id === selectedId) return;
    const saved = await notePanelRef.current?.saveBeforeLeave();
    if (saved === false || request !== courseSwitchRequest.current) return;
    // A manually selected course supersedes a previously opened note deep link.
    if (requestedNote || target.has("focus")) setParams(previous => {
      const next = new URLSearchParams(previous);
      next.delete("note");
      next.delete("focus");
      next.set("course",id);
      return next;
    }, { replace: true });
    if (selectedId) {
      const prevIdx = orderedCourses.findIndex((c) => c.id === selectedId);
      const nextIdx = orderedCourses.findIndex((c) => c.id === id);
      if (prevIdx !== -1 && nextIdx !== -1) setCourseDir(nextIdx > prevIdx ? 1 : -1);
    }
    setSelectedId(id);
  };

  const handleSaveCourse = async (values: LearningCourseFormValues) => {
    try {
      if (editingCourse) {
        await updateCourse.mutateAsync({ id: editingCourse.id, ...values });
      } else {
        const data = await createCourse.mutateAsync(values) as LearningCourse | undefined;
        if (data?.id) await handleSelectCourse(data.id);
      }
      setCourseModalOpen(false);
      setEditingCourse(null);
    } catch (e: unknown) {
      toast({ title: t("保存失败", "Save failed"), description: getErrorMessage(e), variant: "destructive" });
    }
  };

  const handleDeleteCourse = async (course: LearningCourse) => {
    try {
      await deleteCourse.mutateAsync(course.id);
      if (selectedId === course.id) {
        setSelectedId(undefined);
      }
      setCourseToDelete(null);
    } catch (e: unknown) {
      toast({ title: t("删除失败", "Delete failed"), description: getErrorMessage(e), variant: "destructive" });
    }
  };

  const handleCreateNote = async (values: LearningNoteCreateValues) => {
    try {
      return await createNote.mutateAsync(values) as LearningNote;
    } catch (e: unknown) {
      toast({ title: t("创建失败", "Create failed"), description: getErrorMessage(e), variant: "destructive" });
      throw e;
    }
  };

  const handleSaveNote = async (values: LearningNoteSaveValues, options?: LearningNoteSaveOptions) => {
    try {
      await updateNote.mutateAsync(values);
      if (options?.source !== "auto") {
        toast({ title: t("笔记已保存", "Note saved") });
      }
    } catch (e: unknown) {
      toast({ title: t("保存失败", "Save failed"), description: getErrorMessage(e), variant: "destructive" });
      throw e;
    }
  };

  const notePanelSkeleton = (
    <div aria-hidden="true" className="flex h-full min-h-0 flex-col bg-background animate-pulse">
      <div className="flex items-center justify-between gap-4 border-b border-border px-6 py-4">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-7 w-7 rounded-md bg-muted" />
          <div className="h-5 w-36 rounded bg-muted" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-8 w-20 rounded-md bg-muted" />
          <div className="h-8 w-24 rounded-md bg-muted" />
        </div>
      </div>
      <div className="flex flex-1 min-h-0 flex-col md:flex-row">
        <div className="hidden md:block md:w-60 shrink-0 border-r border-border p-3 space-y-2.5">
          {Array.from({ length: 5 }, (_, idx) => (
            <div key={idx} className="rounded-lg border border-border/50 bg-card p-3 space-y-2">
              <div className="h-3.5 rounded bg-muted" style={{ width: `${75 - (idx % 3) * 15}%` }} />
              <div className="h-2.5 w-20 rounded bg-muted/70" />
            </div>
          ))}
        </div>
        <div className="flex-1 min-w-0 p-6 space-y-4">
          <div className="h-7 w-56 rounded bg-muted" />
          <div className="flex items-center gap-2">
            <div className="h-5 w-16 rounded-full bg-muted/70" />
            <div className="h-5 w-20 rounded-full bg-muted/70" />
          </div>
          <div className="pt-2 space-y-3">
            <div className="h-3.5 w-full rounded bg-muted/80" />
            <div className="h-3.5 w-11/12 rounded bg-muted/80" />
            <div className="h-3.5 w-4/5 rounded bg-muted/70" />
            <div className="h-3.5 w-9/12 rounded bg-muted/70" />
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <AppLayout title={t("学习笔记", "Learning Notes")} fullBleed>
      <div className="flex h-full flex-col md:flex-row gap-0">
        {isLoading ? (
          <div role="status" aria-busy="true" aria-label={t("正在加载学习笔记", "Loading learning notes")} className="flex h-full min-h-0 w-full flex-1 flex-col md:flex-row">
            <div aria-hidden="true" className="h-64 md:h-auto md:w-72 shrink-0 border-b md:border-b-0 md:border-r border-border p-3 space-y-3 animate-pulse">
              <div className="flex items-center justify-between px-1 py-1">
                <div className="h-4 w-16 rounded bg-muted" />
                <div className="h-7 w-7 rounded-md bg-muted" />
              </div>
              {Array.from({ length: 4 }, (_, idx) => (
                <div key={idx} className="rounded-lg border border-border/60 bg-card p-3 space-y-2">
                  <div className="flex items-center gap-2">
                    <div className="h-5 w-5 shrink-0 rounded bg-muted" />
                    <div className="h-3.5 rounded bg-muted" style={{ width: `${70 - (idx % 3) * 12}%` }} />
                  </div>
                  <div className="h-2.5 w-24 rounded bg-muted/70" />
                </div>
              ))}
            </div>
            <div className="flex-1 min-w-0 min-h-0">{notePanelSkeleton}</div>
          </div>
        ) : (
          <>
            {courses.length > 0 && <div className="h-64 md:h-auto md:w-72 shrink-0 border-b md:border-b-0 md:border-r border-border">
              <LearningCourseSidebar
                courses={orderedCourses}
                selectedId={effectiveSelectedId}
                noteCounts={selectedCourse ? { [selectedCourse.id]: notes.length } : {}}
                onSelect={id => { void handleSelectCourse(id); }}
                onReorder={handleReorderCourses}
                onAdd={() => {
                  setEditingCourse(null);
                  setCourseModalOpen(true);
                }}
                onEdit={(course) => {
                  setEditingCourse(course);
                  setCourseModalOpen(true);
                }}
                onDelete={setCourseToDelete}
              />
            </div>}
            <div className="flex-1 min-w-0 min-h-0">
              {selectedCourse ? (
                <CollectionFeedback loading={notesLoading && notes.length === 0} error={notes.length === 0 ? notesError : null} retry={reloadNotes} skeleton={notePanelSkeleton}>
                <div
                  key={selectedCourse.id}
                  onAnimationEnd={() => setCourseDir(0)}
                  className={courseDir > 0 ? "continuity-slide-up h-full" : courseDir < 0 ? "continuity-slide-down h-full" : "h-full"}
                >
                <LearningNotePanel
                  ref={notePanelRef}
                  initialNoteId={requestedNote||undefined}
                  course={selectedCourse}
                  notes={notes}
                  onCreateNote={handleCreateNote}
                  onSaveNote={handleSaveNote}
                  onDeleteNote={values => deleteNote.mutateAsync(values)}
                />
                </div>
                </CollectionFeedback>
              ) : (
                <div className="flex min-h-96 h-full items-center justify-center">
                  <CollectionFeedback loading={false} error={error} retry={refetch}>
                    <EmptyState figure={moduleFigure.learning} title={t("给学到的东西，留一页位置", "A page for what you learn")}
                      hint={t("从一门课程开始，把零散的理解慢慢连起来。", "Start with a course and connect what you learn along the way.")}
                      action={<Button onClick={() => { setEditingCourse(null); setCourseModalOpen(true); }}>{t("新建课程", "Create a course")}</Button>} />
                  </CollectionFeedback>
                </div>
              )}
            </div>
          </>
        )}
      </div>
      <LearningCourseModal
        open={courseModalOpen}
        onOpenChange={setCourseModalOpen}
        onSave={handleSaveCourse}
        initial={editingCourse}
      />
      <AlertDialog open={!!courseToDelete} onOpenChange={(open) => !open && setCourseToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("删除课程？", "Delete course?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                `这会删除「${courseToDelete?.name || ""}」以及其中所有学习笔记，无法撤销。`,
                `This will delete "${courseToDelete?.name || ""}" and all of its learning notes. This cannot be undone.`,
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("取消", "Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => courseToDelete && handleDeleteCourse(courseToDelete)}
            >
              {t("确认删除", "Delete")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AppLayout>
  );
}
