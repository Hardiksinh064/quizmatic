import React, { useState } from "react";
import {
  Check,
  RefreshCw,
  Trash2,
  AlertCircle,
  ArrowRight,
} from "lucide-react";
import {
  DEFAULT_CATEGORIES,
  EXPERIENCE_LEVELS,
  type Assessment,
  type GeneratedDraftQuestion,
  type Question,
} from "../types";
import { generateQuestionsFromApi } from "../lib/api";
import { createId, getQuestionTypeLabel } from "../lib/storage";

interface GeneratorViewProps {
  assessments: Assessment[];
  defaultTargetAssessmentId?: string;
  onCommitQuestions: (
    questions: Question[],
    assignToAssessmentId?: string
  ) => void;
}

export function GeneratorView({
  assessments,
  defaultTargetAssessmentId,
  onCommitQuestions,
}: GeneratorViewProps) {
  const defaultAssessment = assessments.find(
    (a) => a.id === defaultTargetAssessmentId
  );

  const [role, setRole] = useState(defaultAssessment?.role ?? "Software Engineer");
  const [industry, setIndustry] = useState("");
  const [experienceLevel, setExperienceLevel] = useState<string>(
    defaultAssessment?.experienceLevel ?? EXPERIENCE_LEVELS[1]
  );
  const [selectedCategories, setSelectedCategories] = useState<string[]>([
    "Quantitative Aptitude",
    "Logical Reasoning",
  ]);
  const [difficulty, setDifficulty] = useState("Balanced Mix");
  const [questionType, setQuestionType] = useState<
    "mcq" | "multi" | "short" | "mixed"
  >("mcq");
  const [count, setCount] = useState(5);
  const [countInput, setCountInput] = useState("5");
  const [speed, setSpeed] = useState<"fast" | "balanced">("fast");
  const [requirements, setRequirements] = useState("");
  const [targetAssessmentId, setTargetAssessmentId] = useState(
    defaultTargetAssessmentId ?? ""
  );

  const [loading, setLoading] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [lastElapsedSec, setLastElapsedSec] = useState<number | null>(null);
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [drafts, setDrafts] = useState<GeneratedDraftQuestion[]>([]);
  const [editingDraftId, setEditingDraftId] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState("");

  const toggleCategory = (cat: string) => {
    setSelectedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  const handleGenerate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError("");
    setSavedBanner("");
    setLastElapsedSec(null);
    if (!role.trim()) {
      setError("Enter a target hiring role to tailor the questions.");
      return;
    }
    if (selectedCategories.length === 0) {
      setError("Select at least one aptitude category.");
      return;
    }

    const parsedInput = Number(countInput);
    const targetTotal = Math.max(
      1,
      Math.min(50, Math.round(Number.isFinite(parsedInput) && parsedInput >= 1 ? parsedInput : count || 5))
    );
    setCount(targetTotal);
    setCountInput(String(targetTotal));
    setLoading(true);
    setBatchProgress({ done: 0, total: targetTotal });
    setEditingDraftId(null);

    const startTime = performance.now();
    const chunkSize = targetTotal <= 5 ? targetTotal : 5;
    const chunks: number[] = [];
    let remaining = targetTotal;
    while (remaining > 0) {
      const size = Math.min(chunkSize, remaining);
      chunks.push(size);
      remaining -= size;
    }

    const avoidSeed = drafts.map((d) => d.prompt).slice(-20);
    const accumulated: GeneratedDraftQuestion[] = [];
    const seenNormalized = new Set<string>();
    const failures: string[] = [];
    const maxConcurrency = 4;

    const runChunk = async (chunkCount: number, chunkIdx: number) => {
      const primaryCategory =
        selectedCategories[chunkIdx % selectedCategories.length];
      const focusLabel =
        chunks.length > 1
          ? `Set ${chunkIdx + 1} of ${chunks.length}: prioritize "${primaryCategory}" with fresh scenarios and numbers`
          : undefined;

      const batch = await generateQuestionsFromApi({
        role: role.trim(),
        industry: industry.trim(),
        experienceLevel,
        categories:
          chunks.length > 1 ? [primaryCategory, ...selectedCategories.filter((c) => c !== primaryCategory)] : selectedCategories,
        difficulty,
        questionType,
        count: chunkCount,
        requirements: requirements.trim(),
        avoidPrompts: avoidSeed,
        speed,
        batchFocus: focusLabel,
      });

      const uniqueBatch = batch.filter((q) => {
        const key = q.prompt.trim().toLowerCase().replace(/\s+/g, " ");
        if (seenNormalized.has(key)) return false;
        seenNormalized.add(key);
        return true;
      });

      accumulated.push(...uniqueBatch);
      setDrafts([...accumulated]);
      setBatchProgress({
        done: Math.min(targetTotal, accumulated.length),
        total: targetTotal,
      });
    };

    try {
      let nextIdx = 0;
      const workerCount = Math.min(maxConcurrency, chunks.length);
      const workers = Array.from({ length: workerCount }, async () => {
        while (nextIdx < chunks.length) {
          const current = nextIdx;
          nextIdx += 1;
          try {
            await runChunk(chunks[current], current);
          } catch (err) {
            failures.push(
              err instanceof Error
                ? err.message
                : "Unable to generate a batch."
            );
          }
        }
      });

      await Promise.all(workers);

      if (accumulated.length === 0 && failures.length > 0) {
        setError(failures[0]);
      } else {
        setLastElapsedSec(
          Number(((performance.now() - startTime) / 1000).toFixed(1))
        );
        if (failures.length > 0) {
          setError(
            `Generated ${accumulated.length} of ${targetTotal} questions (${failures[0]}).`
          );
        }
      }
    } finally {
      setLoading(false);
      setBatchProgress(null);
    }
  };

  const handleRegenerateSingle = async (draft: GeneratedDraftQuestion) => {
    setError("");
    setRegeneratingId(draft.draftId);
    try {
      const replacementList = await generateQuestionsFromApi({
        role: role.trim() || "General Candidate",
        industry: industry.trim(),
        experienceLevel,
        categories: [draft.category],
        difficulty: draft.difficulty,
        questionType: draft.type,
        count: 1,
        requirements: requirements.trim(),
        avoidPrompts: drafts.map((d) => d.prompt),
        speed,
      });
      if (replacementList[0]) {
        const nextItem = { ...replacementList[0], draftId: draft.draftId };
        setDrafts((prev) =>
          prev.map((item) => (item.draftId === draft.draftId ? nextItem : item))
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not regenerate question."
      );
    } finally {
      setRegeneratingId(null);
    }
  };

  const updateDraft = (
    draftId: string,
    patch: Partial<GeneratedDraftQuestion>
  ) => {
    setDrafts((prev) =>
      prev.map((d) => (d.draftId === draftId ? { ...d, ...patch } : d))
    );
  };

  const selectedDrafts = drafts.filter((d) => d.selected);

  const handleCommit = () => {
    if (selectedDrafts.length === 0) return;
    const now = new Date().toISOString();
    const toSave: Question[] = selectedDrafts.map((d) => ({
      id: createId("q"),
      type: d.type,
      category: d.category,
      difficulty: d.difficulty,
      prompt: d.prompt.trim(),
      options: d.type === "short" ? [] : d.options.map((o) => o.trim()),
      correctOptionIndices:
        d.type === "short" ? [] : d.correctOptionIndices,
      shortAnswer: d.type === "short" ? d.shortAnswer.trim() : "",
      explanation: d.explanation.trim(),
      marks: d.marks,
      timeSeconds: d.timeSeconds,
      source: "generated",
      roleTag: role.trim() || "General",
      createdAt: now,
      updatedAt: now,
    }));

    const targetRound = assessments.find((a) => a.id === targetAssessmentId);
    onCommitQuestions(toSave, targetAssessmentId || undefined);
    setDrafts((prev) => prev.filter((d) => !d.selected));
    setEditingDraftId(null);
    setSavedBanner(
      targetRound
        ? `Saved ${toSave.length} question${toSave.length === 1 ? "" : "s"} to Question Bank and added to "${targetRound.title}".`
        : `Saved ${toSave.length} question${toSave.length === 1 ? "" : "s"} to your Question Bank.`
    );
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
      <form
        onSubmit={handleGenerate}
        className="space-y-5 rounded-lg border border-[#E2E8F0] bg-white p-6 lg:col-span-4"
      >
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">
            Round Requirements
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
            Define the role, topic coverage, and difficulty. Review and edit every question before saving.
          </p>
        </div>

        <div>
          <label
            htmlFor="gen-role"
            className="mb-1.5 block text-xs font-medium text-[#475569]"
          >
            Target Hiring Role
          </label>
          <input
            id="gen-role"
            type="text"
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder="e.g. Data Analyst, Backend Engineer"
            className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
          />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
          <div>
            <label
              htmlFor="gen-industry"
              className="mb-1.5 block text-xs font-medium text-[#475569]"
            >
              Company / Domain Context (optional)
            </label>
            <input
              id="gen-industry"
              type="text"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder="e.g. B2B fintech, logistics, healthcare"
              className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="gen-exp"
              className="mb-1.5 block text-xs font-medium text-[#475569]"
            >
              Experience Level
            </label>
            <select
              id="gen-exp"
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
        </div>

        <div>
          <span className="mb-2 block text-xs font-medium text-[#475569]">
            Aptitude Categories
          </span>
          <div className="flex flex-wrap gap-1.5">
            {DEFAULT_CATEGORIES.map((cat) => {
              const active = selectedCategories.includes(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => toggleCategory(cat)}
                  className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? "border-[#1E40AF] bg-[#EFF6FF] text-[#1E40AF]"
                      : "border-[#CBD5E1] bg-white text-[#475569] hover:border-[#94A3B8] hover:text-[#0F172A]"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          <div>
            <label
              htmlFor="gen-difficulty"
              className="mb-1.5 block text-xs font-medium text-[#475569]"
            >
              Difficulty
            </label>
            <select
              id="gen-difficulty"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-2.5 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
            >
              <option value="Balanced Mix">Balanced Mix</option>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label
                htmlFor="gen-count"
                className="text-xs font-medium text-[#475569]"
              >
                Number of Questions
              </label>
              <span className="text-[11px] text-[#64748B]">1 to 50</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="gen-count"
                type="number"
                min={1}
                max={50}
                value={countInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setCountInput(val);
                  const num = Number(val);
                  if (val !== "" && Number.isFinite(num)) {
                    setCount(Math.max(1, Math.min(50, Math.round(num))));
                  }
                }}
                onBlur={() => {
                  const num = Number(countInput);
                  const clamped =
                    countInput !== "" && Number.isFinite(num)
                      ? Math.max(1, Math.min(50, Math.round(num)))
                      : 5;
                  setCount(clamped);
                  setCountInput(String(clamped));
                }}
                className="h-10 w-24 shrink-0 rounded-md border border-[#CBD5E1] bg-white px-3 font-mono text-sm tabular-nums text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
              />
              <div className="flex flex-wrap gap-1.5">
                {[5, 10, 15, 20, 25, 30].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setCount(preset);
                      setCountInput(String(preset));
                    }}
                    className={`h-8 rounded-md border px-2.5 font-mono text-xs font-medium tabular-nums transition-colors ${
                      count === preset
                        ? "border-[#1E40AF] bg-[#EFF6FF] text-[#1E40AF]"
                        : "border-[#CBD5E1] bg-white text-[#475569] hover:border-[#94A3B8] hover:text-[#0F172A]"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>
            {count > 5 && (
              <p className="mt-1.5 text-[11px] text-[#64748B]">
                Runs in parallel batches of 5 so questions appear progressively in seconds.
              </p>
            )}
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-medium text-[#475569]">
              Generation Mode
            </span>
            <div className="inline-flex w-full rounded-md border border-[#E2E8F0] bg-[#F1F5F9] p-1">
              {(
                [
                  { id: "fast", label: "Fast" },
                  { id: "balanced", label: "Detailed" },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setSpeed(mode.id)}
                  className={`flex-1 rounded px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    speed === mode.id
                      ? "bg-white text-[#0F172A] shadow-xs"
                      : "text-[#475569] hover:text-[#0F172A]"
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div>
          <label
            htmlFor="gen-type"
            className="mb-1.5 block text-xs font-medium text-[#475569]"
          >
            Question Format
          </label>
          <select
            id="gen-type"
            value={questionType}
            onChange={(e) =>
              setQuestionType(
                e.target.value as "mcq" | "multi" | "short" | "mixed"
              )
            }
            className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
          >
            <option value="mcq">Multiple Choice (Single Correct)</option>
            <option value="multi">Multi-Select (Multiple Correct)</option>
            <option value="short">Short Answer / Numerical</option>
            <option value="mixed">Mixed Formats</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="gen-req"
            className="mb-1.5 block text-xs font-medium text-[#475569]"
          >
            Custom Requirement Brief
          </label>
          <textarea
            id="gen-req"
            rows={4}
            value={requirements}
            onChange={(e) => setRequirements(e.target.value)}
            placeholder="Describe specific topics, skills, or business scenarios to emphasize (e.g., unit economics, conditional probability, reading SLA charts, avoiding trick wording)."
            className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm leading-relaxed text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E40AF] focus:outline-none"
          />
        </div>

        {assessments.length > 0 && (
          <div>
            <label
              htmlFor="gen-target"
              className="mb-1.5 block text-xs font-medium text-[#475569]"
            >
              Add Saved Questions To
            </label>
            <select
              id="gen-target"
              value={targetAssessmentId}
              onChange={(e) => setTargetAssessmentId(e.target.value)}
              className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
            >
              <option value="">Question Bank only</option>
              {assessments.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                </option>
              ))}
            </select>
          </div>
        )}

        <button
          type="submit"
          disabled={loading}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#1E40AF] px-4 text-sm font-medium text-white hover:bg-[#1E3A8A] disabled:cursor-not-allowed disabled:opacity-60 transition-colors"
        >
          {loading ? (
            <>
              <RefreshCw className="h-4 w-4 animate-spin" />
              {batchProgress && batchProgress.total > 5
                ? `Generating ${batchProgress.done} of ${batchProgress.total}...`
                : "Generating Questions..."}
            </>
          ) : (
            <>
              Generate {count} Question{count === 1 ? "" : "s"}
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </form>

      <div className="space-y-4 lg:col-span-8">
        {error && (
          <div className="flex items-start justify-between gap-3 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => handleGenerate()}
              className="font-medium underline whitespace-nowrap shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {savedBanner && (
          <div className="flex items-center gap-2 rounded-lg border border-[#BBF7D0] bg-[#F0FDF4] px-4 py-3 text-sm text-[#166534]">
            <Check className="h-4 w-4 shrink-0" />
            <span>{savedBanner}</span>
          </div>
        )}

        {loading && drafts.length === 0 && (
          <div className="rounded-lg border border-[#E2E8F0] bg-white divide-y divide-[#E2E8F0]">
            {Array.from({ length: Math.min(count, 4) }).map((_, i) => (
              <div key={i} className="p-5 animate-pulse space-y-3">
                <div className="h-3 w-48 rounded bg-[#E2E8F0]" />
                <div className="h-4 w-full rounded bg-[#E2E8F0]" />
                <div className="h-4 w-4/5 rounded bg-[#E2E8F0]" />
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="h-3 rounded bg-[#F1F5F9]" />
                  <div className="h-3 rounded bg-[#F1F5F9]" />
                </div>
              </div>
            ))}
          </div>
        )}

        {loading && drafts.length > 0 && batchProgress && (
          <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-xs font-medium text-[#1E40AF] tabular-nums">
            Loaded {drafts.length} of {batchProgress.total} questions — finishing remaining batch...
          </div>
        )}

        {!loading && drafts.length === 0 && (
          <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-white px-6 py-16 text-center">
            <h3 className="text-base font-semibold text-[#0F172A]">
              Draft review queue is empty
            </h3>
            <p className="mx-auto mt-1.5 max-w-md text-sm text-[#64748B]">
              Enter your hiring requirements on the left and click Generate Questions. Generated items appear here so you can verify accuracy, edit wording, or swap any question before adding them to your round.
            </p>
          </div>
        )}

        {drafts.length > 0 && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-white px-5 py-3.5">
              <div className="flex items-center gap-3 text-sm text-[#334155]">
                <input
                  type="checkbox"
                  checked={selectedDrafts.length === drafts.length}
                  onChange={() => {
                    const nextVal = selectedDrafts.length !== drafts.length;
                    setDrafts((prev) =>
                      prev.map((d) => ({ ...d, selected: nextVal }))
                    );
                  }}
                  aria-label="Select all draft questions"
                  className="h-4 w-4 rounded border-[#CBD5E1] text-[#1E40AF]"
                />
                <span className="tabular-nums">
                  {selectedDrafts.length} of {drafts.length} selected for import
                  {lastElapsedSec !== null && !loading && (
                    <span className="text-[#64748B]">
                      {" "}
                      · Generated in {lastElapsedSec}s
                    </span>
                  )}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setDrafts([])}
                  disabled={loading}
                  className="rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#475569] hover:bg-[#F1F5F9] disabled:opacity-50"
                >
                  Discard All
                </button>
                <button
                  type="button"
                  onClick={handleCommit}
                  disabled={loading || selectedDrafts.length === 0}
                  className="rounded-md bg-[#1E40AF] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#1E3A8A] disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {targetAssessmentId
                    ? `Save & Add to Round (${selectedDrafts.length})`
                    : `Save to Question Bank (${selectedDrafts.length})`}
                </button>
              </div>
            </div>

            <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white divide-y divide-[#E2E8F0]">
              {drafts.map((draft, idx) => {
                const isEditing = editingDraftId === draft.draftId;
                const isBusy = regeneratingId === draft.draftId;
                return (
                  <div
                    key={draft.draftId}
                    className={`p-5 transition-opacity ${
                      isBusy ? "opacity-50" : "opacity-100"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={draft.selected}
                        onChange={(e) =>
                          updateDraft(draft.draftId, {
                            selected: e.target.checked,
                          })
                        }
                        aria-label={`Select generated question ${idx + 1}`}
                        className="mt-1 h-4 w-4 shrink-0 rounded border-[#CBD5E1] text-[#1E40AF]"
                      />
                      <div className="min-w-0 flex-1 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="text-xs text-[#64748B] tabular-nums">
                            <span className="font-mono">Q{idx + 1}</span> ·{" "}
                            <span className="font-medium text-[#334155]">
                              {draft.category}
                            </span>{" "}
                            · {draft.difficulty} ·{" "}
                            {getQuestionTypeLabel(draft.type)} · {draft.marks} pts ·{" "}
                            {draft.timeSeconds}s
                          </div>
                          <div className="flex items-center gap-2 text-xs">
                            <button
                              type="button"
                              onClick={() =>
                                setEditingDraftId(isEditing ? null : draft.draftId)
                              }
                              className="font-medium text-[#1E40AF] hover:underline whitespace-nowrap shrink-0"
                            >
                              {isEditing ? "Done Editing" : "Edit Draft"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRegenerateSingle(draft)}
                              disabled={isBusy}
                              className="inline-flex items-center gap-1 font-medium text-[#475569] hover:text-[#0F172A] whitespace-nowrap shrink-0"
                            >
                              <RefreshCw
                                className={`h-3 w-3 ${isBusy ? "animate-spin" : ""}`}
                              />
                              Replace
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setDrafts((prev) =>
                                  prev.filter((d) => d.draftId !== draft.draftId)
                                )
                              }
                              aria-label="Remove draft"
                              className="text-[#94A3B8] hover:text-[#B91C1C]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {isEditing ? (
                          <div className="space-y-3 pt-1">
                            <textarea
                              rows={3}
                              value={draft.prompt}
                              onChange={(e) =>
                                updateDraft(draft.draftId, {
                                  prompt: e.target.value,
                                })
                              }
                              className="w-full rounded-md border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A] focus:border-[#1D4ED8] focus:outline-none"
                            />
                            {draft.type === "short" ? (
                              <input
                                type="text"
                                value={draft.shortAnswer}
                                onChange={(e) =>
                                  updateDraft(draft.draftId, {
                                    shortAnswer: e.target.value,
                                  })
                                }
                                placeholder="Expected answer"
                                className="h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-sm text-[#0F172A]"
                              />
                            ) : (
                              <div className="space-y-2">
                                {draft.options.map((opt, optIdx) => {
                                  const isCorrect =
                                    draft.correctOptionIndices.includes(optIdx);
                                  return (
                                    <div
                                      key={optIdx}
                                      className="flex items-center gap-2"
                                    >
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (draft.type === "mcq") {
                                            updateDraft(draft.draftId, {
                                              correctOptionIndices: [optIdx],
                                            });
                                          } else {
                                            const next = isCorrect
                                              ? draft.correctOptionIndices.filter(
                                                  (i) => i !== optIdx
                                                )
                                              : [
                                                  ...draft.correctOptionIndices,
                                                  optIdx,
                                                ].sort((a, b) => a - b);
                                            if (next.length > 0) {
                                              updateDraft(draft.draftId, {
                                                correctOptionIndices: next,
                                              });
                                            }
                                          }
                                        }}
                                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded border text-xs font-medium ${
                                          isCorrect
                                            ? "border-[#15803D] bg-[#15803D] text-white"
                                            : "border-[#CBD5E1] bg-white text-[#64748B]"
                                        }`}
                                      >
                                        {isCorrect ? (
                                          <Check className="h-3.5 w-3.5" />
                                        ) : (
                                          String.fromCharCode(65 + optIdx)
                                        )}
                                      </button>
                                      <input
                                        type="text"
                                        value={opt}
                                        onChange={(e) => {
                                          const nextOpts = [...draft.options];
                                          nextOpts[optIdx] = e.target.value;
                                          updateDraft(draft.draftId, {
                                            options: nextOpts,
                                          });
                                        }}
                                        className="h-9 flex-1 rounded-md border border-[#CBD5E1] px-3 text-sm"
                                      />
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                            <input
                              type="text"
                              value={draft.explanation}
                              onChange={(e) =>
                                updateDraft(draft.draftId, {
                                  explanation: e.target.value,
                                })
                              }
                              placeholder="Explanation"
                              className="h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-xs text-[#475569]"
                            />
                          </div>
                        ) : (
                          <>
                            <p className="whitespace-pre-line text-sm font-medium leading-relaxed text-[#0F172A]">
                              {draft.prompt}
                            </p>
                            {draft.type === "short" ? (
                              <div className="text-xs font-medium text-[#15803D]">
                                Answer:{" "}
                                <span className="font-mono">
                                  {draft.shortAnswer}
                                </span>
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
                                {draft.options.map((opt, optIdx) => {
                                  const isCorrect =
                                    draft.correctOptionIndices.includes(optIdx);
                                  return (
                                    <div
                                      key={optIdx}
                                      className={
                                        isCorrect
                                          ? "font-medium text-[#15803D]"
                                          : "text-[#475569]"
                                      }
                                    >
                                      {String.fromCharCode(65 + optIdx)}. {opt}
                                      {isCorrect ? " (Correct)" : ""}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                            {draft.explanation && (
                              <p className="text-xs leading-relaxed text-[#64748B]">
                                Rationale: {draft.explanation}
                              </p>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
