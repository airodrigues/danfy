const FUSO = "America/Sao_Paulo";

const formato = new Intl.DateTimeFormat("en-CA", {
  timeZone: FUSO,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function partes(agora: Date) {
  const p: Record<string, string> = {};
  for (const x of formato.formatToParts(agora)) p[x.type] = x.value;
  return {
    ano: Number(p["year"]),
    mes: Number(p["month"]),
    dia: Number(p["day"]),
    segundoDoDia: Number(p["hour"]) * 3600 + Number(p["minute"]) * 60 + Number(p["second"]),
  };
}

const dois = (n: number) => String(n).padStart(2, "0");

/** `AAAA-MM-DD` no horário de Brasília. */
export function diaBrasilia(agora: Date): string {
  const p = partes(agora);
  return `${p.ano}-${dois(p.mes)}-${dois(p.dia)}`;
}

/** `AAAA-MM` no horário de Brasília. */
export function periodoBrasilia(agora: Date): string {
  const p = partes(agora);
  return `${p.ano}-${dois(p.mes)}`;
}

/** Segundos (>= 1) até 00:00 do próximo dia em Brasília. */
export function segundosAteProximoDia(agora: Date): number {
  return 86400 - partes(agora).segundoDoDia;
}

/** Segundos (>= 1) até 00:00 do primeiro dia do próximo mês em Brasília. */
export function segundosAteProximoMes(agora: Date): number {
  const p = partes(agora);
  const diasNoMes = new Date(Date.UTC(p.ano, p.mes, 0)).getUTCDate();
  return (diasNoMes - p.dia) * 86400 + 86400 - p.segundoDoDia;
}
