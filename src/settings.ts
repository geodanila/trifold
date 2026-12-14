import { app, type Rectangle } from 'electron';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { log } from './log';
import { isDocument } from './routing';
import { services, type ServiceId } from './services';

export interface Settings {
  bounds?: Rectangle;
  maximized?: boolean;
  lastService?: ServiceId;
  /** The document left open in Drive. */
  lastDocument?: string;
}

const file = () => join(app.getPath('userData'), 'settings.json');

/** Anything missing or damaged falls back to the defaults. */
export function loadSettings(): Settings {
  let saved: Record<string, unknown>;
  try {
    saved = Object(JSON.parse(readFileSync(file(), 'utf8')));
  } catch {
    return {};
  }
  const { bounds, maximized, lastService, lastDocument } = saved as Settings;
  const validBounds =
    bounds && [bounds.x, bounds.y, bounds.width, bounds.height].every(Number.isInteger);
  return {
    bounds: validBounds ? bounds : undefined,
    maximized: maximized === true,
    lastService: services.find((s) => s.id === lastService)?.id,
    lastDocument:
      typeof lastDocument === 'string' && isDocument(lastDocument) ? lastDocument : undefined,
  };
}

export function saveSettings(settings: Settings): void {
  try {
    writeFileSync(file(), JSON.stringify(settings, null, 2));
  } catch (error) {
    log(`could not save settings: ${(error as NodeJS.ErrnoException).code}`);
  }
}
