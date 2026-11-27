import { AlertTriangle } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useEffect, useRef } from "react";
import { useLang } from "@/contexts/LanguageContext";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

const NotFound = () => {
  const location = useLocation();
  const { t } = useLang();
  const homeLink = useRef<HTMLAnchorElement>(null);

  useEffect(() => {
    console.error("404 Error: User attempted to access non-existent route:", location.pathname);
    homeLink.current?.focus({ preventScroll: true });
  }, [location.pathname]);

  return (
    <main className="flex min-h-svh flex-col bg-background">
      <EmptyState
        size="page"
        className="min-h-svh"
        headingLevel="h1"
        icon={AlertTriangle}
        title={t("找不到这个页面", "Page not found")}
        hint={t("链接可能已失效。", "The link may be out of date.")}
        action={<Button asChild><Link ref={homeLink} to="/">{t("返回首页", "Back to home")}</Link></Button>}
      />
    </main>
  );
};

export default NotFound;
