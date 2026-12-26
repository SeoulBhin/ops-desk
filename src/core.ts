// 화면과 상관없는 규칙. 모든 변화는 사건 목록(Event[])이고, 상태는 처음 자료에 사건을 차례로 적용한 결과다.
// 그래서 되돌리기는 사건 하나를 빼고 다시 계산하는 것이고, 창이 여러 개여도 목록만 합치면 같은 화면이 된다.

export const HOUR = 3_600_000;
export const DAY = 24 * HOUR;

export type PersonId = "minji" | "dohyun" | "seoyeon";
export const PEOPLE: Record<PersonId, { name: string; role: string }> = {
  minji: { name: "김민지", role: "운영" },
  dohyun: { name: "이도현", role: "물류" },
  seoyeon: { name: "박서연", role: "고객지원" },
};
export const personIds = Object.keys(PEOPLE) as PersonId[];

export type ProductId = "bottle" | "apron" | "mug" | "board" | "cutlery";
export type Status = "ready" | "moving" | "arrived" | "stuck" | "address" | "refund" | "exchange" | "refunded";
export const STATUS: Record<Status, string> = {
  ready: "출고 준비", moving: "배송 중", arrived: "도착", stuck: "배송 멈춤",
  address: "주소 확인", refund: "환불 요청", exchange: "교환 요청", refunded: "환불 완료",
};
const NEEDS: Status[] = ["stuck", "refund", "address", "exchange"];
export const needsWork = (s: Status) => NEEDS.includes(s);

export interface Track { at: number; text: string; bad?: boolean }
export interface Order {
  id: string; customer: string; product: ProductId; qty: number; amount: number;
  status: Status; owner: PersonId; address: string; placedAt: number; track: Track[];
  history: string; note?: string; suggestion?: string;
}
export interface Product {
  id: ProductId; name: string; count: number; daily: number;
  sold: number[]; // 지난 14일 판매량, 마지막이 어제
  restocked?: { daysAgo: number; qty: number };
  incoming?: { qty: number; at: number };
}
export interface Receipt { id: string; product: ProductId; expected: number; received: number; at: number; settled: boolean }
export interface Message { id: string; channel: string; at: number; by?: PersonId; text: string }

export type Action =
  | { type: "resend"; order: string }
  | { type: "notify"; order: string; text: string }
  | { type: "address"; order: string; address: string }
  | { type: "refund"; order: string }
  | { type: "exchange"; order: string }
  | { type: "ship"; order: string }
  | { type: "reorder"; product: ProductId; qty: number }
  | { type: "settle"; receipt: string }
  | { type: "snooze"; issue: string; until: number }
  | { type: "say"; channel: string; text: string }
  | { type: "close"; channel: string; closed: boolean }
  | { type: "undo"; target: string };
export type Event = Action & { id: string; at: number; by: PersonId };

export type IssueKind = "stuck" | "low" | "refund" | "address" | "exchange" | "receipt";
export interface Issue { product: ProductId; id: string; kind: IssueKind; title: string; about: string; since: number; urgent: boolean; channel: string }
export interface Done { event: string; text: string; by: PersonId; at: number }

export interface State {
  orders: Record<string, Order>;
  products: Record<ProductId, Product>;
  receipts: Record<string, Receipt>;
  messages: Message[];
  snoozed: Record<string, number>;
  closed: Record<string, boolean>;
  done: Done[];
  /** 규칙에 맞지 않아 무시한 사건(예: 이미 다시 보낸 주문을 또 다시 보냄) */
  rejected: string[];
}

export const orderChannel = (id: string) => `order:${id}`;
export const productChannel = (id: string) => `stock:${id}`;
export const TEAMS = ["전체", "물류팀", "고객지원"] as const;
export const teamChannel = (name: string) => `team:${name}`;
export const directChannel = (a: PersonId, b: PersonId) => `dm:${[a, b].sort().join("+")}`;

export const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;

const PRICE: Record<ProductId, number> = { bottle: 18000, apron: 32000, mug: 24000, board: 41000, cutlery: 67000 };

