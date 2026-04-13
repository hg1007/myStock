import fs from "fs/promises";
import path from "path";
import axios from "axios";
import { config } from "../utils/config";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const SINA_NODE_COUNT_URL =
  "https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeStockCountSimple";
const SINA_NODE_DATA_URL =
  "https://vip.stock.finance.sina.com.cn/quotes_service/api/json_v2.php/Market_Center.getHQNodeData";
const BREADTH_TIMEOUT_MS = 6000;

export interface IndexQuote {
  symbol: string;
  name: string;
  market: "CN" | "US";
  price: number;
  changePercent: number;
}

export interface CommodityQuote {
  symbol: string;
  name: string;
  price: number;
  unit: string;
  changePercent: number;
}

export interface FxQuote {
  pair: string;
  rate: number;
}

export interface MarketOverviewSnapshot {
  takenAt: string;
  indices: {
    cn: IndexQuote[];
    us: IndexQuote[];
  };
  commodities: {
    gold: CommodityQuote | null;
    silver: CommodityQuote | null;
    oil: CommodityQuote | null;
  };
  fx: {
    usdCny: FxQuote | null;
  };
  breadth: {
    market: "A";
    total: number;
    up: number;
    down: number;
    flat: number;
    source: "sina-node" | "eastmoney-clist" | "multi-source" | "unavailable";
    fetched?: number;
    providers?: Array<{
      source: "sina-node" | "eastmoney-clist";
      total: number;
      up: number;
      down: number;
      flat: number;
      fetched: number;
    }>;
    updatedAt: string;
  } | null;
}

interface CommodityHistoryRecord {
  date: string; // YYYY-MM-DD
  gold?: number | null;
  silver?: number | null;
  oil?: number | null;
}

type SinaNodeRow = {
  symbol?: string;
  code?: string;
  changepercent?: string | number;
};

type EastmoneyRow = {
  f12?: string;
  f3?: number | string;
};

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

