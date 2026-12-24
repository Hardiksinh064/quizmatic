import React, { useMemo, useState } from "react";
import { Download, Search } from "lucide-react";
import type { Assessment, Submission } from "../types";
import {
  exportSubmissionsCsv,
  formatDuration,
  formatShortDate,
} from "../lib/storage";

interface ResultsViewProps {
  assessments: Assessment[];
  submissions: Submission[];
  onInspect: (submission: Submission) => void;
}

export function ResultsView({
  assessments,
  submissions,
  onInspect,
}: ResultsViewProps) {
  const [search, setSearch] = useState("");
  const [assessmentFilter, setAssessmentFilter] = useState("all");
  const [outcomeFilter, setOutcomeFilter] = useState<
    "all" | "passed" | "below"
  >("all");

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return [...submissions]
      .sort(
        (a, b) =>
          new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime()
      )
      .filter((s) => {
        if (assessmentFilter !== "all" && s.assessmentId !== assessmentFilter)
          return false;
        if (outcomeFilter === "passed" && !s.passed) return false;
        if (outcomeFilter === "below" && s.passed) return false;
        if (!needle) return true;
        return (
          s.candidateName.toLowerCase().includes(needle) ||
          s.candidateEmail.toLowerCase().includes(needle) ||
          s.assessmentTitle.toLowerCase().includes(needle)
        );
      });
  }, [submissions, search, assessmentFilter, outcomeFilter]);

  const summary = useMemo(() => {
    const count = filtered.length;
    if (count === 0) return { avgPct: 0, passed: 0, passRate: 0 };
    const passed = filtered.filter((s) => s.passed).length;
    const avgPct =
      filtered.reduce((acc, s) => acc + s.percentage, 0) / count;
    return {
      avgPct: Number(avgPct.toFixed(1)),
      passed,
      passRate: Math.round((passed / count) * 100),
    };
  }, [filtered]);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 divide-y rounded-lg border border-[#E2E8F0] bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0 divide-[#E2E8F0]">
        <div className="px-5 py-4">
          <div className="text-xs font-medium text-[#64748B]">
            Filtered Submissions
          </div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
            {filtered.length}
          </div>
        </div>
        <div className="px-5 py-4">
          <div className="text-xs font-medium text-[#64748B]">Average Score</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
            {filtered.length > 0 ? `${summary.avgPct}%` : "—"}
          </div>
        </div>
        <div className="px-5 py-4">
          <div className="text-xs font-medium text-[#64748B]">Pass Rate</div>
          <div className="mt-1 font-mono text-2xl font-semibold tabular-nums text-[#0F172A]">
            {filtered.length > 0
              ? `${summary.passRate}% (${summary.passed}/${filtered.length})`
              : "—"}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="grid flex-1 grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search candidates..."
              aria-label="Search candidate results"
              className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E40AF] focus:outline-none"
            />
          </div>
          <select
            value={assessmentFilter}
            onChange={(e) => setAssessmentFilter(e.target.value)}
            aria-label="Filter by assessment round"
            className="h-10 rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
          >
            <option value="all">All Rounds</option>
            {assessments.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title}
              </option>
            ))}
          </select>
          <select
            value={outcomeFilter}
            onChange={(e) =>
              setOutcomeFilter(e.target.value as "all" | "passed" | "below")
            }
            aria-label="Filter by pass status"
            className="h-10 rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
          >
            <option value="all">All Outcomes</option>
            <option value="passed">Passed</option>
            <option value="below">Below Threshold</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() =>
            exportSubmissionsCsv(filtered, "roundcraft_candidate_results.csv")
          }
          disabled={filtered.length === 0}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-4 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-50 whitespace-nowrap shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          Export CSV
        </button>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-white px-6 py-14 text-center">
          <h3 className="text-base font-semibold text-[#0F172A]">
            No matching results
          </h3>
          <p className="mx-auto mt-1 max-w-md text-sm text-[#64748B]">
            Run a candidate preview from any assessment round or relax your current filters to view submissions.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-[#E2E8F0] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#64748B]">
              <tr>
                <th className="px-4 py-3">Candidate</th>
                <th className="px-4 py-3">Assessment Round</th>
                <th className="px-4 py-3 text-right">Score</th>
                <th className="px-4 py-3 text-right">Time</th>
                <th className="px-4 py-3 text-right">Tabs</th>
                <th className="px-4 py-3">Outcome</th>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {filtered.map((sub) => (
                <tr
                  key={sub.id}
                  className="hover:bg-[#F8FAFC] transition-colors"
                >
                  <td className="px-4 py-3.5">
                    <div className="font-medium text-[#0F172A]">
                      {sub.candidateName}
                    </div>
                    <div className="text-xs text-[#64748B]">
                      {sub.candidateEmail || "—"}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-[#334155]">
                    <div className="max-w-xs truncate font-medium">
                      {sub.assessmentTitle}
                    </div>
                    <div className="text-xs text-[#64748B]">
                      {sub.assessmentRole}
                    </div>
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#0F172A] whitespace-nowrap">
                    {sub.totalMarks}/{sub.maxMarks} ({sub.percentage}%)
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#475569] whitespace-nowrap">
                    {formatDuration(sub.timeSpentSeconds)}
                  </td>
                  <td
                    className={`px-4 py-3.5 text-right font-mono tabular-nums ${
                      sub.tabSwitchCount > 0
                        ? "text-[#B45309] font-medium"
                        : "text-[#64748B]"
                    }`}
                  >
                    {sub.tabSwitchCount}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <div
                      className={`text-xs font-medium ${
                        sub.passed ? "text-[#15803D]" : "text-[#B91C1C]"
                      }`}
                    >
                      {sub.passed ? "Passed" : "Below threshold"}
                    </div>
                    {sub.autoSubmittedReason && (
                      <div className="mt-0.5 text-[11px] text-[#B45309]">
                        Auto-submitted
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-xs text-[#64748B] whitespace-nowrap">
                    {formatShortDate(sub.submittedAt)}
                  </td>
                  <td className="px-4 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => onInspect(sub)}
                      className="text-xs font-medium text-[#1E40AF] hover:underline whitespace-nowrap shrink-0"
                    >
                      Inspect
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
