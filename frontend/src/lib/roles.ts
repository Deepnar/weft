export type Role = "admin" | "hod" | "teacher" | "student";

export const ROLE_LABELS: Record<Role, string> = {
  admin: "Administrator",
  hod: "Head of department",
  teacher: "Teacher",
  student: "Student",
};

export interface NavItem {
  label: string;
  path: string;
  roles: Role[];
}

const ADMIN: Role[] = ["admin"];
const STAFF: Role[] = ["admin", "hod"];
const EVERYONE: Role[] = ["admin", "hod", "teacher", "student"];

/** Nav in the order the work happens; the unlabelled group comes first. */
export const NAV_GROUPS: { group: string | null; items: NavItem[] }[] = [
  {
    group: null,
    items: [
      { label: "Home", path: "/dashboard", roles: STAFF },
      { label: "Plan", path: "/plan", roles: STAFF },
      { label: "Timetables", path: "/timetables", roles: STAFF },
      { label: "My week", path: "/my-schedule", roles: ["teacher"] },
      { label: "My week", path: "/my-timetable", roles: ["student"] },
      { label: "Notifications", path: "/notifications", roles: ["teacher", "student"] },
    ],
  },
  {
    group: "College",
    items: [
      { label: "Teachers", path: "/faculty", roles: STAFF },
      { label: "Classes", path: "/groups", roles: STAFF },
      { label: "Subjects", path: "/subjects", roles: STAFF },
      { label: "Rooms", path: "/rooms", roles: STAFF },
      { label: "Who teaches what", path: "/assignments", roles: STAFF },
    ],
  },
  {
    group: "Setup",
    items: [
      { label: "Class setups", path: "/profiles", roles: STAFF },
      { label: "Rules", path: "/rules", roles: ADMIN },
      { label: "Settings", path: "/settings", roles: ADMIN },
      { label: "Accounts", path: "/users", roles: ADMIN },
    ],
  },
];

/** Pages that are reachable without a nav entry. */
const EXTRA: NavItem[] = [
  { label: "Single run", path: "/generate", roles: STAFF },
  { label: "Notifications", path: "/notifications", roles: EVERYONE },
  { label: "Your account", path: "/account", roles: EVERYONE },
];

export function navFor(role: string) {
  return NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((i) => i.roles.includes(role as Role)),
  })).filter((g) => g.items.length > 0);
}

export function homeFor(role: string): string {
  if (role === "teacher") return "/my-schedule";
  if (role === "student") return "/my-timetable";
  return "/dashboard";
}

const matches = (path: string, item: NavItem) => path === item.path || path.startsWith(`${item.path}/`);

export function mayOpen(role: string, path: string): boolean {
  return [...NAV_GROUPS.flatMap((g) => g.items), ...EXTRA].some(
    (i) => matches(path, i) && i.roles.includes(role as Role),
  );
}
