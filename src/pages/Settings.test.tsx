import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import SettingsPage from "@/pages/Settings";
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

function renderSettings() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}><SettingsPage /></QueryClientProvider>);
}

vi.mock("@/components/AppLayout", () => ({
  AppLayout: ({ children, title }: { children: React.ReactNode; title?: string }) => (
    <div>
      <h1>{title}</h1>
      {children}
    </div>
  ),
}));

vi.mock("@/contexts/LanguageContext", () => ({
  useLang: () => ({ lang: "zh", t: (zh: string) => zh }),
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: "system", setTheme: vi.fn() }),
}));

vi.mock("@/hooks/useHostedAiStatus", () => ({
  useHostedAiStatus: () => ({ data: { active: false } }),
}));

const settingsRead = vi.hoisted(() => ({ failed: false, retry: vi.fn() }));
vi.mock("@/hooks/useData", () => ({
  useSettings: () => settingsRead.failed ? { error: new Error("offline"), refetch: settingsRead.retry } : ({
    isLoading: false,
    data: {
      id: "s1",
      user_id: "u1",
      display_name: "测试",
      ai_platform: "deepseek",
      ai_model: "deepseek-chat",
      ai_vision_platform: "gemini",
      ai_vision_model: "gemini-2.5-flash",
      ai_mode: "confirm",
      day_start_hour: 0,
      app_focus_mode: "full",
    },
  }),
  useUpdateSettings: () => ({ mutateAsync: vi.fn() }),
}));

describe("SettingsPage", () => {
  it("offers a retry when the first settings read fails", () => {
    settingsRead.failed = true;
    try {
      renderSettings();
      fireEvent.click(screen.getByRole("button", { name: "重新加载" }));
      expect(settingsRead.retry).toHaveBeenCalledOnce();
    } finally {
      settingsRead.failed = false;
    }
  });

  it("renders AI settings without crashing", () => {
    renderSettings();
    fireEvent.click(screen.getByRole("button", { name: "AI" }));
    expect(screen.getByText("AI 模型与 Key 配置")).toBeInTheDocument();
    expect(screen.getByText("智能路由 · 成本优化")).toBeInTheDocument();
  });

  it("renders the section nav with all grouped sections", () => {
    renderSettings();
    for (const label of ["通用", "AI", "日程", "个性", "健康·财务", "数据"]) {
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    }
    expect(screen.queryByRole("button", { name: "日报" })).not.toBeInTheDocument();
  });
});
