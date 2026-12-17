import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const mocks = vi.hoisted(() => ({
  getLoginBlock: vi.fn(),
  recordLoginFailure: vi.fn(),
  clearLoginFailures: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({
  authPrisma: { user: { findUnique: vi.fn() } },
  createSession: vi.fn(),
  hashSessionToken: vi.fn((token: string) => "hashed-" + token),
  SESSION_COOKIE: "meu_vale_pix_session",
  CASHIER_APP_COOKIE: "meu_vale_pix_cashier_app",
}));
vi.mock("@/lib/auth/password", () => ({ verifyPassword: vi.fn() }));
vi.mock("@/lib/auth/login-rate-limit", () => ({
  getLoginBlock: mocks.getLoginBlock,
  recordLoginFailure: mocks.recordLoginFailure,
  clearLoginFailures: mocks.clearLoginFailures,
}));

import { POST } from "./route";
import { authPrisma, createSession } from "@/lib/auth/session";
import { verifyPassword } from "@/lib/auth/password";

const userLookup = vi.mocked(authPrisma.user.findUnique);
const sessionCreate = vi.mocked(createSession);
const passwordVerify = vi.mocked(verifyPassword);

function request(body: unknown, origin = "https://example.test") {
  return new NextRequest("https://example.test/api/auth/cashier-login", {
    method: "POST",
    headers: { "content-type": "application/json", origin, host: "example.test" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/auth/cashier-login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getLoginBlock.mockResolvedValue(null);
    mocks.recordLoginFailure.mockResolvedValue({ attempts: 1, blockedUntil: null, blocked: false, retryAfterSeconds: 0 });
    mocks.clearLoginFailures.mockResolvedValue(undefined);
    sessionCreate.mockResolvedValue({ token: "opaque-token", expiresAt: new Date("2035-01-01T00:00:00.000Z") });
  });

  it("rejects cross-origin requests", async () => {
    const response = await POST(request({ username: "cashier", password: "secret" }, "https://attacker.test"));
    expect(response.status).toBe(403);
    expect(userLookup).not.toHaveBeenCalled();
  });

  it.each(["PLAYER", "ADMIN"] as const)("rejects %s before creating a session", async (role) => {
    userLookup.mockResolvedValue({ id: "user-1", passwordHash: "encoded", status: "ACTIVE", role } as never);
    passwordVerify.mockResolvedValue(true);
    const response = await POST(request({ username: "account", password: "secret" }));
    expect(response.status).toBe(403);
    expect(sessionCreate).not.toHaveBeenCalled();
    expect(response.headers.get("set-cookie")).toBeNull();
  });

  it("rejects a cashier whose store is blocked", async () => {
    userLookup.mockResolvedValue({ id: "cashier-1", passwordHash: "encoded", status: "ACTIVE", role: "CASHIER", store: { status: "BLOCKED" } } as never);
    passwordVerify.mockResolvedValue(true);
    const response = await POST(request({ username: "cashier", password: "secret" }));
    expect(response.status).toBe(401);
    expect(sessionCreate).not.toHaveBeenCalled();
  });

  it("allows the same cashier account to open independent simultaneous sessions on multiple machines", async () => {
    userLookup.mockResolvedValue({ id: "cashier-1", passwordHash: "encoded", status: "ACTIVE", role: "CASHIER", store: { status: "ACTIVE" } } as never);
    passwordVerify.mockResolvedValue(true);
    sessionCreate
      .mockResolvedValueOnce({ token: "machine-one-token", expiresAt: new Date("2035-01-01T00:00:00.000Z") })
      .mockResolvedValueOnce({ token: "machine-two-token", expiresAt: new Date("2035-01-01T00:00:00.000Z") });

    const first = await POST(request({ username: "same-store-user", password: "secret" }));
    const second = await POST(request({ username: "same-store-user", password: "secret" }));

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(sessionCreate).toHaveBeenNthCalledWith(1, "cashier-1");
    expect(sessionCreate).toHaveBeenNthCalledWith(2, "cashier-1");
    expect(first.headers.get("set-cookie")).toContain("hashed-machine-one-token");
    expect(second.headers.get("set-cookie")).toContain("hashed-machine-two-token");
  });

  it("creates a session for an active CASHIER only", async () => {
    userLookup.mockResolvedValue({ id: "cashier-1", passwordHash: "encoded", status: "ACTIVE", role: "CASHIER", store: { status: "ACTIVE" } } as never);
    passwordVerify.mockResolvedValue(true);
    const response = await POST(request({ username: "cashier", password: "secret" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ authenticated: true, role: "CASHIER" });
    expect(sessionCreate).toHaveBeenCalledWith("cashier-1");
    expect(response.headers.get("set-cookie")).toContain("HttpOnly");
  });
});
