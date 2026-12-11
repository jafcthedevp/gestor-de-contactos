import { describe, expect, it } from "vitest";
import { MS_PER_MINUTE } from "./session-policy";
import { createFailureLimiter } from "./failure-limiter";

// Spec §7: 10 intentos fallidos → bloqueo de 15 minutos.
const MAX = 10;
const FIFTEEN_MIN = 15 * MS_PER_MINUTE;

function setup(overrides: { sweepThreshold?: number } = {}) {
  let now = 0;
  const limiter = createFailureLimiter({
    maxFailures: MAX,
    windowMs: FIFTEEN_MIN,
    lockoutMs: FIFTEEN_MIN,
    now: () => now,
    ...overrides,
  });
  return { limiter, advance: (ms: number) => (now += ms) };
}

const KEY = "ana@example.com|203.0.113.7";

describe("failure-limiter (spec §7)", () => {
  it("9 fallos no bloquean; el 10.º sí", () => {
    const { limiter } = setup();
    for (let i = 1; i < MAX; i++) {
      expect(limiter.registerFailure(KEY)).toBe(false);
      expect(limiter.isBlocked(KEY)).toBe(false);
    }
    expect(limiter.registerFailure(KEY)).toBe(true);
    expect(limiter.isBlocked(KEY)).toBe(true);
  });

  it("el bloqueo dura 15 minutos y luego se libera con el contador en cero", () => {
    const { limiter, advance } = setup();
    for (let i = 0; i < MAX; i++) limiter.registerFailure(KEY);
    advance(FIFTEEN_MIN - 1);
    expect(limiter.isBlocked(KEY)).toBe(true);
    advance(1);
    expect(limiter.isBlocked(KEY)).toBe(false);
    expect(limiter.registerFailure(KEY)).toBe(false); // vuelve a empezar desde 1
  });

  it("un acierto (reset) pone el contador en cero", () => {
    const { limiter } = setup();
    for (let i = 0; i < MAX - 1; i++) limiter.registerFailure(KEY);
    limiter.reset(KEY);
    for (let i = 0; i < MAX - 1; i++) expect(limiter.registerFailure(KEY)).toBe(false);
  });

  it("fallos espaciados más que la ventana no se acumulan", () => {
    const { limiter, advance } = setup();
    for (let i = 0; i < MAX - 1; i++) limiter.registerFailure(KEY);
    advance(FIFTEEN_MIN);
    expect(limiter.registerFailure(KEY)).toBe(false);
  });

  it("cada clave (email+IP) es independiente: bloquear una no bloquea la cuenta en otra IP", () => {
    const { limiter } = setup();
    for (let i = 0; i < MAX; i++) limiter.registerFailure(KEY);
    expect(limiter.isBlocked("ana@example.com|198.51.100.1")).toBe(false);
  });

  it("los fallos durante el bloqueo no lo alargan", () => {
    const { limiter, advance } = setup();
    for (let i = 0; i < MAX; i++) limiter.registerFailure(KEY);
    advance(FIFTEEN_MIN - 1);
    expect(limiter.registerFailure(KEY)).toBe(true);
    advance(1);
    expect(limiter.isBlocked(KEY)).toBe(false);
  });

  it("purga las claves vencidas para no crecer sin límite", () => {
    const { limiter, advance } = setup({ sweepThreshold: 3 });
    limiter.registerFailure("a");
    limiter.registerFailure("b");
    limiter.registerFailure("c");
    advance(FIFTEEN_MIN);
    limiter.registerFailure("d");
    expect(limiter.size()).toBe(1);
  });
});
