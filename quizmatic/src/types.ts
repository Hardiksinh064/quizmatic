export type QuestionType = "mcq" | "multi" | "short";
export type DifficultyLevel = "Easy" | "Medium" | "Hard";
export type QuestionSource = "custom" | "generated";
export type AssessmentStatus = "draft" | "active" | "archived";

export interface Question {
  id: string;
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
  source: QuestionSource;
  roleTag: string;
  createdAt: string;
  updatedAt: string;
}

export interface Assessment {
  id: string;
  code: string;
  title: string;
  role: string;
  department: string;
  experienceLevel: string;
  description: string;
  instructions: string;
  status: AssessmentStatus;
  durationMinutes: number;
  passingPercentage: number;
  negativeMarkingEnabled: boolean;
  negativePenalty: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  showResultsAfterSubmit: boolean;
  strictFocusMode?: boolean;
  maxTabSwitches?: number;
  questionIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface CandidateAnswer {
  questionId: string;
  selectedOptionIndices: number[];
  shortAnswerText: string;
  flagged: boolean;
}

export interface EvaluatedItem {
  questionId: string;
  prompt: string;
  type: QuestionType;
  category: string;
  difficulty: DifficultyLevel;
  options: string[];
  correctOptionIndices: number[];
  shortAnswer: string;
  explanation: string;
  maxMarks: number;
  awardedMarks: number;
  selectedOptionIndices: number[];
  shortAnswerText: string;
  status: "correct" | "incorrect" | "unanswered";
  manualOverride?: boolean;
}

export interface SectionSummary {
  category: string;
  correct: number;
  incorrect: number;
  unanswered: number;
  totalQuestions: number;
  earnedMarks: number;
  maxMarks: number;
}

export interface Submission {
  id: string;
  assessmentId: string;
  assessmentTitle: string;
  assessmentRole: string;
  candidateName: string;
  candidateEmail: string;
  startedAt: string;
  submittedAt: string;
  timeSpentSeconds: number;
  totalMarks: number;
  maxMarks: number;
  percentage: number;
  passingPercentage: number;
  passed: boolean;
  tabSwitchCount: number;
  autoSubmittedReason?: string;
  items: EvaluatedItem[];
  sections: SectionSummary[];
  reviewerNote?: string;
}

export interface AppState {
  companyName: string;
  questions: Question[];
  assessments: Assessment[];
  submissions: Submission[];
}

export interface GeneratedDraftQuestion {
  draftId: string;
  selected: boolean;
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

export const DEFAULT_CATEGORIES = [
  "Quantitative Aptitude",
  "Logical Reasoning",
  "Verbal Ability",
  "Data Interpretation",
  "Abstract & Pattern",
  "Situational Judgment",
  "Technical Fundamentals",
  "Coding Logic",
] as const;

export const EXPERIENCE_LEVELS = [
  "Intern / Fresher",
  "Junior (1–2 yrs)",
  "Mid-Level (3–5 yrs)",
  "Senior (5+ yrs)",
] as const;

export const DIFFICULTY_LEVELS: DifficultyLevel[] = ["Easy", "Medium", "Hard"];

export const ASSESSMENT_BANNER_URL =
  "/src/assets/images/assessment_lobby_banner_1797829064776.jpg";
export const HIRING_LEAD_AVATAR_URL =
  "/src/assets/images/hiring_lead_avatar_1797829067442.jpg";

export type WorkspaceView =
  | "assessments"
  | "assessment-detail"
  | "generator"
  | "bank"
  | "results"
  | "candidate-test";
