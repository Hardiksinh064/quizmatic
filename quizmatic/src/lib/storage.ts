import type {
  AppState,
  Assessment,
  CandidateAnswer,
  DifficultyLevel,
  EvaluatedItem,
  Question,
  QuestionType,
  SectionSummary,
  Submission,
} from "../types";

export const STORAGE_KEY = "roundcraft_workspace_v1";

function getCompanyStorageKey(email?: string): string {
  const clean = (email ?? "").trim().toLowerCase();
  if (!clean) return STORAGE_KEY;
  return `roundcraft_workspace_v2_${clean}`;
}

export function createId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

export function generateAccessCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "RC-";
  for (let i = 0; i < 6; i += 1) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function loadWorkspaceState(seed: AppState, email?: string): AppState {
  const key = getCompanyStorageKey(email);
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<AppState>;
    if (
      !Array.isArray(parsed.questions) ||
      !Array.isArray(parsed.assessments) ||
      !Array.isArray(parsed.submissions)
    ) {
      return seed;
    }
    return {
      companyName:
        typeof parsed.companyName === "string" && parsed.companyName.trim()
          ? parsed.companyName.trim()
          : seed.companyName,
      questions: parsed.questions,
      assessments: parsed.assessments,
      submissions: parsed.submissions,
    };
  } catch {
    return seed;
  }
}

export function saveWorkspaceState(state: AppState, email?: string): void {
  const key = getCompanyStorageKey(email);
  try {
    window.localStorage.setItem(key, JSON.stringify(state));
  } catch {
    // Storage quota full or unavailable in restricted iframe.
  }
}

function normalizeShortText(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/,/g, "")
    .replace(/\s+/g, " ");
}

function isShortAnswerCorrect(given: string, expected: string): boolean {
  const normGiven = normalizeShortText(given);
  if (!normGiven) return false;
  const acceptedVariants = expected
    .split("|")
    .map((v) => normalizeShortText(v))
    .filter(Boolean);

  for (const target of acceptedVariants) {
    if (normGiven === target) return true;
    const givenClean = normGiven.replace(/%$/, "").trim();
    const targetClean = target.replace(/%$/, "").trim();
    const givenNum = Number(givenClean);
    const targetNum = Number(targetClean);
    if (
      givenClean !== "" &&
      targetClean !== "" &&
      Number.isFinite(givenNum) &&
      Number.isFinite(targetNum) &&
      Math.abs(givenNum - targetNum) <= 0.01
    ) {
      return true;
    }
  }
  return false;
}

export function buildSectionSummaries(items: EvaluatedItem[]): SectionSummary[] {
  const map = new Map<string, SectionSummary>();
  for (const item of items) {
    const existing = map.get(item.category) ?? {
      category: item.category,
      correct: 0,
      incorrect: 0,
      unanswered: 0,
      totalQuestions: 0,
      earnedMarks: 0,
      maxMarks: 0,
    };
    existing.totalQuestions += 1;
    existing.maxMarks += item.maxMarks;
    existing.earnedMarks += item.awardedMarks;
    if (item.status === "correct") existing.correct += 1;
    else if (item.status === "incorrect") existing.incorrect += 1;
    else existing.unanswered += 1;
    map.set(item.category, existing);
  }
  return Array.from(map.values()).map((s) => ({
    ...s,
    earnedMarks: Number(Math.max(0, s.earnedMarks).toFixed(2)),
  }));
}

