export type Role =
  | "visitor"
  | "member"
  | "pastor"
  | "elder"
  | "deacon"
  | "communication"
  | "admin"
  | "ministry_leader"
  | "small_group_leader"
  | "mission_leader";

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  phone: string | null;
  birth_date: string | null;
  address: string | null;
  marital_status: string | null;
  children_count: number | null;
  created_at: string;
}

export type RequestStatus = "open" | "in_progress" | "done" | "cancelled";

export interface RequestItem {
  id: string;
  user_id: string;
  requester_name?: string;
  kind: string;
  subject: string;
  description: string;
  status: RequestStatus;
  created_at: string;
  updated_at: string;
}

export interface RequestMessage {
  id: string;
  request_id: string;
  author_id: string | null;
  author_name: string | null;
  body: string;
  internal: boolean;
  created_at: string;
}

export interface RequestDetail extends RequestItem {
  messages: RequestMessage[];
}

export type AuthResult = { ok: true; user: User } | { ok: false; error: string };
export type ActionResult = { ok: true } | { ok: false; error: string };

export const STAFF_ROLES: Role[] = [
  "admin",
  "pastor",
  "elder",
  "deacon",
  "communication",
  "ministry_leader",
  "small_group_leader",
  "mission_leader",
];

export const ROLE_LABELS: Record<Role, string> = {
  visitor: "Visitante",
  member: "Membro",
  pastor: "Pastor",
  elder: "Presbítero",
  deacon: "Diácono",
  communication: "Comunicação",
  admin: "Administrador",
  ministry_leader: "Líder de ministério",
  small_group_leader: "Líder de PG",
  mission_leader: "Responsável de missão",
};

export const REQUEST_KINDS = [
  "Vínculo de membro",
  "Contato pastoral",
  "Visita pastoral",
  "Assistência diaconal",
  "Pequeno grupo",
  "Ministério",
  "Missões",
  "Outro",
];

export const STATUS_LABELS: Record<RequestStatus, string> = {
  open: "Aberta",
  in_progress: "Em andamento",
  done: "Concluída",
  cancelled: "Cancelada",
};