export function seed(start: number): State {
  const h = (n: number) => start - n * HOUR;
  const products: Record<ProductId, Product> = {
    bottle: { id: "bottle", name: "유리 물병 500ml", count: 14, daily: 12, sold: [9, 10, 8, 11, 12, 10, 9, 12, 13, 11, 12, 14, 12, 13], restocked: { daysAgo: 9, qty: 80 } },
    apron: { id: "apron", name: "린넨 앞치마", count: 38, daily: 5, sold: [4, 5, 6, 4, 5, 5, 3, 6, 5, 4, 6, 5, 5, 6], restocked: { daysAgo: 1, qty: 20 } },
    cutlery: { id: "cutlery", name: "커트러리 4인", count: 34, daily: 3, sold: [2, 3, 3, 4, 2, 3, 3, 2, 4, 3, 3, 3, 2, 4] },
    mug: { id: "mug", name: "머그컵 세트", count: 96, daily: 7, sold: [6, 8, 7, 5, 7, 8, 9, 6, 7, 7, 8, 6, 7, 8], restocked: { daysAgo: 6, qty: 60 } },
    board: { id: "board", name: "원목 도마", count: 54, daily: 3, sold: [3, 2, 4, 3, 3, 2, 3, 4, 3, 2, 3, 3, 4, 3] },
  };
  const orders: Record<string, Order> = {};
  const add = (id: string, customer: string, product: ProductId, qty: number, status: Status, owner: PersonId, address: string, age: number, more: Partial<Order> = {}) => {
    const placedAt = h(age);
    const track: Track[] = [{ at: placedAt, text: "주문과 결제 완료" }];
    if (status === "moving" || status === "arrived") track.push({ at: h(age - 20), text: "물류센터에서 출고" });
    if (status === "arrived") track.push({ at: h(Math.max(age - 46, 2)), text: "배송 완료" });
    orders[id] = { id, customer, product, qty, amount: PRICE[product] * qty, status, owner, address, placedAt, track, history: "첫 주문", ...more };
  };
  add("10486", "나은별", "mug", 1, "ready", "dohyun", "서울 마포구", 1);
  add("10485", "진하람", "bottle", 1, "ready", "dohyun", "경기 수원시", 2, { history: "2번째 주문" });
  add("10484", "최유진", "apron", 1, "ready", "dohyun", "대구 수성구", 4);
  add("10472", "정하늘", "bottle", 3, "stuck", "seoyeon", "부산 해운대구", 115, {
    history: "4번 주문, 문의 없음",
    track: [
      { at: h(115), text: "주문과 결제 완료" },
      { at: h(94), text: "물류센터에서 출고" },
      { at: h(77), text: "대전 허브 도착" },
    ],
  });
  add("10481", "한지우", "mug", 2, "moving", "dohyun", "인천 연수구", 26);
  add("10480", "서지안", "bottle", 1, "moving", "dohyun", "서울 성북구", 28);
  add("10479", "오지훈", "board", 1, "address", "minji", "서울 강서구 화곡로 12길", 30, { note: "건물 번호가 없어서 송장이 안 나와요", suggestion: "서울 강서구 화곡로12길 34, 201호" });
  add("10478", "문가온", "cutlery", 1, "moving", "seoyeon", "광주 북구", 33);
  add("10477", "배수아", "apron", 2, "arrived", "seoyeon", "서울 송파구", 70, { history: "3번째 주문" });
  add("10476", "임도윤", "mug", 1, "arrived", "dohyun", "강원 춘천시", 74);
  add("10475", "강예린", "apron", 1, "exchange", "seoyeon", "경기 성남시", 98, { history: "2번째 주문", note: "베이지 대신 진회색으로 바꾸고 싶대요. 아직 안 썼고 택도 그대로예요" });
  add("10474", "신태오", "bottle", 2, "arrived", "dohyun", "대전 유성구", 99);
  add("10473", "유나경", "cutlery", 1, "arrived", "seoyeon", "서울 노원구", 101);
  add("10471", "조은찬", "mug", 1, "arrived", "dohyun", "울산 남구", 120);
  add("10470", "권해솔", "apron", 1, "arrived", "seoyeon", "제주 제주시", 124);
  add("10455", "윤서아", "board", 1, "refund", "minji", "서울 관악구", 190, { history: "6번 주문, 환불은 처음", note: "받은 도마에 금이 가 있었어요. 사진을 확인했고 물건도 돌려받았어요" });

  const m = (id: string, channel: string, hours: number, by: PersonId | undefined, text: string): Message => ({ id: `seed-${id}`, channel, at: h(hours), by, text });
  return {
    orders, products,
    receipts: { r1: { id: "r1", product: "apron", expected: 20, received: 18, at: h(21), settled: false } },
    messages: [
      m("1", orderChannel("10472"), 5.4, "seoyeon", "택배사에 물어보니 대전 허브에서 멈췄대요. 오늘 안에 안 움직이면 다시 보내야 할 것 같아요"),
      m("2", orderChannel("10472"), 5.2, "dohyun", "@김민지 다시 보내면 물병 3개는 바로 챙길 수 있어요"),
      m("3", productChannel("bottle"), 6, "dohyun", "거래처는 주문하면 3일 걸린대요. 최소 수량은 20개예요"),
      m("4", orderChannel("10479"), 8, "seoyeon", "고객님이 문자로 주소를 다시 보내 주셨어요. 화곡로12길 34, 201호"),
      m("5", orderChannel("10455"), 26, "seoyeon", "사진 보니 배송 중에 깨진 것 같아요. 환불해 드리는 게 맞아 보여요"),
      m("6", teamChannel("전체"), 30, "minji", "이번 주는 물병 주문이 많아요. 재고 자주 봐 주세요"),
      m("7", teamChannel("물류팀"), 0.4, "dohyun", "오늘 출고는 3건 남았어요"),
      m("8", teamChannel("물류팀"), 0.2, "dohyun", "@김민지 10484 앞치마는 색상 확인하고 보낼게요"),
      m("9", teamChannel("고객지원"), 28, "seoyeon", "연말 배송 안내 문구를 바꿔 뒀어요"),
      m("10", directChannel("minji", "seoyeon"), 27, "seoyeon", "10455 건은 승인만 해 주시면 돼요"),
      m("11", productChannel("apron"), 20, "dohyun", "앞치마가 20개 와야 하는데 세어 보니 18개예요"),
    ],
    snoozed: {}, closed: {}, done: [], rejected: [],
  };
}

