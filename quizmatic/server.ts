import "dotenv/config";
import express from "express";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

// --- Company Admin Authentication (Sign In & Sign Up) ---
const SESSION_SECRET =
  process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString("hex");
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 12;

interface StoredAdminAccount {
  email: string;
  companyName: string;
  passwordSalt: string;
  passwordHash: string;
  tokenVersion: number;
  createdAt: string;
}

interface SessionPayload {
  sub: string;
  email: string;
  companyName: string;
  envManaged: boolean;
  ver: number;
  jti: string;
  exp: number;
}

const accountsByEmail = new Map<string, StoredAdminAccount>();
let envTokenVersion = 1;
let envCompanyName = "Northstar Labs";
const revokedTokenIds = new Set<string>();
const authAttempts = new Map<string, { count: number; resetAt: number }>();

function getEnvAdminCredentials(): { email: string; password: string } | null {
  const password = process.env.COMPANY_ADMIN_PASSWORD?.trim() ?? "";
  if (!password) return null;
  const email = (process.env.COMPANY_ADMIN_EMAIL?.trim() || "admin@company.local").toLowerCase();
  return { email, password };
}

function isAuthEnvManaged(): boolean {
  return getEnvAdminCredentials() !== null;
}

function isAuthConfigured(): boolean {
  return isAuthEnvManaged() || accountsByEmail.size > 0;
}

function hashPasswordScrypt(password: string, saltHex: string): string {
  return crypto.scryptSync(password, saltHex, 64).toString("hex");
}

function verifyPasswordScrypt(password: string, saltHex: string, expectedHex: string): boolean {
  const derived = crypto.scryptSync(password, saltHex, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function safeStringEqual(a: string, b: string): boolean {
  const hashA = crypto.createHash("sha256").update(a).digest();
  const hashB = crypto.createHash("sha256").update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) && email.length <= 160;
}

function getClientIp(req: express.Request): string {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) {
    return forwarded.split(",")[0].trim();
  }
  return req.socket.remoteAddress || "unknown";
}

function checkAuthRateLimit(ip: string): boolean {
  const now = Date.now();
  const record = authAttempts.get(ip);
  if (!record || now > record.resetAt) {
    authAttempts.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (record.count >= RATE_LIMIT_MAX_ATTEMPTS) {
    return false;
  }
  record.count += 1;
  return true;
}

function clearAuthRateLimit(ip: string): void {
  authAttempts.delete(ip);
}

function signSessionToken(params: {
  email: string;
  companyName: string;
  envManaged: boolean;
  tokenVersion: number;
}): string {
  const payload: SessionPayload = {
    sub: "company-admin",
    email: params.email,
    companyName: params.companyName,
    envManaged: params.envManaged,
    ver: params.tokenVersion,
    jti: crypto.randomBytes(12).toString("hex"),
    exp: Date.now() + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encoded)
    .digest("base64url");
  return `${encoded}.${sig}`;
}

function verifySessionToken(token: string): SessionPayload | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const expectedSig = crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(encoded)
    .digest("base64url");
  if (!safeStringEqual(sig, expectedSig)) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as SessionPayload;
    if (
      payload.sub !== "company-admin" ||
      typeof payload.email !== "string" ||
      typeof payload.exp !== "number" ||
      payload.exp < Date.now() ||
      revokedTokenIds.has(payload.jti)
    ) {
      return null;
    }

    if (payload.envManaged) {
      const envCreds = getEnvAdminCredentials();
      if (!envCreds || !safeStringEqual(payload.email, envCreds.email)) {
        return null;
      }
      if (payload.ver !== envTokenVersion) return null;
    } else {
      const account = accountsByEmail.get(payload.email);
      if (!account || payload.ver !== account.tokenVersion) return null;
    }

    return payload;
  } catch {
    return null;
  }
}

function extractBearerToken(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== "string") return null;
  const match = header.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

function getAuthenticatedSession(req: express.Request): SessionPayload | null {
  const token = extractBearerToken(req);
  if (!token) return null;
  return verifySessionToken(token);
}

function requireCompanyAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const session = getAuthenticatedSession(req);
  if (!session) {
    res.status(401).json({ error: "Please sign in to continue." });
    return;
  }
  (req as express.Request & { companySession?: SessionPayload }).companySession =
    session;
  next();
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in the server environment.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

interface GenerateQuestionsBody {
  role?: string;
  industry?: string;
  experienceLevel?: string;
  categories?: string[];
  difficulty?: string;
  questionType?: string;
  count?: number;
  requirements?: string;
  avoidPrompts?: string[];
  speed?: "fast" | "balanced";
  batchFocus?: string;
}

const QUESTION_RESPONSE_SCHEMA = {
  type: "object",
  properties: {
    questions: {
      type: "array",
      items: {
        type: "object",
        properties: {
          type: { type: "string", enum: ["mcq", "multi", "short"] },
          category: { type: "string" },
          difficulty: { type: "string", enum: ["Easy", "Medium", "Hard"] },
          prompt: { type: "string" },
          explanation: { type: "string" },
          options: { type: "array", items: { type: "string" } },
          correctOptionIndices: { type: "array", items: { type: "integer" } },
          shortAnswer: { type: "string" },
          marks: { type: "integer" },
          timeSeconds: { type: "integer" },
        },
        required: [
          "type",
          "category",
          "difficulty",
          "prompt",
          "explanation",
          "options",
          "correctOptionIndices",
          "shortAnswer",
          "marks",
          "timeSeconds",
        ],
      },
    },
  },
  required: ["questions"],
};

