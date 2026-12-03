import { describe, expect, it, afterEach } from 'vitest';
import { probeDirectRead, probeResultText, listDatabaseNames } from '../../src/lib/directReadProbe';

const SEEDED = ['lifeos-money-where', 'shengxi', 'yueji-db'];

function createDB(name: string, stores: Record<string, unknown[]>): Promise<void> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(name, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const [store, rows] of Object.entries(stores)) {
        const os = db.createObjectStore(store, { keyPath: 'id' });
        for (const row of rows) os.add(row);
      }
    };
    req.onsuccess = () => {
      req.result.close();
      resolve();
    };
    req.onerror = () => reject(req.error);
  });
}

async function deleteDB(name: string): Promise<void> {
  await new Promise<void>((resolve) => {
    const req = indexedDB.deleteDatabase(name);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

afterEach(async () => {
  for (const name of [...SEEDED, 'lifeos-kline']) await deleteDB(name);
});

describe('同源直读验证探针（只读）', () => {
  it('能读到已存在的三家库并数出正确行数，看不到的库报 missing', async () => {
    await createDB('lifeos-money-where', {
      accounts: [{ id: 'a1' }, { id: 'a2' }],
      balanceRecords: [{ id: 'b1' }, { id: 'b2' }, { id: 'b3' }],
      fundHoldings: [],
    });
    await createDB('shengxi', {
      records: [{ id: 'r1' }],
      healthDays: [{ id: 'd1' }, { id: 'd2' }],
    });
    await createDB('yueji-db', {
      works: [{ id: 'w1' }],
      entries: [{ id: 'e1' }, { id: 'e2' }, { id: 'e3' }, { id: 'e4' }],
    });
    // 注意：不建 lifeos-kline，对照项应报 missing。

    const { supported, results } = await probeDirectRead();
    expect(supported).toBe(true);
    const byKey = Object.fromEntries(results.map((r) => [r.key, r]));

    expect(byKey.money.status).toBe('visible');
    expect(Object.fromEntries(byKey.money.tables.map((t) => [t.table, t.count]))).toEqual({
      accounts: 2,
      balanceRecords: 3,
      fundHoldings: 0,
    });
    expect(byKey.shengxi.status).toBe('visible');
    expect(Object.fromEntries(byKey.shengxi.tables.map((t) => [t.table, t.count]))).toEqual({
      records: 1,
      healthDays: 2,
    });
    expect(byKey.yueji.status).toBe('visible');
    expect(Object.fromEntries(byKey.yueji.tables.map((t) => [t.table, t.count]))).toEqual({
      works: 1,
      entries: 4,
    });
    expect(byKey.self.status).toBe('missing');
  });

  it('探测不建库：不存在的库探测后仍不存在', async () => {
    const { results } = await probeDirectRead();
    expect(results.find((r) => r.key === 'self')?.status).toBe('missing');
    const names = await listDatabaseNames();
    if (names) {
      expect(names.has('lifeos-kline')).toBe(false);
    }
  });

  it('结果文本只含行数，不含任何记录内容', async () => {
    await createDB('lifeos-money-where', {
      accounts: [{ id: 'a1', name: 'TEST-ACCOUNT-XYZ-SECRET' }],
      balanceRecords: [],
      fundHoldings: [],
    });
    const { results } = await probeDirectRead();
    const text = probeResultText(results);
    expect(text).toContain('钱在哪');
    expect(text).toContain('accounts 1行');
    expect(text).not.toContain('TEST-ACCOUNT-XYZ-SECRET');
    expect(text).not.toContain('a1');
  });
});
