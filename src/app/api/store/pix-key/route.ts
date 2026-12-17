import { NextRequest, NextResponse } from "next/server";
import { authPrisma, getSessionUser, SESSION_COOKIE } from "@/lib/auth/session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };

function validateOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  const host = request.headers.get("host");
  if (!origin || !host) return false;
  try {
    const parsed = new URL(origin);
    return ["http:", "https:"].includes(parsed.protocol)
      && parsed.host.toLowerCase() === host.toLowerCase();
  } catch {
    return false;
  }
}

async function requireStoreAdmin(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) {
    return { response: NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers }) };
  }
  if (user.role !== "STORE_ADMIN" || user.mustChangePassword) {
    return { response: NextResponse.json({ error: "Acesso não permitido." }, { status: 403, headers }) };
  }
  const store = await authPrisma.store.findUnique({
    where: { adminUserId: user.id },
    select: { id: true, status: true },
  });
  if (!store || store.status !== "ACTIVE") {
    return { response: NextResponse.json({ error: "Loja não encontrada ou inativa." }, { status: 403, headers }) };
  }
  return { user, store };
}

export async function GET(request: NextRequest) {
  const auth = await requireStoreAdmin(request);
  if (auth.response) return auth.response;
  try {
    const saved = await authPrisma.storePixKey.findUnique({
      where: { storeId: auth.store.id },
      select: { keyMasked: true, keyType: true, validatedAt: true, updatedAt: true },
    });
    return NextResponse.json({
      pixKey: saved ? {
        keyMasked: saved.keyMasked,
        keyType: saved.keyType,
        validated: Boolean(saved.validatedAt),
        updatedAt: saved.updatedAt.toISOString(),
      } : null,
    }, { headers });
  } catch {
    return NextResponse.json({ error: "Não foi possível consultar a chave Pix." }, { status: 500, headers });
  }
}

export async function POST() {
  return NextResponse.json(
    { error: "A chave Pix da loja só pode ser cadastrada ou alterada pelo Administrador Geral. Solicite a alteração ao suporte da plataforma." },
    { status: 403, headers },
  );
}