function sanitizeString(value: unknown, maxLen: number): string {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, maxLen);
}

function clampCount(raw: unknown): number {
  const num = Number(raw);
  if (!Number.isFinite(num)) return 5;
  return Math.max(1, Math.min(25, Math.round(num)));
}

function isRetryableStatus(err: unknown): boolean {
  const status =
    (err as { status?: number; statusCode?: number; code?: number })?.status ??
    (err as { status?: number; statusCode?: number; code?: number })?.statusCode ??
    (err as { status?: number; statusCode?: number; code?: number })?.code;
  return status === 429 || status === 500 || status === 503 || status === 504;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s.`));
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function callModel(
  ai: GoogleGenAI,
  model: "gemini-3.5-flash-lite" | "gemini-helium",
  inputText: string,
  timeoutMs: number
) {
  return withTimeout(
    ai.interactions.create({
      model,
      system_instruction:
        "Corporate aptitude test author. Return only accurate JSON matching the schema. Always solve the problem accurately in `explanation` (1-2 concise steps) BEFORE writing `options`, `correctOptionIndices`, or `shortAnswer`. Ensure the marked answer matches your solved result exactly. No letter prefixes inside option strings.",
      input: inputText,
      generation_config: {
        thinking_level: "minimal",
      },
      store: false,
      stream: false,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: QUESTION_RESPONSE_SCHEMA,
      },
    }),
    timeoutMs,
    model
  );
}

async function createInteractionWithRetry(
  ai: GoogleGenAI,
  inputText: string,
  speed: "fast" | "balanced"
) {
  if (speed === "balanced") {
    try {
      return await callModel(ai, "gemini-helium", inputText, 18000);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (isRetryableStatus(err) || msg.includes("timed out")) {
        return await callModel(ai, "gemini-3.5-flash-lite", inputText, 25000);
      }
      throw err;
    }
  }

  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await callModel(ai, "gemini-3.5-flash-lite", inputText, 25000);
    } catch (err) {
      lastError = err;
      if (attempt === 0 && isRetryableStatus(err)) {
        await new Promise((resolve) => setTimeout(resolve, 400));
        continue;
      }
      throw err;
    }
  }
  throw lastError;
}

const app = express();
app.use(express.json({ limit: "1mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/api/auth/status", (req, res) => {
  const envManaged = isAuthEnvManaged();
  const configured = isAuthConfigured();
  const session = getAuthenticatedSession(req);
  let user: { email: string; companyName: string; envManaged: boolean } | null = null;
  if (session) {
    if (session.envManaged) {
      user = {
        email: session.email,
        companyName: envCompanyName || session.companyName,
        envManaged: true,
      };
    } else {
      const account = accountsByEmail.get(session.email);
      if (account) {
        user = {
          email: account.email,
          companyName: account.companyName,
          envManaged: false,
        };
      }
    }
  }
  res.json({
    envManaged,
    isConfigured: configured,
    authenticated: Boolean(user),
    user,
  });
});

function handleSignUp(req: express.Request, res: express.Response) {
  const ip = getClientIp(req);
  if (!checkAuthRateLimit(ip)) {
    res.status(429).json({
      error: "Too many attempts. Please wait a few minutes and try again.",
    });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const companyName = sanitizeString(body.companyName, 100);
  const email = sanitizeString(body.email, 160).toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";

  if (!companyName || companyName.length < 2) {
    res.status(400).json({ error: "Enter your company name (at least 2 characters)." });
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ error: "Enter a valid email address." });
    return;
  }
  if (password.length < 8 || password.length > 128) {
    res.status(400).json({ error: "Password must be between 8 and 128 characters." });
    return;
  }

  const envCreds = getEnvAdminCredentials();
  if (envCreds && safeStringEqual(email, envCreds.email)) {
    res.status(409).json({
      error: "An account with this email already exists. Please sign in.",
    });
    return;
  }
  if (accountsByEmail.has(email)) {
    res.status(409).json({
      error: "An account with this email already exists. Please sign in.",
    });
    return;
  }

  const saltHex = crypto.randomBytes(16).toString("hex");
  const hashHex = hashPasswordScrypt(password, saltHex);

  const account: StoredAdminAccount = {
    email,
    companyName,
    passwordSalt: saltHex,
    passwordHash: hashHex,
    tokenVersion: 1,
    createdAt: new Date().toISOString(),
  };
  accountsByEmail.set(email, account);
  clearAuthRateLimit(ip);

  const token = signSessionToken({
    email: account.email,
    companyName: account.companyName,
    envManaged: false,
    tokenVersion: account.tokenVersion,
  });
  res.status(201).json({
    token,
    user: {
      email: account.email,
      companyName: account.companyName,
      envManaged: false,
    },
  });
}

app.post("/api/auth/signup", handleSignUp);
app.post("/api/auth/setup", handleSignUp);

app.post("/api/auth/login", (req, res) => {
  const ip = getClientIp(req);
  if (!checkAuthRateLimit(ip)) {
    res.status(429).json({
      error: "Too many sign-in attempts. Please wait a few minutes and try again.",
    });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const email = sanitizeString(body.email, 160).toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";

  if (!email || !password) {
    res.status(400).json({ error: "Enter both email and password." });
    return;
  }

  // Check registered Sign Up accounts first.
  const account = accountsByEmail.get(email);
  if (account) {
    const passOk = verifyPasswordScrypt(
      password,
      account.passwordSalt,
      account.passwordHash
    );
    if (!passOk) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }
    clearAuthRateLimit(ip);
    const token = signSessionToken({
      email: account.email,
      companyName: account.companyName,
      envManaged: false,
      tokenVersion: account.tokenVersion,
    });
    res.json({
      token,
      user: {
        email: account.email,
        companyName: account.companyName,
        envManaged: false,
      },
    });
    return;
  }

  // Fall back to optional env-configured admin credentials.
  const envCreds = getEnvAdminCredentials();
  if (envCreds) {
    const emailOk = safeStringEqual(email, envCreds.email);
    const passOk = safeStringEqual(password, envCreds.password);
    if (!emailOk || !passOk) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }
    const suppliedCompany = sanitizeString(body.companyName, 100);
    if (suppliedCompany) {
      envCompanyName = suppliedCompany;
    }
    clearAuthRateLimit(ip);
    const token = signSessionToken({
      email: envCreds.email,
      companyName: envCompanyName,
      envManaged: true,
      tokenVersion: envTokenVersion,
    });
    res.json({
      token,
      user: {
        email: envCreds.email,
        companyName: envCompanyName,
        envManaged: true,
      },
    });
    return;
  }

  res.status(401).json({ error: "Invalid email or password." });
});

app.post("/api/auth/logout", (req, res) => {
  const session = getAuthenticatedSession(req);
  if (session) {
    revokedTokenIds.add(session.jti);
  }
  res.json({ ok: true });
});

app.post("/api/auth/change-password", requireCompanyAuth, (req, res) => {
  const session = (req as express.Request & { companySession?: SessionPayload })
    .companySession!;
  if (session.envManaged) {
    res.status(400).json({
      error: "This account is managed via environment secrets. Update COMPANY_ADMIN_PASSWORD in Settings > Secrets.",
    });
    return;
  }

  const account = accountsByEmail.get(session.email);
  if (!account) {
    res.status(401).json({ error: "Account not found. Please sign in again." });
    return;
  }

  const body = (req.body ?? {}) as Record<string, unknown>;
  const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
  const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";

  if (
    !verifyPasswordScrypt(
      currentPassword,
      account.passwordSalt,
      account.passwordHash
    )
  ) {
    res.status(401).json({ error: "Current password is incorrect." });
    return;
  }
  if (newPassword.length < 8 || newPassword.length > 128) {
    res.status(400).json({ error: "New password must be between 8 and 128 characters." });
    return;
  }

  const nextSalt = crypto.randomBytes(16).toString("hex");
  account.passwordSalt = nextSalt;
  account.passwordHash = hashPasswordScrypt(newPassword, nextSalt);
  account.tokenVersion += 1;

  const token = signSessionToken({
    email: account.email,
    companyName: account.companyName,
    envManaged: false,
    tokenVersion: account.tokenVersion,
  });
  res.json({
    token,
    user: {
      email: account.email,
      companyName: account.companyName,
      envManaged: false,
    },
  });
});

app.patch("/api/auth/profile", requireCompanyAuth, (req, res) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const companyName = sanitizeString(body.companyName, 100);
  if (!companyName || companyName.length < 2) {
    res.status(400).json({ error: "Enter a valid company name (at least 2 characters)." });
    return;
  }

  const session = (req as express.Request & { companySession?: SessionPayload })
    .companySession!;

  if (session.envManaged) {
    envCompanyName = companyName;
    const token = signSessionToken({
      email: session.email,
      companyName: envCompanyName,
      envManaged: true,
      tokenVersion: envTokenVersion,
    });
    res.json({
      token,
      user: {
        email: session.email,
        companyName: envCompanyName,
        envManaged: true,
      },
    });
    return;
  }

  const account = accountsByEmail.get(session.email);
  if (!account) {
    res.status(401).json({ error: "Account not found. Please sign in again." });
    return;
  }
  account.companyName = companyName;
  const token = signSessionToken({
    email: account.email,
    companyName: account.companyName,
    envManaged: false,
    tokenVersion: account.tokenVersion,
  });
  res.json({
    token,
    user: {
      email: account.email,
      companyName: account.companyName,
      envManaged: false,
    },
  });
});

// --- Multi-Company Isolated Exam & Submissions Store ---
// Each company email gets its own isolated workspace stored under workspacesByEmail.
// Zero passwords/credentials are ever written to disk.
// Candidates receive an opaque short tenantId in direct links so company emails are never exposed.
const DATA_DIR = path.resolve(__dirname, "data");
const SHARED_STORE_PATH = path.resolve(DATA_DIR, "roundcraft_shared_exams.json");

interface SharedQuestion {
  id: string;
  type: "mcq" | "multi" | "short";
  category: string;
  difficulty: "Easy" | "Medium" | "Hard";
  prompt: string;
  options: string[];
  correctOptionIndices: number[];
  shortAnswer: string;
  explanation: string;
  marks: number;
  timeSeconds: number;
  source: "custom" | "generated";
  roleTag: string;
  createdAt: string;
  updatedAt: string;
}

interface SharedAssessment {
  id: string;
  code: string;
  title: string;
  role: string;
  department: string;
  experienceLevel: string;
  description: string;
  instructions: string;
  status: "draft" | "active" | "archived";
  durationMinutes: number;
  passingPercentage: number;
  negativeMarkingEnabled: boolean;
  negativePenalty: number;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  showResultsAfterSubmit: boolean;
  strictFocusMode?: boolean;
  maxTabSwitches?: number;
  questionIds: string[];
  createdAt: string;
  updatedAt: string;
}

interface CompanyWorkspace {
  tenantId: string;
  companyName: string;
  initialized: boolean;
  questions: SharedQuestion[];
  assessments: SharedAssessment[];
  submissions: Array<Record<string, unknown>>;
  updatedAt: string;
}

interface MultiTenantStore {
  workspacesByEmail: Record<string, CompanyWorkspace>;
  updatedAt: string;
}

function getTenantId(email: string): string {
  return crypto
    .createHash("sha256")
    .update(`roundcraft-tenant:${email.trim().toLowerCase()}`)
    .digest("hex")
    .slice(0, 10);
}

function createEmptyStore(): MultiTenantStore {
  return {
    workspacesByEmail: {},
    updatedAt: new Date().toISOString(),
  };
}

function createEmptyWorkspace(email: string, companyName: string): CompanyWorkspace {
  return {
    tenantId: getTenantId(email),
    companyName: companyName.trim().slice(0, 100) || "Company Workspace",
    initialized: false,
    questions: [],
    assessments: [],
    submissions: [],
    updatedAt: new Date().toISOString(),
  };
}

function loadMultiTenantStore(): MultiTenantStore {
  try {
    if (!SHARED_STORE_PATH.startsWith(DATA_DIR + path.sep)) {
      return createEmptyStore();
    }
    if (!fs.existsSync(SHARED_STORE_PATH)) {
      return createEmptyStore();
    }
    const raw = fs.readFileSync(SHARED_STORE_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<MultiTenantStore>;
    if (
      parsed.workspacesByEmail &&
      typeof parsed.workspacesByEmail === "object" &&
      !Array.isArray(parsed.workspacesByEmail)
    ) {
      const normalized: Record<string, CompanyWorkspace> = {};
      for (const [key, ws] of Object.entries(parsed.workspacesByEmail)) {
        const emailKey = key.trim().toLowerCase();
        if (!emailKey || !ws || typeof ws !== "object") continue;
        const rawWs = ws as Partial<CompanyWorkspace>;
        normalized[emailKey] = {
          tenantId:
            typeof rawWs.tenantId === "string" && rawWs.tenantId.trim()
              ? rawWs.tenantId.trim()
              : getTenantId(emailKey),
          companyName:
            typeof rawWs.companyName === "string" && rawWs.companyName.trim()
              ? rawWs.companyName.trim().slice(0, 100)
              : "Company Workspace",
          initialized: Boolean(rawWs.initialized),
          questions: Array.isArray(rawWs.questions) ? rawWs.questions : [],
          assessments: Array.isArray(rawWs.assessments) ? rawWs.assessments : [],
          submissions: Array.isArray(rawWs.submissions) ? rawWs.submissions : [],
          updatedAt:
            typeof rawWs.updatedAt === "string"
              ? rawWs.updatedAt
              : new Date().toISOString(),
        };
      }
      return {
        workspacesByEmail: normalized,
        updatedAt:
          typeof parsed.updatedAt === "string"
            ? parsed.updatedAt
            : new Date().toISOString(),
      };
    }
    return createEmptyStore();
  } catch {
    return createEmptyStore();
  }
}

let multiTenantStore: MultiTenantStore = loadMultiTenantStore();

function saveMultiTenantStore(): void {
  try {
    if (!SHARED_STORE_PATH.startsWith(DATA_DIR + path.sep)) return;
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    multiTenantStore.updatedAt = new Date().toISOString();
    const tmpPath = `${SHARED_STORE_PATH}.tmp`;
    if (!tmpPath.startsWith(DATA_DIR + path.sep)) return;
    fs.writeFileSync(tmpPath, JSON.stringify(multiTenantStore, null, 2), "utf8");
    fs.renameSync(tmpPath, SHARED_STORE_PATH);
  } catch (err) {
    console.error("Could not persist multi-company exam store:", err);
  }
}

function getOrCreateWorkspace(email: string, companyName: string): CompanyWorkspace {
  const key = email.trim().toLowerCase();
  let ws = multiTenantStore.workspacesByEmail[key];
  if (!ws) {
    ws = createEmptyWorkspace(key, companyName);
    multiTenantStore.workspacesByEmail[key] = ws;
  }
  return ws;
}

function findAssessmentAcrossWorkspaces(
  codeOrId: string,
  preferredTenantId?: string
): { workspace: CompanyWorkspace; assessment: SharedAssessment } | undefined {
  const needle = codeOrId.trim();
  if (!needle) return undefined;
  const upper = needle.toUpperCase();
  const tenantFilter = (preferredTenantId ?? "").trim().toLowerCase();

  const workspaces = Object.values(multiTenantStore.workspacesByEmail);

  // If a tenantId is supplied (from a company's direct share link), strictly search that company first.
  if (tenantFilter) {
    const targeted = workspaces.find(
      (ws) => ws.tenantId.toLowerCase() === tenantFilter
    );
    if (!targeted) return undefined;
    const match = targeted.assessments.find(
      (a) => a.id === needle || a.code.toUpperCase() === upper
    );
    return match ? { workspace: targeted, assessment: match } : undefined;
  }

  // Otherwise match by unique code or ID across workspaces (most recently updated first).
  const ordered = [...workspaces].sort(
    (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
  );
  for (const ws of ordered) {
    const match = ws.assessments.find(
      (a) => a.id === needle || a.code.toUpperCase() === upper
    );
    if (match) return { workspace: ws, assessment: match };
  }
  return undefined;
}

function normalizeShortTextServer(val: string): string {
  return val.trim().toLowerCase().replace(/,/g, "").replace(/\s+/g, " ");
}

function isShortAnswerCorrectServer(given: string, expected: string): boolean {
  const normGiven = normalizeShortTextServer(given);
  if (!normGiven) return false;
  const variants = expected
    .split("|")
    .map((v) => normalizeShortTextServer(v))
    .filter(Boolean);
  for (const target of variants) {
    if (normGiven === target) return true;
    const gClean = normGiven.replace(/%$/, "").trim();
    const tClean = target.replace(/%$/, "").trim();
    const gNum = Number(gClean);
    const tNum = Number(tClean);
    if (
      gClean !== "" &&
      tClean !== "" &&
      Number.isFinite(gNum) &&
      Number.isFinite(tNum) &&
      Math.abs(gNum - tNum) <= 0.01
    ) {
      return true;
    }
  }
  return false;
}

// Fetch the signed-in company's isolated workspace strictly scoped to session.email.
app.get("/api/workspace", requireCompanyAuth, (req, res) => {
  const session = (req as express.Request & { companySession?: SessionPayload })
    .companySession!;
  const ws = getOrCreateWorkspace(session.email, session.companyName);
  res.json({
    tenantId: ws.tenantId,
    companyName: ws.companyName || session.companyName,
    initialized: ws.initialized,
    questions: ws.questions,
    assessments: ws.assessments,
    submissions: ws.submissions,
    updatedAt: ws.updatedAt,
  });
});

// Admin publishes/syncs assessments and questions strictly inside their own company workspace.
app.post("/api/workspace/sync", requireCompanyAuth, (req, res) => {
  const session = (req as express.Request & { companySession?: SessionPayload })
    .companySession!;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const companyName = sanitizeString(body.companyName, 100);
  const rawQuestions = Array.isArray(body.questions) ? body.questions : null;
  const rawAssessments = Array.isArray(body.assessments) ? body.assessments : null;

  if (!rawQuestions || !rawAssessments) {
    res.status(400).json({ error: "Invalid sync payload." });
    return;
  }

  const ws = getOrCreateWorkspace(session.email, companyName || session.companyName);
  if (companyName) {
    ws.companyName = companyName;
  }
  ws.initialized = true;
  ws.questions = rawQuestions.slice(0, 1000) as SharedQuestion[];
  ws.assessments = rawAssessments.slice(0, 200) as SharedAssessment[];
  ws.updatedAt = new Date().toISOString();
  saveMultiTenantStore();

  res.json({
    ok: true,
    tenantId: ws.tenantId,
    syncedAssessments: ws.assessments.length,
    syncedQuestions: ws.questions.length,
    updatedAt: ws.updatedAt,
  });
});

// Admin fetches submissions strictly belonging to their own company email.
app.get("/api/workspace/submissions", requireCompanyAuth, (req, res) => {
  const session = (req as express.Request & { companySession?: SessionPayload })
    .companySession!;
  const ws = getOrCreateWorkspace(session.email, session.companyName);
  res.json({ submissions: ws.submissions });
});

// Admin saves a reviewer note on one of their own company's submissions.
app.patch("/api/workspace/submissions/:id/note", requireCompanyAuth, (req, res) => {
  const session = (req as express.Request & { companySession?: SessionPayload })
    .companySession!;
  const subId = sanitizeString(req.params.id, 80);
  const body = (req.body ?? {}) as Record<string, unknown>;
  const note = sanitizeString(body.note, 2000);

  const ws = getOrCreateWorkspace(session.email, session.companyName);
  const target = ws.submissions.find((s) => s.id === subId);
  if (!target) {
    res.status(404).json({ error: "Submission not found." });
    return;
  }
  target.reviewerNote = note;
  ws.updatedAt = new Date().toISOString();
  saveMultiTenantStore();
  res.json({ ok: true });
});

// Public candidate endpoint: fetch an exam by access code or ID WITHOUT answer keys or owner email.
app.get("/api/public/assessments/:codeOrId", (req, res) => {
  const codeOrId = sanitizeString(req.params.codeOrId, 80);
  const tenantId = sanitizeString(
    typeof req.query.t === "string" ? req.query.t : "",
    32
  );
  const found = findAssessmentAcrossWorkspaces(codeOrId, tenantId);
  if (!found) {
    res.status(404).json({
      error: "No published assessment matches that code or link.",
    });
    return;
  }
  const { workspace, assessment } = found;
  if (assessment.status === "archived") {
    res.status(403).json({
      error: "This assessment round is closed and no longer accepting submissions.",
    });
    return;
  }

  const qMap = new Map(workspace.questions.map((q) => [q.id, q]));
  const sanitizedQuestions = assessment.questionIds
    .map((id) => qMap.get(id))
    .filter((q): q is SharedQuestion => Boolean(q))
    .map((q) => ({
      id: q.id,
      type: q.type,
      category: q.category,
      difficulty: q.difficulty,
      prompt: q.prompt,
      options: q.options,
      // Answer key & explanation intentionally omitted prior to submission.
      correctOptionIndices: [],
      shortAnswer: "",
      explanation: "",
      marks: q.marks,
      timeSeconds: q.timeSeconds,
      source: q.source,
      roleTag: q.roleTag,
      createdAt: q.createdAt,
      updatedAt: q.updatedAt,
    }));

  if (sanitizedQuestions.length === 0) {
    res.status(400).json({
      error: "This assessment round currently has no questions assigned.",
    });
    return;
  }

  res.json({
    companyName: workspace.companyName,
    tenantId: workspace.tenantId,
    assessment,
    questions: sanitizedQuestions,
  });
});

// Public candidate pre-check: confirms whether an email already submitted this round (never leaks answers or scores).
app.get("/api/public/assessments/:codeOrId/check-attempt", (req, res) => {
  const codeOrId = sanitizeString(req.params.codeOrId, 80);
  const email = sanitizeString(
    typeof req.query.email === "string" ? req.query.email : "",
    160
  ).toLowerCase();
  const tenantId = sanitizeString(
    typeof req.query.t === "string" ? req.query.t : "",
    32
  );
  if (!email) {
    res.json({ alreadySubmitted: false });
    return;
  }
  const found = findAssessmentAcrossWorkspaces(codeOrId, tenantId);
  if (!found) {
    res.status(404).json({ error: "Assessment not found." });
    return;
  }
  const { workspace, assessment } = found;
  const alreadySubmitted = workspace.submissions.some(
    (s) =>
      s.assessmentId === assessment.id &&
      typeof s.candidateEmail === "string" &&
      s.candidateEmail.trim().toLowerCase() === email
  );
  res.json({ alreadySubmitted });
});

// Public candidate submission endpoint: grades server-side and saves strictly to the owning company.
app.post("/api/public/assessments/:codeOrId/submit", (req, res) => {
  const codeOrId = sanitizeString(req.params.codeOrId, 80);
  const body = (req.body ?? {}) as Record<string, unknown>;
  const tenantId = sanitizeString(
    typeof req.query.t === "string"
      ? req.query.t
      : typeof body.tenantId === "string"
      ? body.tenantId
      : "",
    32
  );
  const found = findAssessmentAcrossWorkspaces(codeOrId, tenantId);
  if (!found) {
    res.status(404).json({ error: "Assessment not found." });
    return;
  }
  const { workspace, assessment } = found;
  if (assessment.status === "archived") {
    res.status(403).json({ error: "This assessment round is closed." });
    return;
  }

  const candidateName = sanitizeString(body.candidateName, 120) || "Candidate";
  const candidateEmail = sanitizeString(body.candidateEmail, 160);
  const normalizedEmail = candidateEmail.toLowerCase();

  if (!normalizedEmail || !isValidEmail(normalizedEmail)) {
    res.status(400).json({
      error: "A valid candidate email address is required to submit this exam.",
    });
    return;
  }

  const alreadySubmitted = workspace.submissions.some(
    (s) =>
      s.assessmentId === assessment.id &&
      typeof s.candidateEmail === "string" &&
      s.candidateEmail.trim().toLowerCase() === normalizedEmail
  );
  if (alreadySubmitted) {
    res.status(409).json({
      error: "You have already completed this exam. Retakes are not allowed.",
    });
    return;
  }
  const startedAt =
    typeof body.startedAt === "string" && body.startedAt.trim()
      ? body.startedAt.trim().slice(0, 64)
      : new Date().toISOString();
  const timeSpentSeconds = Math.max(
    1,
    Math.min(24 * 3600, Math.round(Number(body.timeSpentSeconds) || 1))
  );
  const tabSwitchCount = Math.max(
    0,
    Math.min(500, Math.round(Number(body.tabSwitchCount) || 0))
  );
  const autoSubmittedReason = sanitizeString(body.autoSubmittedReason, 160);
  const rawAnswers =
    body.answers && typeof body.answers === "object"
      ? (body.answers as Record<
          string,
          { selectedOptionIndices?: unknown; shortAnswerText?: unknown }
        >)
      : {};

  const qMap = new Map(workspace.questions.map((q) => [q.id, q]));
  const roundQuestions = assessment.questionIds
    .map((id) => qMap.get(id))
    .filter((q): q is SharedQuestion => Boolean(q));

  const penalty = assessment.negativeMarkingEnabled
    ? Math.max(0, Number(assessment.negativePenalty) || 0)
    : 0;

  let rawTotal = 0;
  let maxMarks = 0;
  const sectionMap = new Map<
    string,
    {
      category: string;
      correct: number;
      incorrect: number;
      unanswered: number;
      totalQuestions: number;
      earnedMarks: number;
      maxMarks: number;
    }
  >();

  const items = roundQuestions.map((q) => {
    maxMarks += q.marks;
    const ans = rawAnswers[q.id];
    const selected = Array.isArray(ans?.selectedOptionIndices)
      ? Array.from(
          new Set(
            ans.selectedOptionIndices
              .map((n) => Number(n))
              .filter((n) => Number.isInteger(n) && n >= 0 && n < q.options.length)
          )
        ).sort((a, b) => a - b)
      : [];
    const shortText =
      typeof ans?.shortAnswerText === "string"
        ? ans.shortAnswerText.trim().slice(0, 300)
        : "";

    let status: "correct" | "incorrect" | "unanswered" = "unanswered";
    let awardedMarks = 0;

    if (q.type === "short") {
      if (!shortText) {
        status = "unanswered";
      } else if (isShortAnswerCorrectServer(shortText, q.shortAnswer)) {
        status = "correct";
        awardedMarks = q.marks;
      } else {
        status = "incorrect";
        awardedMarks = -penalty;
      }
    } else {
      const expected = Array.from(new Set(q.correctOptionIndices)).sort(
        (a, b) => a - b
      );
      if (selected.length === 0) {
        status = "unanswered";
      } else if (
        selected.length === expected.length &&
        selected.every((v, idx) => v === expected[idx])
      ) {
        status = "correct";
        awardedMarks = q.marks;
      } else {
        status = "incorrect";
        awardedMarks = -penalty;
      }
    }

    rawTotal += awardedMarks;

    const sec = sectionMap.get(q.category) ?? {
      category: q.category,
      correct: 0,
      incorrect: 0,
      unanswered: 0,
      totalQuestions: 0,
      earnedMarks: 0,
      maxMarks: 0,
    };
    sec.totalQuestions += 1;
    sec.maxMarks += q.marks;
    sec.earnedMarks += awardedMarks;
    if (status === "correct") sec.correct += 1;
    else if (status === "incorrect") sec.incorrect += 1;
    else sec.unanswered += 1;
    sectionMap.set(q.category, sec);

    return {
      questionId: q.id,
      prompt: q.prompt,
      type: q.type,
      category: q.category,
      difficulty: q.difficulty,
      options: q.options,
      correctOptionIndices: q.correctOptionIndices,
      shortAnswer: q.shortAnswer,
      explanation: q.explanation,
      maxMarks: q.marks,
      awardedMarks: Number(awardedMarks.toFixed(2)),
      selectedOptionIndices: selected,
      shortAnswerText: shortText,
      status,
    };
  });

  const sections = Array.from(sectionMap.values()).map((s) => ({
    ...s,
    earnedMarks: Number(Math.max(0, s.earnedMarks).toFixed(2)),
  }));
  const totalMarks = Number(Math.max(0, rawTotal).toFixed(2));
  const percentage =
    maxMarks > 0 ? Number(((totalMarks / maxMarks) * 100).toFixed(1)) : 0;

  const submission = {
    id: `sub_${Date.now().toString(36)}_${crypto.randomBytes(4).toString("hex")}`,
    assessmentId: assessment.id,
    assessmentTitle: assessment.title,
    assessmentRole: assessment.role,
    candidateName,
    candidateEmail,
    startedAt,
    submittedAt: new Date().toISOString(),
    timeSpentSeconds,
    totalMarks,
    maxMarks,
    percentage,
    passingPercentage: assessment.passingPercentage,
    passed: percentage >= assessment.passingPercentage,
    tabSwitchCount,
    ...(autoSubmittedReason ? { autoSubmittedReason } : {}),
    items,
    sections,
  };

  workspace.submissions.unshift(submission);
  if (workspace.submissions.length > 2000) {
    workspace.submissions = workspace.submissions.slice(0, 2000);
  }
  workspace.updatedAt = new Date().toISOString();
  saveMultiTenantStore();

  // If the round hides results after submit, do not leak the answer key back.
  if (!assessment.showResultsAfterSubmit) {
    res.status(201).json({
      submission: {
        ...submission,
        items: [],
        sections: [],
      },
    });
    return;
  }

  res.status(201).json({ submission });
});

app.post("/api/generate-questions", requireCompanyAuth, async (req, res) => {
  try {
    const body = (req.body ?? {}) as GenerateQuestionsBody;

    const role = sanitizeString(body.role, 120) || "General Hiring Candidate";
    const industry = sanitizeString(body.industry, 120);
    const experienceLevel = sanitizeString(body.experienceLevel, 60) || "Junior (1–2 yrs)";
    const difficulty = sanitizeString(body.difficulty, 40) || "Balanced Mix";
    const questionType = sanitizeString(body.questionType, 40) || "mcq";
    const requirements = sanitizeString(body.requirements, 1200);
    const count = clampCount(body.count);

    const categories = Array.isArray(body.categories)
      ? body.categories
          .filter((c): c is string => typeof c === "string" && c.trim().length > 0)
          .map((c) => c.trim().slice(0, 60))
          .slice(0, 8)
      : ["Quantitative Aptitude", "Logical Reasoning"];

    const avoidPrompts = Array.isArray(body.avoidPrompts)
      ? body.avoidPrompts
          .filter((p): p is string => typeof p === "string" && p.trim().length > 0)
          .map((p) => p.trim().slice(0, 140))
          .slice(-20)
      : [];

    if (categories.length === 0) {
      res.status(400).json({ error: "Select at least one aptitude category." });
      return;
    }

    const typeInstruction =
      questionType === "mcq"
        ? "ONLY 'mcq': 4 distinct options, 1 index in correctOptionIndices, shortAnswer ''."
        : questionType === "multi"
        ? "ONLY 'multi': 4 distinct options, 2-3 indices in correctOptionIndices, shortAnswer ''."
        : questionType === "short"
        ? "ONLY 'short': options [], correctOptionIndices [], exact shortAnswer."
        : "Mix of 'mcq', 'multi', and 'short'.";

    const difficultyInstruction =
      difficulty === "Balanced Mix"
        ? "Balanced across Easy, Medium, and Hard."
        : `Strictly '${difficulty}'.`;

    const speed: "fast" | "balanced" =
      body.speed === "balanced" ? "balanced" : "fast";
    const batchFocus = sanitizeString(body.batchFocus, 200);

    const promptLines = [
      `Create exactly ${count} original company aptitude questions.`,
      `Role: ${role}`,
      industry ? `Context: ${industry}` : "",
      `Level: ${experienceLevel}`,
      `Categories: ${categories.join(", ")}`,
      `Difficulty: ${difficultyInstruction}`,
      `Format: ${typeInstruction}`,
      `Marks: Easy=1, Medium=2, Hard=3. timeSeconds: 45-180.`,
      batchFocus ? `Focus: ${batchFocus}` : "",
      requirements ? `Requirements: ${requirements}` : "",
      avoidPrompts.length > 0
        ? `Avoid repeating:\n${avoidPrompts.map((p, i) => `${i + 1}. ${p}`).join("\n")}`
        : "",
    ].filter(Boolean);

    const ai = getGeminiClient();

    const interaction = await createInteractionWithRetry(
      ai,
      promptLines.join("\n"),
      speed
    );

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({
        error: "The question generator returned an empty response. Please try again.",
      });
      return;
    }

    const parsed = JSON.parse(rawText) as { questions?: unknown[] };
    if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      res.status(502).json({
        error: "Could not parse generated questions. Please adjust requirements and retry.",
      });
      return;
    }

    const normalized = parsed.questions
      .slice(0, count)
      .map((item) => {
        const q = (item ?? {}) as Record<string, unknown>;
        const rawType = q.type === "multi" || q.type === "short" ? q.type : "mcq";
        const diff =
          q.difficulty === "Easy" || q.difficulty === "Hard" ? q.difficulty : "Medium";
        const promptText = sanitizeString(q.prompt, 1500);
        const categoryText =
          sanitizeString(q.category, 60) || categories[0] || "Logical Reasoning";
        const explanation = sanitizeString(q.explanation, 1000);
        const marks = Math.max(1, Math.min(10, Math.round(Number(q.marks) || (diff === "Hard" ? 3 : diff === "Medium" ? 2 : 1))));
        const timeSeconds = Math.max(30, Math.min(300, Math.round(Number(q.timeSeconds) || 75)));

        const options =
          rawType === "short"
            ? []
            : Array.isArray(q.options)
            ? q.options
                .filter((o): o is string => typeof o === "string" && o.trim().length > 0)
                .map((o) => o.trim().slice(0, 300))
                .slice(0, 6)
            : [];

        let correctOptionIndices: number[] = [];
        if (rawType !== "short" && Array.isArray(q.correctOptionIndices)) {
          const valid = q.correctOptionIndices
            .map((idx) => Number(idx))
            .filter((idx) => Number.isInteger(idx) && idx >= 0 && idx < options.length);
          const unique = Array.from(new Set(valid)).sort((a, b) => a - b);
          correctOptionIndices =
            rawType === "mcq"
              ? unique.length > 0
                ? [unique[0]]
                : options.length > 0
                ? [0]
                : []
              : unique.length > 0
              ? unique
              : options.length > 0
              ? [0]
              : [];
        }

        const shortAnswer = rawType === "short" ? sanitizeString(q.shortAnswer, 200) : "";

        return {
          type: rawType,
          category: categoryText,
          difficulty: diff,
          prompt: promptText,
          options,
          correctOptionIndices,
          shortAnswer,
          explanation,
          marks,
          timeSeconds,
        };
      })
      .filter((q) => {
        if (!q.prompt) return false;
        if (q.type === "short") return q.shortAnswer.length > 0;
        return q.options.length >= 2 && q.correctOptionIndices.length >= 1;
      });

    if (normalized.length === 0) {
      res.status(502).json({
        error: "Generated items were incomplete. Please try again with clearer instructions.",
      });
      return;
    }

    res.json({ questions: normalized });
  } catch (err: unknown) {
    console.error("Error generating aptitude questions:", err);
    const message = err instanceof Error ? err.message : "Failed to generate questions.";
    const status = (err as { status?: number })?.status;

    if (message.includes("GEMINI_API_KEY")) {
      res.status(500).json({
        error: "Server API key is not configured yet. Please check Settings > Secrets.",
      });
      return;
    }
    if (status === 400 || status === 403 || message.includes("API_KEY_INVALID") || message.includes("PERMISSION_DENIED")) {
      res.status(403).json({
        error: "The configured API key was rejected. Please verify it in Settings > Secrets.",
      });
      return;
    }
    if (status === 429 || message.includes("RESOURCE_EXHAUSTED")) {
      res.status(429).json({
        error: "Rate limit reached. Please wait a moment and try again.",
      });
      return;
    }

    res.status(500).json({ error: message || "Unable to generate questions right now." });
  }
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        allowedHosts: true,
        middlewareMode: true,
        ws: false,
        hmr: false,
        watch: process.env.DISABLE_HMR === "true" ? null : {},
      },
      appType: "spa",
    });

    app.get("/@vite/client", async (_req, res, next) => {
      try {
        const result = await vite.transformRequest("/@vite/client");
        if (!result) {
          next();
          return;
        }
        const patched = result.code.replace(
          "transport.connect(createHMRHandler(handleMessage));",
          "/* WebSocket disabled when HMR is off */"
        );
        res
          .set("Cache-Control", "no-store")
          .type("application/javascript")
          .send(patched);
      } catch (err) {
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get("*", (_req, res) => {
        res.sendFile(path.join(distDir, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`RoundCraft server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
