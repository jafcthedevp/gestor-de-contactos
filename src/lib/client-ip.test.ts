import { describe, expect, it } from "vitest";
import { UNKNOWN_IP, clientIpFromForwardedFor } from "./client-ip";

describe("clientIpFromForwardedFor", () => {
  it("una sola IP (la que pone Next desde el socket o nuestro proxy)", () => {
    expect(clientIpFromForwardedFor("203.0.113.7")).toBe("203.0.113.7");
  });

  it("toma la ÚLTIMA: la que agregó nuestro proxy, no la que inventó el cliente", () => {
    expect(clientIpFromForwardedFor("1.2.3.4, 203.0.113.7")).toBe("203.0.113.7");
    expect(clientIpFromForwardedFor("1.2.3.4,203.0.113.7 ")).toBe("203.0.113.7");
  });

  it("IPv6", () => {
    expect(clientIpFromForwardedFor("::1")).toBe("::1");
  });

  it("sin cabecera o vacía → desconocida", () => {
    expect(clientIpFromForwardedFor(null)).toBe(UNKNOWN_IP);
    expect(clientIpFromForwardedFor("")).toBe(UNKNOWN_IP);
    expect(clientIpFromForwardedFor(" , ")).toBe(UNKNOWN_IP);
  });
});
