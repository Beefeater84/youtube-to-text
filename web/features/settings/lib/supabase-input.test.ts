import { describe, expect, it } from "vitest";
import { extractProjectRef, parseSupabaseInput } from "./supabase-input";

const REF = "qwertyuiopasdfghjklz";
const POOLER = `postgresql://postgres.${REF}:pw@aws-1-eu-west-1.pooler.supabase.com:5432/postgres`;

describe("extractProjectRef", () => {
  it.each([
    [`https://supabase.com/dashboard/project/${REF}`],
    [`https://supabase.com/dashboard/project/${REF}/settings/api-keys`],
    [`https://${REF}.supabase.co`],
    [`${REF}.supabase.co/`],
    [REF],
    [POOLER],
    [`postgresql://postgres:pw@db.${REF}.supabase.co:5432/postgres`],
  ])("finds the ref in %s", (text) => {
    expect(extractProjectRef(text)).toBe(REF);
  });

  it("returns null for unrelated text", () => {
    expect(extractProjectRef("https://supabase.com/dashboard")).toBeNull();
  });
});

describe("parseSupabaseInput", () => {
  it("needs only the project link, secret key and password", () => {
    const r = parseSupabaseInput(
      { project: `https://supabase.com/dashboard/project/${REF}`, serviceKey: "sb_secret_x", password: "p@ss!" },
      null,
    );
    expect(r).toEqual({
      ok: true,
      value: {
        ref: REF,
        projectUrl: `https://${REF}.supabase.co`,
        serviceKey: "sb_secret_x",
        dbUrl: null,
        password: "p@ss!",
      },
    });
  });

  it("uses a pasted pooler string as is", () => {
    const r = parseSupabaseInput({ project: REF, serviceKey: "sb_secret_x", password: POOLER }, null);
    expect(r).toMatchObject({ ok: true, value: { dbUrl: POOLER, password: null } });
  });

  it("takes the password out of a pasted direct connection string", () => {
    const r = parseSupabaseInput(
      { project: "", serviceKey: "sb_secret_x", password: `postgresql://postgres:s3cr%21t@db.${REF}.supabase.co:5432/postgres` },
      null,
    );
    expect(r).toMatchObject({ ok: true, value: { ref: REF, dbUrl: null, password: "s3cr!t" } });
  });

  it("keeps stored key and connection for the same project", () => {
    const stored = { projectUrl: `https://${REF}.supabase.co`, serviceKey: "sb_secret_old", dbUrl: POOLER };
    const r = parseSupabaseInput({ project: "", serviceKey: "", password: "" }, stored);
    expect(r).toMatchObject({ ok: true, value: { serviceKey: "sb_secret_old", dbUrl: POOLER } });
  });

  it("does not reuse stored secrets for another project", () => {
    const stored = { projectUrl: `https://${REF}.supabase.co`, serviceKey: "sb_secret_old", dbUrl: POOLER };
    const r = parseSupabaseInput({ project: "abcdefghijklmnopqrst", serviceKey: "", password: "" }, stored);
    expect(r.ok).toBe(false);
  });

  it("rejects the publishable key and a missing password", () => {
    expect(parseSupabaseInput({ project: REF, serviceKey: "sb_publishable_x", password: "pw" }, null).ok).toBe(false);
    expect(parseSupabaseInput({ project: REF, serviceKey: "sb_secret_x", password: "" }, null).ok).toBe(false);
    expect(
      parseSupabaseInput({ project: REF, serviceKey: "sb_secret_x", password: "postgresql://postgres:[YOUR-PASSWORD]@x/postgres" }, null).ok,
    ).toBe(false);
  });
});
