import type { GeneratedDraftQuestion, QuestionType, DifficultyLevel } from "../types";
import { createId } from "./storage";
import {
  getAuthHeaders,
  notifyUnauthorized,
  type AuthStatusResponse,
  type CompanyAdminUser,
} from "./auth";

export interface GenerateQuestionsRequest {
  role: string;
  industry: string;
  experienceLevel: string;
  categories: string[];
  difficulty: string;
  questionType: "mcq" | "multi" | "short" | "mixed";
  count: number;
  requirements: string;
  avoidPrompts?: string[];
  speed?: "fast" | "balanced";
  batchFocus?: string;
}

interface RawGeneratedQuestion {
  type: QuestionType;
  category: string;
  difficulty: DifficultyLevel;
  prompt: string;
  options: string[];
  correctOptionIndices: number[];
  shortAnswer: string;
  explanation: string;
  marks: number;
  timeSeconds: number;
}

export async function generateQuestionsFromApi(
  payload: GenerateQuestionsRequest
): Promise<GeneratedDraftQuestion[]> {
  const response = await fetch("/api/generate-questions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
    },
    body: JSON.stringify(payload),
  });

  const data = (await response.json().catch(() => ({}))) as {
    questions?: RawGeneratedQuestion[];
    error?: string;
  };

  if (response.status === 401) {
    notifyUnauthorized();
    throw new Error(data.error || "Your session expired. Please sign in again.");
  }

  if (!response.ok) {
    throw new Error(
      data.error || `Request failed with status ${response.status}. Please try again.`
    );
  }

  if (!Array.isArray(data.questions) || data.questions.length === 0) {
    throw new Error("No questions were returned. Please adjust your requirements.");
  }

  return data.questions.map((q) => ({
    draftId: createId("draft"),
    selected: true,
    type: q.type,
    category: q.category,
    difficulty: q.difficulty,
    prompt: q.prompt,
    options: Array.isArray(q.options) ? q.options : [],
    correctOptionIndices: Array.isArray(q.correctOptionIndices)
      ? q.correctOptionIndices
      : [],
    shortAnswer: q.shortAnswer ?? "",
    explanation: q.explanation ?? "",
    marks: q.marks || 1,
    timeSeconds: q.timeSeconds || 60,
  }));
}

interface AuthActionResponse {
  token: string;
  user: CompanyAdminUser;
}

export async function fetchAuthStatus(): Promise<AuthStatusResponse> {
  const response = await fetch("/api/auth/status", {
    headers: { ...getAuthHeaders() },
  });
  const data = (await response.json().catch(() => ({}))) as Partial<AuthStatusResponse>;
  if (!response.ok) {
    throw new Error("Unable to verify sign-in status.");
  }
  return {
    envManaged: Boolean(data.envManaged),
    isConfigured: Boolean(data.isConfigured),
    authenticated: Boolean(data.authenticated),
    user: data.user ?? null,
  };
}

export async function signupCompanyAdmin(payload: {
  companyName: string;
  email: string;
  password: string;
}): Promise<AuthActionResponse> {
  const response = await fetch("/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await response.json().catch(() => ({}))) as Partial<AuthActionResponse> & {
    error?: string;
  };
  if (!response.ok || !data.token || !data.user) {
    throw new Error(data.error || "Unable to create your account.");
  }
  return { token: data.token, user: data.user };
}

export async function loginCompanyAdmin(payload: {
  email: string;
  password: string;
  companyName?: string;
}): Promise<AuthActionResponse> {
  const response = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = (await response.json().catch(() => ({}))) as Partial<AuthActionResponse> & {
    error?: string;
  };
  if (!response.ok || !data.token || !data.user) {
    throw new Error(data.error || "Invalid email or password.");
  }
  return { token: data.token, user: data.user };
}

export async function logoutCompanyAdmin(): Promise<void> {
  await fetch("/api/auth/logout", {
    method: "POST",
    headers: { ...getAuthHeaders() },
  }).catch(() => {});
}

export async function changeCompanyAdminPassword(payload: {
  currentPassword: string;
  newPassword: string;
}): Promise<AuthActionResponse> {
  const response = await fetch("/api/auth/change-password", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
    },
    body: JSON.stringify(payload),
  });
  const data = (await response.json().catch(() => ({}))) as Partial<AuthActionResponse> & {
    error?: string;
  };
  if (response.status === 401 && data.error?.toLowerCase().includes("sign in")) {
    notifyUnauthorized();
  }
  if (!response.ok || !data.token || !data.user) {
    throw new Error(data.error || "Unable to update password.");
  }
  return { token: data.token, user: data.user };
}

export async function updateCompanyAdminProfile(payload: {
  companyName: string;
}): Promise<AuthActionResponse> {
  const response = await fetch("/api/auth/profile", {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
    },
    body: JSON.stringify(payload),
  });
  const data = (await response.json().catch(() => ({}))) as Partial<AuthActionResponse> & {
    error?: string;
  };
  if (response.status === 401) {
    notifyUnauthorized();
  }
  if (!response.ok || !data.token || !data.user) {
    throw new Error(data.error || "Unable to update company name.");
  }
  return { token: data.token, user: data.user };
}

export interface CompanyWorkspaceResponse {
  tenantId: string;
  companyName: string;
  initialized: boolean;
  questions: import("../types").Question[];
  assessments: import("../types").Assessment[];
  submissions: import("../types").Submission[];
  updatedAt: string;
}

