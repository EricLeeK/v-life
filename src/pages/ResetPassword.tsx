import { getErrorMessage } from "@/lib/errorMessage";
import { useAuth } from "@/contexts/AuthContext";
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { useLang } from "@/contexts/LanguageContext";

export default function ResetPasswordPage() {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { t } = useLang();
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const { user, recoveryUserId, finishRecovery } = useAuth();
  const ready = !!user && recoveryUserId === user.id;
  const [waiting, setWaiting] = useState(true);
  const [failure, setFailure] = useState("");
  const url = new URL(window.location.href);
  const hash = new URLSearchParams(url.hash.slice(1));
  const rejected = [hash, url.searchParams].some(params => params.has("error") || params.has("error_code"));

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

  if (!ready || rejected) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-sm min-h-52">
          <CardContent className="pt-6 text-center text-muted-foreground">
            {waiting && !rejected
              ? <p role="status">{t("正在验证重置链接…", "Verifying reset link…")}</p>
              : <div className="space-y-4">
                <p role="alert">{t("此重置链接未能通过验证，请重新申请。", "This reset link could not be verified. Request a new one.")}</p>
                <Button onClick={() => navigate("/auth?mode=recover", { replace: true })}>{t("重新申请重置邮件", "Request another reset email")}</Button>
              </div>}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background p-4">
      <Card className="w-full max-w-sm min-h-52">
        <CardHeader>
          <CardTitle className="text-center">{t("设置新密码", "Set New Password")}</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleReset} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="new-password">{t("新密码", "New Password")}</Label>
              <Input id="new-password" type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder={t("至少6位", "At least 6 characters")} required minLength={6} />
            </div>
            {failure && <p role="alert" className="text-sm text-destructive">{failure}</p>}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? t("重置中...", "Resetting...") : t("重置密码", "Reset Password")}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