export async function fetchAshareBreadthLive(): Promise<MarketOverviewSnapshot["breadth"]> {
  const now = new Date().toISOString();
  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  async function withRetry<T>(task: () => Promise<T>, retries = 1, baseDelayMs = 220): Promise<T> {
    let lastErr: unknown;
    for (let i = 0; i <= retries; i += 1) {
      try {
        return await task();
      } catch (e) {
        lastErr = e;
        if (i < retries) {
          await sleep(baseDelayMs * (i + 1));
        }
      }
    }
    throw lastErr;
  }

  async function fetchFromSina(): Promise<{
    source: "sina-node";
    total: number;
    up: number;
    down: number;
    flat: number;
    fetched: number;
  }> {
    const countRes = await withRetry(
      () =>
        axios.get<string>(SINA_NODE_COUNT_URL, {
          params: { node: "hs_a" },
          timeout: BREADTH_TIMEOUT_MS,
          responseType: "text",
          headers: { "User-Agent": UA, Referer: "https://finance.sina.com.cn/" },
        }),
      1,
      200
    );
    const total = Number(String(countRes.data ?? "").replace(/[^\d]/g, ""));
    if (!Number.isFinite(total) || total <= 0) {
      throw new Error("sina total invalid");
    }

    // Sina node endpoint caps `num` per page; use a conservative page size to avoid under-fetching.
    const pageSize = 80;
    const pages = Math.max(1, Math.ceil(total / pageSize));
    let up = 0;
    let down = 0;
    let flat = 0;
    const symbols = new Set<string>();

    const pageBatchSize = 10;
    for (let pageStart = 1; pageStart <= pages; pageStart += pageBatchSize) {
      const pageEnd = Math.min(pages, pageStart + pageBatchSize - 1);
      const pageRequests = Array.from({ length: pageEnd - pageStart + 1 }, (_, i) => pageStart + i).map((page) =>
        withRetry(
          () =>
            axios.get<ArrayBuffer>(SINA_NODE_DATA_URL, {
              params: {
                page: String(page),
                num: String(pageSize),
                sort: "symbol",
                asc: "1",
                node: "hs_a",
                symbol: "",
                _s_r_a: "init",
              },
              timeout: BREADTH_TIMEOUT_MS,
              responseType: "arraybuffer",
              headers: { "User-Agent": UA, Referer: "https://finance.sina.com.cn/" },
            }),
          1,
          180
        )
      );
      const pageResponses = await Promise.allSettled(pageRequests);
      for (const pageRes of pageResponses) {
        if (pageRes.status !== "fulfilled") continue;
        const rows = parseLooseSinaArray(decodeText(pageRes.value.data));
        for (const row of rows) {
          const rawSymbol = String(row.symbol ?? row.code ?? "").trim();
          const m = rawSymbol.match(/(\d{6})$/);
          const symbol = m?.[1] ?? "";
          if (!symbol || symbols.has(symbol)) continue;
          symbols.add(symbol);

          const change = Number(row.changepercent ?? 0);
          if (!Number.isFinite(change)) {
            flat += 1;
            continue;
          }
          if (change > 0) up += 1;
          else if (change < 0) down += 1;
          else flat += 1;
        }
      }
    }

    return { source: "sina-node", total, up, down, flat, fetched: symbols.size };
  }

  async function fetchFromEastmoney(): Promise<{
    source: "eastmoney-clist";
    total: number;
    up: number;
    down: number;
    flat: number;
    fetched: number;
  }> {
    const fsValue = "m:0+t:6,m:0+t:80,m:1+t:2,m:1+t:23,m:0+t:81+s:2048";
    const pageSize = 3000;
    const first = await withRetry(
      () =>
        axios.get<{ data?: { total?: number; diff?: Record<string, EastmoneyRow> } }>(
          "https://push2.eastmoney.com/api/qt/clist/get",
          {
            params: {
              pn: 1,
              pz: pageSize,
              fs: fsValue,
              fid: "f3",
              fields: "f12,f3",
            },
            timeout: BREADTH_TIMEOUT_MS,
            headers: { "User-Agent": UA, Referer: "https://quote.eastmoney.com/" },
          }
        ),
      1,
      180
    );

    const total = Number(first.data?.data?.total ?? 0);
    if (!Number.isFinite(total) || total <= 0) {
      throw new Error("eastmoney total invalid");
    }

    const pages = Math.max(1, Math.ceil(total / pageSize));
    let up = 0;
    let down = 0;
    let flat = 0;
    const symbols = new Set<string>();

    function consume(diff: Record<string, EastmoneyRow> | undefined) {
      const rows = diff ? Object.values(diff) : [];
      for (const row of rows) {
        const symbol = String(row.f12 ?? "").trim();
        if (!symbol || symbols.has(symbol)) continue;
        symbols.add(symbol);
        const raw = Number(row.f3 ?? 0);
        const change = Number.isFinite(raw) ? raw / 100 : 0;
        if (change > 0) up += 1;
        else if (change < 0) down += 1;
        else flat += 1;
      }
    }

    consume(first.data?.data?.diff);

    const pageRequests = Array.from({ length: Math.max(0, pages - 1) }, (_, i) => i + 2).map((page) =>
      withRetry(
        () =>
          axios.get<{ data?: { diff?: Record<string, EastmoneyRow> } }>("https://push2.eastmoney.com/api/qt/clist/get", {
            params: {
              pn: page,
              pz: pageSize,
              fs: fsValue,
              fid: "f3",
              fields: "f12,f3",
            },
            timeout: BREADTH_TIMEOUT_MS,
            headers: { "User-Agent": UA, Referer: "https://quote.eastmoney.com/" },
          }),
        1,
        160
      )
    );
    const pageResponses = await Promise.allSettled(pageRequests);
    for (const pageRes of pageResponses) {
      if (pageRes.status !== "fulfilled") continue;
      consume(pageRes.value.data?.data?.diff);
    }

    return { source: "eastmoney-clist", total, up, down, flat, fetched: symbols.size };
  }

  try {
    const [sinaRes, eastRes] = await Promise.allSettled([fetchFromSina(), fetchFromEastmoney()]);
    const providers = [sinaRes, eastRes]
      .filter((r): r is PromiseFulfilledResult<any> => r.status === "fulfilled")
      .map((r) => r.value);

    const strongValid = providers.filter((p) => p.total > 1000 && p.fetched >= Math.floor(p.total * 0.75));
    const weakValid = providers.filter((p) => p.total > 1000 && p.fetched >= 1000);
    if (weakValid.length === 0) {
      return {
        market: "A",
        total: 0,
        up: 0,
        down: 0,
        flat: 0,
        source: "unavailable",
        providers,
        updatedAt: now,
      };
    }

    const candidatePool = strongValid.length > 0 ? strongValid : weakValid;
    const best = candidatePool.sort((a, b) => b.fetched / b.total - a.fetched / a.total || b.total - a.total)[0];
    if (!best) {
      return {
        market: "A",
        total: 0,
        up: 0,
        down: 0,
        flat: 0,
        source: "unavailable",
        providers,
        updatedAt: now,
      };
    }
    const source = strongValid.length >= 2 ? "multi-source" : best.source;
    return {
      market: "A",
      total: best.total,
      up: best.up,
      down: best.down,
      flat: best.flat,
      source,
      fetched: best.fetched,
      providers,
      updatedAt: now,
    };
  } catch {
    return {
      market: "A",
      total: 0,
      up: 0,
      down: 0,
      flat: 0,
      source: "unavailable",
      updatedAt: now,
    };
  }
}