export function evaluateSubmission(params: {
  assessment: Assessment;
  questions: Question[];
  answers: Record<string, CandidateAnswer>;
  candidateName: string;
  candidateEmail: string;
  startedAt: string;
  timeSpentSeconds: number;
  tabSwitchCount: number;
}): Submission {
  const {
    assessment,
    questions,
    answers,
    candidateName,
    candidateEmail,
    startedAt,
    timeSpentSeconds,
    tabSwitchCount,
  } = params;

  const penalty = assessment.negativeMarkingEnabled
    ? Math.max(0, Number(assessment.negativePenalty) || 0)
    : 0;

  let rawTotal = 0;
  let maxMarks = 0;

  const items: EvaluatedItem[] = questions.map((q) => {
    maxMarks += q.marks;
    const ans = answers[q.id];
    const selected = ans
      ? Array.from(new Set(ans.selectedOptionIndices)).sort((a, b) => a - b)
      : [];
    const shortText = ans?.shortAnswerText?.trim() ?? "";

    let status: "correct" | "incorrect" | "unanswered" = "unanswered";
    let awardedMarks = 0;

    if (q.type === "short") {
      if (!shortText) {
        status = "unanswered";
      } else if (isShortAnswerCorrect(shortText, q.shortAnswer)) {
        status = "correct";
        awardedMarks = q.marks;
      } else {
        status = "incorrect";
        awardedMarks = -penalty;
      }
    } else {
      const expected = Array.from(new Set(q.correctOptionIndices)).sort(
        (a, b) => a - b
      );
      if (selected.length === 0) {
        status = "unanswered";
      } else if (
        selected.length === expected.length &&
        selected.every((v, idx) => v === expected[idx])
      ) {
        status = "correct";
        awardedMarks = q.marks;
      } else {
        status = "incorrect";
        awardedMarks = -penalty;
      }
    }

    rawTotal += awardedMarks;

    return {
      questionId: q.id,
      prompt: q.prompt,
      type: q.type,
      category: q.category,
      difficulty: q.difficulty,
      options: q.options,
      correctOptionIndices: q.correctOptionIndices,
      shortAnswer: q.shortAnswer,
      explanation: q.explanation,
      maxMarks: q.marks,
      awardedMarks: Number(awardedMarks.toFixed(2)),
      selectedOptionIndices: selected,
      shortAnswerText: shortText,
      status,
    };
  });

  const totalMarks = Number(Math.max(0, rawTotal).toFixed(2));
  const percentage =
    maxMarks > 0 ? Number(((totalMarks / maxMarks) * 100).toFixed(1)) : 0;

  return {
    id: createId("sub"),
    assessmentId: assessment.id,
    assessmentTitle: assessment.title,
    assessmentRole: assessment.role,
    candidateName: candidateName.trim() || "Candidate",
    candidateEmail: candidateEmail.trim(),
    startedAt,
    submittedAt: new Date().toISOString(),
    timeSpentSeconds: Math.max(1, Math.round(timeSpentSeconds)),
    totalMarks,
    maxMarks,
    percentage,
    passingPercentage: assessment.passingPercentage,
    passed: percentage >= assessment.passingPercentage,
    tabSwitchCount,
    items,
    sections: buildSectionSummaries(items),
  };
}

