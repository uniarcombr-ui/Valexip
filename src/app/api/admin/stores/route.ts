import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { authPrisma, getSessionUser, SESSION_COOKIE } from "@/lib/auth/session";
import { hashPassword } from "@/lib/auth/password";
import { encryptStorePixKey } from "@/lib/wallet/store-pix-key";
import { maskPixKey, parsePixKeyInput } from "@/lib/wallet/pix-key";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };

const createSchema = z.object({
  name: z.string().trim().min(2).max(160),
  adminFullName: z.string().trim().min(3).max(120),
  username: z.string().trim().min(3).max(24).regex(/^[A-Za-z0-9_.-]+$/),
  password: z.string().min(6).max(1024),
  whatsapp: z.string().trim().min(10).max(24),
  couponDrawMode: z.literal("SHARED").default("SHARED"),
  prizePixEnabled: z.boolean(),
  prizeGoodsEnabled: z.boolean(),
  couponBatchSize: z.number().int().min(1).max(100000).optional(),
  couponWinnersPerBatch: z.number().int().min(1).max(100000).optional(),
  couponLimit: z.number().int().min(1).max(100000).default(100),
  storePixKey: z.string().trim().min(3).max(200),
  storePixKeyType: z.enum(["CPF", "CNPJ", "EMAIL", "PHONE", "EVP"]),
  storePixKeyOwnershipConfirmed: z.boolean().default(false),
}).strict().refine((value) => value.prizePixEnabled || value.prizeGoodsEnabled, "Habilite ao menos uma modalidade de prêmio.");

async function requireAdmin(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return { response: NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers }) };
  if (user.role !== "ADMIN" || user.mustChangePassword) return { response: NextResponse.json({ error: "Acesso não permitido." }, { status: 403, headers }) };
  return { user };
}

