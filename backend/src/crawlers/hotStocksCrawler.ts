import fs from "fs/promises";
import path from "path";
import axios from "axios";
import * as cheerio from "cheerio";
import { config } from "../utils/config";
import type { HotStockHistoryPoint, HotStockItem } from "../services/hotStocksService";

const EASTMONEY_CLIST_URL = "https://push2.eastmoney.com/api/qt/clist/get";
const EASTMONEY_SLIST_URL = "https://push2.eastmoney.com/api/qt/slist/get";
const SINA_NODE_COUNT_URL =
  "https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeStockCountSimple";
const SINA_NODE_DATA_URL =
  "https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeData";
const SINA_CSI500_COMPONENT_URL =
  "https://vip.stock.finance.sina.com.cn/corp/go.php/vII_NewestComponent/indexid/000905.phtml";
const SINA_HQ_URL = "https://hq.sinajs.cn/list=";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

function decodeText(data: unknown): string {
  if (typeof data === "string") return data;
  if (data == null) return "";
  const bytes =
    data instanceof ArrayBuffer
      ? new Uint8Array(data)
      : ArrayBuffer.isView(data)
        ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
        : Buffer.isBuffer(data)
          ? new Uint8Array(data)
          : undefined;
  if (!bytes) return String(data);
  try {
    return new TextDecoder("gb18030").decode(bytes);
  } catch {
    return new TextDecoder("utf-8").decode(bytes);
  }
}

function marketFromSymbol(symbol: string): string {
  if (/^(60|68)\d{4}$/.test(symbol)) return "SH";
  if (/^(00|30)\d{4}$/.test(symbol)) return "SZ";
  if (/^92\d{4}$/.test(symbol)) return "BJ";
  return "SH";
}

