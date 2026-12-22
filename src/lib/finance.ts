export function formatBRL(value: number): string {
  if (!Number.isFinite(value)) return "R$ 0,00";
  const [int, dec] = value.toFixed(2).split(".");
  const grouped = (int ?? "0").replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `R$ ${grouped},${dec ?? "00"}`;
}

export function formatDateToMonthLabel(dateString: string, fallback: string): string {
  if (!dateString) return fallback;
  if (!dateString.includes("-")) return dateString;
  const [year, monthNum] = dateString.split("-");
  const yearNumber = Number(year);
  const monthNumber = Number(monthNum);
  if (!Number.isInteger(yearNumber) || !Number.isInteger(monthNumber) || monthNumber < 1 || monthNumber > 12) {
    return fallback;
  }
  const date = new Date(yearNumber, monthNumber - 1, 1);
  const monthName = date.toLocaleString("pt-BR", { month: "long" });
  return `${monthName.charAt(0).toUpperCase()}${monthName.slice(1)} ${year}`;
}
