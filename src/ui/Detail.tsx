import { type ReactNode, useState } from "react";
import { DAY, daysLeft, describeDays, HOUR, type Order, type Product, type Receipt, type State, STATUS, type Status, won } from "../core";
import { dayLabel, go, when } from "../lib";
import { act } from "../store";
import { Thing } from "./Art";
import { StockChart } from "./StockChart";

export type Notify = (text: string, event?: string) => void;

function headline(o: Order, now: number) {
  switch (o.status) {
    case "stuck": return `배송이 ${Math.max(1, Math.floor((now - o.track.at(-1)!.at) / DAY))}일째 멈춰 있어요`;
    case "address": return "주소가 덜 적혀서 보낼 수 없어요";
    case "refund": return `${won(o.amount)} 환불을 기다리고 있어요`;
    case "exchange": return "다른 색으로 바꾸고 싶어 해요";
    case "ready": return "보낼 준비가 됐어요";
    case "moving": return "고객에게 가고 있어요";
    case "arrived": return "잘 도착했어요";
    case "refunded": return "환불을 마쳤어요";
  }
}

const STEPS = ["주문", "출고", "이동", "도착"];
const REACHED: Record<Status, number> = { ready: 0, address: 0, moving: 2, stuck: 2, arrived: 3, exchange: 3, refund: 3, refunded: 3 };

export function OrderDetail({ order: o, state, now, notify, issue }: { order: Order; state: State; now: number; notify: Notify; issue?: string }) {
  const [form, setForm] = useState(false);
  const [address, setAddress] = useState(o.suggestion ?? o.address);
  const p = state.products[o.product];
  const [letter, setLetter] = useState(`${o.customer} 님, 주문하신 ${p.name} 배송이 늦어져서 죄송해요. 오늘 안에 확인하고 다시 알려 드릴게요.`);
  const short = p.count < o.qty;
  const sends = o.status === "stuck" || o.status === "exchange";
  const fail = () => notify("다른 창에서 먼저 처리했어요");
  const run = (type: "resend" | "exchange" | "refund" | "ship", text: string) => {
    const id = act({ type, order: o.id });
    id ? notify(text, id) : fail();
  };
  const reached = REACHED[o.status];
  const again = o.status === "ready" && o.track.length > 1;

  return (
    <article className="detail">
      <section className="card hero">
        <div className="top">
          <div>
            <p className="eyebrow">{o.customer} 님, 주문 {o.id}</p>
            <h1 tabIndex={-1}>{headline(o, now)}</h1>
          </div>
          <Thing id={o.product} size={76} />
        </div>
        {o.note && <p className="note">{o.note}</p>}

        {sends && !short && (
          <ul className="after" aria-label="보내면 이렇게 돼요">
            <li><span>{p.name}</span><b>{p.count}개 <i aria-label="에서">→</i> {p.count - o.qty}개</b></li>
            <li><span>새로 도착할 날</span><b>{dayLabel(now, 2)}</b></li>
          </ul>
        )}
        {sends && short && <p className="warn">{p.name} 재고가 {p.count}개뿐이라 지금은 보낼 수 없어요</p>}

        {o.status === "address" && (
          <form className="fields" onSubmit={(e) => {
            e.preventDefault();
            const id = act({ type: "address", order: o.id, address });
            id ? notify(`${o.customer} 님 주소를 고쳤어요`, id) : fail();
          }}>
            <label htmlFor="address">보낼 주소</label>
            <input id="address" value={address} onChange={(e) => setAddress(e.target.value)} autoComplete="off" />
            <p className="mute">대화에 있던 새 주소를 넣어 뒀어요. 맞는지 확인해 주세요</p>
            <div className="actions"><button className="btn main" disabled={!address.trim()}>이 주소로 고치기</button>{issue && <Snooze {...{ issue, now, notify }} />}</div>
          </form>
        )}
        {!["address", "arrived", "refunded"].includes(o.status) && (
          <div className="actions">
            {o.status === "stuck" && <button type="button" className="btn main" disabled={short} onClick={() => run("resend", `${o.customer} 님에게 다시 보낼게요`)}>다시 보내기</button>}
            {o.status === "exchange" && <button type="button" className="btn main" disabled={short} onClick={() => run("exchange", `${o.customer} 님에게 새 상품을 보낼게요`)}>교환해 보내기</button>}
            {o.status === "refund" && <button type="button" className="btn main" onClick={() => run("refund", `${won(o.amount)}을 환불했어요`)}>환불하기</button>}
            {o.status === "ready" && <button type="button" className="btn main" onClick={() => run("ship", `${o.customer} 님 주문을 출고했어요`)}>출고하기</button>}
            {(o.status === "stuck" || o.status === "moving") && <button type="button" className="btn" aria-expanded={form} onClick={() => setForm(!form)}>고객에게 알리기</button>}
            {issue && <Snooze {...{ issue, now, notify }} />}
          </div>
        )}
        {form && (
          <form className="fields" onSubmit={(e) => {
            e.preventDefault();
            const id = act({ type: "notify", order: o.id, text: letter });
            if (id) notify("알린 내용을 기록했어요", id);
            setForm(false);
          }}>
            <label htmlFor="letter">이렇게 알릴까요?</label>
            <textarea id="letter" rows={3} value={letter} onChange={(e) => setLetter(e.target.value)} />
            <button className="btn soft" disabled={!letter.trim()}>알리고 기록하기</button>
          </form>
        )}
      </section>

      <section className="card">
        <h2>배송</h2>
        <ol className={`steps${o.status === "stuck" ? " bad" : ""}`} aria-label="배송 단계">
          {STEPS.map((s, i) => <li key={s} className={i <= reached && !(again && i > 0) ? "on" : ""} aria-current={i === (again ? 0 : reached) ? "step" : undefined}>{s}</li>)}
        </ol>
        {o.status === "stuck" && <p className="callout">대전 허브에서 <b>{Math.floor((now - o.track.at(-1)!.at) / HOUR)}시간</b>째 그대로예요. 보통은 9시간이면 떠나요</p>}
        <ol className="track">{[...o.track].reverse().map((t, i) => <li key={i}><span>{t.text}</span><time>{when(t.at, now)}</time></li>)}</ol>
      </section>

      <section className="card">
        <h2>주문한 상품</h2>
        <button type="button" className="item" onClick={() => go("stock", o.product)}>
          <Thing id={o.product} size={52} />
          <span><b>{p.name}</b><span className="mute">{o.qty}개, 재고 {p.count}개 남음</span></span>
          <b className="price">{won(o.amount)} <span className="chev" aria-hidden="true">›</span></b>
        </button>
        <dl><dt>받는 곳</dt><dd>{o.address}</dd><dt>고객</dt><dd>{o.customer}, {o.history}</dd><dt>상태</dt><dd>{STATUS[o.status]}</dd></dl>
      </section>
    </article>
  );
}

