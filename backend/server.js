import app from "./app.js";
import { configurarBanco } from "./db.js";
import { log } from "./logger.js";

const PORT = process.env.PORT || 3000;

// Inicializa o banco e inicia a API, registrando eventos em formato estruturado.
try {
  configurarBanco();
  app.listen(PORT, () =>
    log("info", "Server listening", { port: Number(PORT) }),
  );
} catch (error) {
  log("error", "Não foi possível iniciar o banco de dados", {
    error: error.message,
  });
  process.exitCode = 1;
}