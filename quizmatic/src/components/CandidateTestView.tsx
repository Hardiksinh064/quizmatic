import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Clock,
  Flag,
  Maximize2,
  ShieldAlert,
  X,
} from "lucide-react";
import {
  ASSESSMENT_BANNER_URL,
  type Assessment,
  type CandidateAnswer,
  type Question,
  type Submission,
} from "../types";
import { evaluateSubmission, formatDuration } from "../lib/storage";
import { checkPublicAttempt, submitPublicAssessment } from "../lib/api";

interface CandidateTestViewProps {
  assessment: Assessment;
  allQuestions: Question[];
  companyName: string;
  isRemote?: boolean;
  tenantId?: string;
  onExit: () => void;
  onSubmitComplete: (submission: Submission) => void;
}

function deterministicShuffle<T>(arr: T[], seedOffset = 0): T[] {
  const copy = [...arr];
  let seed = 1337 + seedOffset * 97 + copy.length * 31;
  for (let i = copy.length - 1; i > 0; i -= 1) {
    seed = (seed * 16807) % 2147483647;
    const j = seed % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function CandidateTestView({
  assessment,
  allQuestions,
  companyName,
  isRemote = false,
  tenantId,
  onExit,
  onSubmitComplete,
}: CandidateTestViewProps) {
  const strictFocusMode = assessment.strictFocusMode !== false;
  const maxViolations = Math.max(
    1,
    Math.min(10, Math.round(assessment.maxTabSwitches ?? 3))
  );

  const [stage, setStage] = useState<"lobby" | "running" | "result">("lobby");
  const [candidateName, setCandidateName] = useState("");
  const [candidateEmail, setCandidateEmail] = useState("");
  const [lobbyError, setLobbyError] = useState("");
  const [checkingAttempt, setCheckingAttempt] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [bannerError, setBannerError] = useState(false);

  const [sessionSeed, setSessionSeed] = useState(1);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, CandidateAnswer>>({});
  const [secondsLeft, setSecondsLeft] = useState(assessment.durationMinutes * 60);
  const [startedAtIso, setStartedAtIso] = useState("");
  const [tabSwitchCount, setTabSwitchCount] = useState(0);
  const [focusWarningOpen, setFocusWarningOpen] = useState(false);
  const [focusWarningReason, setFocusWarningReason] = useState("");
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [completedSubmission, setCompletedSubmission] =
    useState<Submission | null>(null);

  const submittedRef = useRef(false);
  const lastViolationAtRef = useRef(0);
  const tabSwitchCountRef = useRef(0);
  const enterFullscreenAttemptedRef = useRef(false);

  const orderedQuestions = useMemo(() => {
    const qMap = new Map(allQuestions.map((q) => [q.id, q]));
    const base = assessment.questionIds
      .map((id) => qMap.get(id))
      .filter((q): q is Question => Boolean(q));
    return assessment.shuffleQuestions
      ? deterministicShuffle(base, sessionSeed)
      : base;
  }, [assessment.questionIds, assessment.shuffleQuestions, allQuestions, sessionSeed]);

  const optionOrders = useMemo(() => {
    const map: Record<string, number[]> = {};
    orderedQuestions.forEach((q, idx) => {
      const indices = q.options.map((_, i) => i);
      map[q.id] =
        assessment.shuffleOptions && q.type !== "short"
          ? deterministicShuffle(indices, sessionSeed + idx)
          : indices;
    });
    return map;
  }, [orderedQuestions, assessment.shuffleOptions, sessionSeed]);

  const exitFullscreenSafe = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const requestFullscreenSafe = useCallback(() => {
    if (!strictFocusMode) return;
    enterFullscreenAttemptedRef.current = true;
    const el = document.documentElement;
    if (el.requestFullscreen && !document.fullscreenElement) {
      el.requestFullscreen().catch(() => {});
    }
  }, [strictFocusMode]);

  const finalizeSubmission = useCallback(
    async (options?: { overrideViolations?: number; autoReason?: string }) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setSubmitting(true);
      setSubmitError("");
      setFocusWarningOpen(false);
      setConfirmSubmitOpen(false);
      exitFullscreenSafe();

      const totalBudget = assessment.durationMinutes * 60;
      const timeSpent = Math.max(1, totalBudget - secondsLeft);
      const finalViolations =
        typeof options?.overrideViolations === "number"
          ? options.overrideViolations
          : tabSwitchCountRef.current;

      try {
        let sub: Submission;
        if (isRemote) {
          sub = await submitPublicAssessment(
            assessment.id,
            {
              candidateName,
              candidateEmail,
              startedAt: startedAtIso || new Date().toISOString(),
              timeSpentSeconds: timeSpent,
              tabSwitchCount: finalViolations,
              autoSubmittedReason: options?.autoReason,
              answers,
            },
            tenantId
          );
          try {
            const key = `roundcraft_done_${assessment.id}_${candidateEmail
              .trim()
              .toLowerCase()}`;
            window.localStorage.setItem(key, new Date().toISOString());
          } catch {
            // Ignore restricted storage errors; server also enforces single attempt.
          }
        } else {
          sub = evaluateSubmission({
            assessment,
            questions: orderedQuestions,
            answers,
            candidateName,
            candidateEmail,
            startedAt: startedAtIso || new Date().toISOString(),
            timeSpentSeconds: timeSpent,
            tabSwitchCount: finalViolations,
          });
          if (options?.autoReason) {
            sub = { ...sub, autoSubmittedReason: options.autoReason };
          }
        }
        setCompletedSubmission(sub);
        setStage("result");
        onSubmitComplete(sub);
      } catch (err) {
        submittedRef.current = false;
        setSubmitError(
          err instanceof Error
            ? err.message
            : "Unable to submit exam. Please check your connection and try again."
        );
        setConfirmSubmitOpen(true);
      } finally {
        setSubmitting(false);
      }
    },
    [
      assessment,
      orderedQuestions,
      answers,
      candidateName,
      candidateEmail,
      startedAtIso,
      secondsLeft,
      isRemote,
      tenantId,
      onSubmitComplete,
      exitFullscreenSafe,
    ]
  );

  const recordViolation = useCallback(
    (reason: string) => {
      if (submittedRef.current) return;
      const now = Date.now();
      // Debounce visibilitychange + blur firing together during a single tab switch.
      if (now - lastViolationAtRef.current < 1200) return;
      lastViolationAtRef.current = now;

      const nextCount = tabSwitchCountRef.current + 1;
      tabSwitchCountRef.current = nextCount;
      setTabSwitchCount(nextCount);
      setFocusWarningReason(reason);

      if (strictFocusMode && nextCount >= maxViolations) {
        void finalizeSubmission({
          overrideViolations: nextCount,
          autoReason: `Automatically submitted after ${nextCount} focus/tab-switch violation${
            nextCount === 1 ? "" : "s"
          }.`,
        });
      } else if (strictFocusMode) {
        setFocusWarningOpen(true);
      }
    },
    [strictFocusMode, maxViolations, finalizeSubmission]
  );

  useEffect(() => {
    if (stage !== "running") return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [stage]);

  useEffect(() => {
    if (stage === "running" && secondsLeft === 0) {
      void finalizeSubmission();
    }
  }, [stage, secondsLeft, finalizeSubmission]);

  useEffect(() => {
    if (stage !== "running") return;

    const onVisibility = () => {
      if (document.hidden) {
        recordViolation("You switched tabs or minimized the browser window.");
      }
    };

    const onBlur = () => {
      if (strictFocusMode) {
        recordViolation("The exam window lost focus.");
      }
    };

    const onFullscreenChange = () => {
      if (
        strictFocusMode &&
        enterFullscreenAttemptedRef.current &&
        !document.fullscreenElement &&
        !submittedRef.current
      ) {
        recordViolation("You exited fullscreen mode during the exam.");
      }
    };

    const onContextMenu = (e: MouseEvent) => {
      if (strictFocusMode) e.preventDefault();
    };

    const onCopyCutPaste = (e: ClipboardEvent) => {
      if (strictFocusMode) e.preventDefault();
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!strictFocusMode) return;
      const key = e.key.toLowerCase();
      if (
        key === "f12" ||
        ((e.ctrlKey || e.metaKey) &&
          ["c", "v", "x", "p", "u", "s"].includes(key))
      ) {
        e.preventDefault();
      }
    };

    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    document.addEventListener("fullscreenchange", onFullscreenChange);
    document.addEventListener("contextmenu", onContextMenu);
    document.addEventListener("copy", onCopyCutPaste);
    document.addEventListener("cut", onCopyCutPaste);
    document.addEventListener("paste", onCopyCutPaste);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("beforeunload", onBeforeUnload);

    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("fullscreenchange", onFullscreenChange);
      document.removeEventListener("contextmenu", onContextMenu);
      document.removeEventListener("copy", onCopyCutPaste);
      document.removeEventListener("cut", onCopyCutPaste);
      document.removeEventListener("paste", onCopyCutPaste);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [stage, strictFocusMode, recordViolation]);

  const totalMarks = useMemo(
    () => orderedQuestions.reduce((acc, q) => acc + q.marks, 0),
    [orderedQuestions]
  );

  const isAnswered = (q: Question): boolean => {
    const a = answers[q.id];
    if (!a) return false;
    return q.type === "short"
      ? a.shortAnswerText.trim().length > 0
      : a.selectedOptionIndices.length > 0;
  };

  const answeredCount = orderedQuestions.filter(isAnswered).length;
  const flaggedCount = orderedQuestions.filter(
    (q) => answers[q.id]?.flagged
  ).length;
  const unansweredCount = orderedQuestions.length - answeredCount;

  const handleStartTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!candidateName.trim()) {
      setLobbyError("Please enter your full name to begin.");
      return;
    }

    const normalizedEmail = candidateEmail.trim().toLowerCase();
    if (isRemote) {
      if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizedEmail)) {
        setLobbyError("Please enter a valid email address to begin this exam.");
        return;
      }
      setLobbyError("");
      setCheckingAttempt(true);
      try {
        let localDone = false;
        try {
          localDone = Boolean(
            window.localStorage.getItem(
              `roundcraft_done_${assessment.id}_${normalizedEmail}`
            )
          );
        } catch {
          localDone = false;
        }
        const serverDone = await checkPublicAttempt(
          assessment.id,
          normalizedEmail,
          tenantId
        );
        if (localDone || serverDone) {
          setLobbyError(
            "You have already completed this exam. Retakes are not allowed. Your previous submission has been saved for the admin."
          );
          return;
        }
      } finally {
        setCheckingAttempt(false);
      }
    }

    setLobbyError("");
    setSubmitError("");
    submittedRef.current = false;
    lastViolationAtRef.current = Date.now();
    tabSwitchCountRef.current = 0;
    setAnswers({});
    setCurrentIndex(0);
    setTabSwitchCount(0);
    setFocusWarningOpen(false);
    setSecondsLeft(assessment.durationMinutes * 60);
    setStartedAtIso(new Date().toISOString());
    requestFullscreenSafe();
    setStage("running");
  };

  const handleRetake = () => {
    if (isRemote) return;
    setSessionSeed((s) => s + 1);
    setCompletedSubmission(null);
    setStage("lobby");
  };

  const currentQuestion = orderedQuestions[currentIndex];
  const currentAnswer: CandidateAnswer = currentQuestion
    ? answers[currentQuestion.id] ?? {
        questionId: currentQuestion.id,
        selectedOptionIndices: [],
        shortAnswerText: "",
        flagged: false,
      }
    : {
        questionId: "",
        selectedOptionIndices: [],
        shortAnswerText: "",
        flagged: false,
      };

  const updateCurrentAnswer = (patch: Partial<CandidateAnswer>) => {
    if (!currentQuestion) return;
    setAnswers((prev) => ({
      ...prev,
      [currentQuestion.id]: {
        ...currentAnswer,
        ...patch,
      },
    }));
  };

  const timerTone =
    secondsLeft <= 60
      ? "text-[#B91C1C]"
      : secondsLeft <= 300
      ? "text-[#B45309]"
      : "text-[#0F172A]";

  if (stage === "lobby") {
    return (
      <div className="min-h-screen bg-[#F8FAFC] px-4 py-8 sm:px-6 lg:py-12">
        <div className="mx-auto max-w-3xl">
          <button
            type="button"
            onClick={onExit}
            className="mb-5 inline-flex items-center gap-1.5 text-sm font-medium text-[#475569] hover:text-[#0F172A]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Workspace
          </button>

          <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white">
            <div className="relative h-44 w-full overflow-hidden bg-[#0F172A]">
              {!bannerError ? (
                <img
                  src={ASSESSMENT_BANNER_URL}
                  alt="Modern assessment workspace desk"
                  referrerPolicy="no-referrer"
                  onError={() => setBannerError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="h-full w-full bg-gradient-to-br from-[#0F172A] via-[#1E293B] to-[#1E40AF]" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#0F172A]/85 via-[#0F172A]/45 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-6 text-white">
                <div className="text-xs font-medium text-white/80">
                  {companyName} · {assessment.code}
                </div>
                <h1 className="mt-1 text-2xl font-semibold tracking-tight text-balance">
                  {assessment.title}
                </h1>
              </div>
            </div>

            <div className="p-6 sm:p-8 space-y-6">
              <div className="grid grid-cols-2 gap-4 border-b border-[#E2E8F0] pb-6 sm:grid-cols-4">
                <div>
                  <div className="text-xs text-[#64748B]">Questions</div>
                  <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#0F172A]">
                    {orderedQuestions.length}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#64748B]">Total Marks</div>
                  <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#0F172A]">
                    {totalMarks}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#64748B]">Duration</div>
                  <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#0F172A]">
                    {assessment.durationMinutes} min
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#64748B]">Pass Score</div>
                  <div className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#0F172A]">
                    {assessment.passingPercentage}%
                  </div>
                </div>
              </div>

              <div className="space-y-2 text-sm leading-relaxed text-[#334155]">
                <h2 className="font-semibold text-[#0F172A]">Instructions</h2>
                <p>
                  {assessment.instructions ||
                    "Answer every question carefully before the timer ends. You can flag questions and revisit them at any time prior to submission."}
                </p>
                <p className="text-xs text-[#64748B]">
                  {assessment.negativeMarkingEnabled
                    ? `Negative marking is enabled: −${assessment.negativePenalty} points will be deducted for each incorrect answer.`
                    : "There is no negative marking for incorrect responses."}
                  {" "}Tab switches during the session are logged for reviewer context.
                </p>
                {strictFocusMode && (
                  <div className="flex items-start gap-2.5 rounded-md border border-[#FCD34D] bg-[#FFFBEB] px-3.5 py-2.5 text-xs text-[#92400E]">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
                    <span>
                      <strong>Exam Lock Enabled:</strong> The test opens in fullscreen mode and blocks copy, paste, and right-click. Switching tabs, leaving fullscreen, or clicking outside this window triggers a warning and automatically submits the exam after{" "}
                      <strong>{maxViolations}</strong> violation{maxViolations === 1 ? "" : "s"}.
                    </span>
                  </div>
                )}
              </div>

              <form onSubmit={handleStartTest} className="space-y-4 border-t border-[#E2E8F0] pt-6">
                {lobbyError && (
                  <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-sm text-[#991B1B]">
                    {lobbyError}
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="cand-name"
                      className="mb-1.5 block text-xs font-medium text-[#475569]"
                    >
                      Candidate Full Name
                    </label>
                    <input
                      id="cand-name"
                      type="text"
                      value={candidateName}
                      onChange={(e) => setCandidateName(e.target.value)}
                      placeholder="e.g. Jordan Patel"
                      className="h-11 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="cand-email"
                      className="mb-1.5 block text-xs font-medium text-[#475569]"
                    >
                      {isRemote ? "Email Address *" : "Email Address (optional)"}
                    </label>
                    <input
                      id="cand-email"
                      type="email"
                      required={isRemote}
                      value={candidateEmail}
                      onChange={(e) => setCandidateEmail(e.target.value)}
                      placeholder="jordan.patel@example.com"
                      className="h-11 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={onExit}
                    className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2.5 text-sm font-medium text-[#334155] hover:bg-[#F1F5F9]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={orderedQuestions.length === 0 || checkingAttempt}
                    className="inline-flex items-center gap-2 rounded-md bg-[#1E40AF] px-6 py-2.5 text-sm font-medium text-white hover:bg-[#1E3A8A] disabled:opacity-50"
                  >
                    {checkingAttempt ? "Checking..." : "Start Aptitude Test"}
                    {!checkingAttempt && <ArrowRight className="h-4 w-4" />}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (stage === "result" && completedSubmission) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] px-4 py-8 sm:px-6 lg:py-12">
        <div className="mx-auto max-w-3xl space-y-6">
          <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 sm:p-8 space-y-6">
            <div className="border-b border-[#E2E8F0] pb-6">
              <div
                className={`text-xs font-semibold ${
                  completedSubmission.passed
                    ? "text-[#15803D]"
                    : "text-[#B91C1C]"
                }`}
              >
                {assessment.showResultsAfterSubmit
                  ? completedSubmission.passed
                    ? "Passed Assessment Threshold"
                    : "Below Passing Threshold"
                  : "Submission Recorded"}
              </div>
              <h1 className="mt-1 text-2xl font-semibold text-[#0F172A]">
                Thank you, {completedSubmission.candidateName}
              </h1>
              <p className="mt-1 text-sm text-[#64748B]">
                Your responses for {completedSubmission.assessmentTitle} have been saved.
              </p>
              {completedSubmission.autoSubmittedReason && (
                <p className="mt-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
                  {completedSubmission.autoSubmittedReason}
                </p>
              )}
            </div>

            {assessment.showResultsAfterSubmit && (
              <>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
                  <div>
                    <div className="text-xs text-[#64748B]">Total Score</div>
                    <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
                      {completedSubmission.totalMarks}/{completedSubmission.maxMarks}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#64748B]">Accuracy</div>
                    <div
                      className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                        completedSubmission.passed
                          ? "text-[#15803D]"
                          : "text-[#B91C1C]"
                      }`}
                    >
                      {completedSubmission.percentage}%
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#64748B]">Time Used</div>
                    <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
                      {formatDuration(completedSubmission.timeSpentSeconds)}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-[#64748B]">Threshold</div>
                    <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
                      {completedSubmission.passingPercentage}%
                    </div>
                  </div>
                </div>

                <div className="space-y-3 border-t border-[#E2E8F0] pt-6">
                  <h2 className="text-sm font-semibold text-[#0F172A]">
                    Section Breakdown
                  </h2>
                  {completedSubmission.sections.map((section) => {
                    const pct =
                      section.maxMarks > 0
                        ? Math.round(
                            (section.earnedMarks / section.maxMarks) * 100
                          )
                        : 0;
                    return (
                      <div key={section.category}>
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="font-medium text-[#0F172A]">
                            {section.category}
                          </span>
                          <span className="font-mono tabular-nums text-[#475569]">
                            {section.correct}/{section.totalQuestions} right ·{" "}
                            {pct}%
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                          <div
                            className="h-full rounded-full bg-[#1E40AF]"
                            style={{
                              width: `${Math.max(0, Math.min(100, pct))}%`,
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="border-t border-[#E2E8F0] pt-6">
                  <h2 className="mb-3 text-sm font-semibold text-[#0F172A]">
                    Answer Review
                  </h2>
                  <div className="divide-y divide-[#E2E8F0]">
                    {completedSubmission.items.map((item, idx) => (
                      <div key={item.questionId} className="py-4">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#64748B]">
                            Q{idx + 1} · {item.category}
                          </span>
                          <span
                            className={`font-medium ${
                              item.status === "correct"
                                ? "text-[#15803D]"
                                : item.status === "incorrect"
                                ? "text-[#B91C1C]"
                                : "text-[#64748B]"
                            }`}
                          >
                            {item.status === "correct"
                              ? "Correct"
                              : item.status === "incorrect"
                              ? "Incorrect"
                              : "Unanswered"}{" "}
                            ({item.awardedMarks > 0 ? "+" : ""}
                            {item.awardedMarks})
                          </span>
                        </div>
                        <p className="mt-1.5 text-sm font-medium text-[#0F172A]">
                          {item.prompt}
                        </p>
                        <div className="mt-1.5 text-xs text-[#475569]">
                          {item.type === "short" ? (
                            <>
                              Your answer:{" "}
                              <span className="font-mono">
                                {item.shortAnswerText || "—"}
                              </span>{" "}
                              · Correct:{" "}
                              <span className="font-mono text-[#15803D]">
                                {item.shortAnswer}
                              </span>
                            </>
                          ) : (
                            <>
                              Correct answer:{" "}
                              <span className="font-medium text-[#15803D]">
                                {item.correctOptionIndices
                                  .map((i) => item.options[i])
                                  .join(", ")}
                              </span>
                            </>
                          )}
                        </div>
                        {item.explanation && (
                          <p className="mt-1.5 text-xs text-[#64748B]">
                            {item.explanation}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-5">
              {isRemote ? (
                <p className="text-xs text-[#475569]">
                  Submitted and saved for the hiring admin. Retakes are not allowed.
                </p>
              ) : (
                <span />
              )}
              <div className="flex items-center gap-3">
                {!isRemote && (
                  <button
                    type="button"
                    onClick={handleRetake}
                    className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-medium text-[#334155] hover:bg-[#F1F5F9]"
                  >
                    Retake Preview
                  </button>
                )}
                <button
                  type="button"
                  onClick={onExit}
                  className="rounded-md bg-[#1E40AF] px-5 py-2 text-sm font-medium text-white hover:bg-[#1E3A8A]"
                >
                  {isRemote ? "Finish & Exit" : "Return to Workspace"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`flex min-h-screen flex-col bg-[#F8FAFC] ${
        strictFocusMode ? "select-none" : ""
      }`}
    >
      <header className="sticky top-0 z-30 flex items-center justify-between gap-4 border-b border-[#E2E8F0] bg-white px-4 py-3 sm:px-6">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold text-[#0F172A]">
            {assessment.title}
          </div>
          <div className="text-xs text-[#64748B] truncate">
            {candidateName} · Question {currentIndex + 1} of{" "}
            {orderedQuestions.length}
          </div>
        </div>

        <div className="flex items-center gap-4 shrink-0">
          <div
            className={`inline-flex items-center gap-1.5 font-mono text-sm font-semibold tabular-nums ${timerTone}`}
            aria-label="Time remaining"
          >
            <Clock className="h-4 w-4" />
            {formatDuration(secondsLeft)}
          </div>
          <button
            type="button"
            onClick={() => setConfirmSubmitOpen(true)}
            className="rounded-md bg-[#1E40AF] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E3A8A] whitespace-nowrap shrink-0"
          >
            Submit Test
          </button>
        </div>
      </header>

      <main className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12 lg:py-8">
        <section className="flex flex-col rounded-lg border border-[#E2E8F0] bg-white p-6 sm:p-8 lg:col-span-8">
          {currentQuestion && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
                <div className="text-xs text-[#64748B] tabular-nums">
                  <span className="font-mono font-medium text-[#0F172A]">
                    Question {currentIndex + 1}
                  </span>{" "}
                  · {currentQuestion.category} · {currentQuestion.difficulty} ·{" "}
                  {currentQuestion.marks}{" "}
                  {currentQuestion.marks === 1 ? "pt" : "pts"}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateCurrentAnswer({ flagged: !currentAnswer.flagged })
                  }
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    currentAnswer.flagged
                      ? "border-[#FCD34D] bg-[#FFFBEB] text-[#B45309]"
                      : "border-[#CBD5E1] bg-white text-[#475569] hover:bg-[#F1F5F9]"
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  {currentAnswer.flagged ? "Flagged" : "Flag for Review"}
                </button>
              </div>

              <div className="flex-1 py-6 space-y-6">
                <p className="whitespace-pre-line text-base font-medium leading-relaxed text-[#0F172A] sm:text-lg">
                  {currentQuestion.prompt}
                </p>

                {currentQuestion.type === "multi" && (
                  <p className="text-xs font-medium text-[#475569]">
                    Select all options that apply.
                  </p>
                )}

                {currentQuestion.type === "short" ? (
                  <div>
                    <label
                      htmlFor="cand-short-input"
                      className="mb-2 block text-xs font-medium text-[#475569]"
                    >
                      Your Answer
                    </label>
                    <input
                      id="cand-short-input"
                      type="text"
                      value={currentAnswer.shortAnswerText}
                      onChange={(e) =>
                        updateCurrentAnswer({ shortAnswerText: e.target.value })
                      }
                      placeholder="Type your numerical or concise answer..."
                      className="h-12 w-full max-w-md rounded-md border border-[#CBD5E1] bg-white px-4 font-mono text-base text-[#0F172A] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                    />
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {(optionOrders[currentQuestion.id] ?? []).map(
                      (origIdx, displayIdx) => {
                        const selected =
                          currentAnswer.selectedOptionIndices.includes(origIdx);
                        return (
                          <button
                            key={origIdx}
                            type="button"
                            onClick={() => {
                              if (currentQuestion.type === "mcq") {
                                updateCurrentAnswer({
                                  selectedOptionIndices: [origIdx],
                                });
                              } else {
                                const next = selected
                                  ? currentAnswer.selectedOptionIndices.filter(
                                      (i) => i !== origIdx
                                    )
                                  : [
                                      ...currentAnswer.selectedOptionIndices,
                                      origIdx,
                                    ].sort((a, b) => a - b);
                                updateCurrentAnswer({
                                  selectedOptionIndices: next,
                                });
                              }
                            }}
                            className={`flex min-h-[48px] w-full items-center gap-3.5 rounded-md border px-4 py-3 text-left text-sm transition-colors ${
                              selected
                                ? "border-[#1E40AF] bg-[#EFF6FF] text-[#0F172A]"
                                : "border-[#CBD5E1] bg-white text-[#334155] hover:border-[#94A3B8] hover:bg-[#F8FAFC]"
                            }`}
                          >
                            <span
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded text-xs font-medium ${
                                selected
                                  ? "bg-[#1E40AF] text-white"
                                  : "bg-[#F1F5F9] text-[#475569]"
                              }`}
                            >
                              {selected && currentQuestion.type === "multi" ? (
                                <Check className="h-3.5 w-3.5" />
                              ) : (
                                String.fromCharCode(65 + displayIdx)
                              )}
                            </span>
                            <span className="leading-snug">
                              {currentQuestion.options[origIdx]}
                            </span>
                          </button>
                        );
                      }
                    )}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-4">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentIndex((i) => Math.max(0, i - 1))
                    }
                    disabled={currentIndex === 0}
                    className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-4 text-sm font-medium text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-40"
                  >
                    <ArrowLeft className="h-4 w-4" />
                    Previous
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateCurrentAnswer({
                        selectedOptionIndices: [],
                        shortAnswerText: "",
                      })
                    }
                    className="h-10 px-3 text-xs font-medium text-[#64748B] hover:text-[#0F172A]"
                  >
                    Clear Response
                  </button>
                </div>

                {currentIndex < orderedQuestions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentIndex((i) =>
                        Math.min(orderedQuestions.length - 1, i + 1)
                      )
                    }
                    className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#0F172A] px-5 text-sm font-medium text-white hover:bg-[#1E293B]"
                  >
                    Next
                    <ArrowRight className="h-4 w-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmSubmitOpen(true)}
                    className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#1E40AF] px-5 text-sm font-medium text-white hover:bg-[#1E3A8A]"
                  >
                    Review & Submit
                  </button>
                )}
              </div>
            </>
          )}
        </section>

        <aside className="rounded-lg border border-[#E2E8F0] bg-white p-5 lg:col-span-4 lg:self-start">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Question Navigator
            </h2>
            <span className="font-mono text-xs tabular-nums text-[#64748B]">
              {answeredCount}/{orderedQuestions.length} answered
            </span>
          </div>

          <div className="mt-4 grid grid-cols-5 gap-2">
            {orderedQuestions.map((q, idx) => {
              const answered = isAnswered(q);
              const flagged = Boolean(answers[q.id]?.flagged);
              const active = idx === currentIndex;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  aria-label={`Go to question ${idx + 1}${
                    flagged ? ", flagged" : answered ? ", answered" : ", unanswered"
                  }`}
                  className={`flex h-10 items-center justify-center rounded-md border font-mono text-xs font-medium tabular-nums transition-colors ${
                    active
                      ? "border-[#1E40AF] ring-2 ring-[#1E40AF]/25 bg-[#EFF6FF] text-[#1E40AF]"
                      : flagged
                      ? "border-[#F59E0B] bg-[#FFFBEB] text-[#B45309]"
                      : answered
                      ? "border-[#1E40AF] bg-[#1E40AF] text-white"
                      : "border-[#CBD5E1] bg-white text-[#475569] hover:bg-[#F8FAFC]"
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <div className="mt-5 space-y-2 border-t border-[#E2E8F0] pt-4 text-xs text-[#475569]">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2">
                <span className="h-3 w-3 rounded-xs bg-[#1E40AF]" />
                Answered
              </span>
              <span className="font-mono tabular-nums">{answeredCount}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2">
                <span className="h-3 w-3 rounded-xs border border-[#F59E0B] bg-[#FFFBEB]" />
                Flagged
              </span>
              <span className="font-mono tabular-nums">{flaggedCount}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2">
                <span className="h-3 w-3 rounded-xs border border-[#CBD5E1] bg-white" />
                Unanswered
              </span>
              <span className="font-mono tabular-nums">{unansweredCount}</span>
            </div>
          </div>

          {strictFocusMode && (
            <div className="mt-4 border-t border-[#E2E8F0] pt-3 text-xs text-[#475569] tabular-nums">
              <div className="flex items-center justify-between">
                <span>Focus warnings</span>
                <span
                  className={
                    tabSwitchCount > 0
                      ? "font-mono font-semibold text-[#B45309]"
                      : "font-mono text-[#64748B]"
                  }
                >
                  {tabSwitchCount}/{maxViolations}
                </span>
              </div>
            </div>
          )}
        </aside>
      </main>

      {focusWarningOpen && !confirmSubmitOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B1220]/95 p-4 backdrop-blur-sm"
          role="alertdialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-[#F59E0B]/40 bg-white p-6 space-y-4 text-center shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FEF3C7] text-[#B45309]">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <div className="space-y-1.5">
              <div className="font-mono text-xs font-semibold uppercase tracking-wide text-[#B45309]">
                Warning {tabSwitchCount} of {maxViolations}
              </div>
              <h3 className="text-lg font-semibold text-[#0F172A]">
                Stay on the Exam Window
              </h3>
              <p className="text-sm leading-relaxed text-[#475569]">
                {focusWarningReason} Repeated departures are recorded for your interviewer and will automatically submit your exam on violation {maxViolations}.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFocusWarningOpen(false);
                requestFullscreenSafe();
              }}
              className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#1E40AF] px-5 text-sm font-medium text-white hover:bg-[#1E3A8A]"
            >
              <Maximize2 className="h-4 w-4" />
              Return to Fullscreen &amp; Resume
            </button>
          </div>
        </div>
      )}

      {confirmSubmitOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => !submitting && setConfirmSubmitOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-lg border border-[#E2E8F0] bg-white p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <h3 className="text-lg font-semibold text-[#0F172A]">
                Submit your aptitude test?
              </h3>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmSubmitOpen(false)}
                className="text-[#64748B] hover:text-[#0F172A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-sm leading-relaxed text-[#475569] tabular-nums">
              You have answered {answeredCount} of {orderedQuestions.length}{" "}
              questions ({unansweredCount} unanswered, {flaggedCount} flagged).
              Once submitted, answers cannot be edited.
            </p>
            {submitError && (
              <p className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
                {submitError}
              </p>
            )}
            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setConfirmSubmitOpen(false)}
                className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-medium text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-50"
              >
                Keep Working
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void finalizeSubmission()}
                className="rounded-md bg-[#1E40AF] px-5 py-2 text-sm font-medium text-white hover:bg-[#1E3A8A] disabled:opacity-50"
              >
                {submitting ? "Submitting..." : "Confirm Submit"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
