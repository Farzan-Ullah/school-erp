import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * File-backed offline event buffer so local school LAN agents survive temporary internet outages.
 */
export class OfflineEventQueue {
  constructor(filePath = './data/pending-events.json') {
    this.filePath = path.resolve(filePath);
  }

  async readAll() {
    try {
      const raw = await fs.readFile(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      if (err.code === 'ENOENT') return [];
      throw err;
    }
  }

  async writeAll(items) {
    await fs.mkdir(path.dirname(this.filePath), { recursive: true });
    await fs.writeFile(this.filePath, JSON.stringify(items, null, 2), 'utf8');
  }

  async enqueue(events = []) {
    if (!events.length) return 0;
    const current = await this.readAll();
    const updated = [...current, ...events];
    await this.writeAll(updated);
    return updated.length;
  }

  async flush(senderFn) {
    const pending = await this.readAll();
    if (!pending.length) return { flushed: 0, remaining: 0 };

    try {
      await senderFn(pending);
      await this.writeAll([]);
      return { flushed: pending.length, remaining: 0 };
    } catch (err) {
      return { flushed: 0, remaining: pending.length, error: err.message };
    }
  }
}
