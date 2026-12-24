import React, { useState } from "react";
import { Check, Minus, X } from "lucide-react";
import type { Submission } from "../types";
import { formatDuration, formatShortDate } from "../lib/storage";

interface SubmissionDetailModalProps {
  submission: Submission | null;
  onClose: () => void;
  onToggleOverride: (submissionId: string, questionId: string) => void;
  onUpdateNote: (submissionId: string, note: string) => void;
}

export function SubmissionDetailModal({
  submission,
  onClose,
  onToggleOverride,
  onUpdateNote,
}: SubmissionDetailModalProps) {
  const [noteDraft, setNoteDraft] = useState(submission?.reviewerNote ?? "");

  if (!submission) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/40"
      role="dialog"
      aria-modal="true"
      aria-labelledby="submission-modal-title"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-3xl flex-col border-l border-[#E2E8F0] bg-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#E2E8F0] px-6 py-4">
          <div className="min-w-0">
            <h2
              id="submission-modal-title"
              className="truncate text-lg font-semibold text-[#0F172A]"
            >
              {submission.candidateName}
            </h2>
            <p className="mt-0.5 text-xs text-[#64748B]">
              {submission.candidateEmail || "No email provided"} ·{" "}
              {submission.assessmentTitle} ·{" "}
              {formatShortDate(submission.submittedAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            aria-label="Close submission detail"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          <div className="grid grid-cols-2 gap-4 border-b border-[#E2E8F0] pb-5 sm:grid-cols-4">
            <div>
              <div className="text-xs text-[#64748B]">Score</div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#0F172A]">
                {submission.totalMarks} / {submission.maxMarks}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#64748B]">Percentage</div>
              <div
                className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
                  submission.passed ? "text-[#15803D]" : "text-[#B91C1C]"
                }`}
              >
                {submission.percentage}%
              </div>
              <div className="text-xs text-[#64748B]">
                {submission.passed ? "Passed" : "Below threshold"} (
                {submission.passingPercentage}%)
              </div>
            </div>
            <div>
              <div className="text-xs text-[#64748B]">Time Taken</div>
              <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-[#0F172A]">
                {formatDuration(submission.timeSpentSeconds)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#64748B]">Tab Switches</div>
              <div
                className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
                  submission.tabSwitchCount > 0
                    ? "text-[#B45309]"
                    : "text-[#0F172A]"
                }`}
              >
                {submission.tabSwitchCount}
              </div>
              <div className="text-xs text-[#64748B]">
                {submission.tabSwitchCount === 0
                  ? "Focus maintained"
                  : "Left test window"}
              </div>
            </div>
          </div>

          <div>
            <h3 className="mb-3 text-sm font-semibold text-[#0F172A]">
              Section Performance
            </h3>
            <div className="space-y-3">
              {submission.sections.map((section) => {
                const pct =
                  section.maxMarks > 0
                    ? Math.round((section.earnedMarks / section.maxMarks) * 100)
                    : 0;
                return (
                  <div key={section.category}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-medium text-[#0F172A]">
                        {section.category}
                      </span>
                      <span className="font-mono tabular-nums text-[#475569]">
                        {section.earnedMarks}/{section.maxMarks} pts ({pct}%) ·{" "}
                        {section.correct}/{section.totalQuestions} right
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                      <div
                        className="h-full rounded-full bg-[#1E40AF] transition-all"
                        style={{ width: `${Math.max(0, Math.min(100, pct))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div>
            <h3 className="mb-3 text-sm font-semibold text-[#0F172A]">
              Reviewer Note
            </h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="Add hiring panel feedback or short-answer grading note..."
                className="h-10 flex-1 rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E40AF] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => onUpdateNote(submission.id, noteDraft)}
                className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] whitespace-nowrap shrink-0"
              >
                Save Note
              </button>
            </div>
          </div>

          <div>
            <h3 className="mb-2 text-sm font-semibold text-[#0F172A]">
              Answer Sheet Breakdown
            </h3>
            <div className="divide-y divide-[#E2E8F0] border-t border-[#E2E8F0]">
              {submission.items.map((item, idx) => (
                <div key={item.questionId} className="py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-[#64748B]">
                      Q{idx + 1} · {item.category} · {item.difficulty}
                    </span>
                    <div className="flex items-center gap-3">
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          item.status === "correct"
                            ? "text-[#15803D]"
                            : item.status === "incorrect"
                            ? "text-[#B91C1C]"
                            : "text-[#64748B]"
                        }`}
                      >
                        {item.status === "correct" ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : item.status === "incorrect" ? (
                          <X className="h-3.5 w-3.5" />
                        ) : (
                          <Minus className="h-3.5 w-3.5" />
                        )}
                        {item.status === "correct"
                          ? "Correct"
                          : item.status === "incorrect"
                          ? "Incorrect"
                          : "Unanswered"}
                      </span>
                      <span className="font-mono tabular-nums text-[#0F172A]">
                        {item.awardedMarks > 0 ? "+" : ""}
                        {item.awardedMarks} / {item.maxMarks}
                      </span>
                      {item.type === "short" && (
                        <button
                          type="button"
                          onClick={() =>
                            onToggleOverride(submission.id, item.questionId)
                          }
                          className="text-xs font-medium text-[#1E40AF] hover:underline whitespace-nowrap shrink-0"
                        >
                          {item.status === "correct"
                            ? "Mark wrong"
                            : "Mark correct"}
                        </button>
                      )}
                    </div>
                  </div>

                  <p className="mt-2 whitespace-pre-line text-sm font-medium leading-relaxed text-[#0F172A]">
                    {item.prompt}
                  </p>

                  {item.type === "short" ? (
                    <div className="mt-2.5 grid grid-cols-1 gap-2 text-xs sm:grid-cols-2">
                      <div className="rounded bg-[#F8FAFC] px-3 py-2 text-[#334155]">
                        <span className="font-medium text-[#64748B]">
                          Candidate answer:{" "}
                        </span>
                        {item.shortAnswerText || "No response"}
                      </div>
                      <div className="rounded bg-[#F8FAFC] px-3 py-2 text-[#0F172A]">
                        <span className="font-medium text-[#64748B]">
                          Expected:{" "}
                        </span>
                        {item.shortAnswer}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-2.5 space-y-1">
                      {item.options.map((opt, optIdx) => {
                        const isPicked =
                          item.selectedOptionIndices.includes(optIdx);
                        const isExpected =
                          item.correctOptionIndices.includes(optIdx);
                        return (
                          <div
                            key={optIdx}
                            className={`flex items-center justify-between rounded px-3 py-1.5 text-xs ${
                              isExpected
                                ? "bg-[#F0FDF4] text-[#14532D]"
                                : isPicked
                                ? "bg-[#FEF2F2] text-[#991B1B]"
                                : "text-[#475569]"
                            }`}
                          >
                            <span>
                              {String.fromCharCode(65 + optIdx)}. {opt}
                            </span>
                            <span className="font-medium whitespace-nowrap shrink-0">
                              {isPicked && isExpected
                                ? "Selected · Correct"
                                : isExpected
                                ? "Correct answer"
                                : isPicked
                                ? "Candidate choice"
                                : ""}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {item.explanation && (
                    <p className="mt-2 text-xs leading-relaxed text-[#64748B]">
                      Rationale: {item.explanation}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
