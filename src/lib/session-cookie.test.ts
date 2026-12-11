import { describe, expect, it } from "vitest";
import { sessionCookieName, sessionCookieOptions } from "./session-cookie";

const THIRTY_DAYS_S = 30 * 24 * 60 * 60;

describe("session-cookie (spec §6)", () => {
  it("en producción: prefijo __Host- y Secure", () => {
    expect(sessionCookieName(true)).toBe("__Host-sesion");
    expect(sessionCookieOptions(true, THIRTY_DAYS_S)).toEqual({
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: THIRTY_DAYS_S,
    });
  });

  it("en desarrollo (http): sin prefijo ni Secure, el resto igual", () => {
    expect(sessionCookieName(false)).toBe("sesion");
    expect(sessionCookieOptions(false, THIRTY_DAYS_S)).toMatchObject({
      httpOnly: true,
      secure: false,
      sameSite: "lax",
      path: "/",
    });
  });
});