export const byTime = (a: { at: number; id: string }, b: { at: number; id: string }) => a.at - b.at || (a.id < b.id ? -1 : 1);

export function reduce(start: number, events: Event[]): State {
  const s = seed(start);
  const undone = new Set(events.filter((e) => e.type === "undo").map((e) => e.target));
  for (const e of [...events].sort(byTime)) {
    if (e.type === "undo" || undone.has(e.id)) continue;
    if (!apply(s, e)) s.rejected.push(e.id);
  }
  s.messages.sort(byTime);
  return s;
}

export function apply(s: State, e: Event): boolean {
  const log = (channel: string, text: string) => s.messages.push({ id: `log-${e.id}`, channel, at: e.at, text: `${PEOPLE[e.by].name} 님이 ${text}` });
  const finish = (text: string) => s.done.push({ event: e.id, text, by: e.by, at: e.at });
  const track = (o: Order, text: string) => (o.track = [...o.track, { at: e.at, text }]);

  switch (e.type) {
    case "resend":
    case "exchange": {
      const o = s.orders[e.order];
      if (o?.status !== (e.type === "resend" ? "stuck" : "exchange")) return false;
      const p = s.products[o.product];
      if (p.count < o.qty) return false;
      p.count -= o.qty;
      o.status = "ready";
      const what = e.type === "resend" ? "다시 보내기로 했어요" : "새 상품으로 바꿔 보내기로 했어요";
      track(o, e.type === "resend" ? "새 상품으로 다시 준비" : "바꿔 보낼 상품 준비");
      log(orderChannel(o.id), `${what}. ${p.name} ${o.qty}개를 챙겨 뒀어요`);
      finish(`${o.customer} 님 주문을 ${what}`);
      return true;
    }
    case "notify": {
      const o = s.orders[e.order];
      if (!o || !e.text.trim()) return false;
      track(o, "고객에게 알림");
      log(orderChannel(o.id), `고객에게 알렸어요. "${e.text.trim()}"`);
      return true;
    }
    case "address": {
      const o = s.orders[e.order];
      if (o?.status !== "address" || !e.address.trim()) return false;
      o.address = e.address.trim();
      o.status = "ready";
      o.note = undefined;
      track(o, "주소 고침");
      log(orderChannel(o.id), `주소를 고쳤어요. ${o.address}`);
      finish(`${o.customer} 님 주소를 고쳤어요`);
      return true;
    }
    case "refund": {
      const o = s.orders[e.order];
      if (o?.status !== "refund") return false;
      o.status = "refunded";
      track(o, `${won(o.amount)} 환불`);
      log(orderChannel(o.id), `${won(o.amount)} 환불했어요`);
      finish(`${o.customer} 님에게 ${won(o.amount)}을 환불했어요`);
      return true;
    }
    case "ship": {
      const o = s.orders[e.order];
      if (o?.status !== "ready") return false;
      o.status = "moving";
      track(o, "물류센터에서 출고");
      log(orderChannel(o.id), "출고했어요");
      return true;
    }
    case "reorder": {
      const p = s.products[e.product];
      if (!p || p.incoming || !Number.isInteger(e.qty) || e.qty < 20 || e.qty > 500) return false;
      p.incoming = { qty: e.qty, at: e.at + 3 * DAY };
      log(productChannel(p.id), `${e.qty}개를 발주했어요. 3일 뒤에 와요`);
      finish(`${p.name} ${e.qty}개를 발주했어요`);
      return true;
    }
    case "settle": {
      const r = s.receipts[e.receipt];
      if (!r || r.settled) return false;
      r.settled = true;
      const p = s.products[r.product];
      p.count += r.received - r.expected;
      log(productChannel(p.id), `입고 수량을 받은 ${r.received}개로 맞췄어요`);
      finish(`${p.name} 입고 수량을 ${r.received}개로 맞췄어요`);
      return true;
    }
    case "snooze":
      s.snoozed[e.issue] = e.until;
      return true;
    case "say":
      if (!e.text.trim()) return false;
      s.messages.push({ id: e.id, channel: e.channel, at: e.at, by: e.by, text: e.text.trim() });
      return true;
    case "close":
      if (!!s.closed[e.channel] === e.closed) return false;
      s.closed[e.channel] = e.closed;
      log(e.channel, e.closed ? "대화를 마무리했어요" : "대화를 다시 열었어요");
      return true;
    case "undo":
      return true;
  }
}