async function readHistory(): Promise<HotStockHistoryPoint[]> {
  try {
    const raw = await fs.readFile(config.hotStocksHistoryPath, "utf-8");
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
}

function trimHistory(list: HotStockHistoryPoint[], maxPerSymbol: number): HotStockHistoryPoint[] {
  const grouped = new Map<string, HotStockHistoryPoint[]>();
  for (const point of list) {
    const arr = grouped.get(point.symbol) ?? [];
    arr.push(point);
    grouped.set(point.symbol, arr);
  }
  const merged: HotStockHistoryPoint[] = [];
  for (const arr of grouped.values()) {
    arr.sort((a, b) => (a.timestamp < b.timestamp ? -1 : 1));
    merged.push(...arr.slice(-maxPerSymbol));
  }
  return merged.sort((a, b) => (a.timestamp < b.timestamp ? -1 : 1));
}

async function appendHistory(stocks: HotStockItem[]): Promise<void> {
  const prev = await readHistory();
  const points: HotStockHistoryPoint[] = stocks.map((s) => ({
    symbol: s.symbol,
    price: s.price,
    changePercent: s.changePercent,
    turnover: s.turnover,
    volume: s.volume,
    timestamp: s.timestamp,
  }));
  const next = trimHistory([...prev, ...points], 180);
  await fs.mkdir(path.dirname(config.hotStocksHistoryPath), { recursive: true });
  await fs.writeFile(config.hotStocksHistoryPath, JSON.stringify(next, null, 2), "utf-8");
}

type ClistRow = { f2?: number; f3?: number; f5?: number; f6?: number; f12?: string; f14?: string };
type HotStocksSource = "hs300" | "csi500" | "hot" | "fallback-hot" | "cache" | "sample";
export type HotStocksCrawlMode = "hs300" | "csi500" | "hot";
type QualityProfile = "hs300" | "csi500" | "hot";
type PoolKey = "hs300" | "csi500" | "hot";

const QUALITY_RULES: Record<QualityProfile, { minCount: number; label: string }> = {
  hs300: { minCount: config.hs300MinCount, label: "沪深300" },
  csi500: { minCount: config.csi500MinCount, label: "中证500" },
  hot: { minCount: config.hotMinCount, label: "热门池" },
};

interface HotStocksMeta {
  source: HotStocksSource;
  sourceLabel: string;
  provider: string;
  providerUrl: string;
  officialReference?: string;
  count: number;
  updatedAt: string;
}

function poolDataPath(pool: PoolKey): string {
  if (pool === "hs300") return config.hotStocksHs300Path;
  if (pool === "csi500") return config.hotStocksCsi500Path;
  return config.hotStocksHotPath;
}

function poolMetaPath(pool: PoolKey): string {
  if (pool === "hs300") return config.hotStocksHs300MetaPath;
  if (pool === "csi500") return config.hotStocksCsi500MetaPath;
  return config.hotStocksHotMetaPath;
}

async function readExistingHotStocks(pool: PoolKey): Promise<HotStockItem[]> {
  const candidates = [poolDataPath(pool), config.hotStocksPath];
  for (const targetPath of candidates) {
    try {
      const raw = await fs.readFile(targetPath, "utf-8");
      const data = JSON.parse(raw);
      if (Array.isArray(data) && data.length > 0) {
        return data as HotStockItem[];
      }
    } catch {
      // try next path
    }
  }
  return [];
}

async function writeHotStocksByPool(pool: PoolKey, list: HotStockItem[]): Promise<void> {
  const poolPath = poolDataPath(pool);
  await fs.mkdir(path.dirname(poolPath), { recursive: true });
  await fs.writeFile(poolPath, JSON.stringify(list, null, 2), "utf-8");
}

async function writeGlobalHotStocks(list: HotStockItem[]): Promise<void> {
  try {
    await fs.mkdir(path.dirname(config.hotStocksPath), { recursive: true });
    await fs.writeFile(config.hotStocksPath, JSON.stringify(list, null, 2), "utf-8");
  } catch {
    // keep crawl resilient; per-pool file is primary
  }
}

function parseRows(rows: ClistRow[] | undefined, timestamp: string): HotStockItem[] {
  if (!rows) return [];
  return rows
    .filter((r) => r?.f12 && r?.f14 != null)
    .map((r) => {
      const symbol = String(r.f12 ?? "").trim();
      const price = Number.isFinite(Number(r.f2)) ? Number(r.f2) / 100 : 0;
      const changePercent = Number.isFinite(Number(r.f3)) ? Number(r.f3) / 100 : 0;
      const volume = Number.isFinite(Number(r.f5)) ? Number(r.f5) : 0;
      const turnover = Number.isFinite(Number(r.f6)) ? Number(r.f6) : 0;
      return {
        symbol,
        name: String(r.f14 ?? "").trim(),
        market: marketFromSymbol(symbol),
        price,
        changePercent,
        turnover,
        volume,
        timestamp,
      };
    })
    .filter((s) => s.symbol && s.name);
}

function dedupeBySymbol(list: HotStockItem[]): HotStockItem[] {
  const map = new Map<string, HotStockItem>();
  for (const item of list) {
    if (!item.symbol) continue;
    map.set(item.symbol, item);
  }
  return Array.from(map.values());
}

async function fetchByClistFs(fsValue: string, timestamp: string): Promise<HotStockItem[]> {
  const { data: res } = await axios.get<{ data?: { diff?: Record<string, ClistRow> } }>(EASTMONEY_CLIST_URL, {
    params: {
      pn: 1,
      pz: 500,
      fs: fsValue,
      fid: "f62",
      fields: "f12,f14,f2,f3,f5,f6",
    },
    headers: { "User-Agent": UA, Referer: "https://quote.eastmoney.com/" },
    timeout: 15000,
  });
  const diff = res?.data?.diff;
  const rows = diff ? (Object.values(diff) as ClistRow[]) : [];
  return parseRows(rows, timestamp);
}

async function fetchBySlistSecid(secid: string, timestamp: string): Promise<HotStockItem[]> {
  const { data: res } = await axios.get<{ data?: { diff?: Record<string, ClistRow> } }>(EASTMONEY_SLIST_URL, {
    params: {
      secid,
      pn: 1,
      pz: 500,
      fields: "f12,f14,f2,f3,f5,f6",
    },
    headers: { "User-Agent": UA, Referer: "https://quote.eastmoney.com/" },
    timeout: 15000,
  });
  const diff = res?.data?.diff;
  const rows = diff ? (Object.values(diff) as ClistRow[]) : [];
  return parseRows(rows, timestamp);
}

async function fetchIndexReferenceSymbols(secids: string[], timestamp: string): Promise<Set<string> | null> {
  const all: HotStockItem[] = [];
  for (const secid of secids) {
    try {
      const list = await fetchBySlistSecid(secid, timestamp);
      all.push(...list);
    } catch {
      // ignore single source failure
    }
  }
  const merged = dedupeBySymbol(all);
  if (merged.length < 180) return null;
  return new Set(merged.map((i) => i.symbol));
}

type SinaNodeRow = {
  symbol?: string;
  code?: string;
  name?: string;
  trade?: string | number;
  pricechange?: string | number;
  changepercent?: string | number;
  volume?: string | number;
  amount?: string | number;
};

function parseLooseSinaArray(text: string): SinaNodeRow[] {
  const normalized = text
    .trim()
    .replace(/\r?\n/g, "")
    .replace(/([{,]\s*)([a-zA-Z_]\w*)\s*:/g, '$1"$2":')
    .replace(/'/g, '"')
    .replace(/,\s*([}\]])/g, "$1");
  const data = JSON.parse(normalized);
  return Array.isArray(data) ? (data as SinaNodeRow[]) : [];
}

function parseSinaRows(rows: SinaNodeRow[], timestamp: string): HotStockItem[] {
  const list: HotStockItem[] = [];
  for (const row of rows) {
    const rawSymbol = String(row.symbol ?? row.code ?? "").trim();
    const symbolMatch = rawSymbol.match(/(\d{6})$/);
    const symbol = symbolMatch?.[1] ?? "";
    if (!symbol) continue;
    const market = rawSymbol.startsWith("sh")
      ? "SH"
      : rawSymbol.startsWith("sz")
        ? "SZ"
        : marketFromSymbol(symbol);
    const name = String(row.name ?? "").trim();
    if (!name) continue;
    const price = Number(row.trade ?? 0);
    const changePercent = Number(row.changepercent ?? 0);
    const volume = Number(row.volume ?? 0);
    const turnover = Number(row.amount ?? 0);
    list.push({
      symbol,
      name,
      market,
      price: Number.isFinite(price) ? price : 0,
      changePercent: Number.isFinite(changePercent) ? changePercent : 0,
      turnover: Number.isFinite(turnover) ? turnover : 0,
      volume: Number.isFinite(volume) ? volume : 0,
      timestamp,
    });
  }
  return list;
}

async function fetchBySinaNode(node: string, timestamp: string): Promise<HotStockItem[]> {
  const countRes = await axios.get<string>(SINA_NODE_COUNT_URL, {
    params: { node },
    timeout: 15000,
    responseType: "text",
    headers: { "User-Agent": UA, Referer: "https://finance.sina.com.cn/" },
  });
  const count = Number(String(countRes.data ?? "").replace(/[^\d]/g, ""));
  if (!Number.isFinite(count) || count <= 0) return [];

  const pages = Math.max(1, Math.ceil(count / 80));
  const all: HotStockItem[] = [];
  for (let page = 1; page <= pages; page += 1) {
    const dataRes = await axios.get<ArrayBuffer>(SINA_NODE_DATA_URL, {
      params: {
        page: String(page),
        num: "80",
        sort: "symbol",
        asc: "1",
        node,
        symbol: "",
        _s_r_a: "init",
      },
      timeout: 15000,
      responseType: "arraybuffer",
      headers: { "User-Agent": UA, Referer: "https://finance.sina.com.cn/" },
    });
    const rows = parseLooseSinaArray(decodeText(dataRes.data));
    all.push(...parseSinaRows(rows, timestamp));
  }
  return all;
}

async function fetchCsi500SymbolsFromSina(): Promise<Array<{ symbol: string; name: string }>> {
  const set = new Map<string, string>();
  let maxPage = 1;

  for (let page = 1; page <= maxPage; page += 1) {
    const { data: htmlRaw } = await axios.get<ArrayBuffer>(SINA_CSI500_COMPONENT_URL, {
      params: page > 1 ? { page } : undefined,
      timeout: 15000,
      responseType: "arraybuffer",
      headers: { "User-Agent": UA, Referer: "https://vip.stock.finance.sina.com.cn/" },
    });
    const html = decodeText(htmlRaw);

    const $ = cheerio.load(html);
    $("tr").each((_i, el) => {
      const tds = $(el).find("td");
      if (tds.length < 2) return;
      const symbol = $(tds[0]).text().trim();
      const name = $(tds[1]).text().trim();
      if (/^\d{6}$/.test(symbol) && name) {
        set.set(symbol, name);
      }
    });

    if (page === 1) {
      const pageNums = $("a[href*='page=']")
        .map((_i, el) => {
          const href = String($(el).attr("href") ?? "");
          const match = href.match(/page=(\d+)/);
          return match ? Number(match[1]) : 0;
        })
        .get()
        .filter((n) => Number.isFinite(n) && n > 0);
      maxPage = Math.max(1, ...pageNums, 1);
      maxPage = Math.min(maxPage, 30);
    }
  }

  return Array.from(set.entries()).map(([symbol, name]) => ({ symbol, name }));
}

function sinaPrefixForSymbol(symbol: string): string {
  if (/^(60|68)\d{4}$/.test(symbol)) return "sh";
  if (/^(00|30|92)\d{4}$/.test(symbol)) return "sz";
  return "sh";
}

async function fetchSinaRealtimeBySymbols(
  entries: Array<{ symbol: string; name: string }>,
  timestamp: string
): Promise<HotStockItem[]> {
  const batchSize = 160;
  const list: HotStockItem[] = [];
  const nameMap = new Map(entries.map((e) => [e.symbol, e.name]));
  const quoteIds = entries.map((e) => `${sinaPrefixForSymbol(e.symbol)}${e.symbol}`);

  for (let i = 0; i < quoteIds.length; i += batchSize) {
    const batch = quoteIds.slice(i, i + batchSize);
    const { data: rawBytes } = await axios.get<ArrayBuffer>(`${SINA_HQ_URL}${batch.join(",")}`, {
      timeout: 15000,
      responseType: "arraybuffer",
      headers: { "User-Agent": UA, Referer: "https://finance.sina.com.cn/" },
    });
    const text = decodeText(rawBytes);
    const lines = text.split(";");
    for (const line of lines) {
      const m = line.match(/var hq_str_(\w+)\s*=\s*"([^"]*)"/);
      if (!m) continue;
      const code = m[1];
      const payload = m[2];
      const symbol = code.slice(-6);
      if (!/^\d{6}$/.test(symbol)) continue;
      const parts = payload.split(",");
      if (parts.length < 10) continue;
      const price = Number(parts[3] ?? 0);
      const prevClose = Number(parts[2] ?? 0);
      const volume = Number(parts[8] ?? 0);
      const turnover = Number(parts[9] ?? 0);
      if (!Number.isFinite(price) || price <= 0) continue;
      const changePercent =
        Number.isFinite(prevClose) && prevClose > 0 ? ((price - prevClose) / prevClose) * 100 : 0;
      list.push({
        symbol,
        name: nameMap.get(symbol) ?? parts[0]?.trim() ?? symbol,
        market: marketFromSymbol(symbol),
        price,
        changePercent: Number.isFinite(changePercent) ? changePercent : 0,
        turnover: Number.isFinite(turnover) ? turnover : 0,
        volume: Number.isFinite(volume) ? volume : 0,
        timestamp,
      });
    }
  }

  return dedupeBySymbol(list);
}

