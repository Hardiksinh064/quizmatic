import React, { useRef, useState } from "react";
import { Download, Upload, X } from "lucide-react";
import type { Assessment, Question } from "../types";
import {
  CSV_TEMPLATE,
  downloadFile,
  parseImportedQuestions,
} from "../lib/storage";

interface BulkImportModalProps {
  open: boolean;
  assessments: Assessment[];
  onClose: () => void;
  onImport: (questions: Question[], assignToAssessmentId?: string) => void;
}

export function BulkImportModal({
  open,
  assessments,
  onClose,
  onImport,
}: BulkImportModalProps) {
  const [rawText, setRawText] = useState("");
  const [assignId, setAssignId] = useState("");
  const [error, setError] = useState("");
  const [preview, setPreview] = useState<Question[]>([]);
  const fileRef = useRef<HTMLInputElement | null>(null);

  if (!open) return null;

  const handleParse = (value: string) => {
    setRawText(value);
    setError("");
    if (!value.trim()) {
      setPreview([]);
      return;
    }
    const result = parseImportedQuestions(value);
    if (result.error) {
      setPreview([]);
      setError(result.error);
    } else {
      setPreview(result.questions);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === "string" ? reader.result : "";
      handleParse(content);
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const handleCommit = () => {
    if (preview.length === 0) {
      const result = parseImportedQuestions(rawText);
      if (result.error) {
        setError(result.error);
        return;
      }
      onImport(result.questions, assignId || undefined);
    } else {
      onImport(preview, assignId || undefined);
    }
    setRawText("");
    setPreview([]);
    setAssignId("");
    setError("");
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bulk-import-title"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-2xl flex-col rounded-lg border border-[#E2E8F0] bg-white"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-6 py-4">
          <h2
            id="bulk-import-title"
            className="text-lg font-semibold text-[#0F172A]"
          >
            Import Custom Questions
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

        <div className="flex-1 space-y-4 overflow-y-auto px-6 py-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-[#475569]">
              Upload a CSV or JSON file, or paste formatted rows below.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  downloadFile(
                    CSV_TEMPLATE,
                    "roundcraft_question_template.csv",
                    "text/csv;charset=utf-8"
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                CSV Template
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#CBD5E1] bg-white px-3 py-1.5 text-xs font-medium text-[#334155] hover:bg-[#F1F5F9] whitespace-nowrap shrink-0"
              >
                <Upload className="h-3.5 w-3.5" />
                Choose File
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".csv,.json,text/csv,application/json"
                onChange={handleFileChange}
                className="hidden"
              />
            </div>
          </div>

          <textarea
            rows={8}
            value={rawText}
            onChange={(e) => handleParse(e.target.value)}
            placeholder={CSV_TEMPLATE}
            className="w-full rounded-md border border-[#CBD5E1] bg-[#F8FAFC] p-3 font-mono text-xs leading-relaxed text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#1E40AF] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
          />

          {error && (
            <div className="rounded-md border border-[#FECACA] bg-[#FEF2F2] px-4 py-2.5 text-sm text-[#991B1B]">
              {error}
            </div>
          )}

          {preview.length > 0 && (
            <div className="border-t border-[#E2E8F0] pt-4">
              <div className="mb-2 text-xs font-medium text-[#15803D]">
                Ready to import {preview.length} question{preview.length === 1 ? "" : "s"}
              </div>
              <ul className="divide-y divide-[#E2E8F0] max-h-40 overflow-y-auto">
                {preview.map((q) => (
                  <li key={q.id} className="py-2 text-sm text-[#0F172A]">
                    <p className="line-clamp-1 font-medium">{q.prompt}</p>
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      {q.category} · {q.difficulty} · {q.marks} pts
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {assessments.length > 0 && (
            <div>
              <label
                htmlFor="import-assign"
                className="mb-1.5 block text-xs font-medium text-[#475569]"
              >
                Assign Imported Questions To (optional)
              </label>
              <select
                id="import-assign"
                value={assignId}
                onChange={(e) => setAssignId(e.target.value)}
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
            type="button"
            onClick={handleCommit}
            disabled={preview.length === 0 && !rawText.trim()}
            className="rounded-md bg-[#1E40AF] px-5 py-2 text-sm font-medium text-white hover:bg-[#1E3A8A] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Import {preview.length > 0 ? `${preview.length} Questions` : "Questions"}
          </button>
        </div>
      </div>
    </div>
  );
}
