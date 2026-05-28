import request from "supertest";
import { app } from "../src/server.js";

describe("checkout service", () => {
  test("POST /checkout confirms an order", async () => {
    const response = await request(app).post("/checkout").send({
      userId: "usr_123",
      amount: 4999,
      currency: "USD"
    });

    expect(response.status).toBe(200);
    expect(response.body.status).toBe("confirmed");
    expect(response.body.orderId).toMatch(/^ord_/);
  });

  test("GET /healthz returns ok", async () => {
    const response = await request(app).get("/healthz");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ ok: true });
  });
});
