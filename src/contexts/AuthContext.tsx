import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type {
  ActionResult,
  AppRole,
  AuthResult,
  AuthSession,
  AuthUser,
  Profile,
  SignUpResult,
} from "@/lib/auth-types";
import {
  confirmEmail as confirmEmailRequest,
  getSession,
  requestPasswordReset as requestPasswordResetRequest,
  resendConfirmation as resendConfirmationRequest,
  resetPassword as resetPasswordRequest,
  signIn as signInRequest,
  signOut as signOutRequest,
  signUp as signUpRequest,
} from "@/server/auth";

export type { AppRole } from "@/lib/auth-types";

interface SignUpInput {
  fullName: string;
  email: string;
  password: string;
}

interface AuthContextValue {
  user: AuthUser | null;
  profile: Profile | null;
  roles: AppRole[];
  loading: boolean;
  isAuthenticated: boolean;
  hasRole: (role: AppRole) => boolean;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (input: SignUpInput) => Promise<SignUpResult>;
  signOut: () => Promise<void>;
  confirmEmail: (token: string) => Promise<AuthResult>;
  resendConfirmation: (email: string) => Promise<ActionResult>;
  requestPasswordReset: (email: string) => Promise<ActionResult>;
  resetPassword: (token: string, password: string) => Promise<AuthResult>;
  refreshSession: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Não foi possível concluir a operação";
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<AuthSession | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    getSession()
      .then((nextSession) => {
        if (active) setSession(nextSession);
      })
      .catch((error) => {
        console.error("[Auth] Erro ao carregar a sessão:", error);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    try {
      const result = await signInRequest({ data: { email, password } });
      if (result.ok) setSession(result.session);
      return result;
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  }, []);

  const signUp = useCallback(async (input: SignUpInput): Promise<SignUpResult> => {
    try {
      return await signUpRequest({ data: input });
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  }, []);

  const confirmEmail = useCallback(async (token: string): Promise<AuthResult> => {
    try {
      const result = await confirmEmailRequest({ data: { token } });
      if (result.ok) setSession(result.session);
      return result;
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  }, []);

  const resendConfirmation = useCallback(async (email: string): Promise<ActionResult> => {
    try {
      return await resendConfirmationRequest({ data: { email } });
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  }, []);

  const requestPasswordReset = useCallback(async (email: string): Promise<ActionResult> => {
    try {
      return await requestPasswordResetRequest({ data: { email } });
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  }, []);

  const resetPassword = useCallback(
    async (token: string, password: string): Promise<AuthResult> => {
      try {
        const result = await resetPasswordRequest({ data: { token, password } });
        if (result.ok) setSession(result.session);
        return result;
      } catch (error) {
        return { ok: false, error: errorMessage(error) };
      }
    },
    [],
  );

  const signOut = useCallback(async () => {
    try {
      await signOutRequest();
    } finally {
      setSession(null);
    }
  }, []);

  const refreshSession = useCallback(async () => {
    const nextSession = await getSession();
    setSession(nextSession);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user: session?.user ?? null,
        profile: session?.profile ?? null,
        roles: session?.roles ?? [],
        loading,
        isAuthenticated: session !== null,
        hasRole: (role) => session?.roles.includes(role) ?? false,
        signIn,
        signUp,
        signOut,
        confirmEmail,
        resendConfirmation,
        requestPasswordReset,
        resetPassword,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
