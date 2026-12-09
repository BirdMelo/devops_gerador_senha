/**
 * @jest-environment node
 */

// Verifica as métricas HTTP e os logs estruturados da aplicação.
const request = require("supertest");
const app = require("../backend/app.js").default;

describe("Observabilidade HTTP", () => {
    test("expõe métricas Prometheus e não conta as próprias consultas", async () => {
        const firstScrape = await request(app).get("/metrics");
        expect(firstScrape.status).toBe(200);
        expect(firstScrape.headers["content-type"]).toMatch(/text\/plain/);
        expect(firstScrape.text).toContain("# HELP http_requests_total");
        expect(firstScrape.text).toContain("process_resident_memory_bytes");
        expect(firstScrape.text).toContain("process_cpu_seconds_total");

        const response = await request(app).get(
            "/api/__rota_inexistente__?token=valor-privado",
        );
        expect(response.status).toBe(404);

        const secondScrape = await request(app).get("/metrics");
        expect(secondScrape.text).toContain(
            'http_requests_total{method="GET",route="unmatched",status_code="404"} 1',
        );
        expect(secondScrape.text).not.toContain("valor-privado");
    });

    test("registra erros de parsing do corpo HTTP", async () => {
        const response = await request(app)
            .post("/api/auth/login")
            .set("Content-Type", "application/json")
            .send('{"senhaMestra":');
        expect(response.status).toBe(400);

        const metrics = await request(app).get("/metrics");
        expect(metrics.text).toContain(
            'http_requests_total{method="POST",route="unmatched",status_code="400"} 1',
        );
    });

    test("registra conclusão da requisição em JSON sem registrar a query string", async () => {
        const warn = jest.spyOn(console, "log").mockImplementation(() => {});

        try {
            await request(app).get("/api/__rota_de_log__?token=valor-privado");

            const entry = JSON.parse(warn.mock.calls[0][0]);
            expect(entry).toMatchObject({
                level: "warn",
                message: "HTTP request completed",
                method: "GET",
                route: "unmatched",
                status_code: "404",
            });
            expect(entry).toHaveProperty("duration_ms");
            expect(warn.mock.calls[0][0]).not.toContain("valor-privado");
        } finally {
            warn.mockRestore();
        }
    });
});
