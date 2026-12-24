import React, { useEffect, useState } from "react";
import { X } from "lucide-react";
import {
  EXPERIENCE_LEVELS,
  type Assessment,
  type AssessmentStatus,
} from "../types";
import { createId, generateAccessCode } from "../lib/storage";

interface AssessmentFormModalProps {
  open: boolean;
  editingAssessment: Assessment | null;
  onClose: () => void;
  onSave: (assessment: Assessment) => void;
}

export function AssessmentFormModal({
  open,
  editingAssessment,
  onClose,
  onSave,
}: AssessmentFormModalProps) {
  const [title, setTitle] = useState("");
  const [role, setRole] = useState("");
  const [department, setDepartment] = useState("Engineering");
  const [experienceLevel, setExperienceLevel] = useState<string>(
    EXPERIENCE_LEVELS[1]
  );
  const [description, setDescription] = useState("");
  const [instructions, setInstructions] = useState("");
  const [status, setStatus] = useState<AssessmentStatus>("active");
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [passingPercentage, setPassingPercentage] = useState(65);
  const [negativeMarkingEnabled, setNegativeMarkingEnabled] = useState(false);
  const [negativePenalty, setNegativePenalty] = useState(0.25);
  const [shuffleQuestions, setShuffleQuestions] = useState(false);
  const [shuffleOptions, setShuffleOptions] = useState(false);
  const [showResultsAfterSubmit, setShowResultsAfterSubmit] = useState(true);
  const [strictFocusMode, setStrictFocusMode] = useState(true);
  const [maxTabSwitches, setMaxTabSwitches] = useState(3);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    if (editingAssessment) {
      setTitle(editingAssessment.title);
      setRole(editingAssessment.role);
      setDepartment(editingAssessment.department);
      setExperienceLevel(editingAssessment.experienceLevel);
      setDescription(editingAssessment.description);
      setInstructions(editingAssessment.instructions);
      setStatus(editingAssessment.status);
      setDurationMinutes(editingAssessment.durationMinutes);
      setPassingPercentage(editingAssessment.passingPercentage);
      setNegativeMarkingEnabled(editingAssessment.negativeMarkingEnabled);
      setNegativePenalty(editingAssessment.negativePenalty);
      setShuffleQuestions(editingAssessment.shuffleQuestions);
      setShuffleOptions(editingAssessment.shuffleOptions);
      setShowResultsAfterSubmit(editingAssessment.showResultsAfterSubmit);
      setStrictFocusMode(editingAssessment.strictFocusMode !== false);
      setMaxTabSwitches(editingAssessment.maxTabSwitches ?? 3);
    } else {
      setTitle("");
      setRole("");
      setDepartment("Engineering");
      setExperienceLevel(EXPERIENCE_LEVELS[1]);
      setDescription("");
      setInstructions(
        "Read every prompt carefully before answering. Ensure you submit before the timer reaches zero."
      );
      setStatus("draft");
      setDurationMinutes(30);
      setPassingPercentage(65);
      setNegativeMarkingEnabled(false);
      setNegativePenalty(0.25);
      setShuffleQuestions(false);
      setShuffleOptions(false);
      setShowResultsAfterSubmit(true);
      setStrictFocusMode(true);
      setMaxTabSwitches(3);
    }
  }, [open, editingAssessment]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Enter a title for this aptitude round.");
      return;
    }
    if (!role.trim()) {
      setError("Specify the target hiring role.");
      return;
    }

    const now = new Date().toISOString();
    const assessment: Assessment = {
      id: editingAssessment ? editingAssessment.id : createId("asmt"),
      code: editingAssessment ? editingAssessment.code : generateAccessCode(),
      title: title.trim(),
      role: role.trim(),
      department: department.trim() || "General",
      experienceLevel,
      description: description.trim(),
      instructions: instructions.trim(),
      status,
      durationMinutes: Math.max(
        5,
        Math.min(240, Math.round(Number(durationMinutes) || 30))
      ),
      passingPercentage: Math.max(
        1,
        Math.min(100, Math.round(Number(passingPercentage) || 60))
      ),
      negativeMarkingEnabled,
      negativePenalty: Math.max(0, Number(negativePenalty) || 0),
      shuffleQuestions,
      shuffleOptions,
      showResultsAfterSubmit,
      strictFocusMode,
      maxTabSwitches: Math.max(1, Math.min(10, Math.round(Number(maxTabSwitches) || 3))),
      questionIds: editingAssessment ? editingAssessment.questionIds : [],
      createdAt: editingAssessment ? editingAssessment.createdAt : now,
      updatedAt: now,
    };

    onSave(assessment);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="assessment-modal-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-xl flex-col rounded-lg border border-[#E2E8F0] bg-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2
            id="assessment-modal-title"
            className="text-lg font-semibold text-[#0F172A]"
          >
            {editingAssessment ? "Round Settings" : "New Aptitude Round"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-md text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
            {error && (
              <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-sm text-[#991B1B]">
                {error}
              </div>
            )}

            <div>
              <label
                htmlFor="asmt-title"
                className="mb-1.5 block text-xs font-medium text-[#475569]"
              >
                Assessment Title
              </label>
              <input
                id="asmt-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Product Analyst — Screening Round"
                className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="asmt-role"
                  className="mb-1.5 block text-xs font-medium text-[#475569]"
                >
                  Target Role
                </label>
                <input
                  id="asmt-role"
                  type="text"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  placeholder="e.g. Backend Engineer"
                  className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                />
              </div>
              <div>
                <label
                  htmlFor="asmt-dept"
                  className="mb-1.5 block text-xs font-medium text-[#475569]"
                >
                  Department
                </label>
                <input
                  id="asmt-dept"
                  type="text"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  placeholder="e.g. Engineering"
                  className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="asmt-level"
                  className="mb-1.5 block text-xs font-medium text-[#475569]"
                >
                  Experience Level
                </label>
                <select
                  id="asmt-level"
                  value={experienceLevel}
                  onChange={(e) => setExperienceLevel(e.target.value)}
                  className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                >
                  {EXPERIENCE_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="asmt-status"
                  className="mb-1.5 block text-xs font-medium text-[#475569]"
                >
                  Status
                </label>
                <select
                  id="asmt-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as AssessmentStatus)}
                  className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                >
                  <option value="draft">Draft</option>
                  <option value="active">Active</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="asmt-duration"
                  className="mb-1.5 block text-xs font-medium text-[#475569]"
                >
                  Time Limit (minutes)
                </label>
                <input
                  id="asmt-duration"
                  type="number"
                  min={5}
                  max={240}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 font-mono text-sm tabular-nums text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="asmt-pass"
                  className="mb-1.5 block text-xs font-medium text-[#475569]"
                >
                  Passing Threshold (%)
                </label>
                <input
                  id="asmt-pass"
                  type="number"
                  min={1}
                  max={100}
                  value={passingPercentage}
                  onChange={(e) => setPassingPercentage(Number(e.target.value))}
                  className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 font-mono text-sm tabular-nums text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="asmt-desc"
                className="mb-1.5 block text-xs font-medium text-[#475569]"
              >
                Internal Summary
              </label>
              <textarea
                id="asmt-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Skills and aptitude competencies measured in this round."
                className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E40AF] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="asmt-instructions"
                className="mb-1.5 block text-xs font-medium text-[#475569]"
              >
                Candidate Instructions
              </label>
              <textarea
                id="asmt-instructions"
                rows={3}
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
              />
            </div>

            <div className="space-y-3 border-t border-[#E2E8F0] pt-4">
              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <span className="text-sm text-[#0F172A]">
                  Enable negative marking for incorrect answers
                </span>
                <input
                  type="checkbox"
                  checked={negativeMarkingEnabled}
                  onChange={(e) => setNegativeMarkingEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-[#CBD5E1] text-[#1E40AF] focus:ring-[#1E40AF]"
                />
              </label>

              {negativeMarkingEnabled && (
                <div className="flex items-center justify-between gap-4 pl-1">
                  <label
                    htmlFor="asmt-penalty"
                    className="text-xs text-[#475569]"
                  >
                    Penalty deducted per wrong answer
                  </label>
                  <input
                    id="asmt-penalty"
                    type="number"
                    min={0}
                    max={5}
                    step={0.25}
                    value={negativePenalty}
                    onChange={(e) => setNegativePenalty(Number(e.target.value))}
                    className="h-9 w-24 rounded-md border border-[#CBD5E1] bg-white px-2.5 text-right font-mono text-sm tabular-nums text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                  />
                </div>
              )}

              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <span className="text-sm text-[#0F172A]">
                  Shuffle question order per candidate
                </span>
                <input
                  type="checkbox"
                  checked={shuffleQuestions}
                  onChange={(e) => setShuffleQuestions(e.target.checked)}
                  className="h-4 w-4 rounded border-[#CBD5E1] text-[#1E40AF] focus:ring-[#1E40AF]"
                />
              </label>

              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <span className="text-sm text-[#0F172A]">
                  Shuffle MCQ option order
                </span>
                <input
                  type="checkbox"
                  checked={shuffleOptions}
                  onChange={(e) => setShuffleOptions(e.target.checked)}
                  className="h-4 w-4 rounded border-[#CBD5E1] text-[#1E40AF] focus:ring-[#1E40AF]"
                />
              </label>

              <label className="flex items-center justify-between gap-4 cursor-pointer">
                <span className="text-sm text-[#0F172A]">
                  Show score and answer key after submission
                </span>
                <input
                  type="checkbox"
                  checked={showResultsAfterSubmit}
                  onChange={(e) => setShowResultsAfterSubmit(e.target.checked)}
                  className="h-4 w-4 rounded border-[#CBD5E1] text-[#1E40AF] focus:ring-[#1E40AF]"
                />
              </label>

              <div className="space-y-2.5 border-t border-[#E2E8F0] pt-3">
                <label className="flex items-center justify-between gap-4 cursor-pointer">
                  <span className="text-sm text-[#0F172A]">
                    Strict exam lock (fullscreen, block copy, warn on tab switch)
                  </span>
                  <input
                    type="checkbox"
                    checked={strictFocusMode}
                    onChange={(e) => setStrictFocusMode(e.target.checked)}
                    className="h-4 w-4 rounded border-[#CBD5E1] text-[#1E40AF] focus:ring-[#1E40AF]"
                  />
                </label>

                {strictFocusMode && (
                  <div className="flex items-center justify-between gap-4 pl-1">
                    <label
                      htmlFor="asmt-max-tabs"
                      className="text-xs text-[#475569]"
                    >
                      Auto-submit exam after tab/focus violations
                    </label>
                    <input
                      id="asmt-max-tabs"
                      type="number"
                      min={1}
                      max={10}
                      value={maxTabSwitches}
                      onChange={(e) => setMaxTabSwitches(Number(e.target.value))}
                      className="h-9 w-20 rounded-md border border-[#CBD5E1] bg-white px-2.5 text-right font-mono text-sm tabular-nums text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-6 py-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-medium text-[#334155] hover:bg-[#F1F5F9]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[#1E40AF] px-5 py-2 text-sm font-medium text-white hover:bg-[#1E3A8A]"
            >
              {editingAssessment ? "Save Settings" : "Create Round"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
