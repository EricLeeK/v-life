import { useEffect, useState, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, ArrowLeft, CheckCircle2, Compass, Eye, EyeOff, Loader2 } from "lucide-react";
import { safeConsentReturnTo } from "@/lib/agentConnections";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { useLang } from "@/contexts/LanguageContext";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { AuthShell } from "@/components/auth/AuthShell";
import { AuthShowcase } from "@/components/auth/AuthShowcase";

type AuthTab = "login" | "signup";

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
    setFormError("");
    setResetSentTo("");
    setShowForgot(true);
  };

  const handleCloseForgot = () => {
    setFormError("");
    setResetSentTo("");
    setShowForgot(false);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) {
      setFormError(error.message);
      toast({ title: t("登录失败", "Login failed"), description: error.message, variant: "destructive" });
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    setLoading(true);
    const { error } = await supabase.auth.signUp({ email, password });
    setLoading(false);
    if (error) {
      setFormError(error.message);
      toast({ title: t("注册失败", "Sign up failed"), description: error.message, variant: "destructive" });
    } else {
      toast({ title: t("注册成功", "Sign up successful"), description: t("已自动登录", "Logged in automatically") });
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!email.trim()) {
      const msg = t("请输入邮箱地址", "Please enter your email address");
      setFormError(msg);
      toast({ title: t("请输入邮箱", "Please enter email"), variant: "destructive" });
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    setLoading(false);
    if (error) {
      setFormError(error.message);
      toast({ title: t("发送失败", "Send failed"), description: error.message, variant: "destructive" });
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
                  <h2 className="heading-font text-[22px] font-semibold tracking-tight text-foreground">
                    {t("重置密码", "Reset Password")}
                  </h2>
                  <p className="text-[14px] text-muted-foreground leading-relaxed">
                    {t(
                      "输入注册邮箱，我们会发送一封包含重置链接的邮件。",
                      "Enter your account email and we'll send a reset link.",
                    )}
                  </p>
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

                    {formError && (
                      <div
                        role="alert"
                        className="rounded-xl bg-destructive/10 px-3.5 py-2.5 flex items-start gap-2.5 text-[13px] text-destructive"
                      >
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span className="leading-snug">{formError}</span>
                      </div>
                    )}

                    <Button type="submit" className="w-full h-11 text-[14px] font-medium" disabled={loading}>
                      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                      {loading ? t("发送中…", "Sending…") : t("发送重置邮件", "Send Reset Email")}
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

                    {formError && (
                      <div
                        role="alert"
                        className="rounded-xl bg-destructive/10 px-3.5 py-2.5 flex items-start gap-2.5 text-[13px] text-destructive"
                      >
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                        <span className="leading-snug">{formError}</span>
                      </div>
                    )}

                    <Button type="submit" className="w-full h-11 text-[14px] font-medium" disabled={loading}>
                      {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                      {tab === "signup"
                        ? (loading ? t("注册中…", "Signing up…") : t("注册", "Sign Up"))
                        : (loading ? t("登录中…", "Logging in…") : t("登录", "Login"))}
                    </Button>
                  </form>
                </Tabs>

                <div className="mt-6">
                  <div className="relative flex items-center justify-center mb-4">
                    <div className="h-px flex-1 bg-[var(--line)]" aria-hidden="true" />
                    <span className="px-3 text-[12px] text-muted-foreground">{t("或", "or")}</span>
                    <div className="h-px flex-1 bg-[var(--line)]" aria-hidden="true" />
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
