/**
* 同源直读验证探针（实验性，只读）。
*
* 背景：四个 App 同在 serene899.github.io 域名下，理论上人生K线图可以直接
* 打开另三家 App 的 IndexedDB 库、只数行数。唯一没验过的是：iOS 主屏幕
* App（PWA standalone）之间存储会不会被隔离——只能在所有者真机上实测。
*
* 安全红线（写死在这里，调用方改不了）：
* - 只读：只用 readonly 事务 + count()，只数行数，不读任何一条记录内容；
* - 不建库：先用 indexedDB.databases() 列出已存在的库，只打开已存在的；
* 若浏览器不支持 databases()，则用 open() + onupgradeneeded 里 oldVersion===0
* 时中止升级事务的办法，保证不存在的库不会被凭空建出来；
* - 不升版：open() 永远不传版本号，绝不触发版本升级；
* - 不写数据：不调用 put/add/delete/clear，全程无写操作。
*
* 注意：必须在主屏幕打开的人生K线图里点验证才算数——在 Safari 标签页里
* 点，测的是另一个存储分区，结果不能代表主屏幕 App 之间的情况。
*/

export interface ProbeTarget {
key: string;
label: string;
dbName: string;
/** 只数这几张关键表的行数 */
tables: string[];
}

export interface ProbeTableCount {
table: string;
exists: boolean;
count: number | null;
}

export type ProbeStatus = 'visible' | 'missing' | 'error' | 'unsupported';

export interface ProbeResult {
key: string;
label: string;
dbName: string;
status: ProbeStatus;
tables: ProbeTableCount[];
error?: string;
}

/** 三家来源 App 的库名与关键表（与各 App src/lib/db.ts、src/db.ts 的定义一致）。 */
export const PROBE_TARGETS: ProbeTarget[] = [
{ key: 'money', label: '钱在哪', dbName: 'lifeos-money-where', tables: ['accounts', 'balanceRecords', 'fundHoldings']},
{ key: 'shengxi', label: '生息', dbName: 'shengxi', tables: ['records', 'healthDays']},
{ key: 'yueji', label: '阅迹', dbName: 'yueji-db', tables: ['works', 'entries']},
{ key: 'self', label: '人生K线图（对照）', dbName: 'lifeos-kline', tables: ['days', 'autoDays']},
];

const OPEN_TIMEOUT_MS = 8000;

function idb(): IDBFactory | null {
try {
return typeof indexedDB!== 'undefined'? indexedDB: null;
} catch {
return null;
}
}

/** 列出当前分区已存在的库名；浏览器不支持时返回 null（走 open 兜底路径）。 */
export async function listDatabaseNames(): Promise<Set<string> | null> {
const factory = idb();
if (!factory || typeof factory.databases!== 'function') return null;
try {
const list = await factory.databases();
return new Set(list.map((d) => d.name).filter((n): n is string => typeof n === 'string'));
} catch {
return null;
}
}

class MissingDBError extends Error {}

/** 只读打开一个已存在的库；库不存在时抛 MissingDBError，且绝不把它建出来。 */
function openReadonly(name: string, known: Set<string> | null): Promise<IDBDatabase> {
return new Promise((resolve, reject) => {
const factory = idb();
if (!factory) {
reject(new Error('当前环境没有 IndexedDB'));
return;
}
if (known &&!known.has(name)) {
reject(new MissingDBError(`库不存在：${name}`));
return;
}
let settled = false;
let createdMissing = false;
const timer = window.setTimeout(() => {
if (!settled) {
settled = true;
reject(new Error(`打开 ${name} 超时`));
}
}, OPEN_TIMEOUT_MS);
const done = (fn: () => void) => {
if (settled) return;
settled = true;
window.clearTimeout(timer);
fn();
};
// 不传版本号：只读打开现有版本，绝不触发升级。
const req = factory.open(name);
req.onupgradeneeded = (e) => {
// 走到这里说明库在当前分区不存在（或版本异常）。
// oldVersion===0 = 库根本不存在：中止升级事务，不让它被建出来。
if (e.oldVersion === 0) {
createdMissing = true;
try {
(e.target as IDBOpenDBRequest | null)?.transaction?.abort();
} catch {
/* 忽略 */
}
} else {
done(() => reject(new Error(`库 ${name} 版本异常，需升级——探针拒绝升级`)));
}
};
req.onsuccess = () => {
const db = req.result;
if (createdMissing) {
// 升级事务被中止后仍可能走到 success：立即关闭并删掉刚建的空库复原。
try {
db.close();
} catch {
/* 忽略 */
}
try {
factory.deleteDatabase(name);
} catch {
/* 忽略 */
}
done(() => reject(new MissingDBError(`库不存在：${name}`)));
return;
}
done(() => resolve(db));
};
req.onerror = () => {
if (createdMissing) {
done(() => reject(new MissingDBError(`库不存在：${name}`)));
return;
}
done(() => reject(req.error?? new Error(`打开 ${name} 失败`)));
};
req.onblocked = () => {
// 别的上下文正占着库时等超时即可，不做任何写操作。
};
});
}

