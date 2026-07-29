import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export type AppRole =
  | "admin"
  | "pastor"
  | "presbitero"
  | "diacono"
  | "comunicacao"
  | "lider_ministerio"
  | "lider_pg"
  | "responsavel_missao"
  | "membro"
  | "visitante";

const roleNames: Record<string, AppRole> = {
  admin: "admin",
  pastor: "pastor",
  elder: "presbitero",
  deacon: "diacono",
  communication: "comunicacao",
  ministry_leader: "lider_ministerio",
  small_group_leader: "lider_pg",
  mission_leader: "responsavel_missao",
  member: "membro",
  visitor: "visitante",
};

interface AuthContextValue {
  user: User | null;
  session: Session | null;
  roles: AppRole[];
  loading: boolean;
  isAuthenticated: boolean;
  hasRole: (role: AppRole) => boolean;
  signOut: () => Promise<void>;
  refreshRoles: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [loading, setLoading] = useState(true);
  const [authInitialized, setAuthInitialized] = useState(false);

  const fetchRoles = async (userId: string) => {
    try {
      const { data: rolesData, error: rolesError } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", userId)
        .eq("active", true);

      if (rolesError) {
        console.error("[Auth] Erro na consulta de user_roles:", rolesError);
      }

      const { data: profileData, error: profileError } = await supabase
        .from("profiles")
        .select("membership_status")
        .eq("id", userId)
        .single();

      if (profileError) {
        console.error("[Auth] Erro na consulta de profile:", profileError);
      }

      const allRoles = new Set<AppRole>();

      if (rolesData && rolesData.length > 0) {
        rolesData.forEach((item) => {
          const roleName = roleNames[item.role];
          if (roleName) allRoles.add(roleName);
        });
      }

      if (profileData?.membership_status === "member") {
        allRoles.add("membro");
      } else if (allRoles.size === 0) {
        allRoles.add("visitante");
      }

      return Array.from(allRoles);
    } catch (err) {
      console.error("[Auth] Erro fatal em fetchRoles:", err);
      return [];
    }
  };

  useEffect(() => {
    let mounted = true;

    // Safety timeout to ensure loading always finishes
    const safetyTimeout = setTimeout(() => {
      if (mounted && loading) {
        console.warn("[Auth] Loading safety timeout reached - forcing end of loading");
        setLoading(false);
      }
    }, 10000);

    const initialize = async () => {
      try {
        const {
          data: { session: initialSession },
        } = await supabase.auth.getSession();

        if (!mounted) return;

        if (initialSession) {
          setSession(initialSession);
          setUser(initialSession.user);
          const userRoles = await fetchRoles(initialSession.user.id);
          if (mounted) {
            setRoles(userRoles);
            setLoading(false);
          }
        } else {
          setLoading(false);
        }
        if (mounted) setAuthInitialized(true);
      } catch (error) {
        console.error("[Auth] Initialization error:", error);
        if (mounted) {
          setLoading(false);
          setAuthInitialized(true);
        }
      }

      // Listener for auth changes - set up after initial check
      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange(async (event, newSession) => {
        if (!mounted) return;

        // Skip INITIAL_SESSION as we just handled it in initialize()
        if (event === "INITIAL_SESSION") return;

        setSession(newSession);
        setUser(newSession?.user ?? null);

        if (newSession?.user) {
          setLoading(true);
          const userRoles = await fetchRoles(newSession.user.id);
          if (mounted) {
            setRoles(userRoles);
            setLoading(false);
          }
        } else {
          setRoles([]);
          setLoading(false);
        }
      });

      return subscription;
    };

    const initPromise = initialize();

    return () => {
      mounted = false;
      clearTimeout(safetyTimeout);
      initPromise.then((sub) => sub?.unsubscribe());
    };
  }, []);

  const signOut = async () => {
    await supabase.auth.signOut();
    setRoles([]);
    setSession(null);
    setUser(null);
  };

  const refreshRoles = async () => {
    if (user) {
      const userRoles = await fetchRoles(user.id);
      setRoles(userRoles);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        roles,
        loading,
        isAuthenticated: !!session,
        hasRole: (role) => roles.includes(role),
        signOut,
        refreshRoles,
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
