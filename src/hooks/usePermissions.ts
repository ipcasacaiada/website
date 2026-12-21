import { useAuth } from "@/contexts/AuthContext";
import { useMemo } from "react";

export type PermissionAction =
  | "user.manage_roles"
  | "user.view_full_data"
  | "content.publish"
  | "content.delete"
  | "pg.manage"
  | "ministerio.manage"
  | "missao.manage"
  | "pastoral.view_sensitive"
  | "diaconal.view_all"
  | "membro.view_rol"
  | "comunicacao.mass_send";

const ROLE_PRIORITY = {
  admin: 1,
  pastor: 2,
  presbitero: 3,
  diacono: 4,
  comunicacao: 5,
  secretaria: 6,
  lider_ministerio: 7,
  lider_pg: 8,
  responsavel_missao: 9,
  membro: 10,
  visitante: 11,
};

export function usePermissions() {
  const { roles, loading } = useAuth();

  const sortedRoles = useMemo(() => {
    if (!roles || !Array.isArray(roles) || roles.length === 0) return [];
    return [...roles].sort(
      (a, b) =>
        (ROLE_PRIORITY[a as keyof typeof ROLE_PRIORITY] || 99) -
        (ROLE_PRIORITY[b as keyof typeof ROLE_PRIORITY] || 99),
    );
  }, [roles]);

  const hasPermission = (action: PermissionAction): boolean => {
    // Logic based on the user's roles
    if (roles.includes("admin")) return true;

    switch (action) {
      case "user.manage_roles":
        return roles.some((r) => ["pastor", "presbitero"].includes(r));
      case "user.view_full_data":
        return roles.some((r) => ["pastor", "presbitero", "diacono"].includes(r));
      case "content.publish":
        return roles.some((r) => ["pastor", "presbitero", "comunicacao"].includes(r));
      case "membro.view_rol":
        return roles.some((r) => ["pastor", "presbitero", "diacono"].includes(r));
      case "pg.manage":
        return roles.some((r) => ["pastor", "presbitero", "lider_pg"].includes(r));
      case "ministerio.manage":
        return roles.some((r) => ["pastor", "presbitero", "lider_ministerio"].includes(r));
      case "missao.manage":
        return roles.some((r) => ["pastor", "presbitero", "responsavel_missao"].includes(r));
      case "pastoral.view_sensitive":
        return roles.includes("pastor");
      case "diaconal.view_all":
        return roles.some((r) => ["pastor", "presbitero", "diacono"].includes(r));
      default:
        return false;
    }
  };

  return {
    roles: sortedRoles,
    primaryRole: sortedRoles[0] || "visitante",
    hasPermission,
    isLoading: loading,
  };
}
