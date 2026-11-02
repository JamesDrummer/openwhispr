const test = require("node:test");
const assert = require("node:assert/strict");
const { createLatestTranscriptionRetry } = require("../../src/helpers/latestTranscriptionRetry.ts");

function fixture(overrides = {}) {
  const events = [];
  const busy = { current: false };
  const run = createLatestTranscriptionRetry({
    busy,
    getLatest: async () => [{ id: 42, status: "discarded" }],
    retry: async (item) => {
      events.push(item);
      return { text: "Finished cleanup" };
    },
    copy: async (text) => events.push(text),
    report: (status) => events.push(status),
    ...overrides,
  });
  return { run, events, busy };
}

test("retries the latest recording including discarded audio, then copies finished text", async () => {
  const f = fixture();
  await f.run();
  assert.deepEqual(f.events, [
    "started",
    { id: 42, status: "discarded" },
    "Finished cleanup",
    "copied",
  ]);
  assert.equal(f.busy.current, false);
});

test("ignores overlapping presses, including across listener replacements", async () => {
  let finish;
  const f = fixture({
    retry: () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  });
  const pending = f.run();
  await Promise.resolve();
  await f.run();
  let read = false;
  const replacement = fixture({
    busy: f.busy,
    getLatest: async () => {
      read = true;
      return [];
    },
  });
  await replacement.run();
  assert.equal(read, false);
  finish({ text: "Once" });
  await pending;
  assert.deepEqual(f.events, ["started", "Once", "copied"]);
});

test("empty history leaves the clipboard untouched", async () => {
  const f = fixture({ getLatest: async () => [] });
  await f.run();
  assert.deepEqual(f.events, ["empty"]);
});

for (const retry of [
  async () => undefined,
  async () => ({ text: " " }),
  async () => {
    throw new Error("Missing audio");
  },
]) {
  test("failure leaves the clipboard untouched and releases busy gate", async () => {
    const f = fixture({ retry });
    await f.run();
    assert.deepEqual(f.events, ["started", "failed"]);
    assert.equal(f.busy.current, false);
  });
}
