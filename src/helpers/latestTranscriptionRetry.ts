type Recording = { id: number; status?: string };
type RetryStatus = "started" | "copied" | "empty" | "failed";

export function createLatestTranscriptionRetry({
  busy,
  getLatest,
  retry,
  copy,
  report,
}: {
  busy: { current: boolean };
  getLatest: () => Promise<Recording[]>;
  retry: (item: Recording) => Promise<{ text: string } | undefined>;
  copy: (text: string) => Promise<unknown>;
  report: (status: RetryStatus) => void;
}) {
  return async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      const [latest] = await getLatest();
      if (!latest) {
        report("empty");
        return;
      }
      report("started");
      const result = await retry(latest);
      if (!result?.text?.trim()) {
        report("failed");
        return;
      }
      await copy(result.text);
      report("copied");
    } catch {
      report("failed");
    } finally {
      busy.current = false;
    }
  };
}
