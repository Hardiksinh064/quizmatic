import React, { useMemo, useState } from "react";
import {
  Copy,
  Download,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import type {
  Assessment,
  DifficultyLevel,
  Question,
  QuestionSource,
  QuestionType,
} from "../types";
import { exportQuestionsCsv, getQuestionTypeLabel } from "../lib/storage";

interface QuestionBankViewProps {
  questions: Question[];
  assessments: Assessment[];
  onCreateCustom: () => void;
  onEdit: (question: Question) => void;
  onDuplicate: (questionId: string) => void;
  onDeleteMany: (questionIds: string[]) => void;
  onAssignManyToAssessment: (questionIds: string[], assessmentId: string) => void;
  onOpenBulkImport: () => void;
  onOpenGenerator: () => void;
}

export function QuestionBankView({
  questions,
  assessments,
  onCreateCustom,
  onEdit,
  onDuplicate,
  onDeleteMany,
  onAssignManyToAssessment,
  onOpenBulkImport,
  onOpenGenerator,
}: QuestionBankViewProps) {
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [difficultyFilter, setDifficultyFilter] = useState<"all" | DifficultyLevel>("all");
  const [typeFilter, setTypeFilter] = useState<"all" | QuestionType>("all");
  const [sourceFilter, setSourceFilter] = useState<"all" | QuestionSource>("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkTargetAssessment, setBulkTargetAssessment] = useState("");

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const q of questions) set.add(q.category);
    return Array.from(set).sort();
  }, [questions]);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return questions.filter((q) => {
      if (categoryFilter !== "all" && q.category !== categoryFilter) return false;
      if (difficultyFilter !== "all" && q.difficulty !== difficultyFilter)
        return false;
      if (typeFilter !== "all" && q.type !== typeFilter) return false;
      if (sourceFilter !== "all" && q.source !== sourceFilter) return false;
      if (!needle) return true;
      return (
        q.prompt.toLowerCase().includes(needle) ||
        q.category.toLowerCase().includes(needle) ||
        q.roleTag.toLowerCase().includes(needle) ||
        q.options.some((o) => o.toLowerCase().includes(needle))
      );
    });
  }, [questions, search, categoryFilter, difficultyFilter, typeFilter, sourceFilter]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((q) => selectedIds.includes(q.id));

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filtered.map((q) => q.id));
      setSelectedIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      const merged = new Set([...selectedIds, ...filtered.map((q) => q.id)]);
      setSelectedIds(Array.from(merged));
    }
  };

  const handleBulkAssign = () => {
    if (!bulkTargetAssessment || selectedIds.length === 0) return;
    onAssignManyToAssessment(selectedIds, bulkTargetAssessment);
    setSelectedIds([]);
    setBulkTargetAssessment("");
  };

  const handleBulkDelete = () => {
    if (selectedIds.length === 0) return;
    onDeleteMany(selectedIds);
    setSelectedIds([]);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm text-[#475569] tabular-nums">
          Showing {filtered.length} of {questions.length} questions ·{" "}
          {questions.filter((q) => q.source === "custom").length} custom ·{" "}
          {questions.filter((q) => q.source === "generated").length} generated
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenBulkImport}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            Import CSV / JSON
          </button>
          <button
            type="button"
            onClick={() =>
              exportQuestionsCsv(
                filtered,
                "roundcraft_question_bank.csv"
              )
            }
            disabled={filtered.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={onCreateCustom}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#1E40AF] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#1E3A8A] whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Custom Question
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
        <div className="relative md:col-span-4">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search prompts, options, roles..."
            aria-label="Search question bank"
            className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E40AF] focus:outline-none"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by category"
          className="h-10 rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none md:col-span-3"
        >
          <option value="all">All Categories</option>
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>
        <select
          value={difficultyFilter}
          onChange={(e) =>
            setDifficultyFilter(e.target.value as "all" | DifficultyLevel)
          }
          aria-label="Filter by difficulty"
          className="h-10 rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none md:col-span-2"
        >
          <option value="all">All Levels</option>
          <option value="Easy">Easy</option>
          <option value="Medium">Medium</option>
          <option value="Hard">Hard</option>
        </select>
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value as "all" | QuestionType)}
          aria-label="Filter by question type"
          className="h-10 rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none md:col-span-2"
        >
          <option value="all">All Types</option>
          <option value="mcq">Single Choice</option>
          <option value="multi">Multi-Select</option>
          <option value="short">Short Answer</option>
        </select>
        <select
          value={sourceFilter}
          onChange={(e) =>
            setSourceFilter(e.target.value as "all" | QuestionSource)
          }
          aria-label="Filter by source"
          className="h-10 rounded-md border border-[#CBD5E1] bg-white px-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none md:col-span-1"
        >
          <option value="all">All</option>
          <option value="custom">Custom</option>
          <option value="generated">Gen</option>
        </select>
      </div>

      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3">
          <span className="text-sm font-medium text-[#1E3A8A] tabular-nums">
            {selectedIds.length} question{selectedIds.length === 1 ? "" : "s"} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {assessments.length > 0 && (
              <>
                <select
                  value={bulkTargetAssessment}
                  onChange={(e) => setBulkTargetAssessment(e.target.value)}
                  className="h-9 rounded-md border border-[#93C5FD] bg-white px-2.5 text-xs text-[#0F172A] focus:outline-none"
                >
                  <option value="">Assign to round...</option>
                  {assessments.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.title}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleBulkAssign}
                  disabled={!bulkTargetAssessment}
                  className="rounded-md bg-[#1E40AF] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1E3A8A] disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  Add to Round
                </button>
              </>
            )}
            <button
              type="button"
              onClick={handleBulkDelete}
              className="rounded-md border border-[#FCA5A5] bg-white px-3 py-1.5 text-xs font-medium text-[#B91C1C] hover:bg-[#FEF2F2] whitespace-nowrap shrink-0"
            >
              Delete Selected
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-2 py-1.5 text-xs font-medium text-[#475569] hover:text-[#0F172A]"
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#CBD5E1] bg-white px-6 py-14 text-center">
          <h3 className="text-base font-semibold text-[#0F172A]">
            No questions found
          </h3>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-[#64748B]">
            Add a user-defined custom question, import a CSV file, or generate tailored questions from your role requirements.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onCreateCustom}
              className="rounded-md bg-[#1E40AF] px-4 py-2 text-sm font-medium text-white hover:bg-[#1E3A8A]"
            >
              Add Custom Question
            </button>
            <button
              type="button"
              onClick={onOpenGenerator}
              className="rounded-md border border-[#CBD5E1] bg-white px-4 py-2 text-sm font-medium text-[#334155] hover:bg-[#F1F5F9]"
            >
              Generate by Requirement
            </button>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-white">
          <div className="flex items-center gap-3 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-2.5 text-xs font-medium text-[#64748B]">
            <input
              type="checkbox"
              checked={allFilteredSelected}
              onChange={toggleSelectAllFiltered}
              aria-label="Select all visible questions"
              className="h-4 w-4 rounded border-[#CBD5E1] text-[#1E40AF]"
            />
            <span>Select all visible</span>
          </div>

          <div className="divide-y divide-[#E2E8F0]">
            {filtered.map((q) => {
              const isSelected = selectedIds.includes(q.id);
              const assignedCount = assessments.filter((a) =>
                a.questionIds.includes(q.id)
              ).length;
              const diffColor =
                q.difficulty === "Easy"
                  ? "text-[#15803D]"
                  : q.difficulty === "Hard"
                  ? "text-[#B91C1C]"
                  : "text-[#B45309]";

              return (
                <div
                  key={q.id}
                  className={`flex items-start gap-3 px-4 py-4 transition-colors ${
                    isSelected ? "bg-[#F0F7FF]" : "hover:bg-[#F8FAFC]/80"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggleSelect(q.id)}
                    aria-label={`Select question ${q.prompt.slice(0, 40)}`}
                    className="mt-1 h-4 w-4 shrink-0 rounded border-[#CBD5E1] text-[#1E40AF]"
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#64748B]">
                      <span className="font-medium text-[#334155]">
                        {q.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-medium ${diffColor}`}>
                        {q.difficulty}
                      </span>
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
                      <span aria-hidden="true">·</span>
                      <span>
                        {q.source === "custom" ? "Custom" : "Generated"}
                      </span>
                      {assignedCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#1E40AF]">
                            In {assignedCount} round
                            {assignedCount === 1 ? "" : "s"}
                          </span>
                        </>
                      )}
                    </div>

                    <p className="mt-1.5 whitespace-pre-line text-sm font-medium leading-relaxed text-[#0F172A]">
                      {q.prompt}
                    </p>

                    {q.type === "short" ? (
                      <p className="mt-1.5 text-xs text-[#15803D]">
                        Expected answer: <span className="font-mono font-medium">{q.shortAnswer}</span>
                      </p>
                    ) : (
                      <div className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 text-xs sm:grid-cols-2">
                        {q.options.map((opt, idx) => {
                          const isCorrect = q.correctOptionIndices.includes(idx);
                          return (
                            <div
                              key={idx}
                              className={
                                isCorrect
                                  ? "font-medium text-[#15803D]"
                                  : "text-[#64748B]"
                              }
                            >
                              {String.fromCharCode(65 + idx)}. {opt}
                              {isCorrect ? " (Correct)" : ""}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onEdit(q)}
                      aria-label="Edit question"
                      title="Edit question"
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[#64748B] hover:bg-[#E2E8F0]/60 hover:text-[#0F172A]"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicate(q.id)}
                      aria-label="Duplicate question"
                      title="Duplicate question"
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[#64748B] hover:bg-[#E2E8F0]/60 hover:text-[#0F172A]"
                    >
                      <Copy className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteMany([q.id])}
                      aria-label="Delete question"
                      title="Delete question"
                      className="flex h-8 w-8 items-center justify-center rounded-md text-[#64748B] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
