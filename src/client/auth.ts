import { reactive } from "vue";
import type { User } from "@/shared/types";
import { api, patch, post } from "./api";

export const auth = reactive({
  user: null as User | null,
  loading: true,
});

export async function loadSession(): Promise<void> {
  try {
    const data = await api<{ user: User | null }>("/api/auth/session");
    auth.user = data.user;
  } catch {
    auth.user = null;
  } finally {
    auth.loading = false;
  }
}

export async function signIn(email: string, password: string): Promise<User> {
  const data = await post<{ ok: true; user: User }>("/api/auth/signin", { email, password });
  auth.user = data.user;
  return data.user;
}

export async function signUp(name: string, email: string, password: string): Promise<void> {
  await post("/api/auth/signup", { name, email, password });
}

export async function signOut(): Promise<void> {
  try {
    await post("/api/auth/signout");
  } finally {
    auth.user = null;
  }
}

export async function confirmEmail(token: string): Promise<User> {
  const data = await post<{ ok: true; user: User }>("/api/auth/confirm-email", { token });
  auth.user = data.user;
  return data.user;
}

export async function resendConfirmation(email: string): Promise<void> {
  await post("/api/auth/resend-confirmation", { email });
}

export async function requestPasswordReset(email: string): Promise<void> {
  await post("/api/auth/forgot-password", { email });
}

export async function resetPassword(token: string, password: string): Promise<User> {
  const data = await post<{ ok: true; user: User }>("/api/auth/reset-password", {
    token,
    password,
  });
  auth.user = data.user;
  return data.user;
}

export async function updateProfile(input: Record<string, unknown>): Promise<User> {
  const data = await patch<{ ok: true; user: User }>("/api/me", input);
  auth.user = data.user;
  return data.user;
}
