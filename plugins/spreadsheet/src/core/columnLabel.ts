/** Excel-style column labels: 0 -> A, 25 -> Z, 26 -> AA, ... */
export function columnLabel(index: number): string {
  if (!Number.isFinite(index) || index < 0) return '';
  let n = Math.floor(index);
  let label = '';
  while (n >= 0) {
    label = String.fromCharCode(65 + (n % 26)) + label;
    n = Math.floor(n / 26) - 1;
  }
  return label;
}

export function cellAddress(row: number, col: number): string {
  return `${columnLabel(col)}${row + 1}`;
}
