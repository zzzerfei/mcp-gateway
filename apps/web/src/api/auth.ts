// Auth query hooks and cache keys.
//
// The session is a cache entry like any other resource: the router guard reads
// it, the shell reads it, and login/logout write or remove it. Keeping the key
// in one place is what makes "log out and forget everything" truthful.

import { queryOptions, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "./client.ts";
import type {
  ChangePasswordResponse,
  DemoAccountDto,
  LoginResponse,
  LogoutResponse,
  SendCodeResult,
  SessionUser,
} from "./types.ts";

export const authKeys = {
  all: ["auth"] as const,
  session: () => [...authKeys.all, "session"] as const,
  demo: () => [...authKeys.all, "demo"] as const,
};

/**
 * Public and cheap: the login page asks whether this build ships a demo
 * account. `DEMO_MODE=false` answers `{ enabled: false }` and the card stays
 * out of the DOM entirely.
 */
export function demoAccountQueryOptions() {
  return queryOptions({
    queryKey: authKeys.demo(),
    queryFn: ({ signal }) => api.get<DemoAccountDto>("/auth/demo", { signal }),
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  });
}

export function useDemoAccount() {
  return useQuery(demoAccountQueryOptions());
}

export function sessionQueryOptions() {
  return queryOptions({
    queryKey: authKeys.session(),
    queryFn: () => api.get<SessionUser>("/auth/me"),
    // The guard uses this on every protected navigation; a short stale window
    // avoids a /me request per click while still noticing a revoked session.
    staleTime: 60_000,
    retry: false,
  });
}

/** `enabled: false` keeps the login page from probing /me on every visit. */
export function useSession(enabled = true) {
  return useQuery({ ...sessionQueryOptions(), enabled });
}

export function useSendCode() {
  return useMutation({
    mutationFn: (email: string) => api.post<SendCodeResult>("/auth/send-code", { email }),
  });
}

export function usePasswordLogin() {
  return useMutation({
    mutationFn: (input: { email: string; password: string }) =>
      api.post<LoginResponse>("/auth/login/password", input),
  });
}

export function useCodeLogin() {
  return useMutation({
    mutationFn: (input: { email: string; code: string }) =>
      api.post<LoginResponse>("/auth/login/code", input),
  });
}

export function useChangePassword() {
  return useMutation({
    mutationFn: (input: { currentPassword: string; newPassword: string }) =>
      api.post<ChangePasswordResponse>("/auth/change-password", input),
  });
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => api.post<LogoutResponse>("/auth/logout", {}),
    // Even a failed logout must not leave the previous user's data on screen.
    onSettled: () => queryClient.clear(),
  });
}