export async function fetchCompanyWorkspace(): Promise<CompanyWorkspaceResponse> {
  const response = await fetch("/api/workspace", {
    headers: { ...getAuthHeaders() },
  });
  const data = (await response.json().catch(() => ({}))) as Partial<CompanyWorkspaceResponse> & {
    error?: string;
  };
  if (response.status === 401) {
    notifyUnauthorized();
    throw new Error(data.error || "Please sign in again.");
  }
  if (!response.ok) {
    throw new Error(data.error || "Unable to load your company workspace.");
  }
  return {
    tenantId: data.tenantId ?? "",
    companyName: data.companyName ?? "",
    initialized: Boolean(data.initialized),
    questions: Array.isArray(data.questions) ? data.questions : [],
    assessments: Array.isArray(data.assessments) ? data.assessments : [],
    submissions: Array.isArray(data.submissions) ? data.submissions : [],
    updatedAt: data.updatedAt ?? new Date().toISOString(),
  };
}

export async function syncWorkspaceToServer(payload: {
  companyName: string;
  questions: import("../types").Question[];
  assessments: import("../types").Assessment[];
}): Promise<{
  ok: boolean;
  tenantId: string;
  syncedAssessments: number;
  syncedQuestions: number;
  updatedAt: string;
}> {
  const response = await fetch("/api/workspace/sync", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
    },
    body: JSON.stringify(payload),
  });
  const data = (await response.json().catch(() => ({}))) as {
    ok?: boolean;
    tenantId?: string;
    syncedAssessments?: number;
    syncedQuestions?: number;
    updatedAt?: string;
    error?: string;
  };
  if (response.status === 401) {
    notifyUnauthorized();
  }
  if (!response.ok) {
    throw new Error(data.error || "Unable to sync exams for multi-PC access.");
  }
  return {
    ok: true,
    tenantId: data.tenantId ?? "",
    syncedAssessments: data.syncedAssessments ?? 0,
    syncedQuestions: data.syncedQuestions ?? 0,
    updatedAt: data.updatedAt ?? new Date().toISOString(),
  };
}

export async function fetchSharedSubmissions(): Promise<import("../types").Submission[]> {
  const response = await fetch("/api/workspace/submissions", {
    headers: { ...getAuthHeaders() },
  });
  const data = (await response.json().catch(() => ({}))) as {
    submissions?: import("../types").Submission[];
    error?: string;
  };
  if (response.status === 401) {
    notifyUnauthorized();
    throw new Error(data.error || "Please sign in again.");
  }
  if (!response.ok) {
    throw new Error(data.error || "Unable to load shared submissions.");
  }
  return Array.isArray(data.submissions) ? data.submissions : [];
}

export async function updateSubmissionNoteOnServer(
  submissionId: string,
  note: string
): Promise<void> {
  const response = await fetch(
    `/api/workspace/submissions/${encodeURIComponent(submissionId)}/note`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        ...getAuthHeaders(),
      },
      body: JSON.stringify({ note }),
    }
  );
  if (response.status === 401) {
    notifyUnauthorized();
  }
}

export async function fetchPublicAssessment(
  codeOrId: string,
  tenantId?: string
): Promise<{
  companyName: string;
  tenantId: string;
  assessment: import("../types").Assessment;
  questions: import("../types").Question[];
}> {
  const query = tenantId ? `?t=${encodeURIComponent(tenantId.trim())}` : "";
  const response = await fetch(
    `/api/public/assessments/${encodeURIComponent(codeOrId.trim())}${query}`
  );
  const data = (await response.json().catch(() => ({}))) as {
    companyName?: string;
    tenantId?: string;
    assessment?: import("../types").Assessment;
    questions?: import("../types").Question[];
    error?: string;
  };
  if (!response.ok || !data.assessment || !Array.isArray(data.questions)) {
    throw new Error(data.error || "No published assessment matches that code or link.");
  }
  return {
    companyName: data.companyName || "RoundCraft",
    tenantId: data.tenantId || tenantId || "",
    assessment: data.assessment,
    questions: data.questions,
  };
}

export async function checkPublicAttempt(
  codeOrId: string,
  email: string,
  tenantId?: string
): Promise<boolean> {
  const params = new URLSearchParams({ email: email.trim().toLowerCase() });
  if (tenantId) params.set("t", tenantId.trim());
  const response = await fetch(
    `/api/public/assessments/${encodeURIComponent(codeOrId.trim())}/check-attempt?${params.toString()}`
  );
  if (!response.ok) return false;
  const data = (await response.json().catch(() => ({}))) as {
    alreadySubmitted?: boolean;
  };
  return Boolean(data.alreadySubmitted);
}

export async function submitPublicAssessment(
  codeOrId: string,
  payload: {
    candidateName: string;
    candidateEmail: string;
    startedAt: string;
    timeSpentSeconds: number;
    tabSwitchCount: number;
    autoSubmittedReason?: string;
    answers: Record<string, import("../types").CandidateAnswer>;
  },
  tenantId?: string
): Promise<import("../types").Submission> {
  const query = tenantId ? `?t=${encodeURIComponent(tenantId.trim())}` : "";
  const response = await fetch(
    `/api/public/assessments/${encodeURIComponent(codeOrId.trim())}/submit${query}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, ...(tenantId ? { tenantId } : {}) }),
    }
  );
  const data = (await response.json().catch(() => ({}))) as {
    submission?: import("../types").Submission;
    error?: string;
  };
  if (!response.ok || !data.submission) {
    throw new Error(data.error || "Unable to submit your exam right now.");
  }
  return data.submission;
}