function countTable(db: IDBDatabase, table: string): Promise<ProbeTableCount> {
return new Promise((resolve) => {
if (!db.objectStoreNames.contains(table)) {
resolve({ table, exists: false, count: null});
return;
}
let settled = false;
const timer = window.setTimeout(() => {
if (!settled) {
settled = true;
resolve({ table, exists: true, count: null});
}
}, OPEN_TIMEOUT_MS);
try {
const tx = db.transaction(table, 'readonly');
const req = tx.objectStore(table).count();
req.onsuccess = () => {
if (settled) return;
settled = true;
window.clearTimeout(timer);
resolve({ table, exists: true, count: req.result});
};
req.onerror = () => {
if (settled) return;
settled = true;
window.clearTimeout(timer);
resolve({ table, exists: true, count: null});
};
} catch {
if (settled) return;
settled = true;
window.clearTimeout(timer);
resolve({ table, exists: true, count: null});
}
});
}

async function probeOne(target: ProbeTarget, known: Set<string> | null): Promise<ProbeResult> {
const base: ProbeResult = { key: target.key, label: target.label, dbName: target.dbName, status: 'error', tables: []};
let db: IDBDatabase | null = null;
try {
db = await openReadonly(target.dbName, known);
} catch (e) {
if (e instanceof MissingDBError) return {...base, status: 'missing'};
return {...base, status: 'error', error: e instanceof Error? e.message: String(e)};
}
try {
const tables: ProbeTableCount[] = [];
for (const t of target.tables) tables.push(await countTable(db, t));
return {...base, status: 'visible', tables};
} finally {
try {
db.close();
} catch {
/* 忽略 */
}
}
}

/** 对全部目标库做一次只读探测。返回结果只含行数，不含任何记录内容。 */
export async function probeDirectRead(targets: ProbeTarget[] = PROBE_TARGETS): Promise<{ supported: boolean; results: ProbeResult[]}> {
if (!idb()) return { supported: false, results: targets.map((t) => ({ key: t.key, label: t.label, dbName: t.dbName, status: 'unsupported' as const, tables: []}))};
const known = await listDatabaseNames();
const results: ProbeResult[] = [];
for (const t of targets) results.push(await probeOne(t, known));
return { supported: true, results};
}

/** 把探测结果拼成一段可复制的文字（只含库名/表名/行数，无任何记录内容）。 */
export function probeResultText(results: ProbeResult[]): string {
const lines = ['', `时间：${new Date().toISOString().slice(0, 19).replace('T', ' ')}`];
for (const r of results) {
if (r.status === 'visible') {
const parts = r.tables.map((t) => (t.exists? `${t.table} ${t.count?? '?'}行`: `${t.table} 无此表`));
lines.push(`✅ ${r.label}（${r.dbName}）：能读到，${parts.join('、')}`);
} else if (r.status === 'missing') {
lines.push(`❌ ${r.label}（${r.dbName}）：看不到（存储隔离）`);
} else if (r.status === 'unsupported') {
lines.push(`⚠️ ${r.label}（${r.dbName}）：浏览器不支持 IndexedDB`);
} else {
lines.push(`⚠️ ${r.label}（${r.dbName}）：出错 ${r.error?? ''}`);
}
}
return lines.join('\n');
}
