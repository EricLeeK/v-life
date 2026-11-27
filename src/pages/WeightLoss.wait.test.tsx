import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import WeightLossPage from "./WeightLoss";

const refetch = vi.hoisted(() => vi.fn());
vi.mock("@/components/AppLayout", () => ({ AppLayout: ({ children }) => <main>{children}</main> }));
vi.mock("@/hooks/useData", () => ({
  useSettings: () => ({ error: new Error("offline"), refetch }),
  useUpdateSettings: () => ({}),
  useCaloriesByDate: () => ({ data: [] }),
}));
vi.mock("@/contexts/DemoModeContext", () => ({
  useDemoMode: () => ({ isDemo: true, demoData: { weight_records: [], measurement_records: [] } }),
}));

it("keeps independent trackers usable when fasting settings fail", () => {
  const client = new QueryClient();
  const view = render(<QueryClientProvider client={client}><WeightLossPage /></QueryClientProvider>);
  expect(screen.getByRole("alert")).toHaveTextContent("断食和体重目标设置");
  expect(screen.getByText("今日热量概览")).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "重新加载" }));
  expect(refetch).toHaveBeenCalledOnce();
  view.unmount();
  client.clear();
});
