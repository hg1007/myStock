import fs from "fs/promises";
import path from "path";
import axios from "axios";
import { config } from "../utils/config";

export interface IpoItemRaw {
  symbol: string;
  name: string;
  market: string;
  industry?: string;
  applyStartDate: string;
  applyEndDate: string;
  issuePrice?: number | null;
  issuePriceRange?: { min: number; max: number } | null;
  peRatio?: number | null;
  issueSize?: number | null;
  applyCode?: string | null;
  source: string;
}

const EASTMONEY_DATACENTER_URL = "https://datacenter-web.eastmoney.com/api/data/v1/get";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

function marketFromSymbol(symbol: string): string {
  if (/^6[03]|^68/.test(symbol)) return "SH";
  if (/^00|^30|^301/.test(symbol)) return "SZ";
  if (/^92/.test(symbol)) return "BJ";
  return "SH";
}

function parseApplyDate(dateStr: string | null | undefined): { start: string; end: string } {
  if (!dateStr || typeof dateStr !== "string") {
    const d = new Date();
    const start = d.toISOString();
    const end = new Date(d.getTime() + 24 * 60 * 60 * 1000).toISOString();
    return { start, end };
  }
  const d = new Date(dateStr.replace(" ", "T"));
  const start = d.toISOString();
  const end = new Date(d.getTime() + 24 * 60 * 60 * 1000 - 1).toISOString();
  return { start, end };
}

/**
 * 新股打新爬虫：从东方财富数据中心拉取新股申购列表，写入 data/ipos.json。
 * 失败时保留原文件或写入示例数据。
 */
export async function runIposCrawler(): Promise<void> {
  try {
    const { data: res } = await axios.get<{
      success?: boolean;
      result?: { data?: Array<Record<string, unknown>> };
    }>(EASTMONEY_DATACENTER_URL, {
      params: {
        sortColumns: "APPLY_DATE",
        sortTypes: "-1",
        pageSize: 100,
        pageNumber: 1,
        reportName: "RPTA_APP_IPOAPPLY",
        columns: "SECURITY_CODE,SECURITY_NAME,APPLY_DATE,ISSUE_PRICE,INDUSTRY_PE,ONLINE_APPLY_UPPER",
      },
      headers: { "User-Agent": UA, Referer: "https://data.eastmoney.com/" },
      timeout: 15000,
    });

    const rows = res?.success && res?.result?.data ? res.result.data : [];
    const list: IpoItemRaw[] = rows
      .filter((r) => r?.SECURITY_CODE && r?.SECURITY_NAME)
      .map((r) => {
        const symbol = String(r.SECURITY_CODE ?? "").trim();
        const applyDateStr = r.APPLY_DATE != null ? String(r.APPLY_DATE) : "";
        const { start: applyStartDate, end: applyEndDate } = parseApplyDate(applyDateStr);
        const issuePrice = r.ISSUE_PRICE != null && Number(r.ISSUE_PRICE) > 0 ? Number(r.ISSUE_PRICE) : null;
        const peRatio = r.INDUSTRY_PE != null && Number(r.INDUSTRY_PE) > 0 ? Number(r.INDUSTRY_PE) : null;
        const applyUpper = r.ONLINE_APPLY_UPPER != null ? Number(r.ONLINE_APPLY_UPPER) : null;
        const issueSize = applyUpper != null && issuePrice != null ? Math.round(applyUpper * issuePrice) : null;

        return {
          symbol,
          name: String(r.SECURITY_NAME ?? "").trim(),
          market: marketFromSymbol(symbol),
          applyStartDate,
          applyEndDate,
          issuePrice,
          issuePriceRange: null,
          peRatio,
          issueSize,
          applyCode: symbol,
          source: "eastmoney",
        };
      });

    if (list.length > 0) {
      await fs.mkdir(path.dirname(config.iposPath), { recursive: true });
      await fs.writeFile(config.iposPath, JSON.stringify(list, null, 2), "utf-8");
    } else {
      await fallbackSample();
    }
  } catch {
    await fallbackSample();
  }
}

async function fallbackSample(): Promise<void> {
  const now = new Date();
  const in3Days = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000);
  const in5Days = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000);
  const in8Days = new Date(now.getTime() + 8 * 24 * 60 * 60 * 1000);
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const sample: IpoItemRaw[] = [
    {
      symbol: "301XXX",
      name: "示例科技",
      market: "SZ",
      industry: "计算机",
      applyStartDate: in3Days.toISOString(),
      applyEndDate: new Date(in3Days.getTime() + 2 * 24 * 60 * 60 * 1000).toISOString(),
      issuePrice: 12.5,
      peRatio: 22,
      issueSize: 10_000_000,
      applyCode: "301XXX",
      source: "mock",
    },
    {
      symbol: "688YYY",
      name: "示例生物",
      market: "SH",
      industry: "医药",
      applyStartDate: now.toISOString(),
      applyEndDate: in5Days.toISOString(),
      issuePriceRange: { min: 25, max: 28 },
      peRatio: 35,
      issueSize: 50_000_000,
      source: "mock",
    },
    {
      symbol: "001ZZZ",
      name: "示例制造",
      market: "SZ",
      applyStartDate: yesterday.toISOString(),
      applyEndDate: in8Days.toISOString(),
      issuePrice: 8.8,
      issueSize: 20_000_000,
      source: "mock",
    },
  ];

  await fs.mkdir(path.dirname(config.iposPath), { recursive: true });
  await fs.writeFile(config.iposPath, JSON.stringify(sample, null, 2), "utf-8");
}