async function fetchCsi500Universe(timestamp: string): Promise<HotStockItem[] | null> {
  // Strategy 0: crawl CSI500 constituents from Sina page + pull real-time quotes in batch.
  try {
    const components = await fetchCsi500SymbolsFromSina();
    if (components.length >= 400) {
      const list = await fetchSinaRealtimeBySymbols(components, timestamp);
      if (list.length >= 300) {
        return list;
      }
    }
  } catch {
    // continue with next strategies
  }

  // Strategy 0: Sina open node API for CSI500 real-time members.
  try {
    const list = dedupeBySymbol(await fetchBySinaNode("zz500", timestamp));
    if (list.length >= 300) {
      const reference = await fetchIndexReferenceSymbols(["1.000905", "0.399905"], timestamp);
      if (reference && reference.size >= 240) {
        const validated = list.filter((i) => reference.has(i.symbol));
        if (validated.length >= 300) {
          return validated;
        }
      }
      return list;
    }
  } catch {
    // continue with Eastmoney strategies
  }

  // Strategy 1: try known/possible Eastmoney block codes for CSI500.
  const blockCandidates = ["b:BK0702", "b:BK0701", "b:BK0500", "b:BK0501", "b:BK0636"];
  for (const fsValue of blockCandidates) {
    try {
      const list = await fetchByClistFs(fsValue, timestamp);
      if (list.length >= 300) {
        return list;
      }
    } catch {
      // try next candidate
    }
  }

  // Strategy 2: try index secid-based member endpoint (000905 / 399905).
  const secidCandidates = ["1.000905", "0.399905"];
  for (const secid of secidCandidates) {
    try {
      const list = await fetchBySlistSecid(secid, timestamp);
      if (list.length >= 300) {
        return list;
      }
    } catch {
      // try next candidate
    }
  }

  return null;
}

