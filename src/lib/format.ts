const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

/** `YYYY-MM-DD` o `YYYY-MM-DD HH:mm` → «18 nov 2026» / «18 nov 2026 · 14:32». */
export function formatDate(value: string): string {
  const [date, time] = value.split(' ');
  const [year, month, day] = date.split('-').map(Number);
  if (!year || !month || !day) return value;
  const label = `${day} ${MESES[month - 1]} ${year}`;
  return time ? `${label} · ${time}` : label;
}
