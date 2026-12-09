import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';
import {
  cleanupStaleTempFiles,
  computePayloadChecksum,
  readJsonWithFallback,
  writeJsonAtomic,
} from '@main/persistence/atomic-file';
import { FileMutex } from '@main/persistence/file-mutex';

const TestDocSchema = z.object({
  counter: z.number().int(),
  checksum: z.string(),
  items: z.array(z.string()),
});

type TestDoc = z.infer<typeof TestDocSchema>;

function makeDoc(counter: number, items: string[]): TestDoc {
  return {
    counter,
    items,
    checksum: computePayloadChecksum(items),
  };
}

describe('atomic-file & FileMutex', () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ec-atomic-'));
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it('writes atomically, creates .bak on overwrite, and leaves no .tmp files', async () => {
    const filePath = path.join(tempDir, 'test.json');
    const doc1 = makeDoc(1, ['a']);
    const doc2 = makeDoc(2, ['a', 'b']);

    await writeJsonAtomic(filePath, doc1);
    await writeJsonAtomic(filePath, doc2);

    const entries = await fs.readdir(tempDir);
    expect(entries.some((e) => e.endsWith('.tmp'))).toBe(false);
    expect(entries).toContain('test.json');
    expect(entries).toContain('test.json.bak');

    const readResult = await readJsonWithFallback(
      filePath,
      TestDocSchema,
      (d) => computePayloadChecksum(d.items) === d.checksum
    );
    expect(readResult.status).toBe('ok');
    if (readResult.status === 'ok') {
      expect(readResult.data.counter).toBe(2);
    }
  });

  it('recovers automatically from .bak when main file is corrupted', async () => {
    const filePath = path.join(tempDir, 'test.json');
    const doc1 = makeDoc(10, ['ok']);
    const doc2 = makeDoc(20, ['latest']);

    await writeJsonAtomic(filePath, doc1);
    await writeJsonAtomic(filePath, doc2);

    // Corrupt main file after crash simulation
    await fs.writeFile(filePath, '{ "corrupted": ', 'utf8');

    const recovered = await readJsonWithFallback(
      filePath,
      TestDocSchema,
      (d) => computePayloadChecksum(d.items) === d.checksum
    );

    expect(recovered.status).toBe('recovered_from_backup');
    if (recovered.status === 'recovered_from_backup') {
      expect(recovered.data.counter).toBe(10);
    }

    // Main file should now be repaired on disk
    const verifyMain = await readJsonWithFallback(filePath, TestDocSchema);
    expect(verifyMain.status).toBe('ok');
  });

  it('throws PERSISTENCE_ERROR when both main and .bak are corrupted', async () => {
    const filePath = path.join(tempDir, 'broken.json');
    await fs.writeFile(filePath, 'not-json', 'utf8');
    await fs.writeFile(`${filePath}.bak`, 'also-broken', 'utf8');

    await expect(readJsonWithFallback(filePath, TestDocSchema)).rejects.toMatchObject({
      code: 'PERSISTENCE_ERROR',
    });
  });

  it('cleans up stale .tmp files', async () => {
    await fs.writeFile(path.join(tempDir, 'sales.json.123.tmp'), 'partial', 'utf8');
    await fs.writeFile(path.join(tempDir, 'keep.json'), '{}', 'utf8');

    const cleaned = await cleanupStaleTempFiles(tempDir);
    expect(cleaned).toBe(1);
    const remaining = await fs.readdir(tempDir);
    expect(remaining).toEqual(['keep.json']);
  });

  it('serializes concurrent writes with FileMutex without losing updates', async () => {
    const filePath = path.join(tempDir, 'concurrent.json');
    const mutex = new FileMutex();
    await writeJsonAtomic(filePath, makeDoc(0, []));

    await Promise.all(
      Array.from({ length: 15 }, (_, idx) =>
        mutex.runExclusive(filePath, async () => {
          const read = await readJsonWithFallback(filePath, TestDocSchema);
          if (read.status === 'missing') {
            throw new Error('Unexpected missing file');
          }
          const nextItems = [...read.data.items, `item-${idx}`];
          await writeJsonAtomic(filePath, makeDoc(read.data.counter + 1, nextItems));
        })
      )
    );

    const finalRead = await readJsonWithFallback(filePath, TestDocSchema);
    expect(finalRead.status).toBe('ok');
    if (finalRead.status === 'ok') {
      expect(finalRead.data.counter).toBe(15);
      expect(finalRead.data.items).toHaveLength(15);
    }
  });
});
