import React, { useEffect, useState } from "react";
import { Plus, Trash2, X, Check } from "lucide-react";
import {
  DEFAULT_CATEGORIES,
  DIFFICULTY_LEVELS,
  type Assessment,
  type DifficultyLevel,
  type Question,
  type QuestionType,
} from "../types";
import { createId } from "../lib/storage";

interface QuestionModalProps {
  open: boolean;
  editingQuestion: Question | null;
  assessments: Assessment[];
  defaultAssessmentId?: string;
  onClose: () => void;
  onSave: (question: Question, assignToAssessmentId?: string) => void;
}

export function QuestionModal({
  open,
  editingQuestion,
  assessments,
  defaultAssessmentId,
  onClose,
  onSave,
}: QuestionModalProps) {
  const [type, setType] = useState<QuestionType>("mcq");
  const [category, setCategory] = useState<string>(DEFAULT_CATEGORIES[0]);
  const [customCategory, setCustomCategory] = useState("");
  const [useCustomCategory, setUseCustomCategory] = useState(false);
  const [difficulty, setDifficulty] = useState<DifficultyLevel>("Medium");
  const [prompt, setPrompt] = useState("");
  const [options, setOptions] = useState<string[]>(["", "", "", ""]);
  const [correctIndices, setCorrectIndices] = useState<number[]>([0]);
  const [shortAnswer, setShortAnswer] = useState("");
  const [explanation, setExplanation] = useState("");
  const [marks, setMarks] = useState(2);
  const [timeSeconds, setTimeSeconds] = useState(60);
  const [roleTag, setRoleTag] = useState("General");
  const [assignAssessmentId, setAssignAssessmentId] = useState(
    defaultAssessmentId ?? ""
  );
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    if (editingQuestion) {
      setType(editingQuestion.type);
      const isPreset = (DEFAULT_CATEGORIES as readonly string[]).includes(
        editingQuestion.category
      );
      if (isPreset) {
        setCategory(editingQuestion.category);
        setUseCustomCategory(false);
        setCustomCategory("");
      } else {
        setUseCustomCategory(true);
        setCustomCategory(editingQuestion.category);
      }
      setDifficulty(editingQuestion.difficulty);
      setPrompt(editingQuestion.prompt);
      setOptions(
        editingQuestion.options.length >= 2
          ? [...editingQuestion.options]
          : ["", "", "", ""]
      );
      setCorrectIndices(
        editingQuestion.correctOptionIndices.length > 0
          ? [...editingQuestion.correctOptionIndices]
          : [0]
      );
      setShortAnswer(editingQuestion.shortAnswer);
      setExplanation(editingQuestion.explanation);
      setMarks(editingQuestion.marks);
      setTimeSeconds(editingQuestion.timeSeconds);
      setRoleTag(editingQuestion.roleTag || "General");
      setAssignAssessmentId("");
    } else {
      setType("mcq");
      setCategory(DEFAULT_CATEGORIES[0]);
      setUseCustomCategory(false);
      setCustomCategory("");
      setDifficulty("Medium");
      setPrompt("");
      setOptions(["", "", "", ""]);
      setCorrectIndices([0]);
      setShortAnswer("");
      setExplanation("");
      setMarks(2);
      setTimeSeconds(60);
      setRoleTag("General");
      setAssignAssessmentId(defaultAssessmentId ?? "");
    }
  }, [open, editingQuestion, defaultAssessmentId]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleToggleCorrect = (idx: number) => {
    if (type === "mcq") {
      setCorrectIndices([idx]);
    } else {
      setCorrectIndices((prev) =>
        prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx].sort((a, b) => a - b)
      );
    }
  };

  const handleTypeChange = (nextType: QuestionType) => {
    setType(nextType);
    if (nextType === "mcq" && correctIndices.length > 1) {
      setCorrectIndices([correctIndices[0]]);
    }
    if (nextType !== "short" && correctIndices.length === 0) {
      setCorrectIndices([0]);
    }
  };

  const handleAddOption = () => {
    if (options.length >= 6) return;
    setOptions((prev) => [...prev, ""]);
  };

  const handleRemoveOption = (idx: number) => {
    if (options.length <= 2) return;
    setOptions((prev) => prev.filter((_, i) => i !== idx));
    setCorrectIndices((prev) =>
      prev
        .filter((i) => i !== idx)
        .map((i) => (i > idx ? i - 1 : i))
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedPrompt = prompt.trim();
    const resolvedCategory = useCustomCategory
      ? customCategory.trim()
      : category.trim();

    if (!trimmedPrompt) {
      setError("Please enter the question prompt.");
      return;
    }
    if (!resolvedCategory) {
      setError("Please choose or enter a category.");
      return;
    }

    if (type === "short") {
      if (!shortAnswer.trim()) {
        setError("Please specify the expected answer.");
        return;
      }
    } else {
      const cleaned = options.map((o) => o.trim());
      if (cleaned.some((o) => !o)) {
        setError("Please fill in every answer option or remove empty rows.");
        return;
      }
      const validCorrect = correctIndices.filter(
        (idx) => idx >= 0 && idx < cleaned.length
      );
      if (validCorrect.length === 0) {
        setError("Select at least one correct answer option.");
        return;
      }
      if (type === "multi" && validCorrect.length < 2) {
        setError("Multi-select questions should have at least 2 correct options.");
        return;
      }
    }

    const now = new Date().toISOString();
    const nextQuestion: Question = {
      id: editingQuestion ? editingQuestion.id : createId("q"),
      type,
      category: resolvedCategory,
      difficulty,
      prompt: trimmedPrompt,
      options: type === "short" ? [] : options.map((o) => o.trim()),
      correctOptionIndices:
        type === "short"
          ? []
          : Array.from(
              new Set(
                correctIndices.filter((i) => i >= 0 && i < options.length)
              )
            ).sort((a, b) => a - b),
      shortAnswer: type === "short" ? shortAnswer.trim() : "",
      explanation: explanation.trim(),
      marks: Math.max(1, Math.min(10, Math.round(Number(marks) || 1))),
      timeSeconds: Math.max(
        15,
        Math.min(600, Math.round(Number(timeSeconds) || 60))
      ),
      source: editingQuestion ? editingQuestion.source : "custom",
      roleTag: roleTag.trim() || "General",
      createdAt: editingQuestion ? editingQuestion.createdAt : now,
      updatedAt: now,
    };

    onSave(
      nextQuestion,
      !editingQuestion && assignAssessmentId ? assignAssessmentId : undefined
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0F172A]/40"
      role="dialog"
      aria-modal="true"
      aria-labelledby="question-modal-title"
      onClick={onClose}
    >
      <div
        className="flex h-full w-full max-w-2xl flex-col bg-white border-l border-[#E2E8F0]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2
            id="question-modal-title"
            className="text-lg font-semibold text-[#0F172A]"
          >
            {editingQuestion ? "Edit Question" : "Create Custom Question"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-md text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#0F172A] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1E40AF]"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
            {error && (
              <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-sm text-[#991B1B]">
                {error}
              </div>
            )}

            <div>
              <label className="mb-2 block text-xs font-medium text-[#475569]">
                Question Type
              </label>
              <div className="inline-flex rounded-md bg-[#F1F5F9] p-1">
                {(
                  [
                    { id: "mcq", label: "Single Choice" },
                    { id: "multi", label: "Multi-Select" },
                    { id: "short", label: "Short Answer" },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleTypeChange(item.id)}
                    className={`rounded px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                      type === item.id
                        ? "bg-white text-[#0F172A] shadow-xs"
                        : "text-[#475569] hover:text-[#0F172A]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="q-category"
                    className="text-xs font-medium text-[#475569]"
                  >
                    Category
                  </label>
                  <button
                    type="button"
                    onClick={() => setUseCustomCategory((v) => !v)}
                    className="text-xs font-medium text-[#1E40AF] hover:underline whitespace-nowrap shrink-0"
                  >
                    {useCustomCategory ? "Use preset" : "Custom category"}
                  </button>
                </div>
                {useCustomCategory ? (
                  <input
                    id="q-category"
                    type="text"
                    value={customCategory}
                    onChange={(e) => setCustomCategory(e.target.value)}
                    placeholder="e.g. SQL & Databases"
                    className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                  />
                ) : (
                  <select
                    id="q-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                  >
                    {DEFAULT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label
                  htmlFor="q-difficulty"
                  className="mb-1.5 block text-xs font-medium text-[#475569]"
                >
                  Difficulty
                </label>
                <select
                  id="q-difficulty"
                  value={difficulty}
                  onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
                  className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                >
                  {DIFFICULTY_LEVELS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label
                htmlFor="q-prompt"
                className="mb-1.5 block text-xs font-medium text-[#475569]"
              >
                Question Prompt
              </label>
              <textarea
                id="q-prompt"
                rows={4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Write a clear, self-contained aptitude question. Include any data snippet or table values directly."
                className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2.5 text-sm leading-relaxed text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
              />
            </div>

            {type === "short" ? (
              <div>
                <label
                  htmlFor="q-short-answer"
                  className="mb-1.5 block text-xs font-medium text-[#475569]"
                >
                  Expected Answer
                </label>
                <input
                  id="q-short-answer"
                  type="text"
                  value={shortAnswer}
                  onChange={(e) => setShortAnswer(e.target.value)}
                  placeholder="e.g. 42  (separate multiple accepted variants with | )"
                  className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                />
                <p className="mt-1.5 text-xs text-[#64748B]">
                  Numeric responses match with small decimal tolerance; text matching is case-insensitive. Use | to allow aliases (e.g. 25% | 0.25).
                </p>
              </div>
            ) : (
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-medium text-[#475569]">
                    Answer Options ({type === "mcq" ? "mark 1 correct" : "mark all correct"})
                  </span>
                  {options.length < 6 && (
                    <button
                      type="button"
                      onClick={handleAddOption}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#1E40AF] hover:underline whitespace-nowrap shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add Option
                    </button>
                  )}
                </div>

                <div className="space-y-2.5">
                  {options.map((opt, idx) => {
                    const isCorrect = correctIndices.includes(idx);
                    return (
                      <div key={idx} className="flex items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleToggleCorrect(idx)}
                          title={isCorrect ? "Marked as correct" : "Mark as correct"}
                          aria-label={`Mark option ${String.fromCharCode(65 + idx)} as correct`}
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-md border text-xs font-medium transition-colors ${
                            isCorrect
                              ? "border-[#15803D] bg-[#15803D] text-white"
                              : "border-[#CBD5E1] bg-white text-[#64748B] hover:border-[#94A3B8] hover:text-[#0F172A]"
                          }`}
                        >
                          {isCorrect ? (
                            <Check className="h-4 w-4" />
                          ) : (
                            String.fromCharCode(65 + idx)
                          )}
                        </button>
                        <input
                          type="text"
                          value={opt}
                          onChange={(e) => {
                            const val = e.target.value;
                            setOptions((prev) =>
                              prev.map((item, i) => (i === idx ? val : item))
                            );
                          }}
                          placeholder={`Option ${String.fromCharCode(65 + idx)}`}
                          className="h-10 flex-1 rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                        />
                        {options.length > 2 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveOption(idx)}
                            aria-label={`Remove option ${String.fromCharCode(65 + idx)}`}
                            className="flex h-10 w-9 shrink-0 items-center justify-center rounded-md text-[#94A3B8] hover:bg-[#F1F5F9] hover:text-[#B91C1C] transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="q-marks"
                  className="mb-1.5 block text-xs font-medium text-[#475569]"
                >
                  Marks
                </label>
                <input
                  id="q-marks"
                  type="number"
                  min={1}
                  max={10}
                  value={marks}
                  onChange={(e) => setMarks(Number(e.target.value))}
                  className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 font-mono text-sm tabular-nums text-[#0F172A] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                />
              </div>
              <div>
                <label
                  htmlFor="q-time"
                  className="mb-1.5 block text-xs font-medium text-[#475569]"
                >
                  Time Budget (sec)
                </label>
                <input
                  id="q-time"
                  type="number"
                  min={15}
                  max={600}
                  step={15}
                  value={timeSeconds}
                  onChange={(e) => setTimeSeconds(Number(e.target.value))}
                  className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 font-mono text-sm tabular-nums text-[#0F172A] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                />
              </div>
              <div>
                <label
                  htmlFor="q-role"
                  className="mb-1.5 block text-xs font-medium text-[#475569]"
                >
                  Role Label
                </label>
                <input
                  id="q-role"
                  type="text"
                  value={roleTag}
                  onChange={(e) => setRoleTag(e.target.value)}
                  placeholder="e.g. Engineer"
                  className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="q-explanation"
                className="mb-1.5 block text-xs font-medium text-[#475569]"
              >
                Solution Explanation (optional)
              </label>
              <textarea
                id="q-explanation"
                rows={3}
                value={explanation}
                onChange={(e) => setExplanation(e.target.value)}
                placeholder="Briefly explain why the marked answer is correct."
                className="w-full rounded-md border border-[#CBD5E1] bg-white px-3 py-2 text-sm leading-relaxed text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
              />
            </div>

            {!editingQuestion && assessments.length > 0 && (
              <div>
                <label
                  htmlFor="q-assign"
                  className="mb-1.5 block text-xs font-medium text-[#475569]"
                >
                  Also Add to Assessment Round (optional)
                </label>
                <select
                  id="q-assign"
                  value={assignAssessmentId}
                  onChange={(e) => setAssignAssessmentId(e.target.value)}
                  className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                >
                  <option value="">Save to Question Bank only</option>
                  {assessments.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-6 py-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-medium text-[#334155] hover:bg-[#F1F5F9] transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-[#1E40AF] px-5 py-2 text-sm font-medium text-white hover:bg-[#1E3A8A] transition-colors whitespace-nowrap shrink-0"
            >
              {editingQuestion ? "Save Changes" : "Save Question"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
