import { onlineManager } from "@tanstack/react-query";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

type ReadQuery = {
  error?: unknown;
  isFetching?: boolean;
  isPaused?: boolean;
  refetch?: (options?: { cancelRefetch?: boolean }) => Promise<unknown>;
};

const subscribeToNetwork = (onChange: () => void) => onlineManager.subscribe(onChange);
const getOnline = () => onlineManager.isOnline() && (typeof navigator === "undefined" || navigator.onLine);
const getServerOnline = () => true;

/** Keep the recovery affordance mounted while a manual retry fetches. */
export function useReadFeedback(query: ReadQuery, scope: string) {
  const inFlight = useRef(new Set<string>());
  const [retryScopes, setRetryScopes] = useState<ReadonlySet<string>>(() => new Set());
  const { error, isFetching, isPaused, refetch } = query;
  const online = useSyncExternalStore(subscribeToNetwork, getOnline, getServerOnline);
  const retrying = online && retryScopes.has(scope) && Boolean(isFetching);
  const offline = !online && Boolean(error || isPaused || isFetching);

  useEffect(() => {
    if (error) console.error("Could not read", scope, error);
  }, [error, scope]);

  const retry = async () => {
    if (!refetch || inFlight.current.has(scope)) return;
    inFlight.current.add(scope);
    setRetryScopes(new Set(inFlight.current));
    try {
      await refetch({ cancelRefetch: false });
    } finally {
      inFlight.current.delete(scope);
      setRetryScopes(new Set(inFlight.current));
    }
  };

  return { failed: Boolean(error || offline || retrying), offline, retrying, retry };
}
