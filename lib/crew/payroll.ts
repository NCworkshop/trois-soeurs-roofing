export type PayrollRow = {
  name: string;
  username: string;
  week: string;
  hours: number;
  hourlyCents: number;
};

function cell(value: string): string {
  if (/[;"\n]/.test(value)) {
    return `"${value.replaceAll("\"", "\"\"")}"`;
  }

  return value;
}

function decimal(value: number): string {
  return value.toFixed(2).replace(".", ",");
}

export function payrollCsv(rows: PayrollRow[]): string {
  const header = "nom;identifiant;semaine;heures;cout_horaire;cout_main_oeuvre";
  const lines = rows.map((row) =>
    [
      cell(row.name),
      cell(row.username),
      row.week,
      decimal(row.hours),
      decimal(row.hourlyCents / 100),
      decimal((row.hours * row.hourlyCents) / 100),
    ].join(";"),
  );

  return `\uFEFF${[header, ...lines].join("\n")}\n`;
}