async function fetchHs300Universe(timestamp: string): Promise<HotStockItem[] | null> {
  // Strategy 0: Sina open node API for HS300 real-time members (open-source friendly).
  try {
    const list = dedupeBySymbol(await fetchBySinaNode("hs300", timestamp));
    if (list.length >= 260) {
      // Optional validation layer: when Eastmoney index-member set is available,
      // keep only symbols present in that reference set.
      const reference = await fetchIndexReferenceSymbols(["1.000300", "0.399300"], timestamp);
      if (reference && reference.size >= 180) {
        const validated = list.filter((i) => reference.has(i.symbol));
        if (validated.length >= 200) {
          return validated;
        }
      }
      return list;
    }
  } catch {
    // continue with Eastmoney strategies
  }

  // Strategy 1: try known/possible Eastmoney block codes for HS300.
  const blockCandidates = ["b:BK0502", "b:BK0475", "b:BK0700", "b:BK0635"];
  for (const fsValue of blockCandidates) {
    try {
      const list = await fetchByClistFs(fsValue, timestamp);
      if (list.length >= 200) {
        return list;
      }
    } catch {
      // try next candidate
    }
  }

  // Strategy 2: try index secid-based member endpoint (000300 / 399300).
  const secidCandidates = ["1.000300", "0.399300"];
  for (const secid of secidCandidates) {
    try {
      const list = await fetchBySlistSecid(secid, timestamp);
      if (list.length >= 200) {
        return list;
      }
    } catch {
      // try next candidate
    }
  }

  return null;
}