export async function GET(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;
  try {
    const stores = await authPrisma.store.findMany({
      select: {
        id: true, name: true, status: true, couponDrawMode: true, prizePixEnabled: true, prizeGoodsEnabled: true, couponBatchSize: true, couponWinnersPerBatch: true, couponDrawRuleVersion: true, couponLimit: true, createdAt: true,
        adminUser: { select: { id: true, username: true, fullName: true, whatsapp: true, status: true } },
        pixKey: { select: { keyMasked: true, keyType: true, validatedAt: true } },
        _count: { select: { users: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    });
    return NextResponse.json({ stores: stores.map((store) => ({
      ...store,
      storePixKey: store.pixKey ? { keyMasked: store.pixKey.keyMasked, keyType: store.pixKey.keyType, validated: Boolean(store.pixKey.validatedAt) } : null,
      createdAt: store.createdAt.toISOString(),
    })) }, { headers });
  } catch {
    return NextResponse.json({ error: "Não foi possível carregar as lojas." }, { status: 500, headers });
  }
}

export async function POST(request: NextRequest) {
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

  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;
  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Confira os dados da loja, administrador, limite de cupons." }, { status: 400, headers });

  const whatsapp = parsed.data.whatsapp.replace(/\D/g, "");
  const parsedPixKey = parsePixKeyInput({ pixKey: parsed.data.storePixKey, pixKeyType: parsed.data.storePixKeyType });
  if (!parsedPixKey) return NextResponse.json({ error: "A chave Pix da loja não corresponde ao tipo informado." }, { status: 400, headers });
  if (whatsapp.length < 10 || whatsapp.length > 15) return NextResponse.json({ error: "Informe um WhatsApp válido com DDD." }, { status: 400, headers });

  try {
    const passwordHash = await hashPassword(parsed.data.password);
    const username = parsed.data.username.toLowerCase();
    const store = await authPrisma.$transaction(async (tx) => {
      const adminUser = await tx.user.create({
        data: {
          username, fullName: parsed.data.adminFullName, whatsapp, passwordHash,
          role: "STORE_ADMIN", status: "ACTIVE", mustChangePassword: true,
        },
        select: { id: true, username: true, fullName: true, whatsapp: true, status: true },
      });
      const createdStore = await tx.store.create({
        data: {
          name: parsed.data.name,
          couponDrawMode: "SHARED",
          prizePixEnabled: parsed.data.prizePixEnabled,
          prizeGoodsEnabled: parsed.data.prizeGoodsEnabled,
          couponBatchSize: null,
          couponWinnersPerBatch: null,
          couponLimit: parsed.data.couponLimit,
          adminUserId: adminUser.id,
          users: { connect: { id: adminUser.id } },
        },
        select: { id: true, name: true, status: true, couponDrawMode: true, prizePixEnabled: true, prizeGoodsEnabled: true, couponBatchSize: true, couponWinnersPerBatch: true, couponDrawRuleVersion: true, couponLimit: true, createdAt: true },
      });
      const pixKey = await tx.storePixKey.create({
        data: { storeId: createdStore.id, keyCiphertext: encryptStorePixKey(parsedPixKey.pixKey), keyMasked: maskPixKey(parsedPixKey.pixKey), keyType: parsedPixKey.pixKeyType, validatedAt: parsed.data.storePixKeyOwnershipConfirmed ? new Date() : null },
        select: { id: true, keyMasked: true, keyType: true },
      });
      await tx.auditEvent.create({
        data: {
          actorId: auth.user.id, action: "STORE_CREATED", entityType: "Store", entityId: createdStore.id,
          metadata: {
            name: createdStore.name, adminUserId: adminUser.id, adminUsername: adminUser.username,
            adminFullName: adminUser.fullName, adminWhatsapp: adminUser.whatsapp,
            couponDrawMode: createdStore.couponDrawMode, prizePixEnabled: createdStore.prizePixEnabled, prizeGoodsEnabled: createdStore.prizeGoodsEnabled, couponBatchSize: createdStore.couponBatchSize, couponWinnersPerBatch: createdStore.couponWinnersPerBatch, couponLimit: createdStore.couponLimit,
            storePixKeyMasked: pixKey.keyMasked, storePixKeyType: pixKey.keyType, storePixKeyOwnershipVerified: Boolean(parsed.data.storePixKeyOwnershipConfirmed),
          },
        },
      });
      return { ...createdStore, adminUser, storePixKey: pixKey };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return NextResponse.json({
      store: { ...store, createdAt: store.createdAt.toISOString() },
    }, { status: 201, headers });
  } catch (error) {
    const requestId = randomUUID();
    const prismaCode = typeof error === "object" && error !== null && "code" in error && typeof error.code === "string"
      ? error.code
      : null;
    const prismaMeta = typeof error === "object" && error !== null && "meta" in error && error.meta && typeof error.meta === "object"
      ? error.meta as Record<string, unknown>
      : null;
    const target = prismaMeta?.target;
    const uniqueTarget = Array.isArray(target) ? target.join(",") : typeof target === "string" ? target : null;
    const safeConfigurationError = error instanceof Error
      && (error.message === "STORE_PIX_KEY_ENCRYPTION_KEY_MISSING" || error.message === "STORE_PIX_KEY_ENCRYPTION_KEY_INVALID")
      ? error.message
      : null;

    // Never log submitted form values, passwords, Pix keys, ciphertext, or database connection details.
    console.error("[admin-store-create] failed", {
      requestId,
      errorName: error instanceof Error ? error.name : "UnknownError",
      prismaCode,
      uniqueTarget,
      safeConfigurationError,
    });

    if (prismaCode === "P2002" && uniqueTarget?.toLowerCase().includes("username")) {
      return NextResponse.json({ error: "Esse nome de usuário já está em uso." }, { status: 409, headers });
    }
    if (safeConfigurationError) {
      return NextResponse.json({
        error: "A configuração de proteção da chave Pix está inválida. Confira a variável de criptografia no servidor.",
        reference: requestId,
      }, { status: 500, headers });
    }
    if (prismaCode === "P2034") {
      return NextResponse.json({
        error: "O cadastro encontrou uma disputa temporária no banco de dados. Tente novamente.",
        reference: requestId,
      }, { status: 409, headers });
    }
    return NextResponse.json({
      error: "Não foi possível cadastrar a loja e seu administrador.",
      reference: requestId,
    }, { status: 500, headers });
  }
}
