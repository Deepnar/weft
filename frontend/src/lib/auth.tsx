"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, apiGet, clearToken, getToken, setToken } from "./api";
import type { Me } from "./types";

type Status = "loading" | "signed-in" | "signed-out" | "unreachable";

interface AuthContextValue {
  status: Status;
  me: Me | null;
  /** Store the token and load who it belongs to. */
  login: (token: string) => Promise<Me>;
  logout: () => void;
  retry: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<Status>("loading");
  const [me, setMe] = useState<Me | null>(null);

  const load = useCallback(async () => {
    const who = await apiGet<Me>("/auth/me");
    setMe(who);
    setStatus("signed-in");
    return who;
  }, []);

  const retry = useCallback(() => {
    if (!getToken()) {
      setStatus("signed-out");
      return;
    }
    setStatus("loading");
    load().catch((e) => setStatus(e instanceof ApiError && e.status < 500 ? "signed-out" : "unreachable"));
  }, [load]);

  useEffect(retry, [retry]);

  const login = useCallback((token: string) => {
    // Nothing the previous person loaded may show up for the next one.
    queryClient.clear();
    setToken(token);
    return load();
  }, [load, queryClient]);

  const logout = useCallback(() => {
    clearToken();
    queryClient.clear();
    setMe(null);
    setStatus("signed-out");
  }, [queryClient]);

  return (
    <AuthContext.Provider value={{ status, me, login, logout, retry }}>{children}</AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within an AuthProvider");
  return context;
}