export function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatShortDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function csvEscape(value: string | number | boolean): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function downloadFile(content: string, filename: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function exportQuestionsCsv(questions: Question[], filename: string): void {
  const header = [
    "type",
    "category",
    "difficulty",
    "marks",
    "timeSeconds",
    "roleTag",
    "prompt",
    "optionA",
    "optionB",
    "optionC",
    "optionD",
    "correct",
    "explanation",
  ];
  const rows = questions.map((q) => {
    const correctVal =
      q.type === "short"
        ? q.shortAnswer
        : q.correctOptionIndices.map((idx) => idx + 1).join(";");
    return [
      q.type,
      q.category,
      q.difficulty,
      q.marks,
      q.timeSeconds,
      q.roleTag,
      q.prompt,
      q.options[0] ?? "",
      q.options[1] ?? "",
      q.options[2] ?? "",
      q.options[3] ?? "",
      correctVal,
      q.explanation,
    ]
      .map(csvEscape)
      .join(",");
  });
  downloadFile([header.join(","), ...rows].join("\n"), filename, "text/csv;charset=utf-8");
}

export function exportSubmissionsCsv(
  submissions: Submission[],
  filename: string
): void {
  const header = [
    "Candidate Name",
    "Email",
    "Assessment",
    "Role",
    "Score",
    "Max Score",
    "Percentage",
    "Status",
    "Time Spent",
    "Tab Switches",
    "Submitted At",
  ];
  const rows = submissions.map((s) =>
    [
      s.candidateName,
      s.candidateEmail,
      s.assessmentTitle,
      s.assessmentRole,
      s.totalMarks,
      s.maxMarks,
      `${s.percentage}%`,
      s.passed ? "Passed" : "Below Threshold",
      formatDuration(s.timeSpentSeconds),
      s.tabSwitchCount,
      formatShortDate(s.submittedAt),
    ]
      .map(csvEscape)
      .join(",")
  );
  downloadFile([header.join(","), ...rows].join("\n"), filename, "text/csv;charset=utf-8");
}

export const CSV_TEMPLATE = [
  "type,category,difficulty,marks,timeSeconds,roleTag,prompt,optionA,optionB,optionC,optionD,correct,explanation",
  'mcq,Quantitative Aptitude,Medium,2,60,Analyst,"A product increases from $80 to $100. What is the percentage increase?",15%,20%,25%,30%,3,"Increase is $20 over base $80, which is 20/80 = 25%."',
  'short,Logical Reasoning,Easy,1,45,General,"What is the next number in the sequence: 3, 6, 12, 24, ?",,,,,48,"Each term doubles the previous term."',
].join("\n");

function parseCsvRow(line: string): string[] {
  const out: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  out.push(current.trim());
  return out;
}

export function parseImportedQuestions(raw: string): {
  questions: Question[];
  error?: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { questions: [], error: "Paste CSV or JSON content first." };

  const now = new Date().toISOString();

  if (trimmed.startsWith("[") || trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed);
      const list: unknown[] = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.questions)
        ? parsed.questions
        : [];
      if (list.length === 0) {
        return { questions: [], error: "No questions array found in JSON." };
      }
      const imported: Question[] = [];
      for (const item of list) {
        const obj = (item ?? {}) as Record<string, unknown>;
        const prompt = typeof obj.prompt === "string" ? obj.prompt.trim() : "";
        if (!prompt) continue;
        const type: QuestionType =
          obj.type === "multi" || obj.type === "short" ? obj.type : "mcq";
        const difficulty: DifficultyLevel =
          obj.difficulty === "Easy" || obj.difficulty === "Hard"
            ? obj.difficulty
            : "Medium";
        const options =
          type === "short"
            ? []
            : Array.isArray(obj.options)
            ? obj.options.map((o) => String(o).trim()).filter(Boolean)
            : [];
        const correctOptionIndices =
          type === "short"
            ? []
            : Array.isArray(obj.correctOptionIndices)
            ? obj.correctOptionIndices
                .map((n) => Number(n))
                .filter((n) => Number.isInteger(n) && n >= 0 && n < options.length)
            : [0];
        imported.push({
          id: createId("q"),
          type,
          category:
            typeof obj.category === "string" && obj.category.trim()
              ? obj.category.trim()
              : "Logical Reasoning",
          difficulty,
          prompt,
          options,
          correctOptionIndices:
            type === "short"
              ? []
              : correctOptionIndices.length > 0
              ? correctOptionIndices
              : [0],
          shortAnswer:
            type === "short" && typeof obj.shortAnswer === "string"
              ? obj.shortAnswer.trim()
              : "",
          explanation:
            typeof obj.explanation === "string" ? obj.explanation.trim() : "",
          marks: Math.max(1, Math.min(10, Math.round(Number(obj.marks) || 1))),
          timeSeconds: Math.max(
            30,
            Math.min(300, Math.round(Number(obj.timeSeconds) || 60))
          ),
          source: "custom",
          roleTag:
            typeof obj.roleTag === "string" ? obj.roleTag.trim() : "General",
          createdAt: now,
          updatedAt: now,
        });
      }
      if (imported.length === 0) {
        return { questions: [], error: "No valid questions found in the JSON payload." };
      }
      return { questions: imported };
    } catch {
      return { questions: [], error: "Invalid JSON format. Check brackets and quotes." };
    }
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return {
      questions: [],
      error: "Include a header row and at least one question row.",
    };
  }

  const startIdx = lines[0].toLowerCase().includes("prompt") ? 1 : 0;
  const imported: Question[] = [];
  for (let i = startIdx; i < lines.length; i += 1) {
    const cols = parseCsvRow(lines[i]);
    if (cols.length < 7) continue;
    const rawType = cols[0].toLowerCase();
    const type: QuestionType =
      rawType === "multi" || rawType === "short" ? rawType : "mcq";
    const category = cols[1] || "Logical Reasoning";
    const rawDiff = cols[2].toLowerCase();
    const difficulty: DifficultyLevel =
      rawDiff === "easy" ? "Easy" : rawDiff === "hard" ? "Hard" : "Medium";
    const marks = Math.max(1, Math.min(10, Math.round(Number(cols[3]) || 1)));
    const timeSeconds = Math.max(30, Math.min(300, Math.round(Number(cols[4]) || 60)));
    const roleTag = cols[5] || "General";
    const prompt = cols[6];
    if (!prompt) continue;

    const options =
      type === "short"
        ? []
        : [cols[7], cols[8], cols[9], cols[10]].filter((o) => o && o.trim().length > 0);
    const correctRaw = cols[11] ?? "";
    const explanation = cols[12] ?? "";

    let correctOptionIndices: number[] = [];
    let shortAnswer = "";
    if (type === "short") {
      shortAnswer = correctRaw.trim();
      if (!shortAnswer) continue;
    } else {
      if (options.length < 2) continue;
      correctOptionIndices = correctRaw
        .split(/[;| ]+/)
        .map((token) => {
          const upper = token.trim().toUpperCase();
          if (["A", "B", "C", "D"].includes(upper)) {
            return ["A", "B", "C", "D"].indexOf(upper);
          }
          const num = Number(upper);
          if (Number.isInteger(num) && num >= 1 && num <= options.length) {
            return num - 1;
          }
          return -1;
        })
        .filter((idx) => idx >= 0 && idx < options.length);
      if (correctOptionIndices.length === 0) correctOptionIndices = [0];
    }

    imported.push({
      id: createId("q"),
      type,
      category,
      difficulty,
      prompt,
      options,
      correctOptionIndices: Array.from(new Set(correctOptionIndices)).sort((a, b) => a - b),
      shortAnswer,
      explanation,
      marks,
      timeSeconds,
      source: "custom",
      roleTag,
      createdAt: now,
      updatedAt: now,
    });
  }

  if (imported.length === 0) {
    return {
      questions: [],
      error: "No valid CSV rows found. Download the CSV template to verify column order.",
    };
  }
  return { questions: imported };
}

export function getQuestionTypeLabel(type: QuestionType): string {
  if (type === "multi") return "Multi-Select";
  if (type === "short") return "Short Answer";
  return "Single Choice";
}