function buildMeta(source: HotStocksSource, count: number, updatedAt: string): HotStocksMeta {
  if (source === "hs300") {
    return {
      source,
      sourceLabel: "沪深300成分股",
      provider: "多源聚合（新浪公开接口 + 东方财富）",
      providerUrl: "https://vip.stock.finance.sina.com.cn",
      officialReference: "https://www.csindex.com.cn",
      count,
      updatedAt,
    };
  }
  if (source === "csi500") {
    return {
      source,
      sourceLabel: "中证500成分股",
      provider: "多源聚合（新浪公开接口 + 东方财富）",
      providerUrl: "https://vip.stock.finance.sina.com.cn",
      officialReference: "https://www.csindex.com.cn",
      count,
      updatedAt,
    };
  }
  if (source === "hot" || source === "fallback-hot") {
    return {
      source,
      sourceLabel: source === "hot" ? "全市场热门池" : "全市场热门池（回退）",
      provider: "东方财富行情接口（全市场）",
      providerUrl: "https://push2.eastmoney.com/api/qt/clist/get",
      officialReference: "https://www.csindex.com.cn",
      count,
      updatedAt,
    };
  }
  if (source === "cache") {
    return {
      source,
      sourceLabel: "本地缓存（回退）",
      provider: "本地缓存数据",
      providerUrl: "",
      officialReference: "https://www.csindex.com.cn",
      count,
      updatedAt,
    };
  }
  return {
    source,
    sourceLabel: "示例数据（兜底）",
    provider: "本地样例",
    providerUrl: "",
    officialReference: "https://www.csindex.com.cn",
    count,
    updatedAt,
  };
}

async function writeMetaByPool(pool: PoolKey, meta: HotStocksMeta): Promise<void> {
  const targetPath = poolMetaPath(pool);
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.writeFile(targetPath, JSON.stringify(meta, null, 2), "utf-8");
}

async function writeGlobalMeta(meta: HotStocksMeta): Promise<void> {
  await fs.mkdir(path.dirname(config.hotStocksMetaPath), { recursive: true });
  await fs.writeFile(config.hotStocksMetaPath, JSON.stringify(meta, null, 2), "utf-8");
}

