import { createContext, useContext, useEffect, useLayoutEffect, useState, ReactNode } from "react";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { useDemoMode } from "@/contexts/DemoModeContext";
import { supabase } from "@/integrations/supabase/client";
import type { User, Session } from "@supabase/supabase-js";

interface AuthContextType {
  user: User | null;
  session: Session | null;
  loading: boolean;
  recoveryUserId: string | null;
  finishRecovery: () => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType>({
  user: null,
  session: null,
  loading: true,
  recoveryUserId: null,
  finishRecovery: () => {},
  signOut: async () => {},
});

// The SDK processes the email callback on startup, before React may mount the route.
let initialRecoveryUserId: string | null = null;
let earlyRecovery = typeof window !== "undefined" && window.location.pathname === "/reset-password"
  ? supabase.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") initialRecoveryUserId = session?.user.id ?? null;
    }).data.subscription
  : null;

export const useAuth = () => useContext(AuthContext);

// A separate client also isolates late mutation callbacks, which cannot be cancelled.
function PrivateDataScope({ children }: { children: ReactNode }) {
  const parentClient = useQueryClient();
  const [client] = useState(() => new QueryClient({ defaultOptions: parentClient.getDefaultOptions() }));
  useLayoutEffect(() => () => {
    void client.cancelQueries();
    client.clear();
  }, [client]);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

export function AuthProvider({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  const { isDemo } = useDemoMode();
  const [user, setUser] = useState<User | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [recoveryUserId, setRecoveryUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let receivedAuthEvent = false;
    const applySession = (next: Session | null) => {
      if (!active) return;
      setSession(next);
      setUser(next?.user ?? null);
      setLoading(false);
    };
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (event, session) => {
        if (!active) return;
        if (event === "PASSWORD_RECOVERY") setRecoveryUserId(session?.user.id ?? null);
        else setRecoveryUserId(current => current === session?.user.id ? current : null);
        receivedAuthEvent = true;
        applySession(session);
      }
    );

    if (earlyRecovery) {
      setRecoveryUserId(initialRecoveryUserId);
      earlyRecovery.unsubscribe();
      earlyRecovery = null;
      initialRecoveryUserId = null;
    }

    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!receivedAuthEvent) applySession(session);
    }).catch(() => {
      if (!receivedAuthEvent) applySession(null);
    });

    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  const signOut = async () => {
    const { error } = await supabase.auth.signOut();
    if (error) throw error;
  };

  return (
    <AuthContext.Provider value={{ user, session, loading, signOut, recoveryUserId, finishRecovery: () => setRecoveryUserId(null) }}>
      {(isDemo || !loading) ? (
        <PrivateDataScope key={`${isDemo ? "demo" : "account"}:${user?.id ?? "anonymous"}`}>
          {children}
        </PrivateDataScope>
      ) : fallback}
    </AuthContext.Provider>
  );
}
