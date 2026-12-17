import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { hashEventPassword, verifyEventPassword } from "@/lib/events/password";
import { eventsPrisma } from "@/lib/events/prisma";
import { getEventSessionUser, EVENTS_SESSION_COOKIE } from "@/lib/events/session";

export const runtime = "nodejs";
const schema = z.object({
  currentPassword: z.string().min(1).max(1024),
  newPassword: z.string().min(6).max(1024),
}).strict();
const headers = { "Cache-Control": "no-store" };

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  try { if (new URL(origin).host.toLowerCase() !== host.toLowerCase()) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers }); }
  catch { return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers }); }

  const user = await getEventSessionUser(request.cookies.get(EVENTS_SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers });
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Informe as senhas válidas." }, { status: 400, headers });

  const record = await eventsPrisma.eventUser.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  if (!record || !(await verifyEventPassword(parsed.data.currentPassword, record.passwordHash))) {
    return NextResponse.json({ error: "A senha atual está incorreta." }, { status: 400, headers });
  }
  if (parsed.data.currentPassword === parsed.data.newPassword) {
    return NextResponse.json({ error: "A nova senha deve ser diferente da senha atual." }, { status: 400, headers });
  }
  await eventsPrisma.eventUser.update({
    where: { id: user.id },
    data: { passwordHash: await hashEventPassword(parsed.data.newPassword), mustChangePassword: false },
  });
  return NextResponse.json({ changed: true, role: user.role }, { headers });
}
