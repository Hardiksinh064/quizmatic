import React, { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  BookOpen,
  ClipboardList,
  Menu,
  Plus,
  Wand2,
  X,
  Check,
  KeyRound,
  LogOut,
  Settings,
} from "lucide-react";
import {
  HIRING_LEAD_AVATAR_URL,
  type AppState,
  type Assessment,
  type Question,
  type Submission,
  type WorkspaceView,
} from "./types";
import { INITIAL_SEED_STATE } from "./data/seed";
import {
  buildSectionSummaries,
  createId,
  generateAccessCode,
  loadWorkspaceState,
  saveWorkspaceState,
} from "./lib/storage";
import { AssessmentsView } from "./components/AssessmentsView";
import { AssessmentDetailView } from "./components/AssessmentDetailView";
import { QuestionBankView } from "./components/QuestionBankView";
import { GeneratorView } from "./components/GeneratorView";
import { ResultsView } from "./components/ResultsView";
import { CandidateTestView } from "./components/CandidateTestView";
import { QuestionModal } from "./components/QuestionModal";
import { BulkImportModal } from "./components/BulkImportModal";
import { AssessmentFormModal } from "./components/AssessmentFormModal";
import { SubmissionDetailModal } from "./components/SubmissionDetailModal";
import { AuthGateView } from "./components/AuthGateView";
import { AccountModal } from "./components/AccountModal";
import {
  setAuthToken,
  setUnauthorizedHandler,
  type CompanyAdminUser,
} from "./lib/auth";
import {
  fetchAuthStatus,
  fetchCompanyWorkspace,
  fetchPublicAssessment,
  fetchSharedSubmissions,
  logoutCompanyAdmin,
  syncWorkspaceToServer,
  updateSubmissionNoteOnServer,
} from "./lib/api";

