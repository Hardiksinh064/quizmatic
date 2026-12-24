import React, { useEffect, useState } from "react";
import { AlertCircle, Check, X } from "lucide-react";
import type { CompanyAdminUser } from "../lib/auth";
import {
  changeCompanyAdminPassword,
  updateCompanyAdminProfile,
} from "../lib/api";

interface AccountModalProps {
  open: boolean;
  user: CompanyAdminUser;
  onClose: () => void;
  onSessionUpdated: (token: string, user: CompanyAdminUser, notice: string) => void;
}

export function AccountModal({
  open,
  user,
  onClose,
  onSessionUpdated,
}: AccountModalProps) {
  const [companyName, setCompanyName] = useState(user.companyName);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [profileSaving, setProfileSaving] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => {
    if (open) {
      setCompanyName(user.companyName);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setError("");
      setSuccess("");
    }
  }, [open, user.companyName]);

  if (!open) return null;

  const handleSaveCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (companyName.trim().length < 2) {
      setError("Company name must be at least 2 characters.");
      return;
    }
    setProfileSaving(true);
    try {
      const result = await updateCompanyAdminProfile({
        companyName: companyName.trim(),
      });
      setSuccess("Company profile updated.");
      onSessionUpdated(result.token, result.user, "Company name updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update company name.");
    } finally {
      setProfileSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    if (!currentPassword) {
      setError("Enter your current password.");
      return;
    }
    if (newPassword.length < 8) {
      setError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }
    setPasswordSaving(true);
    try {
      const result = await changeCompanyAdminPassword({
        currentPassword,
        newPassword,
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setSuccess("Password updated. Other sessions have been signed out.");
      onSessionUpdated(result.token, result.user, "Admin password updated.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change password.");
    } finally {
      setPasswordSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-6 space-y-5 shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#0F172A]">
              Company Account
            </h3>
            <p className="mt-0.5 text-xs text-[#64748B]">
              Signed in as <span className="font-medium text-[#334155]">{user.email}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close account settings"
            className="text-[#64748B] hover:text-[#0F172A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="flex items-start gap-2 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2 text-xs text-[#166534]">
            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{success}</span>
          </div>
        )}

        <form onSubmit={handleSaveCompany} className="space-y-3">
          <div>
            <label
              htmlFor="acct-company"
              className="mb-1 block text-xs font-medium text-[#475569]"
            >
              Company Name
            </label>
            <div className="flex gap-2">
              <input
                id="acct-company"
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="h-9 flex-1 rounded-md border border-[#CBD5E1] px-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
              />
              <button
                type="submit"
                disabled={profileSaving}
                className="rounded-md border border-[#CBD5E1] bg-white px-3 text-xs font-medium text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                {profileSaving ? "Saving..." : "Save"}
              </button>
            </div>
          </div>
        </form>

        <div className="border-t border-[#E2E8F0] pt-4">
          <h4 className="mb-2.5 text-xs font-semibold text-[#0F172A]">
            Change Admin Password
          </h4>
          {user.envManaged ? (
            <p className="rounded-md border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 text-xs leading-relaxed text-[#475569]">
              This account password is configured through your environment secrets. Update{" "}
              <span className="font-mono text-[#0F172A]">COMPANY_ADMIN_PASSWORD</span>{" "}
              in Settings &gt; Secrets to change it.
            </p>
          ) : (
            <form onSubmit={handleChangePassword} className="space-y-2.5">
              <input
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Current password"
                className="h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
              />
              <input
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="New password (min 8 characters)"
                className="h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
              />
              <input
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                className="h-9 w-full rounded-md border border-[#CBD5E1] px-3 text-sm text-[#0F172A] focus:border-[#1E40AF] focus:outline-none"
              />
              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={passwordSaving}
                  className="btn-primary rounded-md px-4 py-2 text-xs font-medium disabled:opacity-50"
                >
                  {passwordSaving ? "Updating..." : "Update Password"}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
