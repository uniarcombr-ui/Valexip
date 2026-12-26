import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@/generated/prisma/client";
import { authPrisma, getSessionUser, SESSION_COOKIE } from "@/lib/auth/session";
import { encryptStorePixKey } from "@/lib/wallet/store-pix-key";
import { maskPixKey, parsePixKeyInput } from "@/lib/wallet/pix-key";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store, private" };
type RouteContext = { params: Promise<{ storeId: string }> };

const updateSchema = z.object({
  couponDrawMode: z.literal("SHARED").default("SHARED"),
  prizePixEnabled: z.boolean(),
  prizeGoodsEnabled: z.boolean(),
  couponBatchSize: z.number().int().min(1).max(100000).optional(),
  couponWinnersPerBatch: z.number().int().min(1).max(100000).optional(),
  couponLimit: z.number().int().min(1).max(100000),
  storePixKey: z.string().trim().min(3).max(200).optional(),
  storePixKeyType: z.enum(["CPF", "CNPJ", "EMAIL", "PHONE", "EVP"]).optional(),
  storePixKeyOwnershipConfirmed: z.boolean().optional(),
}).strict().refine((value) => value.prizePixEnabled || value.prizeGoodsEnabled, "Habilite ao menos uma modalidade de prêmio.").refine((value) => (value.storePixKey === undefined) === (value.storePixKeyType === undefined) && (value.storePixKey === undefined || value.storePixKeyOwnershipConfirmed !== undefined), "Informe chave, tipo e confirmação de titularidade juntos.");

async function requireAdmin(request: NextRequest) {
  const user = await getSessionUser(request.cookies.get(SESSION_COOKIE)?.value);
  if (!user) return { response: NextResponse.json({ error: "É necessário entrar na conta." }, { status: 401, headers }) };
  if (user.role !== "ADMIN" || user.mustChangePassword) return { response: NextResponse.json({ error: "Acesso não permitido." }, { status: 403, headers }) };
  return { user };
}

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

  const auth = await requireAdmin(request);
  if (auth.response) return auth.response;
  const { storeId } = await context.params;
  if (!/^[A-Za-z0-9_-]{8,100}$/.test(storeId)) return NextResponse.json({ error: "Loja não encontrada." }, { status: 404, headers });

  let body: unknown;
  try { body = await request.json(); }
  catch { return NextResponse.json({ error: "Dados inválidos." }, { status: 400, headers }); }
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Informe um lote válido, com ganhadores sem superar seu tamanho." }, { status: 400, headers });
  }

  const parsedPixKey = parsed.data.storePixKey === undefined ? null : parsePixKeyInput({ pixKey: parsed.data.storePixKey, pixKeyType: parsed.data.storePixKeyType });
  if (parsed.data.storePixKey !== undefined && !parsedPixKey) return NextResponse.json({ error: "A chave Pix não corresponde ao tipo informado." }, { status: 400, headers });

  try {
    const updated = await authPrisma.$transaction(async (tx) => {
      const previous = await tx.store.findUnique({
        where: { id: storeId },
        select: { id: true, name: true, couponDrawMode: true, prizePixEnabled: true, prizeGoodsEnabled: true, couponBatchSize: true, couponWinnersPerBatch: true, couponDrawRuleVersion: true, couponLimit: true },
      });
      if (!previous) throw new Error("NOT_FOUND");
      const store = await tx.store.update({
        where: { id: storeId },
        data: {
          couponDrawMode: "SHARED",
          prizePixEnabled: parsed.data.prizePixEnabled,
          prizeGoodsEnabled: parsed.data.prizeGoodsEnabled,
          couponBatchSize: null,
          couponWinnersPerBatch: null,
          couponLimit: parsed.data.couponLimit,
          ...((parsed.data.couponDrawMode === "INDIVIDUAL" && (previous.couponBatchSize !== parsed.data.couponBatchSize || previous.couponWinnersPerBatch !== parsed.data.couponWinnersPerBatch))
            ? { couponDrawRuleVersion: { increment: 1 } } : {}),
        },
        select: { id: true, name: true, couponDrawMode: true, couponBatchSize: true, couponWinnersPerBatch: true, couponDrawRuleVersion: true, couponLimit: true },
      });
      let pixKeyAudit: { before: string | null; after: string | null; type: string | null; ownershipVerified: boolean } | null = null;
      if (parsedPixKey) {
        const previousKey = await tx.storePixKey.findUnique({ where: { storeId }, select: { keyMasked: true } });
        const savedKey = await tx.storePixKey.upsert({
          where: { storeId },
          create: { storeId, keyCiphertext: encryptStorePixKey(parsedPixKey.pixKey), keyMasked: maskPixKey(parsedPixKey.pixKey), keyType: parsedPixKey.pixKeyType, validatedAt: parsed.data.storePixKeyOwnershipConfirmed ? new Date() : null },
          update: { keyCiphertext: encryptStorePixKey(parsedPixKey.pixKey), keyMasked: maskPixKey(parsedPixKey.pixKey), keyType: parsedPixKey.pixKeyType, validatedAt: parsed.data.storePixKeyOwnershipConfirmed ? new Date() : null },
          select: { keyMasked: true, keyType: true },
        });
        pixKeyAudit = { before: previousKey?.keyMasked ?? null, after: savedKey.keyMasked, type: savedKey.keyType, ownershipVerified: Boolean(parsed.data.storePixKeyOwnershipConfirmed) };
      }
      await tx.auditEvent.create({ data: {
        actorId: auth.user.id,
        action: "STORE_CONFIGURATION_UPDATED",
        entityType: "Store",
        entityId: store.id,
        metadata: {
          storeName: store.name,
          couponDrawModeBefore: previous.couponDrawMode,
          couponDrawModeAfter: store.couponDrawMode,
          prizePixEnabledBefore: previous.prizePixEnabled,
          prizePixEnabledAfter: store.prizePixEnabled,
          prizeGoodsEnabledBefore: previous.prizeGoodsEnabled,
          prizeGoodsEnabledAfter: store.prizeGoodsEnabled,
          couponBatchSizeBefore: previous.couponBatchSize,
          couponBatchSizeAfter: store.couponBatchSize,
          couponWinnersPerBatchBefore: previous.couponWinnersPerBatch,
          couponWinnersPerBatchAfter: store.couponWinnersPerBatch,
          couponLimitBefore: previous.couponLimit,
          couponLimitAfter: store.couponLimit,
          couponDrawRuleVersion: store.couponDrawRuleVersion,
          storePixKey: pixKeyAudit,
        },
      } });
      return store;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

    return NextResponse.json({
      store: updated,
    }, { headers });
  } catch (error) {
    if (error instanceof Error && error.message === "NOT_FOUND") return NextResponse.json({ error: "Loja não encontrada." }, { status: 404, headers });
    return NextResponse.json({ error: "Não foi possível atualizar os dados da loja." }, { status: 500, headers });
  }
}