async function writeMeta(pool: PoolKey, meta: HotStocksMeta): Promise<void> {
  await Promise.all([writeMetaByPool(pool, meta), writeGlobalMeta(meta)]);
}

export async function runHotStocksCrawler(
  mode: HotStocksCrawlMode = "csi500"
): Promise<{ source: "hs300" | "csi500" | "hot" | "fallback-hot" | "cache" | "sample"; count: number; reason?: string }> {
  const timestamp = new Date().toISOString();
  const targetPool: PoolKey = mode;
  try {
    // Three modes:
    // 1) hs300: prefer HS300 constituents and fallback to broad hot pool.
    // 2) csi500: prefer CSI500 constituents and fallback to broad hot pool.
    // 3) hot: directly use broad market hot pool.
    const hs300 = mode === "hs300" ? await fetchHs300Universe(timestamp) : null;
    const csi500 = mode === "csi500" ? await fetchCsi500Universe(timestamp) : null;
    const usedSource: HotStocksSource =
      mode === "hot" ? "hot" : mode === "hs300" ? (hs300 ? "hs300" : "fallback-hot") : csi500 ? "csi500" : "fallback-hot";
    let list = hs300 ?? csi500 ?? (await fetchByClistFs("m:1+t:2,m:0+t:6,m:0+t:80", timestamp));
    const fallbackReason =
      mode === "hs300" && !hs300
        ? "沪深300源不可用或返回数量不足，已切换到全市场热门池"
        : mode === "csi500" && !csi500
          ? "中证500源不可用或返回数量不足，已切换到全市场热门池"
          : undefined;

    // Quality guard by actual data profile (HS300 / CSI500 / Hot).
    // Important: when we fallback to hot pool, use hot rule instead of index rule.
    const qualityProfile: QualityProfile =
      usedSource === "hs300" ? "hs300" : usedSource === "csi500" ? "csi500" : "hot";
    const { minCount, label } = QUALITY_RULES[qualityProfile];
    const abnormalForMode = list.length < minCount;
    if (abnormalForMode) {
      const cached = await readExistingHotStocks(targetPool);
      if (cached.length > 0) {
        await writeMeta(targetPool, buildMeta("cache", cached.length, timestamp));
        return {
          source: "cache",
          count: cached.length,
          reason: `实时抓取数量异常（${label}: ${list.length} < ${minCount}），已回退本地缓存`,
        };
      }
    }

    if (list.length === 0) {
      await fallbackSample(timestamp, targetPool);
      await writeMeta(targetPool, buildMeta("sample", 3, timestamp));
      return { source: "sample", count: 3, reason: "实时抓取为空且无可用缓存，已使用示例数据" };
    }

    await writeHotStocksByPool(targetPool, list);
    await writeGlobalHotStocks(list);
    await appendHistory(list);
    await writeMeta(targetPool, buildMeta(usedSource, list.length, timestamp));
    return { source: usedSource, count: list.length, reason: fallbackReason };
  } catch {
    await fallbackSample(timestamp, targetPool);
    await writeMeta(targetPool, buildMeta("sample", 3, timestamp));
    return { source: "sample", count: 3, reason: "抓取请求异常，已使用示例数据" };
  }
}

async function fallbackSample(timestamp: string, pool: PoolKey): Promise<void> {
  const sample: HotStockItem[] = [
    {
      symbol: "600519",
      name: "贵州茅台",
      market: "SH",
      price: 1688.0,
      changePercent: 1.2,
      turnover: 2_500_000_000,
      volume: 1_500_000,
      timestamp,
    },
    {
      symbol: "000858",
      name: "五粮液",
      market: "SZ",
      price: 128.5,
      changePercent: -0.5,
      turnover: 1_200_000_000,
      volume: 9_000_000,
      timestamp,
    },
    {
      symbol: "601318",
      name: "中国平安",
      market: "SH",
      price: 42.3,
      changePercent: 2.1,
      turnover: 980_000_000,
      volume: 23_000_000,
      timestamp,
    },
  ];
  await writeHotStocksByPool(pool, sample);
  await writeGlobalHotStocks(sample);
  await appendHistory(sample);
}
