// Every career path family is a transit line with its own color.
export const FAMILY_COLOR: Record<string, string> = {
  Finance: "#2f5bea",
  "Strategy & Ops": "#0f9d8a",
  Consulting: "#7b4fd6",
  "Sales & BD": "#e8762c",
  Marketing: "#d6458b",
  Government: "#c2413b",
  "Public Sector": "#b8503a",
  "Accounting & Tax": "#4a6b8a",
  "Risk & Compliance": "#a07a12",
  Operations: "#2e9e5b",
  Product: "#0e8fb3",
  Data: "#5b5bd6",
  "Engineering & Tech": "#6b7280",
  People: "#b5539f",
  Media: "#cf4f6b",
  "Real Estate": "#8d6e63",
  Legal: "#5f7a2f",
  Healthcare: "#1f9e9e",
  "Retail & Consumer": "#c97b12",
  Engineering: "#3d6fb4",
  "Science & Research": "#2a8c6a",
  "Design & Creative": "#c0508e",
  Education: "#d08a1e",
  "Social Impact": "#9a5ab8",
  "Hospitality & Travel": "#d4693a",
};
export const colorOf = (family?: string) => (family && FAMILY_COLOR[family]) || "#8b95aa";

export type PathInfo = Record<string, { name: string; family: string; term?: string }>;
