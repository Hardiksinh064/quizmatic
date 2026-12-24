export interface CompanyAdminUser {
  email: string;
  companyName: string;
  envManaged: boolean;
}

export interface AuthStatusResponse {
  envManaged: boolean;
  isConfigured: boolean;
  authenticated: boolean;
  user: CompanyAdminUser | null;
}

// Keep the session token strictly in memory (never in localStorage or sessionStorage).
let memoryToken: string | null = null;
let unauthorizedHandler: (() => void) | null = null;

export function getAuthToken(): string | null {
  return memoryToken;
}

export function setAuthToken(token: string | null): void {
  memoryToken = token;
}

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler;
}

export function notifyUnauthorized(): void {
  memoryToken = null;
  if (unauthorizedHandler) {
    unauthorizedHandler();
  }
}

export function getAuthHeaders(): Record<string, string> {
  if (!memoryToken) return {};
  return { Authorization: `Bearer ${memoryToken}` };
}
