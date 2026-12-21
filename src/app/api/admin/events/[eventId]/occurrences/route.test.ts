import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  getSessionUser: vi.fn(),
  eventFindUnique: vi.fn(),
  occurrenceFindMany: vi.fn(),
  occurrenceFindUnique: vi.fn(),
  paymentCount: vi.fn(),
  groupCount: vi.fn(),
  groupUpdateMany: vi.fn(),
  queueUpdateMany: vi.fn(),
  occurrenceUpdate: vi.fn(),
  occurrenceCreate: vi.fn(),
  occurrencePrizeCreate: vi.fn(),
  queueCreate: vi.fn(),
  auditCreate: vi.fn(),
  transaction: vi.fn(),
  queryRaw: vi.fn(),
}));

vi.mock("@/lib/events/session", () => ({
  getEventSessionUser: mocks.getSessionUser,
  EVENTS_SESSION_COOKIE: "events-session",
}));
vi.mock("@/lib/events/prisma", () => ({ eventsPrisma: { $transaction: mocks.transaction } }));

import { POST } from "./route";

const eventId = "event-reusable";
const previousOccurrence = {
  id: "occurrence-old",
  queues: [{ id: "queue-old" }],
};
const prizes = Array.from({ length: 5 }, (_, index) => ({
  id: `prize-${index + 1}`,
  name: `Prize ${index + 1}`,
  description: "Description",
  imageUrl: null,
  prizeType: "MONETARY",
  fundingSource: "REGISTERED",
  declaredValueCents: 10000,
  redemptionInstructions: "Redeem",
  status: "ACTIVE",
  participationMode: "FREE_ONLY",
  paidPriceCents: null,
  targetGroupSize: 10,
  winnersPerGroup: 1,
  ruleVersion: 1,
}));

function makeTx() {
  return {
    $queryRaw: mocks.queryRaw,
    event: { findUnique: mocks.eventFindUnique },
    eventOccurrence: { findMany: mocks.occurrenceFindMany, findUnique: mocks.occurrenceFindUnique, update: mocks.occurrenceUpdate, create: mocks.occurrenceCreate },
    eventPayment: { count: mocks.paymentCount },
    eventGroup: { count: mocks.groupCount, updateMany: mocks.groupUpdateMany },
    eventQueue: { updateMany: mocks.queueUpdateMany, create: mocks.queueCreate },
    eventOccurrencePrize: { create: mocks.occurrencePrizeCreate },
    eventAuditEvent: { create: mocks.auditCreate },
  };
}

function request(body: unknown, origin = "https://app.example.test") {
  return new NextRequest(`https://app.example.test/api/admin/events/${eventId}/occurrences`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      host: "app.example.test",
      origin,
      "idempotency-key": "prepare-occurrence-request-0001",
      cookie: "events-session=valid",
    },
    body: JSON.stringify(body),
  });
}

