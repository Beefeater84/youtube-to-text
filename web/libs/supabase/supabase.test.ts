import { describe, expect, it } from "vitest";
import { toPgConfig } from "./pg-config";
import { publicObjectUrl } from "./storage";

describe("toPgConfig", () => {
  it("strips sslmode so the ssl object is used", () => {
    const cfg = toPgConfig("postgresql://u:p@host.pooler.supabase.com:5432/postgres?sslmode=require");
    expect(cfg.connectionString).toBe("postgresql://u:p@host.pooler.supabase.com:5432/postgres");
    expect(cfg.ssl).toEqual({ rejectUnauthorized: false });
  });
});

describe("publicObjectUrl", () => {
  it("builds the public bucket URL", () => {
    expect(publicObjectUrl("https://ref.supabase.co/", "ab/abc/en.md")).toBe(
      "https://ref.supabase.co/storage/v1/object/public/transcripts/ab/abc/en.md",
    );
  });
});
