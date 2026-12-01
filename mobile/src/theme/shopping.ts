export const colors = {
  primary: "#602FF7",
  primarySoft: "#E2E0FF",
  ink: "#030C2E",
  muted: "#5D6680",
  background: "#FAF9FF",
  surface: "#FFFFFF",
  border: "#E7E8F1",
  success: "#168466",
  danger: "#C33852",
};
export const money = (value: number) =>
  new Intl.NumberFormat("es-CL", {
    style: "currency",
    currency: "CLP",
    maximumFractionDigits: 0,
  }).format(value);