describe("POST /api/admin/events/[eventId]/occurrences", () => {
  let tx: ReturnType<typeof makeTx>;

  beforeEach(() => {
    vi.clearAllMocks();
    tx = makeTx();
    mocks.getSessionUser.mockResolvedValue({
      id: "admin-1",
      role: "ADMIN",
      mustChangePassword: false,
    });
    mocks.eventFindUnique.mockResolvedValue({
      id: eventId,
      name: "Reusable event",
      description: "Original",
      startsAt: null,
      endsAt: null,
      mode: "FREE",
      status: "ACTIVE",
      prizes,
    });
    mocks.occurrenceFindMany.mockResolvedValue([previousOccurrence]);
    mocks.occurrenceFindUnique.mockResolvedValue(null);
    mocks.paymentCount.mockResolvedValue(0);
    mocks.groupCount.mockResolvedValue(0);
    mocks.groupUpdateMany.mockResolvedValue({ count: 0 });
    mocks.queueUpdateMany.mockResolvedValue({ count: 1 });
    mocks.occurrenceUpdate.mockResolvedValue({});
    mocks.occurrenceCreate.mockResolvedValue({ id: "occurrence-new", status: "PAUSED" });
    mocks.occurrencePrizeCreate.mockImplementation(async ({ data }: { data: unknown }) => ({ id: "snapshot-new", ...data as object }));
    mocks.queueCreate.mockImplementation(async ({ data }: { data: unknown }) => ({ id: "queue-new", ...data as object }));
    mocks.auditCreate.mockResolvedValue({});
    mocks.transaction.mockImplementation(async (callback: (value: ReturnType<typeof makeTx>) => unknown) =>
      callback(tx),);
  });

  it("prepares a paused new occurrence with only the selected active prizes and closes the empty previous queues", async () => {
    const response = await POST(request({ name: "Next edition", prizeIds: ["prize-1", "prize-3", "prize-5"] }), {
      params: Promise.resolve({ eventId }),
    });
    expect(response.status).toBe(201);
    expect(mocks.occurrenceCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ eventId, name: "Next edition", status: "PAUSED", preparationKey: "prepare-occurrence-request-0001" }),
    }));
    expect(mocks.occurrencePrizeCreate).toHaveBeenCalledTimes(3);
    expect(mocks.queueCreate).toHaveBeenCalledTimes(3);
    expect(mocks.groupUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ queueId: { in: ["queue-old"] }, status: "OPEN" }),
      data: expect.objectContaining({ status: "CLOSED" }),
    }));
    expect(mocks.queueUpdateMany).toHaveBeenCalledWith({
      where: { id: { in: ["queue-old"] } },
      data: { status: "CLOSED" },
    });
    expect(mocks.occurrenceUpdate).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "occurrence-old" },
      data: expect.objectContaining({ status: "CLOSED" }),
    }));
    expect(mocks.auditCreate).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        action: "EVENT_OCCURRENCE_PREPARED",
        entityId: "occurrence-new",
        metadata: expect.objectContaining({ prizeIds: ["prize-1", "prize-3", "prize-5"] }),
      }),
    }));
  });

  it("replays a preparation request without closing or creating another occurrence", async () => {
    const preparationPayloadHash = createHash("sha256").update(JSON.stringify({ name: "Next edition" })).digest("hex");
    const existing = { id: "occurrence-already-prepared", eventId, status: "PAUSED", preparationPayloadHash, prizes: [{ id: "snapshot-existing", queues: [{ id: "queue-existing", queueOrigin: "FREE" }] }] };
    mocks.occurrenceFindUnique.mockResolvedValueOnce(existing);
    const response = await POST(request({ name: "Next edition" }), { params: Promise.resolve({ eventId }) });
    expect(response.status).toBe(200);
    expect(mocks.occurrenceCreate).not.toHaveBeenCalled();
    expect(mocks.occurrenceUpdate).not.toHaveBeenCalled();
    expect(mocks.queueUpdateMany).not.toHaveBeenCalled();
  });


  it("rejects reuse of an idempotency key with a different preparation payload", async () => {
    const preparationPayloadHash = createHash("sha256").update(JSON.stringify({ name: "Next edition" })).digest("hex");
    mocks.occurrenceFindUnique.mockResolvedValueOnce({
      id: "occurrence-already-prepared",
      eventId,
      status: "PAUSED",
      preparationPayloadHash,
      prizes: [],
    });
    const response = await POST(request({ name: "Different edition" }), { params: Promise.resolve({ eventId }) });
    expect(response.status).toBe(409);
    expect(mocks.occurrenceCreate).not.toHaveBeenCalled();
    expect(mocks.occurrenceUpdate).not.toHaveBeenCalled();
  });

  it("rejects an idempotency key already assigned to another event", async () => {
    mocks.occurrenceFindUnique.mockResolvedValueOnce({ id: "occurrence-other-event", eventId: "another-event", prizes: [] });
    const response = await POST(request({}), { params: Promise.resolve({ eventId }) });
    expect(response.status).toBe(409);
    expect(mocks.occurrenceCreate).not.toHaveBeenCalled();
  });
  it("blocks preparation when the previous occurrence has pending payments without creating a new occurrence", async () => {
    mocks.paymentCount.mockResolvedValue(1);
    const response = await POST(request({}), { params: Promise.resolve({ eventId }) });
    expect(response.status).toBe(409);
    expect(mocks.occurrenceCreate).not.toHaveBeenCalled();
    expect(mocks.occurrenceUpdate).not.toHaveBeenCalled();
    expect(mocks.queueCreate).not.toHaveBeenCalled();
  });

  it("blocks preparation when an open group still contains eligible participation", async () => {
    mocks.groupCount.mockResolvedValue(1);
    const response = await POST(request({}), { params: Promise.resolve({ eventId }) });
    expect(response.status).toBe(409);
    expect(mocks.occurrenceCreate).not.toHaveBeenCalled();
    expect(mocks.occurrenceUpdate).not.toHaveBeenCalled();
    expect(mocks.queueUpdateMany).not.toHaveBeenCalled();
  });

  it("rejects repeated, missing, or inactive prize selections before creating the next occurrence", async () => {
    const response = await POST(request({ prizeIds: ["prize-1", "prize-1"] }), {
      params: Promise.resolve({ eventId }),
    });
    expect(response.status).toBe(400);
    expect(mocks.occurrenceCreate).not.toHaveBeenCalled();
  });

  it("rejects paid or mixed prize templates when preparing a free occurrence", async () => {
    mocks.eventFindUnique.mockResolvedValueOnce({
      id: eventId,
      name: "Reusable event",
      description: "Original",
      prizes: prizes.map((prize) => prize.id === "prize-1"
        ? { ...prize, participationMode: "PAID_ONLY", paidPriceCents: 500 }
        : prize),
    });
    const response = await POST(request({ mode: "FREE", prizeIds: ["prize-1"] }), {
      params: Promise.resolve({ eventId }),
    });
    expect(response.status).toBe(400);
    expect((await response.json()).error).toContain("ocasião gratuita");
    expect(mocks.occurrenceCreate).not.toHaveBeenCalled();
    expect(mocks.occurrencePrizeCreate).not.toHaveBeenCalled();
    expect(mocks.queueCreate).not.toHaveBeenCalled();
    expect(mocks.occurrenceUpdate).not.toHaveBeenCalled();
    expect(mocks.queueUpdateMany).not.toHaveBeenCalled();
  });

  it("rejects a prize ID that does not belong to the event", async () => {
    const response = await POST(request({ prizeIds: ["prize-1", "unknown-prize"] }), {
      params: Promise.resolve({ eventId }),
    });
    expect(response.status).toBe(400);
    expect(mocks.occurrenceCreate).not.toHaveBeenCalled();
  });

  it("rejects a paused prize selected for the new occurrence", async () => {
    mocks.eventFindUnique.mockResolvedValueOnce({
      id: eventId,
      name: "Reusable event",
      description: "Original",
      startsAt: null,
      endsAt: null,
      mode: "FREE",
      status: "ACTIVE",
      prizes: prizes.map((prize) => prize.id === "prize-2" ? { ...prize, status: "PAUSED" } : prize),
    });
    const response = await POST(request({ prizeIds: ["prize-2"] }), {
      params: Promise.resolve({ eventId }),
    });
    expect(response.status).toBe(400);
    expect(mocks.occurrenceCreate).not.toHaveBeenCalled();
  });

  it("rejects cross-origin requests before authenticating", async () => {
    const response = await POST(request({}, "https://attacker.test"), { params: Promise.resolve({ eventId }) });
    expect(response.status).toBe(403);
    expect(mocks.getSessionUser).not.toHaveBeenCalled();
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
});
