import { useEffect, useState, useSyncExternalStore } from "react";
import { DAY, HOUR } from "./core";

export type Page = "todo" | "orders" | "stock" | "talk";
export interface Route { page: Page; id?: string }

function parse(): Route {
  const [page, ...rest] = decodeURIComponent(location.hash.replace(/^#\/?/, "")).split("/");
  const id = rest.join("/") || undefined;
  return { page: (["todo", "orders", "stock", "talk"] as string[]).includes(page) ? (page as Page) : "todo", id };
}
let route = parse();
export function useRoute(): Route {
  return useSyncExternalStore(
    (l) => {
      const h = () => ((route = parse()), l());
      addEventListener("hashchange", h);
      return () => removeEventListener("hashchange", h);
    },
    () => route,
  );
}
export const href = (page: Page, id?: string) => `#/${page}${id ? `/${encodeURIComponent(id)}` : ""}`;
export const go = (page: Page, id?: string) => (location.hash = href(page, id));

export function useMedia(query: string) {
  const [on, set] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const m = matchMedia(query);
    const h = () => set(m.matches);
    h();
    m.addEventListener("change", h);
    return () => m.removeEventListener("change", h);
  }, [query]);
  return on;
}

const day = (t: number) => new Date(t).toDateString();
const clock = new Intl.DateTimeFormat("ko-KR", { hour: "numeric", minute: "2-digit" });
const date = new Intl.DateTimeFormat("ko-KR", { month: "long", day: "numeric" });
export function when(at: number, now: number) {
  if (day(at) === day(now)) return clock.format(at);
  if (day(at) === day(now - DAY)) return `어제 ${clock.format(at)}`;
  return `${date.format(at)} ${clock.format(at)}`;
}
export function ago(at: number, now: number) {
  const h = Math.floor((now - at) / HOUR);
  return h < 1 ? "방금" : h < 24 ? `${h}시간 전` : `${Math.floor(h / 24)}일 전`;
}
export const dayLabel = (now: number, plus: number) => (plus === 0 ? "오늘" : date.format(now + plus * DAY));

/** 목록에서 위아래 화살표(와 j, k)로 옮겨 다닌다 */
export function listKeys(e: React.KeyboardEvent<HTMLElement>) {
  const step = { ArrowDown: 1, j: 1, ArrowUp: -1, k: -1 }[e.key];
  if (!step || e.ctrlKey || e.metaKey || e.altKey) return;
  const all = [...e.currentTarget.querySelectorAll<HTMLElement>("[data-row]")];
  const at = all.indexOf(document.activeElement as HTMLElement);
  if (at < 0) return;
  e.preventDefault();
  const next = all[Math.min(all.length - 1, Math.max(0, at + step))];
  next.focus();
  next.click();
}

