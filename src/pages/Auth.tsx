import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, ArrowLeft, CheckCircle2, ChevronRight, Compass, Eye, EyeOff } from "lucide-react";
import { safeConsentReturnTo } from "@/lib/agentConnections";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useLang } from "@/contexts/LanguageContext";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { AuthShell } from "@/components/auth/AuthShell";
import { AuthShowcase } from "@/components/auth/AuthShowcase";

type AuthTab = "login" | "signup";

function AuthFeedback({ message, triggerClass }: { message: string; triggerClass: string }) {
  const { t } = useLang();
  const details = t("错误详情", "Error details");
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <span role="alert" className="sr-only">{message}</span>
      {message && (
        <Dialog>
          <DialogTrigger asChild>
            <button ref={trigger} type="button" aria-label={`${details}: ${message}`}
              className={`absolute inset-x-0 flex w-full min-w-0 items-center gap-1.5 rounded-md px-1 text-left text-[13px] text-destructive hover:bg-destructive/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${triggerClass}`}>
              <AlertCircle aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0 flex-1 truncate">{message}</span>
              <ChevronRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0" />
            </button>
          </DialogTrigger>
          <DialogContent className="grid-rows-[auto_minmax(0,1fr)] overflow-hidden" onCloseAutoFocus={event => {
            if (!trigger.current) return;
            event.preventDefault();
            trigger.current.focus({ preventScroll: true });
          }}>
            <DialogTitle>{details}</DialogTitle>
            <DialogDescription tabIndex={0} className="min-h-0 overflow-y-auto overscroll-contain whitespace-pre-wrap [overflow-wrap:anywhere]">{message}</DialogDescription>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

export default function AuthPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { t } = useLang();
  const { enterDemo } = useDemoMode();

  const [tab, setTab] = useState<AuthTab>("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const requestPending = useRef(false);
  const focusMode = useRef(false);
  const forgotTitle = useRef<HTMLHeadingElement>(null);
  const forgotTrigger = useRef<HTMLButtonElement>(null);
  const [formError, setFormError] = useState("");
  const [resetSentTo, setResetSentTo] = useState("");
  const [showForgot, setShowForgot] = useState(
    () => new URLSearchParams(window.location.search).get("mode") === "recover",
  );

  useEffect(() => {
    if (user && !showForgot) {
      navigate(safeConsentReturnTo(new URLSearchParams(window.location.search).get("returnTo")), {
        replace: true,
      });
    }
  }, [user, navigate, showForgot]);

  const handleGuestTour = () => {
    enterDemo();
    navigate("/", { replace: true });
  };

  const handleTabChange = (next: string) => {
    setTab(next as AuthTab);
    setFormError("");
  };

  const handleOpenForgot = () => {
    focusMode.current = true;
    setFormError("");
    setResetSentTo("");
    setShowForgot(true);
  };

  const handleCloseForgot = () => {
    focusMode.current = true;
    setFormError("");
    setResetSentTo("");
    setShowForgot(false);
  };

  useLayoutEffect(() => {
    if (!focusMode.current) return;
    focusMode.current = false;
    const target = showForgot ? forgotTitle.current : forgotTrigger.current;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "nearest" });
  }, [showForgot]);

  function startRequest() {
    if (requestPending.current) return false;
    requestPending.current = true;
    setFormError("");
    setLoading(true);
    return true;
  }

  function finishRequest() {
    requestPending.current = false;
    setLoading(false);
  }

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startRequest()) return;
    const { error } = await supabase.auth.signInWithPassword({ email, password }).finally(finishRequest);
    if (error) {
      setFormError(error.message);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!startRequest()) return;
    const { error } = await supabase.auth.signUp({ email, password }).finally(finishRequest);
    if (error) {
      setFormError(error.message);
    } else {
      toast({ title: t("注册成功", "Sign up successful"), description: t("已自动登录", "Logged in automatically") });
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (requestPending.current) return;
    if (!email.trim()) {
      const msg = t("请输入邮箱地址", "Please enter your email address");
      setFormError(msg);
      return;
    }
    if (!startRequest()) return;
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    }).finally(finishRequest);
    if (error) {
      setFormError(error.message);
    } else {
      setResetSentTo(email);
      toast({
        title: t("重置邮件已发送", "Reset email sent"),
        description: t("请检查您的邮箱", "Please check your inbox"),
      });
    }
  };

  return (
    <AuthShell>
      <div className="w-full grid grid-cols-1 lg:grid-cols-[minmax(0,1.12fr)_minmax(380px,424px)] gap-10 xl:gap-14 items-center">
        {/* Right on desktop, first viewport on mobile */}
        <section
          aria-label={showForgot ? t("重置密码", "Reset Password") : t("账号登录与注册", "Sign in and sign up")}
          className="order-1 lg:order-2 w-full max-w-[424px] mx-auto lg:ml-auto lg:mr-0"
        >
          <div
            className="auth-console-card auth-enter p-6 sm:p-8"
            style={{ "--auth-delay": "40ms" } as CSSProperties}
          >
            {showForgot ? (
              <div className="auth-panel-in space-y-5">
                <div className="space-y-1.5">
                  <button
                    type="button"
                    onClick={handleCloseForgot}
                    className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-foreground transition-colors mb-1 cursor-pointer"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    {t("返回登录", "Back to Login")}
                  </button>
                  <h2 ref={forgotTitle} tabIndex={-1} className="heading-font text-[22px] font-semibold tracking-tight text-foreground">
                    {t("重置密码", "Reset Password")}
                  </h2>
                  <div className="relative">
                    <p className={`text-[14px] text-muted-foreground leading-relaxed${formError ? " invisible" : ""}`}>
                      {t("输入注册邮箱，我们会发送一封包含重置链接的邮件。", "Enter your account email and we'll send a reset link.")}
                    </p>
                    <AuthFeedback message={formError} triggerClass="top-0 h-9" />
                  </div>
                </div>

                {resetSentTo ? (
                  <div className="space-y-4">
                    <div
                      role="status"
                      className="rounded-xl bg-muted/75 p-4 flex items-start gap-3 text-[14px] text-foreground"
                    >
                      <CheckCircle2 className="h-5 w-5 text-cat-green shrink-0 mt-0.5" />
                      <div className="space-y-1 min-w-0">
                        <p className="font-medium">{t("重置邮件已发送", "Reset email sent")}</p>
                        <p className="text-[13px] text-muted-foreground break-all">
                          {t(
                            `请前往 ${resetSentTo} 查收邮件并打开重置链接。`,
                            `Check ${resetSentTo} and open the password reset link.`,
                          )}
                        </p>
                      </div>
                    </div>
                    <Button type="button" className="w-full h-11" onClick={handleCloseForgot}>
                      {t("返回登录", "Back to Login")}
                    </Button>
                  </div>
                ) : (
                  <form onSubmit={handleForgotPassword} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="forgot-email" className="text-[13px] font-medium text-foreground">
                        {t("邮箱", "Email")}
                      </Label>
                      <Input
                        id="forgot-email"
                        name="email"
                        type="email"
                        autoComplete="email"
                        spellCheck={false}
                        enterKeyHint="done"
                        value={email}
                        onChange={e => {
                          setEmail(e.target.value);
                          if (formError) setFormError("");
                        }}
                        placeholder="you@example.com"
                        className="h-11 text-base sm:text-sm"
                        required
                      />
                    </div>

                    <Button type="submit" className="w-full h-11 text-[14px] font-medium" aria-disabled={loading} busy={loading} busyLabel={t("发送中…", "Sending…")}>
                      {t("发送重置邮件", "Send Reset Email")}
                    </Button>
                  </form>
                )}
              </div>
            ) : (
              <div className="auth-panel-in">
                <div className="mb-5 space-y-1">
                  <h2 className="heading-font text-[22px] font-semibold tracking-tight text-foreground">
                    {tab === "login"
                      ? t("登录 V-Life", "Sign in to V-Life")
                      : t("创建账号", "Create your account")}
                  </h2>
                  <p className="text-[14px] text-muted-foreground">
                    {tab === "login"
                      ? t("继续管理你的今日安排与生活记录", "Pick up your schedule and daily notes")
                      : t("注册后即可跨设备同步你的个人工作台", "Sync your workspace across devices")}
                  </p>
                </div>

                <Tabs value={tab} onValueChange={handleTabChange}>
                  <TabsList className="grid w-full grid-cols-2 h-10">
                    <TabsTrigger value="login" className="cursor-pointer">
                      {t("登录", "Login")}
                    </TabsTrigger>
                    <TabsTrigger value="signup" className="cursor-pointer">
                      {t("注册", "Sign Up")}
                    </TabsTrigger>
                  </TabsList>

                  <form onSubmit={tab === "signup" ? handleSignup : handleLogin} className="mt-5 space-y-4">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor={tab === "signup" ? "signup-email" : "login-email"}
                        className="text-[13px] font-medium text-foreground"
                      >
                        {t("邮箱", "Email")}
                      </Label>
                      <Input
                        id={tab === "signup" ? "signup-email" : "login-email"}
                        name="email"
                        type="email"
                        autoComplete="username"
                        spellCheck={false}
                        enterKeyHint="next"
                        value={email}
                        onChange={e => {
                          setEmail(e.target.value);
                          if (formError) setFormError("");
                        }}
                        placeholder="you@example.com"
                        className="h-11 text-base sm:text-sm"
                        required
                      />
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 min-h-5">
                        <Label
                          htmlFor={tab === "signup" ? "signup-password" : "login-password"}
                          className="text-[13px] font-medium text-foreground"
                        >
                          {t("密码", "Password")}
                        </Label>
                        {tab === "login" && (
                          <button
                            type="button"
                            ref={forgotTrigger}
                            onClick={handleOpenForgot}
                            className="text-[13px] leading-5 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                          >
                            {t("忘记密码？", "Forgot password?")}
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <Input
                          id={tab === "signup" ? "signup-password" : "login-password"}
                          name="password"
                          type={showPassword ? "text" : "password"}
                          autoComplete={tab === "signup" ? "new-password" : "current-password"}
                          enterKeyHint="done"
                          value={password}
                          onChange={e => {
                            setPassword(e.target.value);
                            if (formError) setFormError("");
                          }}
                          placeholder={tab === "signup" ? t("至少 6 位字符", "At least 6 characters") : "••••••••"}
                          className="h-11 pr-11 text-base sm:text-sm"
                          required
                          minLength={tab === "signup" ? 6 : undefined}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword(prev => !prev)}
                          aria-pressed={showPassword}
                          aria-label={
                            showPassword
                              ? t("隐藏密码", "Hide password")
                              : t("显示密码", "Show password")
                          }
                          className="absolute right-1 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                        >
                          {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    <Button type="submit" className="w-full h-11 text-[14px] font-medium" aria-disabled={loading} busy={loading}
                      busyLabel={tab === "signup" ? t("注册中…", "Signing up…") : t("登录中…", "Logging in…")}>
                      {tab === "signup" ? t("注册", "Sign Up") : t("登录", "Login")}
                    </Button>
                  </form>
                </Tabs>

                <div className="mt-6">
                  <div className="relative flex items-center justify-center mb-4">
                    <div className={`flex w-full items-center${formError ? " invisible" : ""}`}>
                      <div className="h-px flex-1 bg-[var(--line)]" aria-hidden="true" />
                      <span className="px-3 text-[12px] text-muted-foreground">{t("或", "or")}</span>
                      <div className="h-px flex-1 bg-[var(--line)]" aria-hidden="true" />
                    </div>
                    <AuthFeedback message={formError} triggerClass="top-1/2 h-11 -translate-y-1/2" />
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    className="w-full h-11 gap-2 text-[14px] font-medium"
                    onClick={handleGuestTour}
                  >
                    <Compass className="h-4 w-4" />
                    {t("游客参观", "Guest Tour")}
                  </Button>
                  <p className="text-[12px] text-center text-muted-foreground mt-2.5">
                    {t("无需注册，直接体验完整功能", "No signup needed, explore all features")}
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Left on desktop, below the fold on mobile */}
        <div className="order-2 lg:order-1 w-full">
          <AuthShowcase />
        </div>
      </div>
    </AuthShell>
  );
}
