import { skipToken, useQuery, useQueryClient } from "@tanstack/react-query";
import { BackupImport } from "@/components/BackupImport";
import { useDelayedBusy } from "@/hooks/useDelayedBusy";
import { exportBackup, exportKey, type ExportJob } from "@/lib/backupExport";
import { CollectionFeedback } from "@/components/concepts/CollectionFeedback";
import { Heading, Paragraph } from "@/components/ui/typography";
import { AgentConnections } from "@/components/AgentConnections";
import { useState, useRef, useMemo, useEffect } from "react";
import { AppLayout } from "@/components/AppLayout";
import { RouteSkeletonBody } from "@/components/routeSkeletons";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { ArcScope } from "@/components/arc/ArcScope";
import SegmentedControl from "@/vendor/uiarc/registry/components/segmented-control/segmented-control";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useSettings, useUpdateSettings } from "@/hooks/useData";
import { SettingsNav, type SettingsSection } from "@/components/SettingsNav";
import { useHostedAiStatus } from "@/hooks/useHostedAiStatus";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { buildFeedUrl, buildWebcalUrl, generateFeedToken } from "@/lib/calendarFeed";
import { messageFromAiInvoke } from "@/lib/aiErrors";
import { Download, Save, ChevronDown, Copy, RotateCcw, Link2, CalendarPlus, Ticket, Bot } from "lucide-react";
import { useLang } from "@/contexts/LanguageContext";
import { DateField } from "@/components/arc/DateField";
import {
  zodiacDetailsFromBirthDate,
  zodiacFromBirthDate,
  zodiacFromSunLongitude,
  ZODIAC_LABELS,
  ZODIAC_SIGNS,
} from "@/lib/fortune/zodiac";
import { shengxiaoFromBirthDate, SHENGXIAO_LABELS, SHENGXIAO_ORDER } from "@/lib/fortune/shengxiao";
import type { FortuneProfile, Shengxiao, ZodiacSign } from "@/lib/fortune/types";

import { useIconStyle, setIconStyle, iconStyles } from "@/lib/iconStyle";
import { setGlassTint, useGlassTint } from "@/lib/liquidGlass";
import { Slider } from "@/components/ui/slider";
import { useTheme } from "next-themes";
import { switchThemeWithTransition } from "@/lib/themeTransition";

function deriveZodiacSign(birthDate: string, birthHour?: number | null): ZodiacSign {
  if (birthHour != null && birthHour >= 0) {
    return zodiacFromSunLongitude(birthDate, birthHour).sign;
  }
  return zodiacFromBirthDate(birthDate);
}


// Section groups for the sticky settings nav; ids must match the <section> wrappers below.
const SETTINGS_SECTIONS: SettingsSection[] = [
  { id: "settings-general", zh: "通用", en: "General" },
  { id: "settings-ai", zh: "AI", en: "AI" },
  { id: "agent-connections", zh: "Agent 连接", en: "Agent connections" },
  { id: "settings-schedule", zh: "日程", en: "Schedule" },
  { id: "settings-personal", zh: "个性", en: "Personal" },
  { id: "settings-health", zh: "健康·财务", en: "Health · Finance" },
  { id: "settings-data", zh: "数据", en: "Data" },
];

const AVAILABLE_WHILE_LOADING = SETTINGS_SECTIONS.filter(section =>
  ["settings-general", "agent-connections", "settings-data"].includes(section.id)
);

const SYSTEM_KEYS = new Set(["id", "created_at", "updated_at"]);

// Deep equality check to detect unsaved changes (ignoring server-managed timestamps)
function hasChanges(local: Record<string, any>, server: Record<string, any>): boolean {
  const keys = new Set([...Object.keys(local), ...Object.keys(server)]);
  for (const key of keys) {
    if (SYSTEM_KEYS.has(key)) continue;
    const a = JSON.stringify(local[key]);
    const b = JSON.stringify(server[key]);
    if (a !== b) return true;
  }
  return false;
}

