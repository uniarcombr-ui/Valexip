import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { authPrisma, getSessionUser, SESSION_COOKIE } from "@/lib/auth/session";
import { hashPassword } from "@/lib/auth/password";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
const schema = z.object({
  username: z.string().trim().min(3).max(24).regex(/^[A-Za-z0-9_.-]+$/),
  password: z.string().min(6).max(1024),
}).strict();

async function authorize(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return { response: NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers }) };
  if (user.role !== "STORE_ADMIN" || user.mustChangePassword) return { response: NextResponse.json({ error: "Acesso não permitido." }, { status: 403, headers }) };
  const store = await authPrisma.store.findUnique({ where: { adminUserId: user.id }, select: { id: true, status: true } });
  if (!store || store.status !== "ACTIVE") return { response: NextResponse.json({ error: "Loja não encontrada ou inativa." }, { status: 403, headers }) };
  return { user, store };
}

function validOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try { const parsed = new URL(origin); return ["http:", "https:"].includes(parsed.protocol) && parsed.host.toLowerCase() === host.toLowerCase(); }
  catch { return false; }
}

export async function GET(request: NextRequest) {
  const auth = await authorize(request);
  if (auth.response) return auth.response;
  const access = await authPrisma.user.findFirst({
    where: { storeId: auth.store.id, role: "CASHIER" },
    select: { id: true, username: true, status: true },
    orderBy: { createdAt: "asc" },
  });
  return NextResponse.json({ access }, { headers });
}

export async function POST(request: NextRequest) {
  if (!validOrigin(request)) return NextResponse.json({ error: "Requisição inválida." }, { status: 403, headers });
  const auth = await authorize(request);
  if (auth.response) return auth.response;
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Informe um login válido e uma senha com pelo menos 6 caracteres." }, { status: 400, headers });
  try {
    const passwordHash = await hashPassword(parsed.data.password);
    const created = await authPrisma.$transaction(async (tx) => {
      const currentStore = await tx.store.findUnique({ where: { id: auth.store.id }, select: { id: true, status: true, adminUserId: true } });
      if (!currentStore || currentStore.status !== "ACTIVE" || currentStore.adminUserId !== auth.user.id) throw new Error("STORE_ACCESS_FORBIDDEN");
      const existing = await tx.user.findFirst({ where: { storeId: currentStore.id, role: "CASHIER" }, select: { id: true } });
      if (existing) throw new Error("STORE_ACCESS_ALREADY_EXISTS");
      const account = await tx.user.create({
        data: { username: parsed.data.username.toLowerCase(), fullName: "Acesso operacional da loja", passwordHash, role: "CASHIER", status: "ACTIVE", mustChangePassword: false, store: { connect: { id: currentStore.id } } },
        select: { id: true, username: true, status: true },
      });
      await tx.auditEvent.create({ data: { actorId: auth.user.id, action: "STORE_CASHIER_ACCESS_CREATED", entityType: "User", entityId: account.id, metadata: { storeId: currentStore.id, username: account.username } } });
      return account;
    });
    return NextResponse.json({ access: created }, { status: 201, headers });
  } catch (error) {
    if (error instanceof Error && error.message === "STORE_ACCESS_ALREADY_EXISTS") return NextResponse.json({ error: "O acesso da loja já existe. Altere o login ou a senha no painel." }, { status: 409, headers });
    if (error instanceof Error && error.message === "STORE_ACCESS_FORBIDDEN") return NextResponse.json({ error: "Acesso não permitido." }, { status: 403, headers });
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") return NextResponse.json({ error: "Esse login já está em uso. Escolha outro." }, { status: 409, headers });
    return NextResponse.json({ error: "Não foi possível criar o acesso da loja." }, { status: 500, headers });
  }
}
