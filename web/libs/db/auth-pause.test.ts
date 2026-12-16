import { describe, expect, it } from "vitest";
import { assertNotPaused, isLoginFailure, noteFailure, PAUSE_MS, PAUSED_MESSAGE } from "./auth-pause";

describe("Supabase login pause", () => {
  it("recognises a wrong password and an open circuit breaker", () => {
    expect(isLoginFailure({ code: "28P01", message: "" })).toBe(true);
    expect(isLoginFailure(new Error('password authentication failed for user "postgres"'))).toBe(true);
    expect(isLoginFailure(new Error("(ECIRCUITBREAKER) too many authentication failures"))).toBe(true);
    expect(isLoginFailure(new Error('relation "x" does not exist'))).toBe(false);
    expect(isLoginFailure(null)).toBe(false);
  });

  it("stops using a rejected connection string for a while", () => {
    const url = "postgresql://a@host/db";
    noteFailure(url, { code: "28P01" }, 1000);
    expect(() => assertNotPaused(url, 1000 + PAUSE_MS - 1)).toThrow(PAUSED_MESSAGE);
    expect(() => assertNotPaused(url, 1000 + PAUSE_MS)).not.toThrow();
    expect(() => assertNotPaused(url, 1000 + PAUSE_MS + 1)).not.toThrow();
  });

  it("tries new details at once", () => {
    noteFailure("postgresql://old@host/db", { code: "28P01" }, 0);
    expect(() => assertNotPaused("postgresql://new@host/db", 1)).not.toThrow();
  });

  it("does not pause on ordinary query errors", () => {
    const url = "postgresql://b@host/db";
    noteFailure(url, new Error("syntax error"), 0);
    expect(() => assertNotPaused(url, 1)).not.toThrow();
  });
});