function Snooze({ issue, now, notify }: { issue: string; now: number; notify: Notify }) {
  const later = () => {
    const d = new Date(now);
    d.setDate(d.getDate() + 1);
    d.setHours(9, 0, 0, 0);
    const id = act({ type: "snooze", issue, until: d.getTime() });
    if (id) notify("내일 아침 9시에 다시 보여 드릴게요", id);
  };
  return <button type="button" className="btn" onClick={later}>내일 하기</button>;
}

export function StockDetail({ product: p, receipt, now, notify, issue, children }: { product: Product; receipt?: Receipt; now: number; notify: Notify; issue?: string; children?: ReactNode }) {
  const [qty, setQty] = useState(p.daily * 5);
  const ok = Number.isInteger(qty) && qty >= 20 && qty <= 500;
  const low = daysLeft(p) <= 1;
  const gap = p.incoming ? (p.incoming.at - now) / DAY - p.count / p.daily : 0;
  const missing = receipt ? receipt.expected - receipt.received : 0;
  const title = receipt
    ? `${receipt.expected}개 중에 ${receipt.received}개만 왔어요`
    : p.incoming ? `${p.incoming.qty}개가 오고 있어요` : low ? `${daysLeft(p) <= 0 ? "오늘" : "내일"}이면 다 떨어져요` : `${daysLeft(p)}일은 넉넉해요`;

  return (
    <article className="detail">
      <section className="card hero">
        <div className="top">
          <div><p className="eyebrow">{p.name}</p><h1 tabIndex={-1}>{title}</h1></div>
          <Thing id={p.id} size={76} />
        </div>
        {receipt ? (
          <>
            <ul className="after"><li><span>장부에 적힌 재고</span><b>{p.count}개 <i aria-label="에서">→</i> {p.count - missing}개</b></li></ul>
            <div className="actions">
              <button type="button" className="btn main" onClick={() => {
                const id = act({ type: "settle", receipt: receipt.id });
                id ? notify(`받은 ${receipt.received}개로 맞췄어요`, id) : notify("다른 창에서 먼저 처리했어요");
              }}>받은 {receipt.received}개로 맞추기</button>
              {issue && <Snooze {...{ issue, now, notify }} />}
            </div>
          </>
        ) : (
          <>
            <ul className="after"><li><span>지금 재고</span><b>{p.count}개</b></li><li><span>하루에 팔리는 양</span><b>{p.daily}개쯤</b></li></ul>
            {p.incoming ? (
              <p className="note">{dayLabel(now, Math.max(0, Math.round((p.incoming.at - now) / DAY)))}에 들어와요. {gap > 0.5 ? `그 전에 다 팔려서 ${Math.round(gap)}일쯤은 보낼 물건이 없어요` : "그때까지 지금 재고로 버틸 수 있어요"}</p>
            ) : (
              <form className="fields" onSubmit={(e) => {
                e.preventDefault();
                const id = act({ type: "reorder", product: p.id, qty });
                id ? notify(`${p.name} ${qty}개를 발주했어요`, id) : notify("이미 발주한 상품이에요");
              }}>
                <label htmlFor="qty">몇 개 더 살까요?</label>
                <div className="stepper">
                  <button type="button" aria-label="10개 줄이기" onClick={() => setQty(Math.max(20, (qty || 0) - 10))}>−</button>
                  <input id="qty" inputMode="numeric" value={Number.isNaN(qty) ? "" : qty} aria-describedby="qty-help" aria-invalid={!ok} onChange={(e) => setQty(parseInt(e.target.value.replace(/\D/g, ""), 10))} />
                  <button type="button" aria-label="10개 늘리기" onClick={() => setQty(Math.min(500, (qty || 0) + 10))}>+</button>
                </div>
                <p id="qty-help" className={ok ? "mute" : "warn"}>{ok ? `3일 뒤에 오고, ${Math.floor(qty / p.daily)}일쯤 팔 수 있어요` : "20개에서 500개 사이로 적어 주세요"}</p>
                <div className="actions"><button className={`btn ${low ? "main" : "soft"}`} disabled={!ok}>발주하기</button>{issue && <Snooze {...{ issue, now, notify }} />}</div>
              </form>
            )}
          </>
        )}
      </section>
      <section className="card"><h2>재고 흐름</h2><StockChart product={p} now={now} /></section>
      {children}
    </article>
  );
}

export const daysText = (p: Product) => (p.incoming ? `${p.incoming.qty}개 오는 중` : describeDays(p));
