import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { AppRole, AuthResult, AuthSession, AuthUser, Profile } from "@/lib/auth-types";
import {
  getSession,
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
  signUp: (input: SignUpInput) => Promise<AuthResult>;
  signOut: () => Promise<void>;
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

  const signUp = useCallback(async (input: SignUpInput): Promise<AuthResult> => {
    try {
      const result = await signUpRequest({ data: input });
      if (result.ok) setSession(result.session);
      return result;
    } catch (error) {
      return { ok: false, error: errorMessage(error) };
    }
  }, []);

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
