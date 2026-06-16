import { type LucideIcon } from "lucide-react";

export type View = "dashboard" | "people" | "departments" | "assessment";
export type Theme = "light" | "dark";
export type RouteArea = "public" | "login" | "app" | "admin" | "platform";

export type ProtectedRouteArea = Exclude<RouteArea, "public" | "login">;

export type NavItem = {
  path: string;
  label: string;
  icon: LucideIcon;
  requiredPermission?: string;
};