async function fetchSinaIndicesCn(): Promise<IndexQuote[]> {
  try {
    const url = "http://hq.sinajs.cn/list=s_sh000001,s_sz399006";
    const res = await axios.get<string>(url, {
      headers: { Referer: "https://finance.sina.com.cn", "User-Agent": UA },
      responseType: "text",
      transformResponse: (r) => r, // keep raw
      timeout: 10000,
    });
    const lines = res.data.split("\n").filter((l) => l.includes("="));
    const result: IndexQuote[] = [];
    for (const line of lines) {
      const match = line.match(/var hq_str_[^=]+=\"([^\"]*)\"/);
      if (!match) continue;
      const parts = match[1].split(",");
      const price = Number(parts[1] ?? 0);
      const changePercent = Number(parts[3] ?? 0); // 第四个字段为涨跌幅
      if (!price) continue;
      const isSh = line.includes("s_sh000001");
      const symbol = isSh ? "000001" : "399006";
      const name = isSh ? "上证指数" : "创业板指";
      const market: "CN" = "CN";
      result.push({
        symbol,
        name,
        market,
        price,
        changePercent,
      });
    }
    return result;
  } catch {
    return [];
  }
}

async function fetchSinaIndicesUs(): Promise<IndexQuote[]> {
  async function fetchFrom(symbols: string[], map: Record<string, { symbol: string; name: string }>, parse: (code: string, parts: string[]) => { price: number; changePercent: number } | null) {
    const url = `http://hq.sinajs.cn/list=${symbols.join(",")}`;
    const res = await axios.get<string>(url, {
      headers: { Referer: "https://finance.sina.com.cn", "User-Agent": UA },
      responseType: "text",
      transformResponse: (r) => r,
      timeout: 10000,
    });
    const lines = res.data.split("\n").filter((l) => l.includes("="));
    const result: IndexQuote[] = [];
    for (const line of lines) {
      const match = line.match(/var hq_str_([^=]+)=\"([^\"]*)\"/);
      if (!match) continue;
      const code = match[1];
      const parts = match[2].split(",");
      const meta = map[code];
      if (!meta) continue;
      const parsed = parse(code, parts);
      if (!parsed) continue;
      if (!parsed.price) continue;
      result.push({
        symbol: meta.symbol,
        name: meta.name,
        market: "US",
        price: parsed.price,
        changePercent: parsed.changePercent,
      });
    }
    return result;
  }

  // Prefer `gb_*` series (more stable + closer to official close), fallback to `int_*` if needed.
  try {
    const gb = await fetchFrom(
      ["gb_dji", "gb_ixic"],
      {
        gb_dji: { symbol: "DJI", name: "道琼斯" },
        gb_ixic: { symbol: "IXIC", name: "纳斯达克综合" },
      },
      (_code, parts) => {
        const price = Number(parts[1] ?? 0);
        const changePercent = Number(parts[2] ?? 0);
        if (!Number.isFinite(price)) return null;
        return { price, changePercent: Number.isFinite(changePercent) ? changePercent : 0 };
      }
    );
    if (gb.length > 0) return gb;
  } catch {
    // ignore
  }

  try {
    const intl = await fetchFrom(
      ["int_dji", "int_nasdaq"],
      {
        int_dji: { symbol: "DJI", name: "道琼斯" },
        int_nasdaq: { symbol: "IXIC", name: "纳斯达克综合" },
      },
      (_code, parts) => {
        const price = Number(parts[1] ?? 0);
        const changePercent = Number(parts[3] ?? 0);
        if (!Number.isFinite(price)) return null;
        return { price, changePercent: Number.isFinite(changePercent) ? changePercent : 0 };
      }
    );
    return intl;
  } catch {
    return [];
  }
}

async function fetchCommoditiesFromSina(): Promise<{
  gold: CommodityQuote | null;
  silver: CommodityQuote | null;
  oil: CommodityQuote | null;
}> {
  try {
    const url = "http://hq.sinajs.cn/list=hf_XAU,hf_XAG,hf_CL";
    const res = await axios.get<string>(url, {
      headers: { Referer: "https://finance.sina.com.cn", "User-Agent": UA },
      responseType: "text",
      transformResponse: (r) => r,
      timeout: 10000,
    });
    const lines = res.data.split("\n").filter((l) => l.includes("="));
    let gold: CommodityQuote | null = null;
    let silver: CommodityQuote | null = null;
    let oil: CommodityQuote | null = null;

    for (const line of lines) {
      const match = line.match(/var hq_str_(hf_[A-Z]+)=\"([^\"]*)\"/);
      if (!match) continue;
      const code = match[1];
      const parts = match[2].split(",");
      const price = Number(parts[1] ?? 0);
      const prevClose = Number(parts[2] ?? 0);
      if (!price || !prevClose) continue;
      const changePercent = ((price - prevClose) / prevClose) * 100;

      if (code === "hf_XAU") {
        gold = {
          symbol: "XAU",
          name: "黄金现货",
          price,
          unit: "USD/盎司",
          changePercent,
        };
      } else if (code === "hf_XAG") {
        silver = {
          symbol: "XAG",
          name: "白银现货",
          price,
          unit: "USD/盎司",
          changePercent,
        };
      } else if (code === "hf_CL") {
        oil = {
          symbol: "CL",
          name: "原油",
          price,
          unit: "USD/桶",
          changePercent,
        };
      }
    }

    return { gold, silver, oil };
  } catch {
    return { gold: null, silver: null, oil: null };
  }
}

async function fetchUsdCny(): Promise<FxQuote | null> {
  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const { data } = await axios.get<{ rates?: { CNY?: number } }>(
        "https://api.frankfurter.dev/v1/latest?base=USD&symbols=CNY",
        { timeout: 10000 }
      );
      const rate = data?.rates?.CNY;
      if (!rate || !Number.isFinite(rate)) return null;
      return { pair: "USD/CNY", rate };
    } catch {
      if (attempt < 1) await sleep(250);
    }
  }
  return null;
}

async function fetchGoldSpotCny(): Promise<{ price: number; unit: string } | null> {
  try {
    const { data } = await axios.get<{ status?: string; data?: { price?: number; unit?: string } }>(
      "https://api.freejk.com/shuju/jinjia/",
      { timeout: 10000 }
    );
    if (data?.status !== "success" || !data.data?.price) return null;
    return {
      price: data.data.price,
      unit: data.data.unit ?? "CNY/g",
    };
  } catch {
    return null;
  }
}

async function readCommodityHistory(): Promise<CommodityHistoryRecord[]> {
  try {
    const raw = await fs.readFile(config.commodityHistoryPath, "utf-8");
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw e;
  }
}

async function writeCommodityHistory(records: CommodityHistoryRecord[]): Promise<void> {
  await fs.mkdir(path.dirname(config.commodityHistoryPath), { recursive: true });
  await fs.writeFile(config.commodityHistoryPath, JSON.stringify(records, null, 2), "utf-8");
}

export async function runMarketOverviewCrawler(): Promise<void> {
  const takenAt = new Date().toISOString();
  let previousSnapshot: MarketOverviewSnapshot | null = null;
  try {
    const raw = await fs.readFile(config.marketOverviewPath, "utf-8");
    previousSnapshot = JSON.parse(raw) as MarketOverviewSnapshot;
  } catch {
    previousSnapshot = null;
  }

  const [cnIndices, usIndices, commodities, usdCny, breadth] = await Promise.all([
    fetchSinaIndicesCn(),
    fetchSinaIndicesUs(),
    fetchCommoditiesFromSina(),
    fetchUsdCny(),
    fetchAshareBreadthLive(),
  ]);

  const snapshot: MarketOverviewSnapshot = {
    takenAt,
    indices: {
      cn: cnIndices,
      us: usIndices,
    },
    commodities: {
      gold: commodities.gold,
      silver: commodities.silver,
      oil: commodities.oil,
    },
    fx: {
      usdCny,
    },
    breadth,
  };

  const previousBreadth = previousSnapshot?.breadth;
  if (
    snapshot.breadth?.source === "unavailable" &&
    previousBreadth &&
    previousBreadth.source !== "unavailable" &&
    previousBreadth.total > 1000
  ) {
    snapshot.breadth = {
      ...previousBreadth,
      updatedAt: previousBreadth.updatedAt,
    };
  }

  // 黄金/白银统一用「每克」作为单位，优先换算成人民币
  const rate = usdCny?.rate;
  const OUNCE_TO_GRAM = 31.1035;

  const toPerGram = (c: CommodityQuote | null): CommodityQuote | null => {
    if (!c) return null;
    let price = c.price / OUNCE_TO_GRAM;
    let unit = "USD/g";
    if (rate && rate > 0) {
      price = price * rate;
      unit = "CNY/g";
    }
    return {
      ...c,
      price,
      unit,
    };
  };

  snapshot.commodities.gold = toPerGram(snapshot.commodities.gold);
  snapshot.commodities.silver = toPerGram(snapshot.commodities.silver);

  // 原油使用每桶，优先换算成人民币
  if (snapshot.commodities.oil && rate && rate > 0) {
    snapshot.commodities.oil = {
      ...snapshot.commodities.oil,
      price: snapshot.commodities.oil.price * rate,
      unit: "CNY/桶",
    };
  }

  // 黄金价格优先使用国内现货接口（CNY/g），保持涨跌幅为国际 XAU 计算结果
  const goldSpot = await fetchGoldSpotCny();
  if (goldSpot && snapshot.commodities.gold) {
    snapshot.commodities.gold = {
      ...snapshot.commodities.gold,
      price: goldSpot.price,
      unit: goldSpot.unit,
    };
  }

  // 使用本地历史数据计算相对“昨天”的涨跌幅（若有），覆盖当前 changePercent
  const history = await readCommodityHistory();
  const todayDate = new Date().toISOString().slice(0, 10);
  const yesterday = [...history]
    .filter((r) => r.date < todayDate)
    .sort((a, b) => (a.date < b.date ? 1 : -1))[0];

  if (yesterday && snapshot.commodities.gold?.price && yesterday.gold && yesterday.gold > 0) {
    snapshot.commodities.gold.changePercent =
      ((snapshot.commodities.gold.price - yesterday.gold) / yesterday.gold) * 100;
  }
  if (yesterday && snapshot.commodities.silver?.price && yesterday.silver && yesterday.silver > 0) {
    snapshot.commodities.silver.changePercent =
      ((snapshot.commodities.silver.price - yesterday.silver) / yesterday.silver) * 100;
  }
  if (yesterday && snapshot.commodities.oil?.price && yesterday.oil && yesterday.oil > 0) {
    snapshot.commodities.oil.changePercent =
      ((snapshot.commodities.oil.price - yesterday.oil) / yesterday.oil) * 100;
  }

  // 记录今日价格到本地历史，供后续日对比使用
  const updatedHistory = history.filter((r) => r.date !== todayDate);
  updatedHistory.push({
    date: todayDate,
    gold: snapshot.commodities.gold?.price ?? null,
    silver: snapshot.commodities.silver?.price ?? null,
    oil: snapshot.commodities.oil?.price ?? null,
  });
  // 可选：限制历史长度，例如保留最近 365 天
  updatedHistory.sort((a, b) => (a.date < b.date ? -1 : 1));
  const trimmedHistory =
    updatedHistory.length > 365 ? updatedHistory.slice(updatedHistory.length - 365) : updatedHistory;
  await writeCommodityHistory(trimmedHistory);

  await fs.mkdir(path.dirname(config.marketOverviewPath), { recursive: true });
  await fs.writeFile(config.marketOverviewPath, JSON.stringify(snapshot, null, 2), "utf-8");
}