export default function SettingsPage() {
  const { data: settings, isLoading, error, refetch } = useSettings();
  const readingPreferences = Boolean(!settings && isLoading && !error);
  const showPreferencesSkeleton = useDelayedBusy(readingPreferences);
  const { data: hostedAi, refetch: refetchHostedAi } = useHostedAiStatus();
  const { data: initializing } = useQuery<boolean>({ queryKey: ["settings-initializing"], queryFn: skipToken });
  const updateSettings = useUpdateSettings();
  const iconStyle = useIconStyle();
  const glassTint = { light: useGlassTint("light"), dark: useGlassTint("dark") };
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();
  const { t, lang } = useLang();
  const [newTag, setNewTag] = useState("");

  // Local draft state — all edits go here first
  const [draft, setDraft] = useState<Record<string, any> | null>(null);
  const [saving, setSaving] = useState(false);

  // ── Calendar sync feed (Apple Calendar subscription) ──
  const { isDemo } = useDemoMode();
  const [feedResetArmed, setFeedResetArmed] = useState(false);
  const feedToken = ((draft?.calendar_feed_token as string | null) ?? null);
  const feedUrl = useMemo(
    () => (feedToken ? buildFeedUrl(import.meta.env.VITE_SUPABASE_URL, feedToken) : null),
    [feedToken],
  );
  const feedWebcalUrl = useMemo(() => (feedUrl ? buildWebcalUrl(feedUrl) : null), [feedUrl]);
  const feedPending = Boolean((updateSettings as { isPending?: boolean }).isPending);

  const applyFeedToken = async (token: string) => {
    await updateSettings.mutateAsync({ calendar_feed_token: token });
    setDraft((prev) => (prev ? { ...prev, calendar_feed_token: token } : prev));
    setFeedResetArmed(false);
  };

  const createFeedToken = async () => {
    try {
      await applyFeedToken(generateFeedToken());
      toast({ title: t("订阅链接已生成", "Feed link generated") });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      toast({ title: t("生成失败", "Generation failed"), description: msg, variant: "destructive" });
    }
  };

  const resetFeedToken = async () => {
    try {
      await applyFeedToken(generateFeedToken());
      toast({ title: t("已重置，请用新链接重新订阅", "Reset — re-subscribe with the new URL") });
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      toast({ title: t("重置失败", "Reset failed"), description: msg, variant: "destructive" });
    }
  };

  const copyFeedUrl = async () => {
    if (!feedUrl) return;
    try {
      await navigator.clipboard.writeText(feedUrl);
      toast({ title: t("已复制到剪贴板", "Copied to clipboard") });
    } catch {
      toast({ title: t("复制失败，请手动选中复制", "Copy failed — select and copy manually"), variant: "destructive" });
    }
  };

  // ── Hosted AI membership redemption (月卡/年卡) ──
  const [redeemInput, setRedeemInput] = useState("");
  const [redeeming, setRedeeming] = useState(false);
  const handleRedeem = async () => {
    const code = redeemInput.trim();
    if (!code || redeeming) return;
    setRedeeming(true);
    try {
      const { data, error } = await supabase.functions.invoke("redeem-code", { body: { code } });
      const errMsg = await messageFromAiInvoke(data, error);
      if (errMsg) throw new Error(errMsg);
      const expiry = data?.expires_at ? new Date(data.expires_at).toLocaleDateString() : "";
      toast({
        title: hostedAi?.active ? t("已续费成功", "Membership renewed") : t("已开通会员", "Membership activated"),
        description: expiry ? `${t("有效期至", "Valid until")} ${expiry}` : undefined,
      });
      setRedeemInput("");
      await refetchHostedAi();
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      toast({ title: t("兑换失败", "Redemption failed"), description: msg, variant: "destructive" });
    } finally {
      setRedeeming(false);
    }
  };

  // Sync draft with server when settings load
  const settingsRef = useRef(settings);
  if (settings && settings !== settingsRef.current) {
    settingsRef.current = settings;
    // Only reset draft if it's null (first load)
    if (!draft) setDraft({ ...settings });
  }

  // Initialize draft on first load
  if (settings && !draft) {
    setDraft({ ...settings });
  }

  const dirty = useMemo(() => {
    if (!draft || !settings) return false;
    return hasChanges(draft, settings);
  }, [draft, settings]);

  if (!settings || !draft || showPreferencesSkeleton) {
    return <AppLayout title={t("设置", "Settings")}>
      <div className="grid max-w-5xl gap-6 md:grid-cols-[11.5rem_minmax(0,1fr)] md:items-start lg:gap-8">
        <SettingsNav sections={AVAILABLE_WHILE_LOADING} />
        <div className="min-w-0 space-y-8">
          <section id="settings-general" aria-label={t("通用", "General")} aria-busy={readingPreferences}>
            {!error && (readingPreferences || showPreferencesSkeleton) ? <div className={showPreferencesSkeleton ? undefined : "invisible"}>
              {initializing && <p className="text-sm text-muted-foreground">{t("正在初始化设置…", "Initializing settings…")}</p>}
              <RouteSkeletonBody pathname="/settings" />
            </div> : <CollectionFeedback error errorTitle={t("暂时无法读取设置", "Settings could not be loaded")} retry={refetch}>{null}</CollectionFeedback>}
          </section>
          <AgentConnections />
          <DataManagementSection />
        </div>
      </div>
    </AppLayout>;
  }

  const update = (key: string, value: any) => {
    setDraft((prev) => prev ? { ...prev, [key]: value } : prev);
  };

  const saveInstant = async (key: string, value: any) => {
    const previous = draft[key];
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
    try {
      await updateSettings.mutateAsync({ [key]: value });
    } catch (e: unknown) {
      setDraft((prev) => (prev ? { ...prev, [key]: previous } : prev));
      const msg = e instanceof Error ? e.message : String(e);
      toast({ title: t("保存失败", "Save failed"), description: msg, variant: "destructive" });
    }
  };

  const handleSave = async () => {
    if (!dirty) return;
    setSaving(true);
    try {
      // Only send changed keys — skip system fields
      const changes: Record<string, any> = {};
      const keys = new Set([...Object.keys(draft), ...Object.keys(settings)]);
      for (const key of keys) {
        if (SYSTEM_KEYS.has(key)) continue;
        if (JSON.stringify(draft[key]) !== JSON.stringify(settings[key])) {
          changes[key] = draft[key];
        }
      }
      if (Object.keys(changes).length === 0) return;
      await updateSettings.mutateAsync(changes);
      toast({ title: t("保存成功", "Saved successfully") });
    } catch (e: any) {
      toast({ title: t("保存失败", "Save failed"), description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    if (settings) setDraft({ ...settings });
  };

  const fetchExchangeRate = async () => {
    try {
      const res = await fetch("https://api.exchangerate-api.com/v4/latest/JPY");
      const data = await res.json();
      const rate = data.rates?.CNY;
      if (rate) {
        update("exchange_rate_jpy_to_cny", rate);
        update("exchange_rate_updated_at", new Date().toISOString());
        toast({ title: `${t("汇率已更新:", "Rate updated:")} 1 JPY = ${rate} CNY` });
      }
    } catch { toast({ title: t("获取汇率失败", "Failed to fetch rate"), variant: "destructive" }); }
  };

  const addTag = () => {
    if (!newTag.trim()) return;
    const current = (draft.custom_thought_tags as string[] | null) || [];
    if (current.includes(newTag.trim())) return;
    update("custom_thought_tags", [...current, newTag.trim()]);
    setNewTag("");
  };

  const removeTag = (tag: string) => {
    const current = (draft.custom_thought_tags as string[] | null) || [];
    update("custom_thought_tags", current.filter((t: string) => t !== tag));
  };

  return (
    <AppLayout title={t("设置", "Settings")}>
      <div className="grid max-w-5xl gap-6 md:grid-cols-[11.5rem_minmax(0,1fr)] md:items-start lg:gap-8">
        <SettingsNav sections={SETTINGS_SECTIONS} />

        <div className="min-w-0 space-y-8">
          {dirty && (
            <div className="sticky top-4 z-20 flex items-center justify-between gap-3 rounded-2xl border border-border bg-card/95 px-4 py-2.5 shadow-sm backdrop-blur-md">
              <span className="text-[13px] font-medium text-[#d17847]">{t("有未保存的更改", "Unsaved changes")}</span>
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={handleDiscard}>
                  {t("撤销", "Discard")}
                </Button>
                <Button size="sm" className="bg-primary hover:bg-primary/90 text-primary-foreground gap-1.5" onClick={handleSave} disabled={saving}>
                  <Save className="h-3.5 w-3.5" />
                  {saving ? t("保存中...", "Saving...") : t("保存", "Save")}
                </Button>
              </div>
            </div>
          )}

          <section id="settings-general" className="scroll-mt-6 space-y-6">
        {/* Account & Appearance */}
        <Card>
          <CardHeader><CardTitle className="text-base">{t("账号与外观", "Account & Appearance")}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label htmlFor="setting-display-name">{t("昵称", "Display Name")}</Label>
              <Input
                id="setting-display-name"
                value={draft.display_name || ""}
                onChange={(e) => update("display_name", e.target.value)}
                placeholder={t("输入你的昵称", "Enter your display name")}
              />
              <Paragraph className="text-xs text-muted-foreground mt-1">
                {t("设置后会在首页问候语中显示", "Shown in the greeting on your dashboard")}
              </Paragraph>
            </div>
            <div className="space-y-1.5">
              <Label>{t("主题模式", "Theme Mode")}</Label>
              <div>
                <ArcScope>
                  <SegmentedControl
                    label={t("主题模式", "Theme Mode")}
                    value={theme || "system"}
                    onValueChange={(v) => switchThemeWithTransition(setTheme, v, document.activeElement instanceof HTMLElement ? document.activeElement : null)}
                    options={[
                      { value: "light", label: t("浅色", "Light") },
                      { value: "dark", label: t("深色", "Dark") },
                      { value: "system", label: t("跟随系统", "System") },
                    ]}
                  />
                </ArcScope>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>{t("玻璃色调", "Glass tint")}</Label>
              {(["light", "dark"] as const).map((mode) => {
                const label = mode === "light" ? t("浅色主题", "Light theme") : t("深色主题", "Dark theme");
                return (
                  <div key={mode} className="flex min-h-8 items-center gap-3">
                    <span className="w-16 shrink-0 text-xs text-muted-foreground">{label}</span>
                    <Slider
                      aria-label={`${t("玻璃色调", "Glass tint")} · ${label}`}
                      min={0}
                      max={1.5}
                      step={0.05}
                      value={[glassTint[mode]]}
                      onValueChange={([value]) => setGlassTint(mode, value)}
                      className="max-w-[240px]"
                    />
                    <span className="w-10 shrink-0 text-right text-xs tabular-nums text-muted-foreground">{Math.round(glassTint[mode] * 100)}%</span>
                  </div>
                );
              })}
              <Paragraph className="text-xs text-muted-foreground">
                {t("调整 AI 助手对话气泡的玻璃浓淡；调到 0 时只保留模糊、边缘折射和阴影", "Sets how dense the AI assistant's glass bubbles are; at 0 only the blur, the rim and the shadow remain")}
              </Paragraph>
            </div>
            <div className="space-y-1.5">
              <Label>{t("图标风格", "Icon style")}</Label>
              <div>
                <ArcScope>
                  <SegmentedControl
                    label={t("图标风格", "Icon style")}
                    value={iconStyle}
                    onValueChange={setIconStyle}
                    options={iconStyles.map(({ value, zh, en }) => ({ value, label: t(zh, en) }))}
                  />
                </ArcScope>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Day Start Time */}
        <Card>
          <CardHeader><CardTitle className="text-base">{t("跨天结算时间", "Day Reset Time")}</CardTitle></CardHeader>
          <CardContent>
            <div className="flex flex-col gap-2">
              <Label htmlFor="settings-day-start">{t("新的一天从几点开始？", "When does a new day start?")}</Label>
              <Paragraph className="text-xs text-muted-foreground">{t("如果你经常熬夜，可以设置凌晨几点才算新的一天（比如设置 2:00，那么凌晨 1 点还是算昨天）。", "If you stay up late, you can shift the start of the day (e.g., set to 2:00 AM, and 1:00 AM will still count towards yesterday).")}</Paragraph>
              <Select value={String(draft.day_start_hour || 0)} onValueChange={(v) => update("day_start_hour", Number(v))}>
                <SelectTrigger id="settings-day-start" className="w-full sm:w-[200px] mt-2"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">{t("午夜 00:00", "Midnight 00:00")}</SelectItem>
                  <SelectItem value="1">01:00 AM</SelectItem>
                  <SelectItem value="2">02:00 AM</SelectItem>
                  <SelectItem value="3">03:00 AM</SelectItem>
                  <SelectItem value="4">04:00 AM</SelectItem>
                  <SelectItem value="5">05:00 AM</SelectItem>
                  <SelectItem value="6">06:00 AM</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Module Visibility Settings */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              {t("导航栏与模块控制", "Navigation & Module Control")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Paragraph className="text-xs text-muted-foreground">
              {t(
                "在此选择要在侧边栏和手机导航中显示的非核心模块。关闭某个模块仅做视觉隐藏，您存过的历史数据不会受到任何影响。",
                "Choose which modules to display in the sidebar and mobile nav. Disabling a module only hides it visually; your historical data remains completely safe."
              )}
            </Paragraph>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              {[
                { id: "pantry", name: t("食材管理", "Pantry") },
                { id: "belongings", name: t("用品管理", "Belongings") },
                { id: "calories", name: t("热量记录", "Calories") },
                { id: "finance", name: t("记账", "Finance") },
                { id: "projects", name: t("项目管理", "Projects") },
                { id: "goals", name: t("目标管理", "Goals") },
                { id: "thoughts", name: t("随想", "Thoughts") },
                { id: "learning-notes", name: t("学习笔记", "Learning Notes") },
                { id: "weight-loss", name: t("减肥专项", "Weight Loss") },
                { id: "fortune", name: t("运势", "Fortune") },
              ].map((feature) => {
                const isHidden = ((draft.hidden_features as string[] | null) || []).includes(feature.id);
                return (
                  <div key={feature.id} className="flex items-center justify-between p-3 rounded-lg border border-border/50 bg-card">
                    <div>
                      <Label htmlFor={`settings-feature-${feature.id}`} className="font-medium text-sm text-foreground">{feature.name}</Label>
                    </div>
                    <Switch
                      id={`settings-feature-${feature.id}`}
                      aria-label={feature.name}
                      checked={!isHidden}
                      onCheckedChange={(checked) => {
                        const current = (draft.hidden_features as string[] | null) || [];
                        const next = !checked
                          ? [...current.filter(x => x !== feature.id), feature.id]
                          : current.filter(x => x !== feature.id);
                        void saveInstant("hidden_features", next);
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
        </section>

          <section id="settings-ai" className="scroll-mt-6 space-y-6">
        {/* Hosted AI status */}
        <Card>
          <CardHeader><CardTitle className="text-base">{t("托管 AI", "Hosted AI")}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {hostedAi?.active ? (
              <>
                <Paragraph className="text-sm">
                  {t("状态：已开通", "Status: Active")}
                  {hostedAi.entitlement?.expires_at
                    ? ` · ${t("到期", "Expires")} ${new Date(hostedAi.entitlement.expires_at).toLocaleDateString()}`
                    : ""}
                </Paragraph>
                <Paragraph className="text-sm text-muted-foreground">
                  {t("本月用量", "Monthly usage")}: {hostedAi.monthlyUsed.toLocaleString()} / {(hostedAi.entitlement?.monthly_token_limit ?? 0).toLocaleString()} tokens
                </Paragraph>
                <Paragraph className="text-sm text-muted-foreground">
                  {t("今日请求", "Today's requests")}: {hostedAi.dailyUsed} / {hostedAi.entitlement?.daily_request_limit ?? 0}
                </Paragraph>
                <Paragraph className="text-xs text-muted-foreground">
                  {t("开通后纯文本走 DeepSeek、看图走 Gemini；超额不会自动改用你自己的 Key。", "Hosted text uses DeepSeek and vision uses Gemini; over-quota does not auto-fall back to your own key.")}
                </Paragraph>
              </>
            ) : (
              <Paragraph className="text-sm text-muted-foreground">
                {t("未开通 · 输入兑换码开通，或在下方使用自带 Key", "Not active · redeem a code below, or use your own API key")}
              </Paragraph>
            )}
            {!isDemo && (
              <>
                <div className="flex gap-2 pt-1">
                  <Input
                    value={redeemInput}
                    onChange={(e) => setRedeemInput(e.target.value.toUpperCase())}
                    onKeyDown={(e) => e.key === "Enter" && handleRedeem()}
                    placeholder={t("输入兑换码（月卡 / 年卡）", "Enter code (monthly / yearly)")}
                    aria-label={t("兑换码", "Redemption code")}
                    className="text-xs font-mono h-9 tracking-wider"
                  />
                  <Button
                    size="sm"
                    className="shrink-0 gap-1.5"
                    onClick={handleRedeem}
                    disabled={redeeming || !redeemInput.trim()}
                  >
                    <Ticket className="h-3.5 w-3.5" />
                    {redeeming ? t("兑换中...", "Redeeming...") : t("兑换", "Redeem")}
                  </Button>
                </div>
                <Paragraph className="text-xs text-muted-foreground">
                  {t(
                    "兑换码可开通或续期托管 AI 会员（月卡 30 天 / 年卡 365 天），重复兑换自动顺延；也可在下方使用自己的 API Key。",
                    "Codes activate or extend hosted-AI membership (30-day monthly / 365-day yearly; redemptions stack). Your own API key below works independently.",
                  )}
                </Paragraph>
              </>
            )}
          </CardContent>
        </Card>

        {/* AI Configuration (Dual Model BYOK Routing) */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center justify-between">
              <span>{t("AI 模型与 Key 配置", "AI Models & API Keys")}</span>
              <Badge variant="tint-warning" className="text-xs font-normal">
                {t("智能路由 · 成本优化", "Auto Routing · Cost Saver")}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="bg-muted/40 border border-border rounded-xl p-3 text-xs text-muted-foreground space-y-1">
              <Paragraph className="font-semibold text-foreground flex items-center gap-1">
                💡 {t("自动模型分流说明", "Smart Model Routing")}
              </Paragraph>
              <Paragraph>
                {t(
                  "• 常规模型：用于绝大部分纯文本对话、笔记润色、格式排版与计划生成，推荐 DeepSeek（高性价比）。",
                  "• General Model: For ordinary text chat, note polishing, and layout optimization (e.g. DeepSeek)."
                )}
              </Paragraph>
              <Paragraph>
                {t(
                  "• 视觉模型：当上传或分析图片时自动切换使用，推荐 Google Gemini 视觉模型（如 gemini-2.5-flash）。",
                  "• Vision Model: Auto-switched when images are uploaded or analyzed (e.g. Gemini 2.5 Flash)."
                )}
              </Paragraph>
            </div>

            {/* 1. 常规模型 */}
            <div className="space-y-3 pt-1 border-t border-border">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <h4 className="text-sm font-semibold text-foreground">
                  {t("常规文本模型（如 DeepSeek）", "General Text Model (e.g., DeepSeek)")}
                </h4>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="settings-api-platform" className="text-xs">{t("API 平台", "API Platform")}</Label>
                  <Select value={draft.ai_platform || "deepseek"} onValueChange={(v) => update("ai_platform", v)}>
                    <SelectTrigger id="settings-api-platform" className="h-9 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="deepseek">DeepSeek (官方)</SelectItem>
                      <SelectItem value="gemini">Google Gemini</SelectItem>
                      <SelectItem value="siliconflow">SiliconFlow 硅基流动</SelectItem>
                      <SelectItem value="openai">OpenAI</SelectItem>
                      <SelectItem value="custom">自定义 / Custom</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="settings-ai-model" className="text-xs">{t("模型名称", "Model Name")}</Label>
                  <Input
                    id="settings-ai-model"
                    value={draft.ai_model || ""}
                    onChange={(e) => update("ai_model", e.target.value)}
                    placeholder="deepseek-chat"
                    className="h-9 text-xs"
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="settings-api-key" className="text-xs">{t("常规 API Key", "General API Key")}</Label>
                <Input
                  id="settings-api-key"
                  type="password"
                  value={draft.ai_api_key || ""}
                  onChange={(e) => update("ai_api_key", e.target.value)}
                  placeholder={t("输入 DeepSeek 或通用 API Key", "Enter General API Key")}
                  autoComplete="new-password"
                  className="h-9 text-xs"
                />
              </div>
              <div>
                <Label htmlFor="settings-api-base-url" className="text-xs">API Base URL ({t("可选高级项", "Optional Advanced")})</Label>
                <Input
                  id="settings-api-base-url"
                  value={draft.ai_base_url || ""}
                  onChange={(e) => update("ai_base_url", e.target.value)}
                  placeholder={t("默认使用平台官方端点", "Default: official endpoint")}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            {/* 2. 视觉模型 */}
            <div className="space-y-3 pt-3 border-t border-border">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-blue-500" />
                <h4 className="text-sm font-semibold text-foreground">
                  {t("视觉多模态模型（如 Gemini）", "Vision Multimodal Model (e.g., Gemini)")}
                </h4>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <Label htmlFor="settings-vision-platform" className="text-xs">{t("视觉 API 平台", "Vision Platform")}</Label>
                  <Select value={draft.ai_vision_platform || "gemini"} onValueChange={(v) => update("ai_vision_platform", v)}>
                    <SelectTrigger id="settings-vision-platform" className="h-9 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="gemini">Google Gemini (推荐)</SelectItem>
                      <SelectItem value="openai">OpenAI (gpt-4o)</SelectItem>
                      <SelectItem value="siliconflow">SiliconFlow 硅基流动</SelectItem>
                      <SelectItem value="custom">自定义 / Custom</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label htmlFor="settings-vision-model" className="text-xs">{t("视觉模型名称", "Vision Model Name")}</Label>
                  <Input
                    id="settings-vision-model"
                    value={draft.ai_vision_model || ""}
                    onChange={(e) => update("ai_vision_model", e.target.value)}
                    placeholder="gemini-2.5-flash"
                    className="h-9 text-xs"
                  />
                </div>
              </div>
              <div>
                <Label htmlFor="settings-vision-api-key" className="text-xs">{t("视觉 API Key", "Vision API Key")}</Label>
                <Input
                  id="settings-vision-api-key"
                  type="password"
                  value={draft.ai_vision_api_key || ""}
                  onChange={(e) => update("ai_vision_api_key", e.target.value)}
                  placeholder={t("输入 Gemini 或视觉 Key (若为空则复用常规 Key)", "Enter Vision API Key")}
                  autoComplete="new-password"
                  className="h-9 text-xs"
                />
              </div>
              <div>
                <Label htmlFor="settings-vision-base-url" className="text-xs">视觉 API Base URL ({t("可选", "Optional")})</Label>
                <Input
                  id="settings-vision-base-url"
                  value={draft.ai_vision_base_url || ""}
                  onChange={(e) => update("ai_vision_base_url", e.target.value)}
                  placeholder={t("默认使用官方端点", "Default: official endpoint")}
                  className="h-9 text-xs"
                />
              </div>
            </div>

            <div className="pt-3 border-t border-border space-y-2.5">
              <Label id="settings-ai-mode-label">{t("AI 操作模式", "AI Operation Mode")}</Label>
              <RadioGroup
                aria-labelledby="settings-ai-mode-label"
                value={draft.ai_mode === "direct" ? "direct" : "confirm"}
                onValueChange={(v) => void saveInstant("ai_mode", v)}
                className="space-y-2"
              >
                <label htmlFor="settings-ai-mode-confirm" className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-border/60 bg-card p-3">
                  <RadioGroupItem id="settings-ai-mode-confirm" value="confirm" className="mt-0.5" />
                  <div className="space-y-0.5">
                    <div className="text-sm font-medium text-foreground">{t("确认模式", "Confirm mode")}</div>
                    <Paragraph className="text-xs text-muted-foreground">{t("先预览 AI 拟执行的操作，确认后再写入数据。", "Preview actions first and apply them after confirmation.")}</Paragraph>
                  </div>
                </label>
                <label htmlFor="settings-ai-mode-direct" className="flex min-h-11 cursor-pointer items-start gap-3 rounded-lg border border-border/60 bg-card p-3">
                  <RadioGroupItem id="settings-ai-mode-direct" value="direct" className="mt-0.5" />
                  <div className="space-y-0.5">
                    <div className="text-sm font-medium text-foreground">{t("直接模式", "Direct mode")}</div>
                    <Paragraph className="text-xs text-muted-foreground">{t("自动执行操作，并保留一键撤销入口。", "Execute actions automatically with one-click undo.")}</Paragraph>
                  </div>
                </label>
              </RadioGroup>
            </div>
          </CardContent>
        </Card>

        </section>

          <AgentConnections />

          <section id="settings-schedule" className="scroll-mt-6 space-y-6">
        {/* Calendar Sync (Apple Calendar subscription) */}
        {!isDemo && (
          <Card>
            <CardHeader><CardTitle className="text-base">{t("日历同步", "Calendar Sync")}</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <Paragraph className="text-xs text-muted-foreground">
                {t(
                  "把 V-Life 日程以只读订阅日历的形式同步到苹果日历，最短每 5 分钟自动刷新；在苹果日历里的修改不会写回 V-Life。",
                  "Sync your V-Life schedule into Apple Calendar as a read-only subscribed calendar, auto-refreshing as often as every 5 minutes. Edits in Apple Calendar do not flow back.",
                )}
              </Paragraph>
              {feedToken ? (
                <>
                  <Button asChild size="sm" className="gap-1.5 bg-primary hover:bg-primary/90 text-primary-foreground">
                    <a href={feedWebcalUrl ?? "#"}>
                      <CalendarPlus className="h-3.5 w-3.5" />
                      {t("一键订阅到苹果日历", "Subscribe in Apple Calendar")}
                    </a>
                  </Button>
                  <div className="flex gap-2">
                    <Input
                      readOnly
                      value={feedUrl ?? ""}
                      onFocus={(e) => e.currentTarget.select()}
                      aria-label={t("订阅链接", "Subscription URL")}
                      className="text-xs font-mono h-9"
                    />
                    <Button variant="secondary" size="sm" className="shrink-0 gap-1.5" onClick={copyFeedUrl}>
                      <Copy className="h-3.5 w-3.5" />{t("复制", "Copy")}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="shrink-0 gap-1.5 text-muted-foreground"
                      disabled={feedPending}
                      onBlur={() => setFeedResetArmed(false)}
                      onClick={() => (feedResetArmed ? resetFeedToken() : setFeedResetArmed(true))}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      {feedResetArmed ? t("确认重置？", "Confirm reset?") : t("重置", "Reset")}
                    </Button>
                  </div>
                  <div className="text-xs text-muted-foreground space-y-1">
                    <Paragraph>
                      {t(
                        "点上面的按钮会直接唤起日历 app 的订阅确认框——位置选 iCloud，iPhone / iPad 自动同步，自动刷新可设为每 5 分钟。",
                        "Tap the button above to open Calendar's subscribe dialog — choose the iCloud location so iPhone/iPad sync too, and set auto-refresh to every 5 minutes.",
                      )}
                    </Paragraph>
                    <Paragraph>
                      {t(
                        "按钮没反应（如被浏览器或 PWA 拦截）时再手动操作：macOS 日历 → 文件 → 新建日历订阅；iOS：设置 → 日历 → 账户 → 添加账户 → 其他 → 订阅日历。",
                        "If the button is blocked (some in-app browsers/PWA), do it manually: macOS Calendar → File → New Calendar Subscription; iOS: Settings → Calendar → Accounts → Add Account → Other → Add Subscribed Calendar.",
                      )}
                    </Paragraph>
                    <Paragraph>
                      {t(
                        "重置后旧订阅会停止更新，需要用新链接重新订阅。",
                        "After a reset the old subscription stops updating; re-subscribe with the new URL.",
                      )}
                    </Paragraph>
                  </div>
                </>
              ) : (
                <Button variant="secondary" size="sm" className="gap-1.5" onClick={createFeedToken} disabled={feedPending}>
                  <Link2 className="h-3.5 w-3.5" />
                  {feedPending ? t("生成中...", "Generating...") : t("生成订阅链接", "Generate feed link")}
                </Button>
              )}
            </CardContent>
          </Card>
        )}

        {/* Goals in Schedule */}
        <Card>
          <CardHeader><CardTitle className="text-base">{t("目标设置", "Goals Settings")}</CardTitle></CardHeader>
          <CardContent>
            <div className="flex items-center justify-between">
              <div>
                <Label htmlFor="settings-show-goals-ball">{t("在日程中显示目标悬浮球", "Show goals ball in schedule")}</Label>
                <Paragraph className="text-xs text-muted-foreground">{t("开启后在日程页面右下角显示当前目标", "Shows current goals in bottom-right of schedule page")}</Paragraph>
              </div>
              <Switch aria-label={t("在日程中显示目标悬浮球", "Show goals ball in schedule")} id="settings-show-goals-ball" checked={draft.show_goals_in_schedule !== false} onCheckedChange={(v) => void saveInstant("show_goals_in_schedule", v)} />
            </div>
          </CardContent>
        </Card>

        </section>

          <section id="settings-personal" className="scroll-mt-6 space-y-6">
        {/* Fortune profile — collapsed by default */}
        <Collapsible defaultOpen={false}>
          <Card>
            <CardHeader className="py-3">
              <CollapsibleTrigger asChild>
                <button type="button" className="flex w-full items-center justify-between text-left">
                  <CardTitle className="text-base">{t("运势档案", "Fortune Profile")}</CardTitle>
                  <span className="flex items-center gap-1 text-sm text-muted-foreground">
                    {t("展开", "Expand")}
                    <ChevronDown className="h-4 w-4" />
                  </span>
                </button>
              </CollapsibleTrigger>
            </CardHeader>
            <CollapsibleContent>
              <CardContent className="space-y-4">
                {(() => {
                  const fp = (draft.fortune_profile || {}) as FortuneProfile;
                  const setFp = (next: FortuneProfile) => update("fortune_profile", next);
                  const cusp =
                    fp.birth_date != null && fp.birth_date !== ""
                      ? fp.birth_hour != null && fp.birth_hour >= 0
                        ? zodiacFromSunLongitude(fp.birth_date, fp.birth_hour)
                        : zodiacDetailsFromBirthDate(fp.birth_date)
                      : null;
                  return (
                    <>
                      <div>
                        <Label htmlFor="fp-birth-date">{t("生日（公历）", "Birthday (Gregorian)")}</Label>
                        <DateField
                          id="fp-birth-date"
                          label={t("生日（公历）", "Birthday (Gregorian)")}
                          value={fp.birth_date || ""}
                          onChange={(birth_date) => {
                            setFp({
                              ...fp,
                              birth_date,
                              zodiac_sign: birth_date
                                ? deriveZodiacSign(birth_date, fp.birth_hour)
                                : fp.zodiac_sign,
                              shengxiao: birth_date ? shengxiaoFromBirthDate(birth_date) : fp.shengxiao,
                            });
                          }}
                        />
                      </div>
                      <div>
                        <Label htmlFor="fp-birth-hour">{t("出生时辰（可选）", "Birth hour (optional)")}</Label>
                        <Select
                          value={fp.birth_hour == null ? "none" : String(fp.birth_hour)}
                          onValueChange={(v) => {
                            const birth_hour = v === "none" ? null : Number(v);
                            setFp({
                              ...fp,
                              birth_hour,
                              zodiac_sign: fp.birth_date
                                ? deriveZodiacSign(fp.birth_date, birth_hour)
                                : fp.zodiac_sign,
                            });
                          }}
                        >
                          <SelectTrigger id="fp-birth-hour"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none">{t("未知", "Unknown")}</SelectItem>
                            {Array.from({ length: 24 }, (_, h) => (
                              <SelectItem key={h} value={String(h)}>
                                {String(h).padStart(2, "0")}:00
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      <div>
                        <Label htmlFor="fp-birth-place">{t("出生地（备注）", "Birth place (note)")}</Label>
                        <Input
                          id="fp-birth-place"
                          value={fp.birth_place || ""}
                          onChange={(e) => setFp({ ...fp, birth_place: e.target.value })}
                          placeholder={t("可选", "Optional")}
                        />
                      </div>
                      <div>
                        <Label htmlFor="fp-zodiac-sign">{t("星座", "Zodiac")}</Label>
                        <Select
                          value={fp.zodiac_sign || ""}
                          onValueChange={(v) => setFp({ ...fp, zodiac_sign: v as ZodiacSign })}
                        >
                          <SelectTrigger id="fp-zodiac-sign"><SelectValue placeholder={t("自动推导", "Auto")} /></SelectTrigger>
                          <SelectContent>
                            {ZODIAC_SIGNS.map((s) => (
                              <SelectItem key={s} value={s}>
                                {lang === "zh" ? ZODIAC_LABELS[s].zh : ZODIAC_LABELS[s].en}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {cusp?.cuspSensitive && (
                          <Paragraph className="mt-1 text-xs text-muted-foreground">
                            {t(
                              "交界日：填写出生时辰可用太阳黄经更精确判定。",
                              "Cusp day: add birth hour for Sun-longitude precision.",
                            )}
                          </Paragraph>
                        )}
                      </div>
                      <div>
                        <Label htmlFor="fp-shengxiao">{t("生肖", "Shengxiao")}</Label>
                        <Select
                          value={fp.shengxiao || ""}
                          onValueChange={(v) => setFp({ ...fp, shengxiao: v as Shengxiao })}
                        >
                          <SelectTrigger id="fp-shengxiao"><SelectValue placeholder={t("自动推导", "Auto")} /></SelectTrigger>
                          <SelectContent>
                            {SHENGXIAO_ORDER.map((s) => (
                              <SelectItem key={s} value={s}>
                                {lang === "zh" ? SHENGXIAO_LABELS[s].zh : SHENGXIAO_LABELS[s].en}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </>
                  );
                })()}
              </CardContent>
            </CollapsibleContent>
          </Card>
        </Collapsible>

        {/* Thought Tags */}
        <Card>
          <CardHeader><CardTitle className="text-base">{t("随想标签", "Thought Tags")}</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap gap-1">
              {((draft.custom_thought_tags as string[] | null) || []).map((tag: string) => (
                <Button key={tag} variant="secondary" size="sm" className="h-7" onClick={() => removeTag(tag)}>
                  {tag} ×
                </Button>
              ))}
            </div>
            <div className="flex gap-2">
              <Input value={newTag} onChange={(e) => setNewTag(e.target.value)} placeholder={t("添加自定义标签", "Add custom tag")} className="flex-1" onKeyDown={(e) => e.key === "Enter" && addTag()} />
              <Button size="sm" onClick={addTag}>{t("添加", "Add")}</Button>
            </div>
          </CardContent>
        </Card>

        </section>

          <section id="settings-health" className="scroll-mt-6 space-y-6">
        {/* Calories */}
        <Card>
          <CardHeader><CardTitle className="text-base">{t("热量设置", "Calorie Settings")}</CardTitle></CardHeader>
          <CardContent>
            <Label htmlFor="settings-calorie-target">{t("每日热量目标", "Daily Calorie Target")} (kcal)</Label>
            <Input id="settings-calorie-target" type="number" value={draft.calorie_target || 2000} onChange={(e) => update("calorie_target", Number(e.target.value))} />
          </CardContent>
        </Card>

        {/* Finance */}
        <Card>
          <CardHeader><CardTitle className="text-base">{t("财务设置", "Finance Settings")}</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <Label id="settings-exchange-rate-label">JPY → CNY 汇率</Label>
                <Paragraph className="text-xs text-muted-foreground">
                  {t("当前:", "Current:")} 1 JPY = {draft.exchange_rate_jpy_to_cny} CNY
                  {draft.exchange_rate_updated_at && ` (${t("更新于", "Updated")} ${new Date(draft.exchange_rate_updated_at).toLocaleDateString()})`}
                </Paragraph>
              </div>
              <Button variant="secondary" size="sm" aria-labelledby="settings-exchange-rate-label" onClick={fetchExchangeRate}>{t("获取最新汇率", "Fetch Latest Rate")}</Button>
            </div>
            <div>
              <Label htmlFor="settings-budget">{t("月度预算", "Monthly Budget")} (CNY)</Label>
              <Input id="settings-budget" type="number" value={draft.monthly_budget || 5000} onChange={(e) => update("monthly_budget", Number(e.target.value))} />
            </div>
          </CardContent>
        </Card>
        </section>

          <DataManagementSection />
        </div>
      </div>
    </AppLayout>
  );
}

function DataManagementSection() {
  useEffect(() => {
    if (window.location.hash === "#settings-data") document.getElementById("settings-data")?.scrollIntoView?.();
  }, []);
  const { t } = useLang();
  const client = useQueryClient();
  const { isDemo, demoData } = useDemoMode();
  const {data: job} = useQuery<ExportJob>({queryKey:exportKey,queryFn:skipToken,gcTime:Infinity});
  const busy = job?.phase === "reading" || job?.phase === "packing";
  const handleExport = () => exportBackup(client,async (table,offset,size) => {
    if (isDemo) {
      const records = table === "settings" ? [demoData.settings] : demoData[table];
      return records.slice(offset,offset+size);
    }
    const {data,error} = await supabase.from(table).select("*").order("id").range(offset,offset+size-1);
    if (error) throw error;
    return data;
  });

  return (
    <section id="settings-data" className="scroll-mt-6 space-y-6">
      <Card>
        <CardHeader><CardTitle className="text-base">{t("数据管理", "Data Management")}</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <Button variant="secondary" aria-disabled={busy} busy={busy} busyLabel={t("正在导出", "Exporting")} onClick={handleExport} className="w-full">
            <Download className="mr-2 h-4 w-4" />{t("导出备份", "Export backup")} (JSON)
          </Button>
          <BackupImport globalNotification />
        </CardContent>
      </Card>
    </section>
  );
}

// ===== IndexedDB helper =====
function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("vlife-cache", 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("data")) {
        db.createObjectStore("data");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function saveToIndexedDB(data: Record<string, any>) {
  const db = await openDB();
  const tx = db.transaction("data", "readwrite");
  const store = tx.objectStore("data");
  for (const [key, value] of Object.entries(data)) {
    store.put(value, key);
  }
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
