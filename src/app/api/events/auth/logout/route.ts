import { NextRequest, NextResponse } from "next/server";
import { EVENTS_SESSION_COOKIE, revokeEventSession } from "@/lib/events/session";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const token = request.cookies.get(EVENTS_SESSION_COOKIE)?.value;
  await revokeEventSession(token);
  const response = NextResponse.json({ authenticated: false }, { headers: { "Cache-Control": "no-store" } });
  response.cookies.set(EVENTS_SESSION_COOKIE, "", {
    httpOnly: true,
    secure: request.nextUrl.protocol === "https:" || process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
  });
  return response;
}
