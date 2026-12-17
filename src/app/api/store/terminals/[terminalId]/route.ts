import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authPrisma, getSessionUser, SESSION_COOKIE } from "@/lib/auth/session";
import { hashPassword } from "@/lib/auth/password";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
type RouteContext = { params: Promise<{ terminalId: string }> };
const schema = z.object({
  username: z.string().trim().min(3).max(24).regex(/^[A-Za-z0-9_.-]+$/),
  password: z.string().min(6).max(1024).optional(),
}).strict();

export async function PATCH(request: NextRequest, context: RouteContext) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host")?.trim().toLowerCase();
  if (!origin || !host) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  try {
    const parsedOrigin = new URL(origin);
    if (!["http:", "https:"].includes(parsedOrigin.protocol) || parsedOrigin.host.toLowerCase() !== host) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  } catch { return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers }); }

  const user = await getSessionUser(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers });
  if (user.role !== "STORE_ADMIN" || user.mustChangePassword) return NextResponse.json({ error: "Acesso não permitido." }, { status: 403, headers });
  const store = await authPrisma.store.findUnique({ where: { adminUserId: user.id }, select: { id: true, status: true } });
  if (!store || store.status !== "ACTIVE") return NextResponse.json({ error: "Loja não encontrada ou inativa." }, { status: 403, headers });

  const { terminalId } = await context.params;
  if (!/^[A-Za-z0-9_-]{8,100}$/.test(terminalId)) return NextResponse.json({ error: "Acesso não encontrado." }, { status: 404, headers });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Informe um login válido e, se desejar alterar a senha, use pelo menos 6 caracteres." }, { status: 400, headers });

  try {
    const passwordHash = parsed.data.password ? await hashPassword(parsed.data.password) : undefined;
    const updated = await authPrisma.$transaction(async (tx) => {
      const current = await tx.user.findFirst({ where: { id: terminalId, storeId: store.id, role: "CASHIER" }, select: { id: true, username: true } });
      if (!current) throw new Error("STORE_ACCESS_NOT_FOUND");
      const account = await tx.user.update({
        where: { id: current.id },
        data: { username: parsed.data.username.toLowerCase(), ...(passwordHash ? { passwordHash } : {}), status: "ACTIVE", mustChangePassword: false },
        select: { id: true, username: true, status: true },
      });
      await tx.auditEvent.create({ data: { actorId: user.id, action: "STORE_CASHIER_ACCESS_UPDATED", entityType: "User", entityId: account.id, metadata: { storeId: store.id, previousUsername: current.username, username: account.username } } });
      return account;
    });
    return NextResponse.json({ access: updated, message: "Dados de acesso atualizados. Use o login e, se alterada, a nova senha nas maquininhas." }, { headers });
  } catch (error) {
    if (error instanceof Error && error.message === "STORE_ACCESS_NOT_FOUND") return NextResponse.json({ error: "Acesso operacional não encontrado nesta loja." }, { status: 404, headers });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return NextResponse.json({ error: "Esse login já está em uso. Escolha outro." }, { status: 409, headers });
    return NextResponse.json({ error: "Não foi possível atualizar o acesso." }, { status: 500, headers });
  }
}
