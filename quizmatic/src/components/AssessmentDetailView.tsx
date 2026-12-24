import React, { useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Copy,
  Download,
  Pencil,
  Play,
  Plus,
  Printer,
  Search,
  RefreshCw,
  Wand2,
  Trash2,
  X,
} from "lucide-react";
import type {
  Assessment,
  AssessmentStatus,
  Question,
  Submission,
} from "../types";
import {
  exportQuestionsCsv,
  exportSubmissionsCsv,
  formatDuration,
  formatShortDate,
  getQuestionTypeLabel,
} from "../lib/storage";

interface AssessmentDetailViewProps {
  assessment: Assessment;
  allQuestions: Question[];
  submissions: Submission[];
  onBack: () => void;
  onUpdateAssessment: (next: Assessment) => void;
  onEditSettings: () => void;
  onStartPreview: () => void;
  onCreateCustomForRound: () => void;
  onGenerateForRound: () => void;
  onEditQuestion: (q: Question) => void;
  onInspectSubmission: (submission: Submission) => void;
  onSyncNow?: () => void;
  syncing?: boolean;
  lastSyncedLabel?: string;
  tenantId?: string;
}

export function AssessmentDetailView({
  assessment,
  allQuestions,
  submissions,
  onBack,
  onUpdateAssessment,
  onEditSettings,
  onStartPreview,
  onCreateCustomForRound,
  onGenerateForRound,
  onEditQuestion,
  onInspectSubmission,
  onSyncNow,
  syncing = false,
  lastSyncedLabel = "",
  tenantId = "",
}: AssessmentDetailViewProps) {
  const [activeTab, setActiveTab] = useState<"questions" | "share" | "results">(
    "questions"
  );
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState("");
  const [copiedKey, setCopiedKey] = useState<"" | "link" | "code" | "invite">("");

  const questionMap = useMemo(() => {
    const map = new Map<string, Question>();
    for (const q of allQuestions) map.set(q.id, q);
    return map;
  }, [allQuestions]);

  const roundQuestions = useMemo(
    () =>
      assessment.questionIds
        .map((id) => questionMap.get(id))
        .filter((q): q is Question => Boolean(q)),
    [assessment.questionIds, questionMap]
  );

  const availableToAdd = useMemo(() => {
    const inRound = new Set(assessment.questionIds);
    const needle = pickerSearch.trim().toLowerCase();
    return allQuestions.filter((q) => {
      if (inRound.has(q.id)) return false;
      if (!needle) return true;
      return (
        q.prompt.toLowerCase().includes(needle) ||
        q.category.toLowerCase().includes(needle) ||
        q.difficulty.toLowerCase().includes(needle)
      );
    });
  }, [allQuestions, assessment.questionIds, pickerSearch]);

  const roundSubmissions = useMemo(
    () =>
      submissions
        .filter((s) => s.assessmentId === assessment.id)
        .sort(
          (a, b) =>
            new Date(b.submittedAt).getTime() -
            new Date(a.submittedAt).getTime()
        ),
    [submissions, assessment.id]
  );

  const totalMarks = roundQuestions.reduce((acc, q) => acc + q.marks, 0);
  const recommendedMinutes = Math.max(
    1,
    Math.round(roundQuestions.reduce((acc, q) => acc + q.timeSeconds, 0) / 60)
  );

  const difficultyCounts = useMemo(() => {
    let easy = 0;
    let medium = 0;
    let hard = 0;
    for (const q of roundQuestions) {
      if (q.difficulty === "Easy") easy += 1;
      else if (q.difficulty === "Hard") hard += 1;
      else medium += 1;
    }
    return { easy, medium, hard };
  }, [roundQuestions]);

  const publicBaseUrl = useMemo(() => {
    const raw = window.location.href.split("#")[0].split("?")[0];
    // Map AI Studio editor dev preview URL to the public shared URL so other PCs can open it.
    return raw.replace("https://ais-dev-", "https://ais-pre-");
  }, []);

  const shareUrl = useMemo(() => {
    const query = tenantId ? `?t=${encodeURIComponent(tenantId)}` : "";
    return `${publicBaseUrl}#/take/${assessment.id}${query}`;
  }, [publicBaseUrl, assessment.id, tenantId]);

  const candidateInviteMessage = useMemo(() => {
    const lockLine =
      assessment.strictFocusMode !== false
        ? `Exam Lock: Fullscreen required (auto-submits after ${assessment.maxTabSwitches ?? 3} tab/focus switches).`
        : "Standard timed exam.";
    return [
      `Aptitude Exam: ${assessment.title} (${assessment.role})`,
      `Duration: ${assessment.durationMinutes} minutes`,
      lockLine,
      ``,
      `Direct Exam Link: ${shareUrl}`,
      `Or open: ${publicBaseUrl}`,
      `Click "Take Exam" and enter Access Code: ${assessment.code}`,
    ].join("\n");
  }, [assessment, shareUrl, publicBaseUrl]);

  const copyText = (text: string, type: "link" | "code" | "invite") => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(type);
    setTimeout(() => setCopiedKey(""), 1800);
  };

  const handleMoveQuestion = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= assessment.questionIds.length) return;
    const nextIds = [...assessment.questionIds];
    const [moved] = nextIds.splice(index, 1);
    nextIds.splice(target, 0, moved);
    onUpdateAssessment({
      ...assessment,
      questionIds: nextIds,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleRemoveQuestion = (qid: string) => {
    onUpdateAssessment({
      ...assessment,
      questionIds: assessment.questionIds.filter((id) => id !== qid),
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAddQuestion = (qid: string) => {
    if (assessment.questionIds.includes(qid)) return;
    onUpdateAssessment({
      ...assessment,
      questionIds: [...assessment.questionIds, qid],
      updatedAt: new Date().toISOString(),
    });
  };

  const handleStatusChange = (status: AssessmentStatus) => {
    onUpdateAssessment({
      ...assessment,
      status,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col gap-4 border-b border-[#E2E8F0] pb-5 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="mb-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#64748B] hover:text-[#0F172A] whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Assessments
          </button>
          <h2 className="text-xl font-semibold text-[#0F172A]">
            {assessment.title}
          </h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#64748B] tabular-nums">
            <span>{assessment.role}</span>
            <span aria-hidden="true">·</span>
            <span>{assessment.department}</span>
            <span aria-hidden="true">·</span>
            <span>{assessment.experienceLevel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{assessment.code}</span>
            <span aria-hidden="true">·</span>
            <span>{roundQuestions.length} questions</span>
            <span aria-hidden="true">·</span>
            <span>{totalMarks} total pts</span>
            <span aria-hidden="true">·</span>
            <span>{assessment.durationMinutes} min limit</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            value={assessment.status}
            onChange={(e) =>
              handleStatusChange(e.target.value as AssessmentStatus)
            }
            aria-label="Assessment status"
            className="h-9 rounded-md border border-[#CBD5E1] bg-white px-2.5 text-xs font-medium text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
          >
            <option value="draft">Draft</option>
            <option value="active">Active</option>
            <option value="archived">Archived</option>
          </select>
          <button
            type="button"
            onClick={onEditSettings}
            className="rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] whitespace-nowrap shrink-0"
          >
            Settings
          </button>
          <button
            type="button"
            onClick={onStartPreview}
            disabled={roundQuestions.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1E40AF] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E3A8A] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Play className="h-3.5 w-3.5" />
            Launch Candidate Test
          </button>
        </div>
      </div>

      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-md bg-[#E2E8F0]/70 p-1">
          {(
            [
              {
                id: "questions",
                label: `Questions (${roundQuestions.length})`,
              },
              { id: "share", label: "Share & Print" },
              {
                id: "results",
                label: `Results (${roundSubmissions.length})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                activeTab === tab.id
                  ? "bg-white text-[#0F172A] shadow-xs"
                  : "text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {activeTab === "questions" && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onGenerateForRound}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] whitespace-nowrap shrink-0"
            >
              <Wand2 className="h-3.5 w-3.5 text-[#1E40AF]" />
              Generate for Round
            </button>
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] whitespace-nowrap shrink-0"
            >
              Pick from Bank
            </button>
            <button
              type="button"
              onClick={onCreateCustomForRound}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0F172A] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1E293B] whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Custom Question
            </button>
          </div>
        )}
      </div>

      {activeTab === "questions" && (
        <div className="no-print space-y-5">
          {roundQuestions.length > 0 && (
            <div className="grid grid-cols-2 gap-4 rounded-lg border border-[#E2E8F0] bg-white px-5 py-4 sm:grid-cols-4">
              <div>
                <div className="text-xs text-[#64748B]">Total Points</div>
                <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#0F172A]">
                  {totalMarks}
                </div>
              </div>
              <div>
                <div className="text-xs text-[#64748B]">Est. Pacing</div>
                <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#0F172A]">
                  {recommendedMinutes} min
                </div>
                <div className="text-xs text-[#64748B]">
                  Limit: {assessment.durationMinutes} min
                </div>
              </div>
              <div>
                <div className="text-xs text-[#64748B]">Difficulty Mix</div>
                <div className="mt-1 text-xs font-medium tabular-nums text-[#334155]">
                  {difficultyCounts.easy} Easy · {difficultyCounts.medium} Med ·{" "}
                  {difficultyCounts.hard} Hard
                </div>
              </div>
              <div>
                <div className="text-xs text-[#64748B]">Scoring Rules</div>
                <div className="mt-1 text-xs text-[#334155] tabular-nums">
                  Pass {assessment.passingPercentage}% ·{" "}
                  {assessment.negativeMarkingEnabled
                    ? `-${assessment.negativePenalty} penalty`
                    : "No penalty"}
                </div>
              </div>
            </div>
          )}

          {roundQuestions.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-white px-6 py-14 text-center">
              <h3 className="text-base font-semibold text-[#0F172A]">
                This round has no questions yet
              </h3>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-[#64748B]">
                Generate aptitude questions tailored to {assessment.role}, author custom user-defined questions, or pick existing items from your bank.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={onGenerateForRound}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#1E40AF] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E3A8A]"
                >
                  <Wand2 className="h-4 w-4" />
                  Generate Questions
                </button>
                <button
                  type="button"
                  onClick={onCreateCustomForRound}
                  className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-medium text-[#334155] hover:bg-[#F1F5F9]"
                >
                  Add Custom Question
                </button>
                <button
                  type="button"
                  onClick={() => setPickerOpen(true)}
                  className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-medium text-[#334155] hover:bg-[#F1F5F9]"
                >
                  Pick from Bank
                </button>
              </div>
            </div>
          ) : (
            <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white divide-y divide-[#E2E8F0]">
              {roundQuestions.map((q, idx) => (
                <div
                  key={q.id}
                  className="flex items-start gap-4 px-5 py-4 hover:bg-[#F8FAFC]/70"
                >
                  <div className="w-7 shrink-0 pt-0.5 font-mono text-xs font-medium tabular-nums text-[#64748B]">
                    {String(idx + 1).padStart(2, "0")}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B]">
                      <span className="font-medium text-[#334155]">
                        {q.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{q.difficulty}</span>
                      <span aria-hidden="true">·</span>
                      <span>{getQuestionTypeLabel(q.type)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {q.marks} pts
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {q.timeSeconds}s
                      </span>
                    </div>
                    <p className="mt-1.5 whitespace-pre-line text-sm font-medium leading-relaxed text-[#0F172A]">
                      {q.prompt}
                    </p>
                    {q.type === "short" ? (
                      <p className="mt-1 text-xs text-[#15803D]">
                        Expected answer: <span className="font-mono">{q.shortAnswer}</span>
                      </p>
                    ) : (
                      <div className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
                        {q.options.map((opt, optIdx) => {
                          const correct =
                            q.correctOptionIndices.includes(optIdx);
                          return (
                            <div
                              key={optIdx}
                              className={
                                correct
                                  ? "font-medium text-[#15803D]"
                                  : "text-[#64748B]"
                              }
                            >
                              {String.fromCharCode(65 + optIdx)}. {opt}
                              {correct ? " (Correct)" : ""}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleMoveQuestion(idx, -1)}
                      disabled={idx === 0}
                      aria-label="Move question up"
                      className="flex h-8 w-8 items-center justify-center rounded text-[#64748B] hover:bg-[#E2E8F0]/70 hover:text-[#0F172A] disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveQuestion(idx, 1)}
                      disabled={idx === roundQuestions.length - 1}
                      aria-label="Move question down"
                      className="flex h-8 w-8 items-center justify-center rounded text-[#64748B] hover:bg-[#E2E8F0]/70 hover:text-[#0F172A] disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onEditQuestion(q)}
                      aria-label="Edit question"
                      className="flex h-8 w-8 items-center justify-center rounded text-[#64748B] hover:bg-[#E2E8F0]/70 hover:text-[#0F172A]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveQuestion(q.id)}
                      aria-label="Remove question from round"
                      className="flex h-8 w-8 items-center justify-center rounded text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "share" && (
        <div className="no-print grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 space-y-5">
            <div>
              <h3 className="text-base font-semibold text-[#0F172A]">
                Multi-PC Candidate Access
              </h3>
              <p className="mt-1 text-sm text-[#64748B]">
                Share this link or access code with candidates on any PC or laptop. Submitted exams sync straight back to Results.
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#475569]">
                Round Access Code
              </label>
              <div className="flex items-center gap-2">
                <div className="flex h-10 flex-1 items-center rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-sm font-medium tracking-wider text-[#0F172A]">
                  {assessment.code}
                </div>
                <button
                  type="button"
                  onClick={() => copyText(assessment.code, "code")}
                  className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3.5 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] whitespace-nowrap shrink-0"
                >
                  {copiedKey === "code" ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#15803D]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Code
                    </>
                  )}
                </button>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#475569]">
                Direct Test Link
              </label>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={shareUrl}
                  className="h-10 flex-1 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 font-mono text-xs text-[#334155]"
                />
                <button
                  type="button"
                  onClick={() => copyText(shareUrl, "link")}
                  className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3.5 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] whitespace-nowrap shrink-0"
                >
                  {copiedKey === "link" ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-[#15803D]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copy Link
                    </>
                  )}
                </button>
              </div>
              <button
                type="button"
                onClick={() => copyText(candidateInviteMessage, "invite")}
                className="mt-3 inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-md bg-[#1E40AF] px-3.5 text-xs font-medium text-white hover:bg-[#1E3A8A] transition-colors"
              >
                {copiedKey === "invite" ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Copied Ready-to-Send Invite Message
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy Candidate Invite (Link + Code + Rules)
                  </>
                )}
              </button>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-xs text-[#475569]">
                <span>
                  {lastSyncedLabel
                    ? `Published for multi-PC access · ${lastSyncedLabel}`
                    : "Changes sync automatically to the shared server for all candidate PCs."}
                </span>
                {onSyncNow && (
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={onSyncNow}
                    className="inline-flex items-center gap-1 font-medium text-[#1E40AF] hover:underline disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className={`h-3 w-3 ${syncing ? "animate-spin" : ""}`} />
                    {syncing ? "Syncing..." : "Sync Now"}
                  </button>
                )}
              </div>
              <p className="mt-2 text-xs text-[#64748B]">
                {assessment.strictFocusMode !== false
                  ? `Exam Lock is ON: fullscreen required, copy/paste blocked, auto-submit after ${assessment.maxTabSwitches ?? 3} tab/focus violations.`
                  : "Exam Lock is OFF. You can enable fullscreen & tab-switch protection in Settings."}
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-[#E2E8F0] bg-white p-6 space-y-5">
            <div>
              <h3 className="text-base font-semibold text-[#0F172A]">
                Offline Paper & Export
              </h3>
              <p className="mt-1 text-sm text-[#64748B]">
                Print a clean formatted exam sheet for onsite rounds or export the full question bank with answer keys.
              </p>
            </div>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => window.print()}
                disabled={roundQuestions.length === 0}
                className="flex w-full items-center justify-between rounded-md border border-[#CBD5E1] bg-white px-4 py-3 text-sm font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-50"
              >
                <span className="inline-flex items-center gap-2">
                  <Printer className="h-4 w-4 text-[#475569]" />
                  Print Candidate Exam Sheet
                </span>
                <span className="text-xs text-[#64748B]">PDF / Paper</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  exportQuestionsCsv(
                    roundQuestions,
                    `${assessment.code.toLowerCase()}_questions.csv`
                  )
                }
                disabled={roundQuestions.length === 0}
                className="flex w-full items-center justify-between rounded-md border border-[#CBD5E1] bg-white px-4 py-3 text-sm font-medium text-[#0F172A] hover:bg-[#F8FAFC] disabled:opacity-50"
              >
                <span className="inline-flex items-center gap-2">
                  <Download className="h-4 w-4 text-[#475569]" />
                  Download Answer Key (CSV)
                </span>
                <span className="text-xs text-[#64748B]">
                  {roundQuestions.length} items
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {activeTab === "results" && (
        <div className="no-print space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-sm text-[#475569] tabular-nums">
              {roundSubmissions.length} completed attempt
              {roundSubmissions.length === 1 ? "" : "s"}
            </p>
            {roundSubmissions.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  exportSubmissionsCsv(
                    roundSubmissions,
                    `${assessment.code.toLowerCase()}_results.csv`
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9]"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>
            )}
          </div>

          {roundSubmissions.length === 0 ? (
            <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-white px-6 py-12 text-center">
              <h3 className="text-base font-semibold text-[#0F172A]">
                No candidate submissions yet
              </h3>
              <p className="mx-auto mt-1 max-w-md text-sm text-[#64748B]">
                Launch a preview run to verify scoring and see how results are displayed.
              </p>
              <button
                type="button"
                onClick={onStartPreview}
                disabled={roundQuestions.length === 0}
                className="mt-4 inline-flex items-center gap-1.5 rounded-md bg-[#1E40AF] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E3A8A] disabled:opacity-50"
              >
                <Play className="h-4 w-4" />
                Run Test Preview
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
                  <tr>
                    <th className="px-4 py-3">Candidate</th>
                    <th className="px-4 py-3 text-right">Score</th>
                    <th className="px-4 py-3 text-right">Time</th>
                    <th className="px-4 py-3 text-right">Tab Switches</th>
                    <th className="px-4 py-3">Result</th>
                    <th className="px-4 py-3">Submitted</th>
                    <th className="px-4 py-3 text-right">Review</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {roundSubmissions.map((sub) => (
                    <tr
                      key={sub.id}
                      className="hover:bg-[#F8FAFC] transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#0F172A]">
                          {sub.candidateName}
                        </div>
                        <div className="text-xs text-[#64748B]">
                          {sub.candidateEmail || "—"}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#0F172A]">
                        {sub.totalMarks}/{sub.maxMarks} ({sub.percentage}%)
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-[#475569]">
                        {formatDuration(sub.timeSpentSeconds)}
                      </td>
                      <td
                        className={`px-4 py-3 text-right font-mono tabular-nums ${
                          sub.tabSwitchCount > 0
                            ? "font-semibold text-[#B45309]"
                            : "text-[#64748B]"
                        }`}
                      >
                        {sub.tabSwitchCount}
                      </td>
                      <td
                        className={`px-4 py-3 text-xs font-medium ${
                          sub.passed ? "text-[#15803D]" : "text-[#B91C1C]"
                        }`}
                      >
                        {sub.passed ? "Passed" : "Below threshold"}
                      </td>
                      <td className="px-4 py-3 text-xs text-[#64748B]">
                        {formatShortDate(sub.submittedAt)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onInspectSubmission(sub)}
                          className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0"
                        >
                          View Sheet
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Printable clean exam paper */}
      <div className="hidden print-only space-y-6 p-4 text-black">
        <div className="border-b border-black pb-4">
          <h1 className="text-2xl font-bold">{assessment.title}</h1>
          <p className="mt-1 text-sm">
            Role: {assessment.role} · Duration: {assessment.durationMinutes}{" "}
            minutes · Total Marks: {totalMarks} · Code: {assessment.code}
          </p>
          <p className="mt-3 text-xs">
            Candidate Name: ____________________________ &nbsp;&nbsp; Date:
            ________________
          </p>
        </div>
        {assessment.instructions && (
          <p className="text-xs leading-relaxed">
            <strong>Instructions:</strong> {assessment.instructions}
          </p>
        )}
        <ol className="space-y-5">
          {roundQuestions.map((q, idx) => (
            <li key={q.id} className="break-inside-avoid">
              <div className="text-sm font-medium">
                {idx + 1}. {q.prompt} ({q.marks} {q.marks === 1 ? "pt" : "pts"})
              </div>
              {q.type === "short" ? (
                <div className="mt-3 border-b border-black/40 pb-4 text-xs text-black/60">
                  Answer:
                </div>
              ) : (
                <ul className="mt-2 space-y-1 pl-4 text-sm">
                  {q.options.map((opt, optIdx) => (
                    <li key={optIdx}>
                      [ ] {String.fromCharCode(65 + optIdx)}. {opt}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ol>
      </div>

      {pickerOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPickerOpen(false)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-lg border border-[#E2E8F0] bg-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
              <h3 className="text-base font-semibold text-[#0F172A]">
                Add Questions from Bank
              </h3>
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-md text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="border-b border-[#E2E8F0] px-6 py-3">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  type="text"
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Filter by keyword, category, or difficulty..."
                  className="h-9 w-full rounded-md border border-[#CBD5E1] pl-9 pr-3 text-sm focus:border-[#1D4ED8] focus:outline-none"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[#E2E8F0]">
              {availableToAdd.length === 0 ? (
                <div className="px-6 py-10 text-center text-sm text-[#64748B]">
                  All matching questions are already included in this round.
                </div>
              ) : (
                availableToAdd.map((q) => (
                  <div
                    key={q.id}
                    className="flex items-start justify-between gap-4 px-6 py-3.5"
                  >
                    <div className="min-w-0">
                      <div className="text-xs text-[#64748B]">
                        {q.category} · {q.difficulty} · {q.marks} pts
                      </div>
                      <p className="mt-0.5 line-clamp-2 text-sm text-[#0F172A]">
                        {q.prompt}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAddQuestion(q.id)}
                      className="rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#1D4ED8] hover:bg-[#EFF6FF] whitespace-nowrap shrink-0"
                    >
                      Add
                    </button>
                  </div>
                ))
              )}
            </div>
            <div className="flex justify-end border-t border-[#E2E8F0] bg-[#F8FAFC] px-6 py-3">
              <button
                type="button"
                onClick={() => setPickerOpen(false)}
                className="rounded-md bg-[#0F172A] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E293B]"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