/** 지금 속도로 팔릴 때 며칠 뒤에 떨어지는지 */
export const daysLeft = (p: Product) => Math.floor(p.count / p.daily);

export function describeDays(p: Product) {
  const d = daysLeft(p);
  return d <= 0 ? "오늘 떨어져요" : d === 1 ? "내일 떨어져요" : `${d}일 뒤 떨어져요`;
}

const RANK: IssueKind[] = ["stuck", "low", "refund", "address", "exchange", "receipt"];

/** 처리할 일은 따로 저장하지 않고 지금 상태에서 찾는다. 원인이 풀리면 목록에서도 사라진다 */
export function issues(s: State, now: number): Issue[] {
  const list: Issue[] = [];
  for (const o of Object.values(s.orders)) {
    if (!needsWork(o.status)) continue;
    const kind = o.status as IssueKind;
    const since = o.track.at(-1)!.at;
    const title = {
      stuck: `배송이 ${Math.max(1, Math.floor((now - since) / DAY))}일째 멈췄어요`,
      refund: `${won(o.amount)} 환불을 기다려요`,
      address: "주소가 덜 적혀 있어요",
      exchange: "색을 바꾸고 싶대요",
    }[kind as "stuck" | "refund" | "address" | "exchange"];
    list.push({ product: o.product, id: orderChannel(o.id), kind, title, about: `${o.customer}, 주문 ${o.id}`, since, urgent: kind === "stuck", channel: orderChannel(o.id) });
  }
  for (const p of Object.values(s.products)) {
    if (daysLeft(p) <= 1 && !p.incoming) {
      list.push({ product: p.id, id: productChannel(p.id), kind: "low", title: `재고가 ${describeDays(p)}`, about: `${p.name}, ${p.count}개 남음`, since: now, urgent: true, channel: productChannel(p.id) });
    }
  }
  for (const r of Object.values(s.receipts)) {
    if (r.settled) continue;
    const p = s.products[r.product];
    list.push({ product: r.product, id: `receipt:${r.id}`, kind: "receipt", title: "들어온 수량이 달라요", about: `${p.name}, ${r.expected - r.received}개 부족`, since: r.at, urgent: false, channel: productChannel(p.id) });
  }
  return list
    .filter((i) => !(s.snoozed[i.id] > now))
    .sort((a, b) => RANK.indexOf(a.kind) - RANK.indexOf(b.kind) || a.since - b.since);
}

export interface Point { day: number; count: number }
/** 재고 그래프: 지난 14일은 판매 기록에서 거꾸로, 앞날은 하루 평균 판매로 셈한다 */
export function stockLine(p: Product, now: number, ahead = 8): { past: Point[]; future: Point[]; empty?: number; arrives?: { day: number; qty: number } } {
  const past: Point[] = [{ day: 0, count: p.count }];
  let count = p.count;
  for (let d = 1; d <= p.sold.length; d++) {
    count += p.sold[p.sold.length - d];
    if (p.restocked?.daysAgo === d) count -= p.restocked.qty;
    past.unshift({ day: -d, count: Math.max(0, count) });
  }
  const arrives = p.incoming && { day: Math.max(0, Math.round((p.incoming.at - now) / DAY)), qty: p.incoming.qty };
  const future: Point[] = [{ day: 0, count: p.count }];
  let left = p.count;
  let empty: number | undefined;
  for (let d = 1; d <= ahead; d++) {
    const next = Math.max(0, left - p.daily);
    if (next === 0 && empty === undefined && left > 0) {
      empty = d - 1 + left / p.daily;
      future.push({ day: empty, count: 0 });
    }
    if (empty === undefined || d > empty) future.push({ day: d, count: next });
    left = next;
    if (arrives?.day === d) {
      left += arrives.qty;
      future.push({ day: d, count: left });
    }
  }
  return { past, future, empty, arrives };
}

export const mentions = (text: string, who: PersonId) => text.includes(`@${PEOPLE[who].name}`);

export function unread(s: State, channel: string, who: PersonId, readAt: number) {
  const list = s.messages.filter((m) => m.channel === channel && m.by && m.by !== who && m.at > readAt);
  return { count: list.length, called: list.some((m) => mentions(m.text, who)) };
}
