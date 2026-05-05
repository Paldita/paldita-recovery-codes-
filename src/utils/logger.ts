export function logEvent(event: string, data: Record<string, unknown> = {}): void {
  const payload = {
    timestamp: new Date().toISOString(),
    event,
    ...data
  };

  process.stdout.write(`${JSON.stringify(payload)}\n`);
}
