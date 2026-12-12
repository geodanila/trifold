import { app } from 'electron';
import { appendFile, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

const MAX_BYTES = 512 * 1024;
const file = () => join(app.getPath('userData'), 'trifold.log');

/** Starts over once the log gets big. Call at startup. */
export function trimLog(): void {
  try {
    if (statSync(file()).size > MAX_BYTES) rmSync(file());
  } catch {
    // No log yet.
  }
}

/** Diagnostics only. Never log message content, addresses or full URLs. */
export function log(message: string): void {
  const line = `${new Date().toISOString()} ${message}\n`;
  process.stdout.write(line);
  appendFile(file(), line, () => {});
}
