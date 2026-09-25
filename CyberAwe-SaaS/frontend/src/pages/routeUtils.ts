import { type ProtectedRouteArea, type RouteArea, type Theme } from "./types";

export function toggleTheme(currentTheme: Theme): Theme {
  return currentTheme === "light" ? "dark" : "light";
}

export function normalizePath(rawPath: string) {
  if (!rawPath || rawPath === "/") return "/";
  return rawPath.replace(/\/+$/, "") || "/";
}

export function getRouteArea(path: string): RouteArea {
  if (path === "/") return "public";
  if (path.startsWith("/login")) return "login";
  if (path.startsWith("/reset-password")) return "login";
  if (path.startsWith("/signup")) return "login";
  if (path.startsWith("/platform")) return "platform";
  if (path.startsWith("/admin")) return "admin";
  return "app";
}

export function getAllowedArea(roles: string[]): ProtectedRouteArea {
  if (roles.includes("PLATFORM_OWNER")) return "platform";
  if (
    roles.some((role) =>
      ["TENANT_ADMIN", "DEPARTMENT_MANAGER", "CONTENT_AUTHOR", "AUDITOR"].includes(role)
    )
  ) {
    return "admin";
  }

  return "app";
}

export function canAccessArea(routeArea: RouteArea, allowedArea: ProtectedRouteArea) {
  if (routeArea === "public" || routeArea === "login") return true;
  if (allowedArea === "platform") return true;
  if (allowedArea === "admin") return routeArea === "admin" || routeArea === "app";
  return routeArea === "app";
}

export function formatCategory(category: string) {
  return category
    .split("_")
    .map((word) => word.charAt(0) + word.slice(1).toLowerCase())
    .join(" ");
}

export function formatRole(role: string) {
  const labels: Record<string, string> = {
    PLATFORM_OWNER: "Operations Owner",
    TENANT_ADMIN: "Workspace Manager",
    DEPARTMENT_MANAGER: "Department Manager",
    CONTENT_AUTHOR: "Content Author",
    LEARNER: "Member",
    AUDITOR: "Auditor"
  };

  return labels[role] ?? formatCategory(role);
}
