/**
 * The theme's colours as plain values, for charts. Recharts writes colours into SVG attributes, where a CSS
 * variable does not resolve, so charts take them from here. Keep in step with the @theme block in src/styles/app.css.
 * The first names are the theme's; the ones after "older names" are what charts written for the first design call them.
 */
export const CHART = {
  ink: "#12203a",
  ink2: "#46546f",
  ink3: "#6f7b92",
  line: "#d8dfeb",
  line2: "#e8edf5",
  paper: "#ffffff",
  mist: "#f7f9fc",
  brand: "#2450e0",
  brandInk: "#1a3aae",
  brandTint: "#eaf0ff",
  brandLine: "#b8c7f6",
  sky: "#1f7fa8",
  redline: "#c7362c",
  stamp: "#17794f",
  ochre: "#8e5b00",
  font: '"Plus Jakarta Sans Variable", system-ui, sans-serif',
  // Older names.
  prussian: "#12203a",
  prussianLift: "#2450e0",
  guide: "#b8c7f6",
  guideWash: "#eaf0ff",
  rule: "#d8dfeb",
  ruleSoft: "#e8edf5",
  pencil: "#46546f",
  graphite: "#12203a",
  sheet: "#ffffff",
} as const;
