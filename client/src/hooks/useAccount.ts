"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, ApiError, type Account } from "@/lib/api";
export function useAccount() {
  const [account, setAccount] = useState<Account | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const request = useRef(0);
  const refresh = useCallback(async () => {
    const version = ++request.current;
    try {
      const user = await api<Account>("auth/me");
      if (version === request.current) {
        setAccount(user);
        setError("");
      }
      return user;
    } catch (error) {
      if (version === request.current) {
        if (error instanceof ApiError && error.status === 401) {
          setAccount(null);
          setError("");
        } else setError("Unable to load your account. Please try again.");
      }
      throw error;
    } finally {
      if (version === request.current) setLoading(false);
    }
  }, []);
  useEffect(() => {
    const update = () => {
      void refresh().catch(() => {});
    };
    update();
    window.addEventListener("account:updated", update);
    window.addEventListener("focus", update);
    return () => {
      // Invalidate in-flight requests rather than capturing an earlier generation.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      ++request.current;
      window.removeEventListener("account:updated", update);
      window.removeEventListener("focus", update);
    };
  }, [refresh]);
  return { account, setAccount, loading, error, refresh };
}
