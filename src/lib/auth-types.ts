export type AppRole =
  | "admin"
  | "pastor"
  | "presbitero"
  | "diacono"
  | "comunicacao"
  | "secretaria"
  | "lider_ministerio"
  | "lider_pg"
  | "responsavel_missao"
  | "membro"
  | "visitante";

export interface AuthUser {
  id: string;
  email: string;
}

export interface Profile {
  id: string;
  congregation_id: string | null;
  full_name: string;
  email: string;
  phone: string | null;
  birth_date: string | null;
  full_address: string | null;
  marital_status: string | null;
  has_children: boolean | null;
  children_count: number | null;
  avatar_path: string | null;
  membership_status: "visitor" | "membership_pending" | "member" | "inactive";
  active: boolean;
  created_at: string;
  updated_at: string;
}

export interface AuthSession {
  user: AuthUser;
  profile: Profile;
  roles: AppRole[];
}

export type AuthResult = { ok: true; session: AuthSession } | { ok: false; error: string };

export type SignUpResult =
  { ok: true; requiresEmailConfirmation: true } | { ok: false; error: string };

export type ActionResult = { ok: true } | { ok: false; error: string };
