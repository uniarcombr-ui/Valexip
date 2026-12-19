import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { verifyEventPassword } from "@/lib/events/password";
import { eventsPrisma } from "@/lib/events/prisma";
import { createEventSession, EVENTS_SESSION_COOKIE } from "@/lib/events/session";
import { clearEventLoginFailures, getEventLoginBlock, recordEventLoginFailure } from "@/lib/events/login-rate-limit";

export const runtime = "nodejs";
const schema = z.object({
  username: z.string().trim().min(1).max(100),
  password: z.string().min(1).max(1024),
}).strict();
const headers = { "Cache-Control": "no-store" };

function validOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try { return new URL(origin).host.toLowerCase() === host.toLowerCase(); }
  catch { return false; }
}

export async function POST(request: NextRequest) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers });

  const username = parsed.data.username.toLowerCase();
  const blocked = await getEventLoginBlock(eventsPrisma, username);
  if (blocked) {
    const response = NextResponse.json({ error: "Muitas tentativas. Aguarde antes de tentar novamente." }, { status: 429, headers });
    response.headers.set("Retry-After", String(blocked.retryAfterSeconds));
    return response;
  }

  const user = await eventsPrisma.eventUser.findUnique({
    where: { username },
    select: { id: true, passwordHash: true, status: true, role: true, mustChangePassword: true },
  });
  const validPassword = await verifyEventPassword(parsed.data.password, user?.passwordHash ?? "");
  if (!user || user.status !== "ACTIVE" || !validPassword) {
    const failure = await recordEventLoginFailure(eventsPrisma, username);
    if (failure.blocked) {
      const response = NextResponse.json({ error: "Muitas tentativas. Aguarde antes de tentar novamente." }, { status: 429, headers });
      response.headers.set("Retry-After", String(failure.retryAfterSeconds));
      return response;
    }
    return NextResponse.json({ error: "Usuário ou senha inválidos." }, { status: 401, headers });
  }

  if (user.role === "OPERATOR") {
    const assignment = await eventsPrisma.eventOperator.findFirst({
      where: { userId: user.id, active: true, event: { occurrences: { some: { status: "ACTIVE" } } } },
      select: { id: true },
    });
    if (!assignment) {
      await recordEventLoginFailure(eventsPrisma, username);
      return NextResponse.json({ error: "Este operador não possui evento ativo vinculado." }, { status: 403, headers });
    }
  }

  await clearEventLoginFailures(eventsPrisma, username);
  const { token, expiresAt } = await createEventSession(user.id);
  const response = NextResponse.json({ authenticated: true, role: user.role, mustChangePassword: user.mustChangePassword }, { headers });
  response.cookies.set(EVENTS_SESSION_COOKIE, token, {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:" || process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
  return response;
}
