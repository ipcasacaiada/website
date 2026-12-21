export const sexOptions = ["Masculino", "Feminino"] as const;
export const maritalOptions = [
  "Solteiro(a)",
  "Casado(a)",
  "Separado(a)",
  "Divorciado(a)",
  "Viúvo(a)",
] as const;

export type Sex = (typeof sexOptions)[number];
export type MaritalStatus = (typeof maritalOptions)[number];

export type AdultRecadastroStage = "draft" | "revision_draft" | "submitted";

export type PendingConferenceStatus =
  "aguardando_conferencia" | "duvida_pendente" | "ajuste_solicitado";

export type ClosedResult = "fechado_como_membro" | "fechado_nao_efetivado";

export type AdultConferenceStatus = PendingConferenceStatus | ClosedResult;

export type AssignmentState = "unassigned" | "assigned" | "needs_reassignment";
export type AssignmentFilter = AssignmentState | "";

export type MembershipStatus = "a_conferir" | "ativo" | "inativo";
export type CommunicantStatus = "a_conferir" | "comungante" | "nao_comungante";

export type IdentityMethod =
  "personal_recognition" | "document_checked" | "institutional_information";

export type DecisionField =
  | "full_name"
  | "birth_date"
  | "sex"
  | "cpf"
  | "mobile_contact"
  | "full_address"
  | "marital_status"
  | "children_count";

export const DECISION_FIELDS: readonly DecisionField[] = [
  "full_name",
  "birth_date",
  "sex",
  "cpf",
  "mobile_contact",
  "full_address",
  "marital_status",
  "children_count",
] as const;

export const membershipLabels: Record<MembershipStatus, string> = {
  a_conferir: "A conferir",
  ativo: "Membro ativo",
  inativo: "Inativo",
};

export const communicantLabels: Record<CommunicantStatus, string> = {
  a_conferir: "A conferir",
  comungante: "Comungante",
  nao_comungante: "Não comungante",
};

export const assignmentLabels: Record<AssignmentState, string> = {
  unassigned: "Sem responsável atribuído",
  assigned: "Atribuído",
  needs_reassignment: "Requer nova atribuição",
};

export interface AdultConference {
  cycleId: string;
  status: AdultConferenceStatus;
  stateRevision: number;
  canSaveSubmit: boolean;
  decidedAt: string | null;
}

export interface AdultRecadastroDraft {
  fullName: string;
  birthDate: string | null;
  sex: Sex | null;
  cpf: string | null;
  mobile: string | null;
  noPhone: boolean;
  fullAddress: string | null;
  maritalStatus: MaritalStatus | null;
  childrenCount: number | null;
}

export interface AdultRecadastroSubmission {
  id: string;
  submissionNumber: number;
  draftRevision: number;
  declaredByAccountUuid: string;
  submittedAt: string;
  payload: AdultRecadastroDraft;
}

export interface AdultRecadastro {
  id: string;
  draftRevision: number;
  stage: AdultRecadastroStage;
  createdAt: string;
  lastUserEditAt: string;
  firstSubmittedAt: string | null;
  dueAt: string | null;
  isOverdue: boolean;
  draft: AdultRecadastroDraft;
  latestSubmission: AdultRecadastroSubmission | null;
  conference: AdultConference | null;
}

export interface AdultRecadastroForm {
  fullName: string;
  birthDate: string;
  sex: "" | Sex;
  cpf: string;
  mobile: string;
  noPhone: boolean;
  fullAddress: string;
  maritalStatus: "" | MaritalStatus;
  childrenCount: string;
}

export const emptyAdultRecadastroForm: AdultRecadastroForm = {
  fullName: "",
  birthDate: "",
  sex: "",
  cpf: "",
  mobile: "",
  noPhone: false,
  fullAddress: "",
  maritalStatus: "",
  childrenCount: "",
};

export interface OwnOfficialPerson {
  personId: string;
  linkId: string;
  institutionalRevision: number;
  fullName: string;
  birthDate: string | null;
  membershipStatus: MembershipStatus;
  communicantOfficialStatus: CommunicantStatus;
  details: {
    sex: Sex | null;
    cpf: string | null;
    mobile: string | null;
    noPhone: boolean | null;
    fullAddress: string | null;
    maritalStatus: MaritalStatus | null;
    childrenCount: number | null;
  };
  officialAdmission: {
    text: string | null;
    date: string | null;
    reviewedAt: string | null;
  };
  cpfWithdrawalPending: boolean;
  canEditAdult: boolean;
}

export interface PastoralQueueItem {
  declarationId: string;
  latestSubmissionId: string;
  submissionNumber: number;
  submittedAt: string;
  declaredName: string | null;
  payloadAvailable: boolean;
  firstSubmittedAt: string;
  dueAt: string;
  isOverdue: boolean;
  assignedToAccountUuid: string | null;
  assignmentRevision: number;
  assignmentState: AssignmentState;
  cycleId: string;
  conferenceStatus: PendingConferenceStatus;
  stateRevision: number;
}

