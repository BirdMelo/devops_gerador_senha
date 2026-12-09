// Centraliza os registros JSON usados pela aplicação e pelos coletores de logs.
export function log(level, message, fields = {}) {
  const entry = {
    ...fields,
    timestamp: new Date().toISOString(),
    level,
    message,
  };
  const output = level === "error" ? console.error : console.log;
  output(JSON.stringify(entry));
}
