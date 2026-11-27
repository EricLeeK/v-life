import { useEffect, useRef, useState } from "react";
import { requestFortuneReading } from "@/lib/fortune/aiReading";
import { Button } from "@/components/ui/button";
import { useLang } from "@/contexts/LanguageContext";

export function useFortuneAnswer(context: string, commit: (text: string) => void) {
  const { t } = useLang();
  const request = useRef<AbortController | null>(null);
  const prompt = useRef("");
  const [loading, setLoading] = useState(false);
  const [partial, setPartial] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    prompt.current = "";
    setPartial("");
    setError("");
    setLoading(false);
    commit("");
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, [context, commit]);
  const run = async (input: string) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    prompt.current = input;
    setPartial("");
    setError("");
    setLoading(true);
    try {
      const result = await requestFortuneReading(input, (text) => {
        if (request.current === controller) setPartial(text);
      }, controller.signal);
      if (request.current !== controller) return;
      if (controller.signal.aborted) throw new Error(t("已停止解读", "Reading stopped"));
      if (result.ok === false) throw new Error(result.error);
      commit(result.text);
      setPartial("");
    } catch (failure) {
      if (request.current === controller) {
        setError(failure instanceof Error ? failure.message : String(failure));
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setLoading(false);
      }
    }
  };
  const controls = prompt.current && (
    <div className="flex items-center gap-2 text-xs text-muted-foreground">
      <span role="status">{error || (loading ? t("正在生成解读", "Writing reading") : "")}</span>
      {loading
        ? (
          <Button size="sm" variant="ghost" onClick={() => request.current?.abort()}>
            {t("停止", "Stop")}
          </Button>
        )
        : (
          <Button size="sm" variant="ghost" onClick={() => void run(prompt.current)}>
            {t("重新解读", "Retry reading")}
          </Button>
        )}
    </div>
  );
  return { run, loading, partial, controls };
}
