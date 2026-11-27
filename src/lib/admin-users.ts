import { PSEUDO_ADMIN_ROLE_LABEL } from "@/lib/admin-access";
import type { UserRole } from "@/types/database";

export type AdminUserRow = {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  created_at: string;
  email_confirmed?: boolean;
};

/** Add new assignable roles here — they appear in the admin user role dropdown. */
export const MANAGEABLE_ROLE_OPTIONS: {
  value: UserRole;
  label: string;
  disabled?: boolean;
}[] = [
  { value: "participant", label: "Participant" },
  { value: "judge", label: "Judge" },
  { value: "organizer", label: "Organizer" },
  { value: "assistant", label: "Assistant" },
  { value: "pseudo_admin", label: PSEUDO_ADMIN_ROLE_LABEL },
];

export function roleLabel(role: UserRole): string {
  const option = MANAGEABLE_ROLE_OPTIONS.find((entry) => entry.value === role);
  if (option) {
    return option.disabled
      ? option.label.replace(/\s*\(coming soon\)$/i, "")
      : option.label;
  }

  const labels: Record<UserRole, string> = {
    admin: "Admin",
    pseudo_admin: PSEUDO_ADMIN_ROLE_LABEL,
    assistant: "Assistant",
    judge: "Judge",
    organizer: "Organizer",
    participant: "Participant",
  };
  return labels[role];
}

export function isRoleAssignable(role: UserRole): boolean {
  const option = MANAGEABLE_ROLE_OPTIONS.find((entry) => entry.value === role);
  return Boolean(option && !option.disabled);
}

export function getRoleSelectOptions(currentRole: UserRole) {
  const options = MANAGEABLE_ROLE_OPTIONS.map((entry) => ({
    value: entry.value,
    label: entry.label,
    disabled: entry.disabled,
  }));

  if (
    currentRole !== "admin" &&
    !options.some((option) => option.value === currentRole)
  ) {
    options.unshift({
      value: currentRole,
      label: roleLabel(currentRole),
      disabled: false,
    });
  }

  return options;
}

export function canDeleteUser(
  target: AdminUserRow,
  currentUserId: string
): boolean {
  if (target.id === currentUserId) return false;
  if (target.role === "admin" || target.role === "pseudo_admin") return false;
  return true;
}