export interface PastoralQueuePage {
  page: number;
  pageSize: number;
  total: number;
  items: PastoralQueueItem[];
}

export type PastoralAssigneeRole = "pastor" | "elder";

export interface PastoralAssignee {
  accountUuid: string;
  displayName: string | null;
  roles: PastoralAssigneeRole[];
}

export interface PastoralAssigneesPage {
  page: number;
  pageSize: number;
  total: number;
  items: PastoralAssignee[];
}

export type PastoralAssigneeChoiceStatus = "available" | "missing_name" | "ambiguous" | "not_found";

export interface PastoralSubmissionFields {
  fullName: string;
  birthDate: string | null;
  sex: string | null;
  cpf: string | null;
  mobile: string | null;
  noPhone: boolean;
  fullAddress: string | null;
  maritalStatus: string | null;
  childrenCount: number | null;
}

export interface PastoralDetail {
  declarationId: string;
  payloadAvailable: boolean;
  conference: {
    cycleId: string;
    status: AdultConferenceStatus;
    stateRevision: number;
    decidedAt: string | null;
    result: ClosedResult | null;
  };
  firstSubmittedAt: string;
  dueAt: string;
  isOverdue: boolean;
  submission: {
    id: string;
    submissionNumber: number;
    submittedAt: string;
    fields: PastoralSubmissionFields;
  };
  assignment: {
    state: AssignmentState;
    revision: number;
    assignedToAccountUuid: string | null;
  };
}

export interface PastoralAssignmentResult {
  declarationId: string;
  assignedToAccountUuid: string;
  assignmentRevision: number;
  changed: boolean;
}

export interface PendingConferenceResult {
  cycleId: string;
  status: PendingConferenceStatus;
  stateRevision: number;
  changed: boolean;
}

export interface RolPersonItem {
  personId: string;
  fullName: string;
  birthDate: string | null;
  membershipStatus: MembershipStatus;
  communicantStatus: CommunicantStatus;
  hasConfirmedAccount: boolean;
}

export interface RolPersonSearchPage {
  page: number;
  pageSize: number;
  total: number;
  items: RolPersonItem[];
}

export interface CandidateSnapshot {
  declarationId: string;
  cycleId: string;
  submissionId: string;
  stateRevision: number;
  assignmentRevision: number;
  personId: string;
  candidate: {
    fullName: string;
    birthDate: string | null;
    membershipStatus: MembershipStatus;
    hasConfirmedAccount: boolean;
    institutionalRevision: number;
    details: {
      sex: string | null;
      cpf: string | null;
      mobile: string | null;
      noPhone: boolean | null;
      fullAddress: string | null;
      maritalStatus: string | null;
      childrenCount: number | null;
    };
  };
  /** Keep only in component memory. Never place in a query key, URL or log. */
  examinedToken: string;
  expiresAt: string;
}

export interface DecisionCommand {
  declarationId: string;
  cycleId: string;
  submissionId: string;
  stateRevision: number;
  assignmentRevision: number;
  personId: string;
  result: ClosedResult;
  identityMethod: IdentityMethod;
  exceptions: Partial<Record<DecisionField, string>>;
  linkAccount: boolean;
  examinedToken: string;
  expiresAt: string;
}

export interface DecisionResult {
  declarationId: string;
  cycleId: string;
  stateRevision: number;
  status: ClosedResult;
  decisionId: string;
  changed: boolean;
  cpfWithdrawalPending: boolean;
  notice: "manual_required" | "email_pending" | "not_required";
}

export interface ClosedHistoryItem {
  decisionId: string;
  declarationId: string;
  cycleId: string;
  cycleNumber: number;
  result: ClosedResult;
  decidedAt: string;
  personId: string;
  personName: string;
}

export interface ClosedHistoryPage {
  page: number;
  pageSize: number;
  total: number;
  items: ClosedHistoryItem[];
}

export interface ConferenceState {
  declarationId: string;
  requestedClosedCycle: {
    cycleId: string;
    status: ClosedResult;
    stateRevision: number;
    hasDecision: boolean;
  };
  currentCycle: {
    cycleId: string;
    status: AdultConferenceStatus;
    stateRevision: number;
    reopenedFromCycleId: string | null;
  };
}

export interface ReopenResult {
  declarationId: string;
  cycleId: string;
  stateRevision: number;
  status: "aguardando_conferencia";
  changed: boolean;
}

export interface CreatePersonResult {
  operationId: string;
  personId: string;
  replayed: boolean;
}

export interface RecadastroNoticeItem {
  id: string;
  title: string;
  body: string;
  targetPath: string;
  read: boolean;
  createdAt: string;
}
