import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { BLOCKED_MESSAGE, describeDbError } from "./database";

describe("describeDbError", () => {
  it("explains Supabase's temporary block instead of blaming the project", () => {
    const err = Object.assign(
      new Error("(ECIRCUITBREAKER) too many authentication failures, new connections are temporarily blocked"),
      { code: "XX000" },
    );
    expect(describeDbError(err)).toBe(BLOCKED_MESSAGE);
  });
});
