import React, { useMemo, useState } from "react";
import {
  Check,
  Copy,
  Link2,
  Play,
  Plus,
  Search,
  Trash2,
  ArrowRight,
  Wand2,
} from "lucide-react";
import {
  ASSESSMENT_BANNER_URL,
  type Assessment,
  type AssessmentStatus,
  type Question,
  type Submission,
} from "../types";
import { formatShortDate } from "../lib/storage";

interface AssessmentsViewProps {
  assessments: Assessment[];
  questions: Question[];
  submissions: Submission[];
  tenantId?: string;
  onCreateNew: () => void;
  onOpenDetail: (assessmentId: string) => void;
  onStartPreview: (assessmentId: string) => void;
  onDuplicate: (assessmentId: string) => void;
  onDelete: (assessmentId: string) => void;
  onOpenGenerator: () => void;
  onCopyLink?: (assessment: Assessment, shareUrl: string) => void;
}

export function AssessmentsView({
  assessments,
  questions,
  submissions,
  tenantId = "",
  onCreateNew,
  onOpenDetail,
  onStartPreview,
  onDuplicate,
  onDelete,
  onOpenGenerator,
  onCopyLink,
}: AssessmentsViewProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | AssessmentStatus>("all");
  const [bannerError, setBannerError] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const publicBaseUrl = useMemo(() => {
    const raw = window.location.href.split("#")[0].split("?")[0];
    return raw.replace("https://ais-dev-", "https://ais-pre-");
  }, []);

  const handleCopyRoundLink = (assessment: Assessment) => {
    const query = tenantId ? `?t=${encodeURIComponent(tenantId)}` : "";
    const shareUrl = `${publicBaseUrl}#/take/${assessment.id}${query}`;
    navigator.clipboard?.writeText(shareUrl).catch(() => {});
    setCopiedId(assessment.id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === assessment.id ? null : prev));
    }, 1800);
    onCopyLink?.(assessment, shareUrl);
  };

  const questionMap = useMemo(() => {
    const map = new Map<string, Question>();
    for (const q of questions) map.set(q.id, q);
    return map;
  }, [questions]);

  const stats = useMemo(() => {
    const totalRounds = assessments.length;
    const activeRounds = assessments.filter((a) => a.status === "active").length;
    const totalQuestions = questions.length;
    const customQuestions = questions.filter((q) => q.source === "custom").length;
    const totalSubmissions = submissions.length;
    const avgPassRate =
      totalSubmissions > 0
        ? Math.round(
            (submissions.filter((s) => s.passed).length / totalSubmissions) * 100
          )
        : 0;
    return {
      totalRounds,
      activeRounds,
      totalQuestions,
      customQuestions,
      totalSubmissions,
      avgPassRate,
    };
  }, [assessments, questions, submissions]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return assessments.filter((a) => {
      if (statusFilter !== "all" && a.status !== statusFilter) return false;
      if (!needle) return true;
      return (
        a.title.toLowerCase().includes(needle) ||
        a.role.toLowerCase().includes(needle) ||
        a.department.toLowerCase().includes(needle) ||
        a.code.toLowerCase().includes(needle)
      );
    });
  }, [assessments, search, statusFilter]);

  return (
    <div className="space-y-7">
      {/* Executive Welcome Split */}
      <section className="sheet overflow-hidden rounded-xl grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="flex flex-col justify-between p-6 sm:p-7 lg:col-span-7">
          <div>
            <p className="text-xs font-medium text-[#1E40AF]">
              Hiring Assessment Suite
            </p>
            <h2 className="mt-2 font-display text-2xl font-semibold tracking-[-0.025em] text-[#0F172A] text-balance sm:text-[26px]">
              Design structured aptitude rounds for every role
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#475569]">
              Generate requirement-matched questions, add your own custom items, configure negative marking and pass thresholds, and launch timed candidate assessments.
            </p>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onCreateNew}
              className="btn-primary inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Create Aptitude Round
            </button>
            <button
              type="button"
              onClick={onOpenGenerator}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-xs font-medium whitespace-nowrap shrink-0"
            >
              <Wand2 className="h-3.5 w-3.5 text-[#1E40AF]" />
              Generate Questions
            </button>
          </div>
        </div>

        <div className="relative hidden min-h-[188px] overflow-hidden bg-[#0B1220] lg:block lg:col-span-5">
          {!bannerError ? (
            <img
              src={ASSESSMENT_BANNER_URL}
              alt="Clean modern corporate assessment workspace"
              referrerPolicy="no-referrer"
              onError={() => setBannerError(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-[#0B1220] via-[#172540] to-[#1E40AF]" />
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0B1220]/30 via-transparent to-transparent" />
        </div>
      </section>

      {/* Executive KPI Strip */}
      <div className="sheet grid grid-cols-2 rounded-xl divide-y sm:divide-y-0 sm:divide-x divide-[#E2E7EF] lg:grid-cols-4">
        <div className="px-6 py-5">
          <div className="text-xs font-medium text-[#64748B]">
            Aptitude Rounds
          </div>
          <div className="mt-1.5 font-display text-[28px] font-semibold leading-none tracking-[-0.025em] tabular-nums text-[#0F172A]">
            {stats.totalRounds}
          </div>
          <div className="mt-2 text-xs text-[#64748B]">
            {stats.activeRounds} currently active
          </div>
        </div>
        <div className="px-6 py-5">
          <div className="text-xs font-medium text-[#64748B]">
            Question Library
          </div>
          <div className="mt-1.5 font-display text-[28px] font-semibold leading-none tracking-[-0.025em] tabular-nums text-[#0F172A]">
            {stats.totalQuestions}
          </div>
          <div className="mt-2 text-xs text-[#64748B]">
            {stats.customQuestions} custom defined
          </div>
        </div>
        <div className="px-6 py-5">
          <div className="text-xs font-medium text-[#64748B]">
            Candidate Attempts
          </div>
          <div className="mt-1.5 font-display text-[28px] font-semibold leading-none tracking-[-0.025em] tabular-nums text-[#0F172A]">
            {stats.totalSubmissions}
          </div>
          <div className="mt-2 text-xs text-[#64748B]">
            Evaluated submissions
          </div>
        </div>
        <div className="px-6 py-5">
          <div className="text-xs font-medium text-[#64748B]">Pass Rate</div>
          <div className="mt-1.5 font-display text-[28px] font-semibold leading-none tracking-[-0.025em] tabular-nums text-[#0F172A]">
            {stats.totalSubmissions > 0 ? `${stats.avgPassRate}%` : "—"}
          </div>
          <div className="mt-2 text-xs text-[#64748B]">
            Meets round threshold
          </div>
        </div>
      </div>

      {/* Assessment Directory */}
      <section className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex rounded-lg border border-[#E2E7EF] bg-[#EAEEF5] p-1 self-start">
            {(
              [
                { id: "all", label: "All Rounds" },
                { id: "active", label: "Active" },
                { id: "draft", label: "Draft" },
                { id: "archived", label: "Archived" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-all ${
                  statusFilter === tab.id
                    ? "bg-white text-[#0F172A] shadow-[0_1px_2px_rgba(15,23,42,0.06)]"
                    : "text-[#475569] hover:text-[#0F172A]"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search rounds, roles, codes..."
              aria-label="Search assessments"
              className="field-input h-9.5 w-full rounded-md pl-9 pr-3 text-sm placeholder:text-[#94A3B8]"
            />
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="sheet rounded-xl border-dashed border-[#CBD5E1] px-6 py-14 text-center">
            <h3 className="text-base font-semibold text-[#0F172A]">
              {assessments.length === 0
                ? "Create your first aptitude round"
                : "No rounds match your filter"}
            </h3>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-[#64748B]">
              {assessments.length === 0
                ? "Set role requirements, time limits, and passing thresholds, then populate the round with generated or custom questions."
                : "Try adjusting your search query or switching to All Rounds."}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              {assessments.length === 0 ? (
                <>
                  <button
                    type="button"
                    onClick={onCreateNew}
                    className="btn-primary inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-4 w-4" />
                    New Aptitude Round
                  </button>
                  <button
                    type="button"
                    onClick={onOpenGenerator}
                    className="btn-secondary rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0"
                  >
                    Generate Questions
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setStatusFilter("all");
                  }}
                  className="btn-secondary rounded-md px-4 py-2 text-sm font-medium"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="sheet overflow-hidden rounded-xl divide-y divide-[#E2E7EF]">
            {filtered.map((assessment) => {
              const assignedQuestions = assessment.questionIds
                .map((id) => questionMap.get(id))
                .filter((q): q is Question => Boolean(q));
              const totalMarks = assignedQuestions.reduce(
                (sum, q) => sum + q.marks,
                0
              );
              const roundSubs = submissions.filter(
                (s) => s.assessmentId === assessment.id
              );
              const statusLabel =
                assessment.status === "active"
                  ? "Active"
                  : assessment.status === "draft"
                  ? "Draft"
                  : "Archived";
              const statusColor =
                assessment.status === "active"
                  ? "text-[#15803D]"
                  : assessment.status === "draft"
                  ? "text-[#B45309]"
                  : "text-[#64748B]";

              return (
                <div
                  key={assessment.id}
                  className="flex flex-col gap-4 px-6 py-5 hover:bg-[#F8FAFC] transition-colors lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#64748B]">
                      <span className={`font-semibold ${statusColor}`}>
                        {statusLabel}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[#334155]">
                        {assessment.code}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{assessment.department}</span>
                      <span aria-hidden="true">·</span>
                      <span>{assessment.experienceLevel}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenDetail(assessment.id)}
                      className="mt-1 block text-left font-display text-[17px] font-semibold tracking-[-0.015em] text-[#0F172A] hover:text-[#1E40AF] transition-colors"
                    >
                      {assessment.title}
                    </button>

                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#475569] tabular-nums">
                      <span>{assignedQuestions.length} questions</span>
                      <span aria-hidden="true">·</span>
                      <span>{totalMarks} pts</span>
                      <span aria-hidden="true">·</span>
                      <span>{assessment.durationMinutes} min</span>
                      <span aria-hidden="true">·</span>
                      <span>Pass {assessment.passingPercentage}%</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {roundSubs.length} submission
                        {roundSubs.length === 1 ? "" : "s"}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="text-[#64748B]">
                        Updated {formatShortDate(assessment.updatedAt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopyRoundLink(assessment)}
                      disabled={assignedQuestions.length === 0 || assessment.status === "archived"}
                      title={
                        assessment.status === "archived"
                          ? "Closed rounds cannot be shared"
                          : assignedQuestions.length === 0
                          ? "Add at least one question before copying the link"
                          : `Copy candidate exam link for ${assessment.title}`
                      }
                      className="btn-secondary inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {copiedId === assessment.id ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-[#15803D]" />
                          Copied Link
                        </>
                      ) : (
                        <>
                          <Link2 className="h-3.5 w-3.5 text-[#1E40AF]" />
                          Copy Link
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartPreview(assessment.id)}
                      disabled={assignedQuestions.length === 0}
                      title={
                        assignedQuestions.length === 0
                          ? "Add at least one question before launching the test"
                          : "Open candidate test runner"
                      }
                      className="btn-secondary inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Preview Test
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenDetail(assessment.id)}
                      className="btn-primary inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-xs font-medium whitespace-nowrap shrink-0"
                    >
                      Manage Round
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicate(assessment.id)}
                      aria-label={`Duplicate ${assessment.title}`}
                      title="Duplicate round"
                      className="flex h-9 w-9 items-center justify-center rounded-md border border-[#E2E7EF] bg-white text-[#64748B] hover:border-[#CBD5E1] hover:bg-[#F8FAFC] hover:text-[#0F172A] transition-colors"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDelete(assessment.id)}
                      aria-label={`Delete ${assessment.title}`}
                      title="Delete round"
                      className="flex h-9 w-9 items-center justify-center rounded-md border border-[#E2E7EF] bg-white text-[#64748B] hover:border-[#FECACA] hover:bg-[#FEF2F2] hover:text-[#B91C1C] transition-colors"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
