import { canPerformAdminWrites } from "@/lib/admin-access";
import type { Competition, UserRole } from "@/types/database";

export function isOrganizerRole(role: UserRole | undefined): boolean {
  return role === "organizer";
}

export function isAssistantRole(role: UserRole | undefined): boolean {
  return role === "assistant";
}

export function canManageEvent(
  userId: string,
  role: UserRole | undefined,
  event: Pick<Competition, "created_by">
): boolean {
  if (canPerformAdminWrites(role)) return true;
  if (role === "organizer" && event.created_by === userId) return true;
  return false;
}

/** Reception: scan tickets and record anonymous door sales. */
export function canStaffDoor(
  userId: string,
  role: UserRole | undefined,
  event: Pick<Competition, "created_by">
): boolean {
  if (canManageEvent(userId, role, event)) return true;
  return isAssistantRole(role);
}

export function eventManageBasePath(role: UserRole | undefined): string {
  if (role === "organizer") return "/organizer/events";
  return "/admin/competitions";
}

export function eventsListPath(role: UserRole | undefined): string {
  if (role === "organizer") return "/organizer";
  return "/admin";
}
