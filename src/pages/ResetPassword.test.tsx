import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, expect, it, vi } from "vitest";
import ResetPasswordPage from "./ResetPassword";

const recovery = vi.hoisted(() => ({ user: { id: "user" }, recoveryUserId: null as string | null, finishRecovery: vi.fn() }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => recovery }));
const updateUser = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { updateUser } } }));

function mount() {
  return render(<MemoryRouter initialEntries={["/reset-password"]}><Routes>
    <Route path="/reset-password" element={<ResetPasswordPage />} />
    <Route path="/auth" element={<p>重新发送邮件</p>} />
    <Route path="/" element={<p>首页</p>} />
  </Routes></MemoryRouter>);
}
afterEach(() => { cleanup(); vi.useRealTimers(); recovery.recoveryUserId = null; history.replaceState(null, "", "/"); });

it("offers a new link when verification does not complete, even with an ordinary signed-in session", () => {
  vi.useFakeTimers();
  mount();
  act(() => vi.advanceTimersByTime(1100));
  expect(screen.queryByLabelText("新密码")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "重新申请重置邮件" }));
  expect(screen.getByText("重新发送邮件")).toBeVisible();
});

it("shows expired link errors immediately", () => {
  history.replaceState(null, "", "/reset-password#error_code=otp_expired");
  mount();
  expect(screen.getByRole("alert")).toBeVisible();
});

it("accepts a verified recovery session and preserves the password when saving fails", async () => {
  recovery.recoveryUserId = "user";
  updateUser.mockResolvedValueOnce({ error: new Error("offline") }).mockResolvedValueOnce({ error: null });
  mount();
  fireEvent.change(screen.getByLabelText("新密码"), { target: { value: "test-password" } });
  fireEvent.click(screen.getByRole("button", { name: "重置密码" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("offline");
  expect(screen.getByLabelText("新密码")).toHaveValue("test-password");
  fireEvent.click(screen.getByRole("button", { name: "重置密码" }));
  expect(await screen.findByText("首页")).toBeVisible();
  expect(recovery.finishRecovery).toHaveBeenCalledOnce();
});
