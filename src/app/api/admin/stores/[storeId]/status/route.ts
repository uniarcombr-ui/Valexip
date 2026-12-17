import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authPrisma, getSessionUser, SESSION_COOKIE } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
type RouteContext = { params: Promise<{ storeId: string }> };
const schema = z.object({ status: z.enum(["ACTIVE", "BLOCKED"]) }).strict();

export async function PATCH(request: NextRequest, context: RouteContext) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  try {
    const parsedOrigin = new URL(origin);
    if (!["http:", "https:"].includes(parsedOrigin.protocol) || parsedOrigin.host.toLowerCase() !== host.toLowerCase()) {
      return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
    }
  } catch {
    return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  }

  const actor = await getSessionUser(request.cookies.get(SESSION_COOKIE)?.value);
  if (!actor) return NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers });
  if (actor.role !== "ADMIN" || actor.mustChangePassword) return NextResponse.json({ error: "Acesso não permitido." }, { status: 403, headers });

  const { storeId } = await context.params;
  if (!/^[A-Za-z0-9_-]{8,100}$/.test(storeId)) return NextResponse.json({ error: "Loja não encontrada." }, { status: 404, headers });
  let raw: unknown;
  try { raw = await request.json(); } catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return NextResponse.json({ error: "Status inválido." }, { status: 400, headers });

  try {
    const store = await authPrisma.$transaction(async (tx) => {
      const previous = await tx.store.findUnique({ where: { id: storeId }, select: { id: true, name: true, status: true, adminUserId: true } });
      if (!previous) throw new Error("STORE_NOT_FOUND");
      const updated = await tx.store.update({
        where: { id: storeId },
        data: { status: parsed.data.status },
        select: { id: true, name: true, status: true },
      });
      if (parsed.data.status === "BLOCKED") {
        const members = await tx.user.findMany({ where: { storeId }, select: { id: true } });
        await tx.session.updateMany({
          where: { userId: { in: [previous.adminUserId, ...members.map((member) => member.id)] }, revokedAt: null },
          data: { revokedAt: new Date() },
        });
      }
      await tx.auditEvent.create({ data: {
        actorId: actor.id,
        action: parsed.data.status === "BLOCKED" ? "STORE_BLOCKED" : "STORE_ACTIVATED",
        entityType: "Store",
        entityId: storeId,
        metadata: { storeName: previous.name, previousStatus: previous.status, status: updated.status, sessionsRevoked: parsed.data.status === "BLOCKED" },
      } });
      return updated;
    });
    return NextResponse.json({ store }, { headers });
  } catch (error) {
    if (error instanceof Error && error.message === "STORE_NOT_FOUND") return NextResponse.json({ error: "Loja não encontrada." }, { status: 404, headers });
    return NextResponse.json({ error: "Não foi possível alterar o status da loja." }, { status: 500, headers });
  }
}
