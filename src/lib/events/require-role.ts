import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getEventSessionUser, EVENTS_SESSION_COOKIE } from "@/lib/events/session";

type EventRole = "ADMIN" | "OPERATOR";

export async function requireEventRole(role: EventRole) {
  const cookieStore = await cookies();
  const user = await getEventSessionUser(cookieStore.get(EVENTS_SESSION_COOKIE)?.value);
  if (!user) redirect("/events/login");
  if (user.mustChangePassword) redirect("/events/login?reason=password-change-required");
  if (user.role !== role) redirect("/events/login?reason=access-denied");
  return user;
}
