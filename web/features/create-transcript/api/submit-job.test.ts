import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/libs/db", () => ({ query: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { query } from "@/libs/db";
import { submitTranscriptJob } from "./submit-job";

const VIDEO = "abcDEF12345";

interface ExistingRecord {
  id: string;
  language: string;
  status: string;
}

/** First query returns existing rows; later ones (update/insert) resolve empty. */
function setupMock(existing: ExistingRecord[] = [], failOn?: RegExp) {
  const mocked = vi.mocked(query);
  mocked.mockReset();
  mocked.mockImplementation(async (sql: string) => {
    if (failOn && failOn.test(sql)) throw new Error("db down");
    if (/^\s*select/i.test(sql)) return existing as never[];
    return [];
  });
  return mocked;
}

const calls = (m: ReturnType<typeof setupMock>, re: RegExp) =>
  m.mock.calls.filter(([sql]) => re.test(sql as string));

describe("submitTranscriptJob", () => {
  beforeEach(() => vi.clearAllMocks());

  it("rejects an invalid video id", async () => {
    const m = setupMock();
    const res = await submitTranscriptJob("bad id!", ["en"]);
    expect(res.success).toBe(false);
    expect(m).not.toHaveBeenCalled();
  });

  it("inserts records for all languages when video is new", async () => {
    const m = setupMock();
    const res = await submitTranscriptJob(VIDEO, ["en", "ru"]);
    expect(res.success).toBe(true);
    const inserts = calls(m, /insert into/);
    expect(inserts.map(([, p]) => (p as unknown[])[2])).toEqual(["en", "ru"]);
    expect((inserts[1][1] as unknown[])[1]).toBe(`${VIDEO}-ru`);
  });

  it("requeues failed records and inserts missing languages", async () => {
    const m = setupMock([{ id: "1", language: "en", status: "failed" }]);
    const res = await submitTranscriptJob(VIDEO, ["en", "es"]);
    expect(res.success).toBe(true);
    const updates = calls(m, /update public\.transcripts/);
    expect(updates).toHaveLength(1);
    expect((updates[0][1] as unknown[])[0]).toEqual(["1"]);
    expect(calls(m, /insert into/).map(([, p]) => (p as unknown[])[2])).toEqual(["es"]);
  });

  it.each(["done", "processing", "queued", "pending", "waiting_dependency"])(
    "does not touch records with %s status",
    async (status) => {
      const m = setupMock([{ id: "1", language: "en", status }]);
      const res = await submitTranscriptJob(VIDEO, ["en"]);
      expect(res.success).toBe(true);
      expect(calls(m, /update|insert/)).toHaveLength(0);
    },
  );

  it("returns error when insert fails", async () => {
    setupMock([], /insert into/);
    const res = await submitTranscriptJob(VIDEO, ["en"]);
    expect(res).toEqual({ success: false, error: "db down" });
  });
});