export default function App() {
  const [state, setState] = useState<AppState>(() => INITIAL_SEED_STATE);
  const [view, setView] = useState<WorkspaceView>("assessments");
  const [selectedAssessmentId, setSelectedAssessmentId] = useState<
    string | null
  >(null);
  const [generatorTargetRoundId, setGeneratorTargetRoundId] = useState<
    string | undefined
  >(undefined);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);

  // Modals
  const [questionModalOpen, setQuestionModalOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<Question | null>(null);
  const [questionModalDefaultRoundId, setQuestionModalDefaultRoundId] =
    useState<string | undefined>(undefined);
  const [bulkImportOpen, setBulkImportOpen] = useState(false);
  const [assessmentModalOpen, setAssessmentModalOpen] = useState(false);
  const [editingAssessment, setEditingAssessment] = useState<Assessment | null>(
    null
  );
  const [inspectingSubmissionId, setInspectingSubmissionId] = useState<
    string | null
  >(null);
  const [pendingDeleteAssessment, setPendingDeleteAssessment] =
    useState<Assessment | null>(null);
  const [codeModalOpen, setCodeModalOpen] = useState(false);
  const [accessCodeInput, setAccessCodeInput] = useState("");
  const [accessCodeError, setAccessCodeError] = useState("");
  const [toast, setToast] = useState("");

  // Single-company admin authentication state
  const [authLoading, setAuthLoading] = useState(true);
  const [authConfigured, setAuthConfigured] = useState(false);
  const [authEnvManaged, setAuthEnvManaged] = useState(false);
  const [adminUser, setAdminUser] = useState<CompanyAdminUser | null>(null);
  const [sessionNotice, setSessionNotice] = useState("");
  const [accountModalOpen, setAccountModalOpen] = useState(false);

  // Multi-PC publishing & remote candidate session state
  const [remoteCandidateSession, setRemoteCandidateSession] = useState<{
    companyName: string;
    tenantId: string;
    assessment: Assessment;
    questions: Question[];
  } | null>(null);
  const [workspaceTenantId, setWorkspaceTenantId] = useState("");
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [launchingCode, setLaunchingCode] = useState(false);
  const [syncingWorkspace, setSyncingWorkspace] = useState(false);
  const [lastSyncedLabel, setLastSyncedLabel] = useState("");

  // Persist workspace to browser storage strictly scoped to the signed-in company email.
  useEffect(() => {
    if (!adminUser || !workspaceReady) return;
    saveWorkspaceState(state, adminUser.email);
  }, [state, adminUser, workspaceReady]);

  useEffect(() => {
    let active = true;
    setUnauthorizedHandler(() => {
      setAdminUser(null);
      setWorkspaceReady(false);
      setWorkspaceTenantId("");
      setAccountModalOpen(false);
      setState(INITIAL_SEED_STATE);
      setSessionNotice("Your session expired. Please sign in again.");
      fetchAuthStatus()
        .then((status) => {
          if (!active) return;
          setAuthConfigured(status.isConfigured);
          setAuthEnvManaged(status.envManaged);
        })
        .catch(() => {});
    });

    fetchAuthStatus()
      .then((status) => {
        if (!active) return;
        setAuthConfigured(status.isConfigured);
        setAuthEnvManaged(status.envManaged);
        if (status.authenticated && status.user) {
          setAdminUser(status.user);
        }
      })
      .catch(() => {
        if (!active) return;
        setSessionNotice("Unable to reach the authentication service. Please refresh.");
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    return () => {
      active = false;
      setUnauthorizedHandler(null);
    };
  }, []);

  // Load this company email's isolated workspace (or seed the default demo set for a new company).
  useEffect(() => {
    if (!adminUser) {
      setWorkspaceReady(false);
      setWorkspaceTenantId("");
      return;
    }
    let active = true;
    setWorkspaceReady(false);

    const buildDefaultDemoForCompany = (companyName: string): AppState => ({
      ...INITIAL_SEED_STATE,
      companyName: companyName || INITIAL_SEED_STATE.companyName,
    });

    fetchCompanyWorkspace()
      .then((remoteWs) => {
        if (!active) return;
        setWorkspaceTenantId(remoteWs.tenantId);

        if (remoteWs.initialized) {
          const loadedState: AppState = {
            companyName: remoteWs.companyName || adminUser.companyName,
            questions: remoteWs.questions,
            assessments: remoteWs.assessments,
            submissions: remoteWs.submissions,
          };
          setState(loadedState);
          saveWorkspaceState(loadedState, adminUser.email);
          const timeStr = new Date(remoteWs.updatedAt).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          });
          setLastSyncedLabel(`Synced at ${timeStr}`);
        } else {
          // New company email: start from local per-email draft or the shared default demo set.
          const seedForCompany = buildDefaultDemoForCompany(adminUser.companyName);
          const initialLocal = loadWorkspaceState(seedForCompany, adminUser.email);
          const starterState: AppState = {
            ...initialLocal,
            companyName: adminUser.companyName || initialLocal.companyName,
          };
          setState(starterState);
          saveWorkspaceState(starterState, adminUser.email);
          void syncWorkspaceToServer({
            companyName: starterState.companyName,
            questions: starterState.questions,
            assessments: starterState.assessments,
          })
            .then((res) => {
              if (!active) return;
              if (res.tenantId) setWorkspaceTenantId(res.tenantId);
              const timeStr = new Date().toLocaleTimeString([], {
                hour: "2-digit",
                minute: "2-digit",
              });
              setLastSyncedLabel(`Synced at ${timeStr}`);
            })
            .catch(() => {});
        }
        setWorkspaceReady(true);
      })
      .catch(() => {
        if (!active) return;
        const fallback = loadWorkspaceState(
          buildDefaultDemoForCompany(adminUser.companyName),
          adminUser.email
        );
        setState(fallback);
        setWorkspaceReady(true);
      });

    return () => {
      active = false;
    };
  }, [adminUser?.email]);

  // Auto-sync assessments & questions strictly to the signed-in company's server workspace.
  useEffect(() => {
    if (!adminUser || !workspaceReady) return;
    const timer = window.setTimeout(() => {
      syncWorkspaceToServer({
        companyName: state.companyName,
        questions: state.questions,
        assessments: state.assessments,
      })
        .then((res) => {
          if (res.tenantId) setWorkspaceTenantId(res.tenantId);
          const timeStr = new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
          });
          setLastSyncedLabel(`Synced at ${timeStr}`);
        })
        .catch(() => {});
    }, 500);
    return () => window.clearTimeout(timer);
  }, [adminUser, workspaceReady, state.companyName, state.questions, state.assessments]);

  // Pull submissions belonging strictly to this company email when signed in.
  useEffect(() => {
    if (!adminUser || !workspaceReady) return;
    let active = true;
    const pullSubmissions = () => {
      fetchSharedSubmissions()
        .then((remoteSubs) => {
          if (!active || remoteSubs.length === 0) return;
          setState((prev) => {
            const existingIds = new Set(prev.submissions.map((s) => s.id));
            const newItems = remoteSubs.filter((s) => !existingIds.has(s.id));
            if (newItems.length === 0) return prev;
            return {
              ...prev,
              submissions: [...newItems, ...prev.submissions].sort(
                (a, b) =>
                  new Date(b.submittedAt).getTime() -
                  new Date(a.submittedAt).getTime()
              ),
            };
          });
        })
        .catch(() => {});
    };

    pullSubmissions();
    const interval = window.setInterval(pullSubmissions, 20000);
    return () => {
      active = false;
      window.clearInterval(interval);
    };
  }, [adminUser, workspaceReady]);

  // Support direct hash links like #/take/<assessmentId>?t=<tenantId> across multiple PCs.
  useEffect(() => {
    const syncFromHash = () => {
      const hash = window.location.hash;
      const match = hash.match(/^#\/take\/([^/?]+)(?:\?(.*))?$/);
      if (!match) return;
      const targetId = decodeURIComponent(match[1]);
      const hashParams = new URLSearchParams(match[2] ?? "");
      const urlParams = new URLSearchParams(window.location.search);
      const tenantId = hashParams.get("t") || urlParams.get("t") || undefined;

      // Always prefer live server copy so any PC gets the latest exam without answer keys.
      fetchPublicAssessment(targetId, tenantId)
        .then((remote) => {
          setRemoteCandidateSession(remote);
          setSelectedAssessmentId(remote.assessment.id);
          setView("candidate-test");
        })
        .catch(() => {
          const existsLocally = state.assessments.some(
            (a) => a.id === targetId || a.code.toUpperCase() === targetId.toUpperCase()
          );
          if (existsLocally) {
            const found = state.assessments.find(
              (a) => a.id === targetId || a.code.toUpperCase() === targetId.toUpperCase()
            )!;
            setRemoteCandidateSession(null);
            setSelectedAssessmentId(found.id);
            setView("candidate-test");
          }
        });
    };
    syncFromHash();
    window.addEventListener("hashchange", syncFromHash);
    return () => window.removeEventListener("hashchange", syncFromHash);
  }, [state.assessments]);

  const showToast = (message: string) => {
    setToast(message);
    window.clearTimeout(
      (window as unknown as { __rcToastTimer?: number }).__rcToastTimer
    );
    (window as unknown as { __rcToastTimer?: number }).__rcToastTimer =
      window.setTimeout(() => setToast(""), 2800);
  };

  const selectedAssessment = useMemo(
    () =>
      state.assessments.find((a) => a.id === selectedAssessmentId) ?? null,
    [state.assessments, selectedAssessmentId]
  );

  const inspectingSubmission = useMemo(
    () =>
      state.submissions.find((s) => s.id === inspectingSubmissionId) ?? null,
    [state.submissions, inspectingSubmissionId]
  );

  const navigateTo = (nextView: WorkspaceView, assessmentId?: string) => {
    setMobileNavOpen(false);
    if (nextView !== "candidate-test" && window.location.hash.startsWith("#/take/")) {
      window.history.replaceState(null, "", window.location.pathname);
    }
    if (assessmentId) {
      setSelectedAssessmentId(assessmentId);
    }
    if (nextView !== "generator") {
      setGeneratorTargetRoundId(undefined);
    }
    setView(nextView);
  };

  // Assessment actions
  const handleSaveAssessment = (assessment: Assessment) => {
    setState((prev) => {
      const exists = prev.assessments.some((a) => a.id === assessment.id);
      return {
        ...prev,
        assessments: exists
          ? prev.assessments.map((a) =>
              a.id === assessment.id ? assessment : a
            )
          : [assessment, ...prev.assessments],
      };
    });
    if (!editingAssessment) {
      setSelectedAssessmentId(assessment.id);
      setView("assessment-detail");
      showToast(`Created "${assessment.title}".`);
    } else {
      showToast("Round settings saved.");
    }
    setEditingAssessment(null);
  };

  const handleDuplicateAssessment = (assessmentId: string) => {
    const source = state.assessments.find((a) => a.id === assessmentId);
    if (!source) return;
    const now = new Date().toISOString();
    const copy: Assessment = {
      ...source,
      id: createId("asmt"),
      code: generateAccessCode(),
      title: `${source.title} (Copy)`,
      status: "draft",
      createdAt: now,
      updatedAt: now,
    };
    setState((prev) => ({
      ...prev,
      assessments: [copy, ...prev.assessments],
    }));
    showToast("Round duplicated as draft.");
  };

  const handleConfirmDeleteAssessment = () => {
    if (!pendingDeleteAssessment) return;
    const targetId = pendingDeleteAssessment.id;
    setState((prev) => ({
      ...prev,
      assessments: prev.assessments.filter((a) => a.id !== targetId),
    }));
    if (selectedAssessmentId === targetId) {
      setSelectedAssessmentId(null);
      setView("assessments");
    }
    setPendingDeleteAssessment(null);
    showToast("Assessment round deleted.");
  };

  // Question actions
  const handleSaveQuestion = (
    question: Question,
    assignToAssessmentId?: string
  ) => {
    setState((prev) => {
      const exists = prev.questions.some((q) => q.id === question.id);
      const nextQuestions = exists
        ? prev.questions.map((q) => (q.id === question.id ? question : q))
        : [question, ...prev.questions];

      const nextAssessments =
        !exists && assignToAssessmentId
          ? prev.assessments.map((a) =>
              a.id === assignToAssessmentId &&
              !a.questionIds.includes(question.id)
                ? {
                    ...a,
                    questionIds: [...a.questionIds, question.id],
                    updatedAt: new Date().toISOString(),
                  }
                : a
            )
          : prev.assessments;

      return {
        ...prev,
        questions: nextQuestions,
        assessments: nextAssessments,
      };
    });
    showToast(editingQuestion ? "Question updated." : "Custom question saved.");
    setEditingQuestion(null);
  };

  const handleDuplicateQuestion = (questionId: string) => {
    const source = state.questions.find((q) => q.id === questionId);
    if (!source) return;
    const now = new Date().toISOString();
    const copy: Question = {
      ...source,
      id: createId("q"),
      source: "custom",
      createdAt: now,
      updatedAt: now,
    };
    setState((prev) => ({
      ...prev,
      questions: [copy, ...prev.questions],
    }));
    showToast("Question duplicated.");
  };

  const handleDeleteQuestions = (questionIds: string[]) => {
    const idSet = new Set(questionIds);
    setState((prev) => ({
      ...prev,
      questions: prev.questions.filter((q) => !idSet.has(q.id)),
      assessments: prev.assessments.map((a) => ({
        ...a,
        questionIds: a.questionIds.filter((id) => !idSet.has(id)),
      })),
    }));
    showToast(
      `Deleted ${questionIds.length} question${questionIds.length === 1 ? "" : "s"}.`
    );
  };

  const handleAssignManyToAssessment = (
    questionIds: string[],
    assessmentId: string
  ) => {
    const target = state.assessments.find((a) => a.id === assessmentId);
    if (!target) return;
    setState((prev) => ({
      ...prev,
      assessments: prev.assessments.map((a) => {
        if (a.id !== assessmentId) return a;
        const merged = Array.from(new Set([...a.questionIds, ...questionIds]));
        return {
          ...a,
          questionIds: merged,
          updatedAt: new Date().toISOString(),
        };
      }),
    }));
    showToast(`Added selected questions to "${target.title}".`);
  };

  const handleCommitBatchQuestions = (
    newQuestions: Question[],
    assignToAssessmentId?: string
  ) => {
    setState((prev) => {
      const nextIds = newQuestions.map((q) => q.id);
      return {
        ...prev,
        questions: [...newQuestions, ...prev.questions],
        assessments: assignToAssessmentId
          ? prev.assessments.map((a) =>
              a.id === assignToAssessmentId
                ? {
                    ...a,
                    questionIds: Array.from(
                      new Set([...a.questionIds, ...nextIds])
                    ),
                    updatedAt: new Date().toISOString(),
                  }
                : a
            )
          : prev.assessments,
      };
    });
    showToast(
      `Saved ${newQuestions.length} question${newQuestions.length === 1 ? "" : "s"}.`
    );
  };

  // Submission actions
  const handleSubmissionComplete = (submission: Submission) => {
    setState((prev) => ({
      ...prev,
      submissions: [submission, ...prev.submissions],
    }));
  };

  const handleToggleShortAnswerOverride = (
    submissionId: string,
    questionId: string
  ) => {
    setState((prev) => ({
      ...prev,
      submissions: prev.submissions.map((sub) => {
        if (sub.id !== submissionId) return sub;
        const nextItems = sub.items.map((item) => {
          if (item.questionId !== questionId) return item;
          const makeCorrect = item.status !== "correct";
          return {
            ...item,
            status: (makeCorrect ? "correct" : "incorrect") as
              | "correct"
              | "incorrect",
            awardedMarks: makeCorrect ? item.maxMarks : 0,
            manualOverride: true,
          };
        });
        const totalMarks = Number(
          nextItems.reduce((sum, i) => sum + i.awardedMarks, 0).toFixed(2)
        );
        const percentage =
          sub.maxMarks > 0
            ? Number(((totalMarks / sub.maxMarks) * 100).toFixed(1))
            : 0;
        return {
          ...sub,
          items: nextItems,
          sections: buildSectionSummaries(nextItems),
          totalMarks,
          percentage,
          passed: percentage >= sub.passingPercentage,
        };
      }),
    }));
    showToast("Updated question score.");
  };

  const handleUpdateSubmissionNote = (submissionId: string, note: string) => {
    setState((prev) => ({
      ...prev,
      submissions: prev.submissions.map((s) =>
        s.id === submissionId ? { ...s, reviewerNote: note } : s
      ),
    }));
    if (adminUser) {
      void updateSubmissionNoteOnServer(submissionId, note).catch(() => {});
    }
    showToast("Reviewer note saved.");
  };

  const handleManualSync = async () => {
    if (!adminUser) return;
    setSyncingWorkspace(true);
    try {
      const syncResult = await syncWorkspaceToServer({
        companyName: state.companyName,
        questions: state.questions,
        assessments: state.assessments,
      });
      if (syncResult.tenantId) setWorkspaceTenantId(syncResult.tenantId);
      const remoteSubs = await fetchSharedSubmissions().catch(() => []);
      if (remoteSubs.length > 0) {
        setState((prev) => {
          const existingIds = new Set(prev.submissions.map((s) => s.id));
          const added = remoteSubs.filter((s) => !existingIds.has(s.id));
          if (added.length === 0) return prev;
          return {
            ...prev,
            submissions: [...added, ...prev.submissions].sort(
              (a, b) =>
                new Date(b.submittedAt).getTime() -
                new Date(a.submittedAt).getTime()
            ),
          };
        });
      }
      const timeStr = new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
      });
      setLastSyncedLabel(`Synced at ${timeStr}`);
      showToast("Exams published for multi-PC access.");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Could not sync exams.");
    } finally {
      setSyncingWorkspace(false);
    }
  };

  const parseCodeOrLink = (raw: string): { codeOrId: string; tenantId?: string } => {
    const trimmed = raw.trim();
    const takeMatch = trimmed.match(/#\/take\/([^/?\s#]+)(?:\?([^\s#]*))?/i);
    if (takeMatch) {
      const params = new URLSearchParams(takeMatch[2] ?? "");
      return {
        codeOrId: decodeURIComponent(takeMatch[1]),
        tenantId: params.get("t") || undefined,
      };
    }
    return { codeOrId: trimmed.toUpperCase() };
  };

  const handleCandidateJoin = async (rawInput: string) => {
    const { codeOrId, tenantId } = parseCodeOrLink(rawInput);
    if (!codeOrId) {
      throw new Error("Enter a valid access code or exam link.");
    }
    const remote = await fetchPublicAssessment(codeOrId, tenantId);
    setCodeModalOpen(false);
    setAccessCodeInput("");
    setRemoteCandidateSession(remote);
    setSelectedAssessmentId(remote.assessment.id);
    const tParam = remote.tenantId
      ? `?t=${encodeURIComponent(remote.tenantId)}`
      : "";
    window.location.hash = `#/take/${remote.assessment.id}${tParam}`;
    setView("candidate-test");
  };

  const handleLaunchByCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const raw = accessCodeInput.trim();
    if (!raw) {
      setAccessCodeError("Enter a round access code.");
      return;
    }
    setLaunchingCode(true);
    setAccessCodeError("");
    try {
      await handleCandidateJoin(raw);
    } catch (remoteErr) {
      const { codeOrId } = parseCodeOrLink(raw);
      const found = state.assessments.find(
        (a) => a.code.toUpperCase() === codeOrId.toUpperCase() || a.id === codeOrId
      );
      if (found && found.questionIds.length > 0) {
        setCodeModalOpen(false);
        setAccessCodeInput("");
        setRemoteCandidateSession(null);
        setSelectedAssessmentId(found.id);
        window.location.hash = `#/take/${found.id}`;
        setView("candidate-test");
      } else {
        setAccessCodeError(
          remoteErr instanceof Error
            ? remoteErr.message
            : "No assessment round matches that access code."
        );
      }
    } finally {
      setLaunchingCode(false);
    }
  };

  const handleAuthenticated = (token: string, user: CompanyAdminUser) => {
    setAuthToken(token);
    setWorkspaceReady(false);
    setWorkspaceTenantId("");
    setAdminUser(user);
    setAuthConfigured(true);
    setAuthEnvManaged(user.envManaged);
    setSessionNotice("");
    setSelectedAssessmentId(null);
    setView("assessments");
    showToast(`Signed in to ${user.companyName}.`);
  };

  const handleSignOut = async () => {
    setMobileNavOpen(false);
    setAccountModalOpen(false);
    await logoutCompanyAdmin();
    setAuthToken(null);
    setAdminUser(null);
    setWorkspaceReady(false);
    setWorkspaceTenantId("");
    setLastSyncedLabel("");
    setSelectedAssessmentId(null);
    setRemoteCandidateSession(null);
    setState(INITIAL_SEED_STATE);
    setSessionNotice("");
    setView("assessments");
  };

  const launchByCodeModal = codeModalOpen && (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
      role="dialog"
      aria-modal="true"
      onClick={() => setCodeModalOpen(false)}
    >
      <form
        onSubmit={handleLaunchByCode}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-lg border border-[#E2E8F0] bg-white p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-[#0F172A]">
            Start Test by Code
          </h3>
          <button
            type="button"
            onClick={() => setCodeModalOpen(false)}
            className="text-[#64748B] hover:text-[#0F172A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p className="text-xs text-[#64748B]">
          Enter a round access code (for example{" "}
          <span className="font-mono text-[#0F172A]">RC-SWE204</span>) to open the candidate exam interface.
        </p>
        <input
          type="text"
          value={accessCodeInput}
          onChange={(e) => {
            setAccessCodeInput(e.target.value);
            setAccessCodeError("");
          }}
          placeholder="RC-XXXXXX"
          autoFocus
          className="h-10 w-full rounded-md border border-[#CBD5E1] px-3 font-mono text-sm uppercase tracking-wider text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
        />
        {accessCodeError && (
          <p className="text-xs text-[#B91C1C]">{accessCodeError}</p>
        )}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setCodeModalOpen(false)}
            className="rounded-md border border-[#CBD5E1] px-4 py-2 text-xs font-medium text-[#334155]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={launchingCode}
            className="rounded-md bg-[#1E40AF] px-4 py-2 text-xs font-medium text-white hover:bg-[#1E3A8A] disabled:opacity-60"
          >
            {launchingCode ? "Opening..." : "Open Test"}
          </button>
        </div>
      </form>
    </div>
  );

  // Candidates can take an assessment directly from any PC without admin sign-in.
  if (
    view === "candidate-test" &&
    (remoteCandidateSession || selectedAssessment)
  ) {
    const activeAssessment = remoteCandidateSession
      ? remoteCandidateSession.assessment
      : selectedAssessment!;
    const activeQuestions = remoteCandidateSession
      ? remoteCandidateSession.questions
      : state.questions;
    const activeCompany = remoteCandidateSession
      ? remoteCandidateSession.companyName
      : state.companyName;

    return (
      <CandidateTestView
        assessment={activeAssessment}
        allQuestions={activeQuestions}
        companyName={activeCompany}
        isRemote={Boolean(remoteCandidateSession)}
        tenantId={remoteCandidateSession?.tenantId}
        onExit={() => {
          setRemoteCandidateSession(null);
          if (adminUser) {
            navigateTo("assessment-detail", activeAssessment.id);
          } else {
            window.history.replaceState(null, "", window.location.pathname);
            setSelectedAssessmentId(null);
            setView("assessments");
          }
        }}
        onSubmitComplete={handleSubmissionComplete}
      />
    );
  }

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F4F6F9] text-sm text-[#64748B]">
        Loading RoundCraft...
      </div>
    );
  }

  if (!adminUser) {
    return (
      <>
        <AuthGateView
          isConfigured={authConfigured}
          envManaged={authEnvManaged}
          defaultCompanyName={state.companyName}
          sessionNotice={sessionNotice}
          onAuthenticated={handleAuthenticated}
          onOpenCandidateCode={() => {
            setAccessCodeError("");
            setCodeModalOpen(true);
          }}
          onCandidateJoin={handleCandidateJoin}
        />
        {launchByCodeModal}
      </>
    );
  }

  const navItems: {
    id: WorkspaceView;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    count?: number;
  }[] = [
    {
      id: "assessments",
      label: "Assessments",
      icon: ClipboardList,
      count: state.assessments.length,
    },
    { id: "generator", label: "Generate Questions", icon: Wand2 },
    {
      id: "bank",
      label: "Question Bank",
      icon: BookOpen,
      count: state.questions.length,
    },
    {
      id: "results",
      label: "Results",
      icon: BarChart3,
      count: state.submissions.length,
    },
  ];

  const pageTitle =
    view === "assessments"
      ? "Assessments"
      : view === "assessment-detail" && selectedAssessment
      ? selectedAssessment.title
      : view === "generator"
      ? "Generate Questions"
      : view === "bank"
      ? "Question Bank"
      : "Results";

  const pageSubtitle =
    view === "assessments"
      ? "Manage hiring rounds, pass thresholds, and candidate sessions."
      : view === "assessment-detail"
      ? "Configure questions, scoring rules, and review completed submissions."
      : view === "generator"
      ? "Build requirement-matched aptitude questions and verify before saving."
      : view === "bank"
      ? "Maintain reusable custom and generated questions across all roles."
      : "Review candidate scores, section accuracy, and grading overrides.";

  return (
    <div className="flex min-h-screen bg-[#F4F6F9] text-[#0F172A]">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 flex-col bg-[#0B1220] text-[#F1F5F9] lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-[#1A2538] px-5">
          <svg
            width="28"
            height="28"
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
            className="shrink-0"
          >
            <rect width="28" height="28" rx="6" fill="#1E40AF" />
            <path
              d="M8.5 9.5H15C17.2091 9.5 19 11.2909 19 13.5C19 15.7091 17.2091 17.5 15 17.5H11.5V20.5"
              stroke="white"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="19" cy="19.5" r="2" fill="#93C5FD" />
          </svg>
          <span className="font-display text-[17px] font-semibold tracking-[-0.02em] text-white whitespace-nowrap shrink-0">
            RoundCraft
          </span>
        </div>

        <div className="shrink-0 px-5 pt-6 pb-2 text-[11px] font-medium tracking-wide text-[#7E8EA8]">
          Workspace
        </div>

        <nav
          className="flex-1 overflow-y-auto space-y-0.5 px-3 pb-3"
          aria-label="Workspace navigation"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              view === item.id ||
              (item.id === "assessments" && view === "assessment-detail");
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`flex w-full items-center justify-between gap-2.5 rounded-md px-3 py-2.5 text-left text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? "bg-[#1A2842] text-white shadow-[inset_0_0_0_1px_rgba(147,197,253,0.18)]"
                    : "text-[#A7B4C9] hover:bg-[#141E33] hover:text-white"
                }`}
              >
                <span className="inline-flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? "text-[#93C5FD]" : "text-[#7E8EA8]"
                    }`}
                  />
                  {item.label}
                </span>
                {typeof item.count === "number" && (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      active ? "text-[#BFDBFE]" : "text-[#6B7C96]"
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="space-y-4 border-t border-[#1A2538] p-4">
          <button
            type="button"
            onClick={() => {
              setAccessCodeError("");
              setCodeModalOpen(true);
            }}
            className="flex w-full items-center justify-center gap-2 rounded-md border border-[#26344D] bg-[#131D30] px-3 py-2.5 text-xs font-medium text-[#E2E8F0] hover:border-[#3A4E70] hover:bg-[#1A2842] transition-colors whitespace-nowrap shrink-0"
          >
            <KeyRound className="h-3.5 w-3.5 shrink-0 text-[#93C5FD]" />
            Launch by Code
          </button>

          <div className="flex items-center gap-3 pt-1">
            {!avatarError ? (
              <img
                src={HIRING_LEAD_AVATAR_URL}
                alt="Company admin profile"
                referrerPolicy="no-referrer"
                onError={() => setAvatarError(true)}
                className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-white/15"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1E2D47] text-xs font-semibold text-[#E2E8F0]">
                {state.companyName.slice(0, 2).toUpperCase()}
              </div>
            )}
            <button
              type="button"
              onClick={() => setAccountModalOpen(true)}
              className="min-w-0 flex-1 text-left hover:opacity-90"
            >
              <div className="truncate text-xs font-semibold text-[#F8FAFC]">
                {state.companyName}
              </div>
              <div className="truncate text-[11px] text-[#7E8EA8]">
                {adminUser.email}
              </div>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setAccountModalOpen(true)}
              className="flex items-center justify-center gap-1.5 rounded-md border border-[#1E2B42] px-2.5 py-2 text-[11px] font-medium text-[#CBD5E1] hover:bg-[#141E33] hover:text-white transition-colors whitespace-nowrap"
            >
              <Settings className="h-3.5 w-3.5 shrink-0" />
              Account
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="flex items-center justify-center gap-1.5 rounded-md border border-[#1E2B42] px-2.5 py-2 text-[11px] font-medium text-[#CBD5E1] hover:bg-[#141E33] hover:text-white transition-colors whitespace-nowrap"
            >
              <LogOut className="h-3.5 w-3.5 shrink-0" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex bg-[#0B1220]/60 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileNavOpen(false)}
        >
          <aside
            className="flex h-full w-64 flex-col bg-[#0B1220] text-[#F1F5F9]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-14 items-center justify-between border-b border-[#1A2538] px-4">
              <span className="font-display text-base font-semibold text-white">
                RoundCraft
              </span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-md text-[#94A3B8] hover:text-white"
                aria-label="Close navigation menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active =
                  view === item.id ||
                  (item.id === "assessments" && view === "assessment-detail");
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`flex w-full items-center justify-between rounded-md px-3 py-2.5 text-sm font-medium ${
                      active
                        ? "bg-[#1A2842] text-white"
                        : "text-[#A7B4C9] hover:bg-[#141E33] hover:text-white"
                    }`}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Icon className="h-4 w-4 shrink-0" />
                      {item.label}
                    </span>
                    {typeof item.count === "number" && (
                      <span className="font-mono text-xs tabular-nums text-[#7E8EA8]">
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="space-y-2.5 border-t border-[#1A2538] p-4">
              <button
                type="button"
                onClick={() => {
                  setMobileNavOpen(false);
                  setAccessCodeError("");
                  setCodeModalOpen(true);
                }}
                className="flex w-full items-center justify-center gap-2 rounded-md border border-[#26344D] bg-[#131D30] px-3 py-2.5 text-xs font-medium text-[#E2E8F0]"
              >
                <KeyRound className="h-3.5 w-3.5 text-[#93C5FD]" />
                Launch by Code
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMobileNavOpen(false);
                    setAccountModalOpen(true);
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-md border border-[#1E2B42] px-2.5 py-2 text-[11px] font-medium text-[#CBD5E1]"
                >
                  <Settings className="h-3.5 w-3.5" />
                  Account
                </button>
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="flex items-center justify-center gap-1.5 rounded-md border border-[#1E2B42] px-2.5 py-2 text-[11px] font-medium text-[#CBD5E1]"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign Out
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b border-[#E2E7EF] bg-white/95 backdrop-blur-sm px-4 sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[#475569] hover:bg-[#F1F5F9] lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex min-w-0 items-center gap-2">
                <span className="hidden text-xs font-medium text-[#64748B] sm:inline whitespace-nowrap shrink-0">
                  {state.companyName}
                </span>
                <span
                  className="hidden text-[#CBD5E1] sm:inline text-xs"
                  aria-hidden="true"
                >
                  /
                </span>
                <h1 className="truncate font-display text-sm font-semibold tracking-[-0.015em] text-[#0F172A] sm:text-base">
                  {pageTitle}
                </h1>
              </div>
              <p className="hidden truncate text-xs text-[#64748B] md:block">
                {pageSubtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {view === "assessments" && (
              <button
                type="button"
                onClick={() => {
                  setEditingAssessment(null);
                  setAssessmentModalOpen(true);
                }}
                className="btn-primary inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                New Round
              </button>
            )}
            {view === "bank" && (
              <button
                type="button"
                onClick={() => {
                  setEditingQuestion(null);
                  setQuestionModalDefaultRoundId(undefined);
                  setQuestionModalOpen(true);
                }}
                className="btn-primary inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0"
              >
                <Plus className="h-3.5 w-3.5" />
                Custom Question
              </button>
            )}
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {view === "assessments" && (
            <AssessmentsView
              assessments={state.assessments}
              questions={state.questions}
              submissions={state.submissions}
              tenantId={workspaceTenantId}
              onCreateNew={() => {
                setEditingAssessment(null);
                setAssessmentModalOpen(true);
              }}
              onOpenDetail={(id) => navigateTo("assessment-detail", id)}
              onStartPreview={(id) => {
                setSelectedAssessmentId(id);
                setView("candidate-test");
              }}
              onDuplicate={handleDuplicateAssessment}
              onDelete={(id) => {
                const target = state.assessments.find((a) => a.id === id);
                if (target) setPendingDeleteAssessment(target);
              }}
              onOpenGenerator={() => navigateTo("generator")}
              onCopyLink={(assessment) =>
                showToast(`Copied candidate link for "${assessment.title}".`)
              }
            />
          )}

          {view === "assessment-detail" && selectedAssessment && (
            <AssessmentDetailView
              assessment={selectedAssessment}
              allQuestions={state.questions}
              submissions={state.submissions}
              onBack={() => navigateTo("assessments")}
              onUpdateAssessment={(next) =>
                setState((prev) => ({
                  ...prev,
                  assessments: prev.assessments.map((a) =>
                    a.id === next.id ? next : a
                  ),
                }))
              }
              onEditSettings={() => {
                setEditingAssessment(selectedAssessment);
                setAssessmentModalOpen(true);
              }}
              onStartPreview={() => setView("candidate-test")}
              onCreateCustomForRound={() => {
                setEditingQuestion(null);
                setQuestionModalDefaultRoundId(selectedAssessment.id);
                setQuestionModalOpen(true);
              }}
              onGenerateForRound={() => {
                setGeneratorTargetRoundId(selectedAssessment.id);
                setView("generator");
              }}
              onEditQuestion={(q) => {
                setEditingQuestion(q);
                setQuestionModalDefaultRoundId(undefined);
                setQuestionModalOpen(true);
              }}
              onInspectSubmission={(sub) => setInspectingSubmissionId(sub.id)}
              onSyncNow={() => void handleManualSync()}
              syncing={syncingWorkspace}
              lastSyncedLabel={lastSyncedLabel}
              tenantId={workspaceTenantId}
            />
          )}

          {view === "generator" && (
            <GeneratorView
              assessments={state.assessments}
              defaultTargetAssessmentId={generatorTargetRoundId}
              onCommitQuestions={handleCommitBatchQuestions}
            />
          )}

          {view === "bank" && (
            <QuestionBankView
              questions={state.questions}
              assessments={state.assessments}
              onCreateCustom={() => {
                setEditingQuestion(null);
                setQuestionModalDefaultRoundId(undefined);
                setQuestionModalOpen(true);
              }}
              onEdit={(q) => {
                setEditingQuestion(q);
                setQuestionModalDefaultRoundId(undefined);
                setQuestionModalOpen(true);
              }}
              onDuplicate={handleDuplicateQuestion}
              onDeleteMany={handleDeleteQuestions}
              onAssignManyToAssessment={handleAssignManyToAssessment}
              onOpenBulkImport={() => setBulkImportOpen(true)}
              onOpenGenerator={() => navigateTo("generator")}
            />
          )}

          {view === "results" && (
            <ResultsView
              assessments={state.assessments}
              submissions={state.submissions}
              onInspect={(sub) => setInspectingSubmissionId(sub.id)}
            />
          )}
        </main>
      </div>

      {/* Modals & Drawers */}
      <QuestionModal
        open={questionModalOpen}
        editingQuestion={editingQuestion}
        assessments={state.assessments}
        defaultAssessmentId={questionModalDefaultRoundId}
        onClose={() => {
          setQuestionModalOpen(false);
          setEditingQuestion(null);
        }}
        onSave={handleSaveQuestion}
      />

      <BulkImportModal
        open={bulkImportOpen}
        assessments={state.assessments}
        onClose={() => setBulkImportOpen(false)}
        onImport={handleCommitBatchQuestions}
      />

      <AssessmentFormModal
        open={assessmentModalOpen}
        editingAssessment={editingAssessment}
        onClose={() => {
          setAssessmentModalOpen(false);
          setEditingAssessment(null);
        }}
        onSave={handleSaveAssessment}
      />

      <SubmissionDetailModal
        key={inspectingSubmission?.id ?? "none"}
        submission={inspectingSubmission}
        onClose={() => setInspectingSubmissionId(null)}
        onToggleOverride={handleToggleShortAnswerOverride}
        onUpdateNote={handleUpdateSubmissionNote}
      />

      {/* Delete Assessment Confirmation */}
      {pendingDeleteAssessment && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPendingDeleteAssessment(null)}
        >
          <div
            className="w-full max-w-md rounded-lg border border-[#E2E8F0] bg-white p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-semibold text-[#0F172A]">
              Delete assessment round?
            </h3>
            <p className="text-sm text-[#475569]">
              "{pendingDeleteAssessment.title}" will be removed. Questions stay safe in your Question Bank and past candidate submissions remain in Results.
            </p>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setPendingDeleteAssessment(null)}
                className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-medium text-[#334155] hover:bg-[#F1F5F9]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteAssessment}
                className="rounded-md bg-[#B91C1C] px-4 py-2 text-sm font-medium text-white hover:bg-[#991B1B]"
              >
                Delete Round
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Account Modal */}
      <AccountModal
        open={accountModalOpen}
        user={adminUser}
        onClose={() => setAccountModalOpen(false)}
        onSessionUpdated={(token, updatedUser, notice) => {
          setAuthToken(token);
          setAdminUser(updatedUser);
          setState((prev) => ({ ...prev, companyName: updatedUser.companyName }));
          showToast(notice);
        }}
      />

      {/* Launch by Code Modal */}
      {launchByCodeModal}

      {/* Subtle Toast */}
      {toast && (
        <div
          role="status"
          className="no-print fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 rounded-md border border-[#0F172A]/10 bg-[#0F172A] px-4 py-2.5 text-xs font-medium text-white shadow-md"
        >
          <Check className="h-3.5 w-3.5 text-[#4ADE80]" />
          {toast}
        </div>
      )}
    </div>
  );
}
