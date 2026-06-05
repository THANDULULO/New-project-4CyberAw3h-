import { type View } from "../types";

export function viewTitle(view: View) {
  if (view === "people") return "Users & Departments";
  if (view === "assessment") return "Baseline Risk Scoring";
  return "Program Overview";
}

export function viewSubtitle(view: View) {
  if (view === "people") return "Provision users, assign departments, and control institution roles.";
  if (view === "assessment") return "Capture awareness signals and generate adaptive topic weaknesses.";
  return "Institution-wide awareness posture, compliance metrics, and cyber risk indicators.";
}
