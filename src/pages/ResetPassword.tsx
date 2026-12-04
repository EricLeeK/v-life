import { useEffect, useState, type CSSProperties } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, Eye, EyeOff, Loader2 } from "lucide-react";
import { getErrorMessage } from "@/lib/errorMessage";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useLang } from "@/contexts/LanguageContext";
import { AuthShell } from "@/components/auth/AuthShell";

export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { t } = useLang();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const { user, recoveryUserId, finishRecovery } = useAuth();
  const ready = !!user && recoveryUserId === user.id;
  const [waiting, setWaiting] = useState(true);
  const [failure, setFailure] = useState("");
  const url = new URL(window.location.href);
  const hash = new URLSearchParams(url.hash.slice(1));
  const rejected = [hash, url.searchParams].some(params => params.has("error") || params.has("error_code"));
  const verifying = waiting && !rejected;

  useEffect(() => {
    if (ready || rejected) return;
    // Supabase can deliver PASSWORD_RECOVERY just after INITIAL_SESSION.
    const timer = window.setTimeout(() => setWaiting(false), 1000);
    return () => window.clearTimeout(timer);
  }, [ready, rejected]);

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ready || loading || rejected) return;
    setLoading(true);
    setFailure("");
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      finishRecovery();
      toast({ title: t("密码已重置", "Password reset") });
      navigate("/", { replace: true });
    } catch (error) {
      setFailure(getErrorMessage(error));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      <div
        className="auth-console-card auth-enter w-full max-w-[424px] p-6 sm:p-8"
        style={{ "--auth-delay": "20ms" } as CSSProperties}
      >
        {!ready || rejected ? (
          <div className="relative min-h-40">
            {verifying && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-center">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground mx-auto" />
                <p role="status" className="text-[14px] text-muted-foreground">
                  {t("正在验证重置链接…", "Verifying reset link…")}
                </p>
              </div>
            )}
              <div className={verifying ? "invisible space-y-4" : "space-y-4"} inert={verifying} aria-hidden={verifying}>
                <div className="space-y-1">
                  <h1 className="font-display text-[22px] font-semibold tracking-tight text-foreground">
                    {t("重置链接不可用", "Reset link unavailable")}
                  </h1>
                  <p className="text-[14px] text-muted-foreground">
                    {t("链接可能已过期或已被使用。", "The link may have expired or already been used.")}
                  </p>
                </div>
                <div className="rounded-xl bg-destructive/10 p-4 flex items-start gap-2.5 text-[14px] text-destructive">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <p role={verifying ? undefined : "alert"} className="leading-relaxed">
                    {t("此重置链接未能通过验证，请重新申请。", "This reset link could not be verified. Request a new one.")}
                  </p>
                </div>
                <Button
                  type="button"
                  className="w-full h-11"
                  onClick={() => navigate("/auth?mode=recover", { replace: true })}
                >
                  {t("重新申请重置邮件", "Request another reset email")}
                </Button>
              </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="space-y-1">
              <h1 className="font-display text-[22px] font-semibold tracking-tight text-foreground">
                {t("设置新密码", "Set New Password")}
              </h1>
              <p className="text-[14px] text-muted-foreground">
                {t("为你的 V-Life 账号设置一个新的登录密码。", "Choose a new password for your V-Life account.")}
              </p>
            </div>

            <form onSubmit={handleReset} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="new-password" className="text-[13px] font-medium text-foreground">
                  {t("新密码", "New Password")}
                </Label>
                <div className="relative">
                  <Input
                    id="new-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder={t("至少 6 位字符", "At least 6 characters")}
                    className="auth-input h-11 pr-11 text-base sm:text-sm"
                    required
                    minLength={6}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(prev => !prev)}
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

              {failure && (
                <div className="rounded-xl bg-destructive/10 px-3.5 py-2.5 flex items-start gap-2.5 text-[13px] text-destructive">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <p role="alert" className="leading-snug">{failure}</p>
                </div>
              )}

              <Button type="submit" className="w-full h-11 text-[14px] font-medium" disabled={loading} busy={loading} busyLabel={t("重置中…", "Resetting…")}>
                {t("重置密码", "Reset Password")}
              </Button>
            </form>
          </div>
        )}
      </div>
    </AuthShell>
  );
}
