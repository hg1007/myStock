import { requestJson } from "./httpClient";

export type IpoStatus = "upcoming" | "open" | "closed";

export interface IpoItem {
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
  status: IpoStatus;
}

export interface IpoCalendarEvent {
  type: "start" | "end";
  symbol: string;
  name: string;
  market: string;
  status: IpoStatus;
}

export interface IpoCalendarDay {
  date: string;
  events: IpoCalendarEvent[];
}

export interface IposResponse {
  data: IpoItem[];
}

export interface IpoCalendarResponse {
  month: string;
  days: IpoCalendarDay[];
}

export async function fetchIpos(status?: IpoStatus): Promise<IposResponse> {
  const url = status ? `/api/ipos?status=${status}` : "/api/ipos";
  return requestJson<IposResponse>(url);
}

export async function fetchIpoCalendar(month?: string): Promise<IpoCalendarResponse> {
  const url = month ? `/api/ipos/calendar?month=${encodeURIComponent(month)}` : "/api/ipos/calendar";
  return requestJson<IpoCalendarResponse>(url);
}
