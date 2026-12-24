import React, { useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
} from "lucide-react";
import { ASSESSMENT_BANNER_URL } from "../types";
import type { CompanyAdminUser } from "../lib/auth";
import { loginCompanyAdmin, signupCompanyAdmin } from "../lib/api";

interface AuthGateViewProps {
  isConfigured: boolean;
  envManaged: boolean;
  defaultCompanyName: string;
  sessionNotice?: string;
  onAuthenticated: (token: string, user: CompanyAdminUser) => void;
  onOpenCandidateCode: () => void;
  onCandidateJoin: (codeOrLink: string) => Promise<void>;
}

export function AuthGateView({
  isConfigured,
  envManaged,
  defaultCompanyName,
  sessionNotice,
  onAuthenticated,
  onOpenCandidateCode,
  onCandidateJoin,
}: AuthGateViewProps) {
  const [mode, setMode] = useState<"signin" | "signup" | "candidate">(
    !isConfigured && !envManaged ? "signup" : "signin"
  );
  const isSignUp = mode === "signup";
  const isCandidate = mode === "candidate";
  const [candidateCodeInput, setCandidateCodeInput] = useState("");
  const [candidateJoining, setCandidateJoining] = useState(false);

  const [companyName, setCompanyName] = useState(defaultCompanyName);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [bannerError, setBannerError] = useState(false);

  const switchMode = (nextMode: "signin" | "signup" | "candidate") => {
    setMode(nextMode);
    setError("");
    setConfirmPassword("");
  };

  const handleCandidateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const trimmed = candidateCodeInput.trim();
    if (!trimmed) {
      setError("Enter the access code or paste the exam link from your interviewer.");
      return;
    }
    setCandidateJoining(true);
    try {
      await onCandidateJoin(trimmed);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No active exam matched that code or link. Please double-check it."
      );
    } finally {
      setCandidateJoining(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setError("Enter a valid email address.");
      return;
    }

    if (isSignUp) {
      if (companyName.trim().length < 2) {
        setError("Enter your company name (at least 2 characters).");
        return;
      }
      if (password.length < 8) {
        setError("Password must be at least 8 characters long.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    } else if (!password) {
      setError("Enter your password to sign in.");
      return;
    }

    setSubmitting(true);
    try {
      const result = isSignUp
        ? await signupCompanyAdmin({
            companyName: companyName.trim(),
            email: trimmedEmail,
            password,
          })
        : await loginCompanyAdmin({
            email: trimmedEmail,
            password,
            companyName: defaultCompanyName,
          });
      onAuthenticated(result.token, result.user);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Authentication failed. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F4F6F9] text-[#0F172A] lg:flex-row">
      {/* Left Executive Brand Panel */}
      <aside className="relative flex flex-col justify-between overflow-hidden bg-[#0B1220] px-8 py-10 text-white lg:w-[46%] lg:px-12 lg:py-12">
        {!bannerError && (
          <img
            src={ASSESSMENT_BANNER_URL}
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            onError={() => setBannerError(true)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-15"
          />
        )}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0B1220]/90 via-[#0B1220]/80 to-[#0B1220]"
        />

        <div className="relative z-10 flex items-center gap-3">
          <svg
            width="30"
            height="30"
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
          <span className="font-display text-lg font-semibold tracking-[-0.02em] text-white">
            RoundCraft
          </span>
        </div>

        <div className="relative z-10 mt-10 max-w-md space-y-5 lg:mt-0">
          <h1 className="font-display text-3xl font-semibold leading-[1.15] tracking-[-0.025em] text-white sm:text-4xl">
            Company aptitude rounds, built for every role.
          </h1>
          <p className="text-sm leading-relaxed text-[#CBD5E1]">
            One dedicated hiring workspace to author custom questions, generate role-specific aptitude sets, run candidate tests, and review graded results.
          </p>
          <div className="grid grid-cols-1 gap-3 border-t border-white/10 pt-5 text-xs text-[#CBD5E1] sm:grid-cols-2">
            <div>
              <div className="font-semibold text-white">Multi-Role Hiring</div>
              <div className="mt-0.5 text-[#94A3B8]">
                Manage Engineering, Analytics, Operations, and more.
              </div>
            </div>
            <div>
              <div className="font-semibold text-white">Direct Candidate Access</div>
              <div className="mt-0.5 text-[#94A3B8]">
                Applicants join via round access code without signing in.
              </div>
            </div>
          </div>
        </div>

        <div className="relative z-10 mt-10 text-[11px] text-[#7E8EA8] lg:mt-0">
          Protected hiring administration portal
        </div>
      </aside>

      {/* Right Authentication Form */}
      <main className="flex flex-1 items-center justify-center px-6 py-12 sm:px-10">
        <div className="w-full max-w-md space-y-6">
          <div className="space-y-2">
            <h2 className="font-display text-2xl font-semibold tracking-[-0.02em] text-[#0F172A]">
              {isCandidate
                ? "Start your aptitude exam"
                : isSignUp
                ? "Create company account"
                : "Company sign in"}
            </h2>
            <p className="text-sm text-[#64748B]">
              {isCandidate
                ? "No account or password required. Enter the access code or paste the direct link shared by your interviewer."
                : isSignUp
                ? "Sign up with your email and password to build and manage aptitude rounds across roles."
                : "Sign in to manage hiring rounds, generate questions, and review candidate scores."}
            </p>
          </div>

          {/* Sign In / Sign Up / Candidate Exam Tabs */}
          <div
            role="tablist"
            aria-label="Portal mode"
            className="grid grid-cols-3 rounded-lg border border-[#E2E8F0] bg-[#E9EEF5] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === "signin"}
              onClick={() => switchMode("signin")}
              className={`rounded-md py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                mode === "signin"
                  ? "bg-white text-[#0F172A] shadow-xs"
                  : "text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isSignUp}
              onClick={() => switchMode("signup")}
              className={`rounded-md py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                isSignUp
                  ? "bg-white text-[#0F172A] shadow-xs"
                  : "text-[#64748B] hover:text-[#0F172A]"
              }`}
            >
              Sign Up
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={isCandidate}
              onClick={() => switchMode("candidate")}
              className={`rounded-md py-2 text-xs font-semibold transition-all whitespace-nowrap ${
                isCandidate
                  ? "bg-[#1E40AF] text-white shadow-xs"
                  : "text-[#1E40AF] hover:bg-white/60"
              }`}
            >
              Take Exam
            </button>
          </div>

          {sessionNotice && !isCandidate && (
            <div className="flex items-start gap-2.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-xs text-[#1E3A8A]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#1E40AF]" />
              <span>{sessionNotice}</span>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2.5 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-4 py-3 text-xs text-[#991B1B]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {isCandidate ? (
            <form
              onSubmit={handleCandidateSubmit}
              className="space-y-4 rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-7"
            >
              <div>
                <label
                  htmlFor="candidate-code"
                  className="mb-1.5 block text-xs font-medium text-[#475569]"
                >
                  Round Access Code or Exam Link
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                  <input
                    id="candidate-code"
                    type="text"
                    required
                    autoFocus
                    value={candidateCodeInput}
                    onChange={(e) => {
                      setCandidateCodeInput(e.target.value);
                      setError("");
                    }}
                    placeholder="e.g. RC-ABC123 or paste link"
                    className="h-11 w-full rounded-md border border-[#CBD5E1] bg-white pl-9 pr-3 font-mono text-sm tracking-wide text-[#0F172A] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={candidateJoining}
                className="btn-primary flex h-11 w-full items-center justify-center gap-2 rounded-md text-sm font-medium disabled:opacity-60"
              >
                {candidateJoining ? "Opening Exam..." : "Open Exam"}
                {!candidateJoining && <ArrowRight className="h-4 w-4" />}
              </button>

              <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 text-xs leading-relaxed text-[#475569]">
                <div className="font-semibold text-[#0F172A]">Before you start</div>
                <ul className="mt-1.5 list-disc space-y-1 pl-4">
                  <li>Use the code or link given by your interviewer.</li>
                  <li>Your exam may open in fullscreen and count tab switches.</li>
                  <li>Answers are graded automatically after you submit.</li>
                </ul>
              </div>
            </form>
          ) : (
          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:p-7"
          >
            {isSignUp && (
              <div>
                <label
                  htmlFor="auth-company"
                  className="mb-1.5 block text-xs font-medium text-[#475569]"
                >
                  Company Name
                </label>
                <div className="relative">
                  <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                  <input
                    id="auth-company"
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="e.g. Northstar Labs"
                    className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="mb-1.5 block text-xs font-medium text-[#475569]"
              >
                Email Address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  id="auth-email"
                  type="email"
                  autoComplete={isSignUp ? "email" : "username"}
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@company.com"
                  className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="mb-1.5 block text-xs font-medium text-[#475569]"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete={isSignUp ? "new-password" : "current-password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    isSignUp ? "Minimum 8 characters" : "Enter your password"
                  }
                  className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white pl-9 pr-10 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#64748B] hover:text-[#0F172A]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            {isSignUp && (
              <div>
                <label
                  htmlFor="auth-confirm"
                  className="mb-1.5 block text-xs font-medium text-[#475569]"
                >
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
                  <input
                    id="auth-confirm"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    className="h-10 w-full rounded-md border border-[#CBD5E1] bg-white pl-9 pr-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none focus:ring-2 focus:ring-[#1E40AF]/15"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-primary flex h-10 w-full items-center justify-center gap-2 rounded-md text-sm font-medium disabled:opacity-60"
            >
              {submitting
                ? isSignUp
                  ? "Creating Account..."
                  : "Signing In..."
                : isSignUp
                ? "Create Account"
                : "Sign In to Workspace"}
              {!submitting && <ArrowRight className="h-4 w-4" />}
            </button>

            <div className="pt-1 text-center text-xs text-[#64748B]">
              {isSignUp ? (
                <>
                  Already have an account?{" "}
                  <button
                    type="button"
                    onClick={() => switchMode("signin")}
                    className="font-semibold text-[#1E40AF] hover:underline"
                  >
                    Sign in
                  </button>
                </>
              ) : (
                <>
                  Don&apos;t have an account?{" "}
                  <button
                    type="button"
                    onClick={() => switchMode("signup")}
                    className="font-semibold text-[#1E40AF] hover:underline"
                  >
                    Sign up
                  </button>
                </>
              )}
            </div>
          </form>
          )}

          <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-5 text-xs text-[#64748B]">
            <span>
              {isCandidate
                ? "Company admin or interviewer?"
                : "Candidate taking an aptitude test?"}
            </span>
            <button
              type="button"
              onClick={() =>
                isCandidate ? switchMode("signin") : onOpenCandidateCode()
              }
              className="inline-flex items-center gap-1.5 font-medium text-[#1E40AF] hover:underline whitespace-nowrap shrink-0"
            >
              {isCandidate ? (
                "Go to Company Sign In"
              ) : (
                <>
                  <KeyRound className="h-3.5 w-3.5" />
                  Enter access code
                </>
              )}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
}
