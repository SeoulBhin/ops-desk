import { describe, expect, it } from "vitest";
import { type Action, apply, DAY, type Event, HOUR, issues, orderChannel, reduce, stockLine, unread } from "./core";

const T0 = Date.parse("2026-12-27T14:40:00+09:00");
let n = 0;
const ev = (a: Action, at = T0 + ++n * 1000, by: Event["by"] = "minji") => ({ ...a, id: `e${n}`, at, by }) as Event;
const run = (...e: Event[]) => reduce(T0, e);
const ids = (s: ReturnType<typeof run>, now = T0) => issues(s, now).map((i) => i.id);

describe("다시 보내기", () => {
  const e = ev({ type: "resend", order: "10472" });
  it("주문, 재고, 대화, 처리할 일에 한꺼번에 반영된다", () => {
    const before = run();
    const s = run(e);
    expect(ids(before)[0]).toBe("order:10472");
    expect(s.orders["10472"].status).toBe("ready");
    expect(s.products.bottle.count).toBe(before.products.bottle.count - 3);
    expect(s.messages.at(-1)).toMatchObject({ channel: "order:10472", text: expect.stringContaining("유리 물병 500ml 3개") });
    expect(ids(s)).not.toContain("order:10472");
    expect(s.done).toHaveLength(1);
  });
  it("되돌리면 처음과 똑같아진다", () => {
    expect(run(e, ev({ type: "undo", target: e.id }))).toEqual(run());
  });
  it("두 창에서 동시에 눌러도 한 번만 처리된다", () => {
    const s = run(e, ev({ type: "resend", order: "10472" }, e.at + 5, "dohyun"));
    expect(s.products.bottle.count).toBe(11);
    expect(s.rejected).toHaveLength(1);
  });
  it("사건이 섞여 도착해도 결과가 같다", () => {
    const list = [e, ev({ type: "ship", order: "10472" }), ev({ type: "say", channel: "team:전체", text: "보냈어요" })];
    expect(run(...[...list].reverse())).toEqual(run(...list));
  });
  it("앞선 처리를 되돌리면 뒤따른 출고도 없던 일이 된다", () => {
    const s = run(e, ev({ type: "ship", order: "10472" }), ev({ type: "undo", target: e.id }));
    expect(s.orders["10472"].status).toBe("stuck");
  });
});

describe("재고", () => {
  it("재고가 모자라면 보내지 않고 상태도 그대로 둔다", () => {
    const e = ev({ type: "resend", order: "10472" });
    const s = run();
    s.products.bottle.count = 2;
    expect(apply(s, e)).toBe(false);
    expect(s.products.bottle.count).toBe(2);
    expect(s.orders["10472"].status).toBe("stuck");
  });
  it("발주하면 처리할 일에서 빠지고 그래프에 입고가 나온다", () => {
    const s = run(ev({ type: "reorder", product: "bottle", qty: 60 }, T0));
    expect(ids(s)).not.toContain("stock:bottle");
    expect(stockLine(s.products.bottle, T0).arrives).toEqual({ day: 3, qty: 60 });
  });
  it("이상한 발주 수량은 무시한다", () => {
    for (const qty of [0, 19, 501, 20.5, NaN]) expect(run(ev({ type: "reorder", product: "bottle", qty })).products.bottle.incoming).toBeUndefined();
  });
  it("그래프의 오늘 값은 지금 재고이고 떨어지는 때는 내일이다", () => {
    const line = stockLine(run().products.bottle, T0);
    expect(line.past).toHaveLength(15);
    expect(line.past.at(-1)).toEqual({ day: 0, count: 14 });
    expect(line.empty).toBeCloseTo(14 / 12);
    expect(line.past.every((p) => p.count >= 0)).toBe(true);
  });
  it("모든 상품의 지난 재고가 0 아래로 내려가지 않는다", () => {
    for (const p of Object.values(run().products)) expect(Math.min(...stockLine(p, T0).past.map((x) => x.count))).toBeGreaterThan(0);
  });
  it("입고 수량을 맞추면 두 개가 빠진다", () => {
    expect(run(ev({ type: "settle", receipt: "r1" })).products.apron.count).toBe(36);
  });
});

describe("처리할 일", () => {
  it("급한 순서로 여섯 건에서 시작한다", () => {
    expect(ids(run())).toEqual(["order:10472", "stock:bottle", "order:10455", "order:10479", "order:10475", "receipt:r1"]);
  });
  it("미룬 일은 때가 되면 돌아온다", () => {
    const s = run(ev({ type: "snooze", issue: "order:10472", until: T0 + DAY }));
    expect(ids(s)).not.toContain("order:10472");
    expect(ids(s, T0 + DAY + 1)).toContain("order:10472");
  });
  it("여섯 건을 다 처리하면 비워진다", () => {
    const s = run(
      ev({ type: "resend", order: "10472" }), ev({ type: "reorder", product: "bottle", qty: 60 }), ev({ type: "refund", order: "10455" }),
      ev({ type: "address", order: "10479", address: "서울 강서구 화곡로12길 34, 201호" }), ev({ type: "exchange", order: "10475" }), ev({ type: "settle", receipt: "r1" }),
    );
    expect(ids(s)).toEqual([]);
    expect(s.done).toHaveLength(6);
    expect(s.rejected).toEqual([]);
  });
});

describe("대화", () => {
  it("남이 보낸 새 말만 세고 나를 불렀는지 안다", () => {
    expect(unread(run(), "team:물류팀", "minji", T0 - HOUR)).toEqual({ count: 2, called: true });
    expect(unread(run(), "team:물류팀", "dohyun", T0 - HOUR)).toEqual({ count: 0, called: false });
  });
  it("빈 말은 보내지지 않는다", () => {
    expect(run(ev({ type: "say", channel: orderChannel("10472"), text: "  " })).rejected).toHaveLength(1);
  });
});
