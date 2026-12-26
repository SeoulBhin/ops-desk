import { useCallback, useEffect, useRef, useState } from "react";
import { daysLeft, directChannel, issues, needsWork, orderChannel, PEOPLE, type PersonId, personIds, productChannel, type State, STATUS, type Status, TEAMS, teamChannel, unread, won } from "./core";
import { ago, go, href, listKeys, type Page, useMedia, useRoute, when } from "./lib";
import { act, readAt, reset, setMe, useDesk } from "./store";
import { daysText, type Notify, OrderDetail, StockDetail } from "./ui/Detail";
import { Face, Icon, Thing } from "./ui/Art";
import { Finder } from "./ui/Finder";
import { Talk } from "./ui/Talk";

const PAGES: [Page, string][] = [["todo", "처리할 일"], ["orders", "주문"], ["stock", "재고"]];

function channelTitle(channel: string, state: State, me: PersonId): { title: string; about?: string; open?: () => void } {
  const [kind, id] = [channel.slice(0, channel.indexOf(":")), channel.slice(channel.indexOf(":") + 1)];
  if (kind === "order" && state.orders[id]) return { title: `주문 ${id}`, about: state.orders[id].customer, open: () => go("orders", id) };
  if (kind === "stock") return { title: state.products[id as keyof State["products"]]?.name ?? id, about: "재고" };
  if (kind === "dm") {
    const other = id.split("+").find((p) => p !== me) as PersonId;
    return { title: PEOPLE[other]?.name ?? id, about: PEOPLE[other]?.role };
  }
  return { title: id };
}

export function App() {
  const desk = useDesk();
  const { state, now, me } = desk;
  const route = useRoute();
  const three = useMedia("(min-width: 1200px)");
  const phone = useMedia("(max-width: 759px)");
  const [finding, setFinding] = useState(false);
  const [toast, setToast] = useState<{ text: string; event?: string; key: number }>();
  const [tab, setTab] = useState<"info" | "talk">("info");
  const [group, setGroup] = useState(0);
  const main = useRef<HTMLElement>(null);
  const todo = issues(state, now);

  const notify: Notify = useCallback((text, event) => {
    setToast({ text, event, key: Date.now() });
    // 누른 버튼이 사라져도 키보드 자리를 잃지 않게 다음에 볼 제목으로 옮긴다
    if (event) setTimeout(() => (!document.activeElement || document.activeElement === document.body) && (document.querySelector<HTMLElement>(".detail h1") ?? main.current)?.focus(), 60);
  }, []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(undefined), 9000);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setFinding((v) => !v);
      }
    };
    addEventListener("keydown", h);
    return () => removeEventListener("keydown", h);
  }, []);
  useEffect(() => setTab("info"), [route.page, route.id]);
  useEffect(() => {
    document.title = `${todo.length ? `(${todo.length}) ` : ""}온담상회 운영`;
  }, [todo.length]);

  // 고른 것이 처리돼 사라지면 그 자리의 다음 일을 보여 준다
  const lastIndex = useRef(0);
  let picked = route.id;
  if (route.page === "todo") {
    const i = todo.findIndex((t) => t.id === route.id);
    if (i >= 0) lastIndex.current = i;
    else if (phone) picked = undefined;
    else picked = todo[Math.min(route.id ? lastIndex.current : 0, todo.length - 1)]?.id;
  } else if (!phone && !(picked && (route.page === "orders" ? picked in state.orders : route.page === "stock" ? picked in state.products : /^(team|dm):/.test(picked)))) {
    if (route.page === "orders") picked = Object.values(state.orders).find((o) => o.status === "stuck")?.id ?? "10486";
    if (route.page === "stock") picked = Object.values(state.products).sort((a, b) => daysLeft(a) - daysLeft(b))[0].id;
    if (route.page === "talk") picked = teamChannel("전체");
  }

  const count = (c: string) => unread(state, c, me, readAt(desk, c));
  const threads = [...new Set(state.messages.map((m) => m.channel))].filter((c) => /^(order|stock):/.test(c)).map((c) => ({ c, ...count(c) })).filter((t) => t.count);
  const talks = [...TEAMS.map(teamChannel), ...personIds.filter((p) => p !== me).map((p) => directChannel(me, p))].map((c) => ({ c, ...count(c) }));
  const talkUnread = [...threads, ...talks].reduce((n, t) => n + t.count, 0);
  const openTalk = (c: string) => (c.startsWith("order:") ? href("orders", c.slice(6)) : c.startsWith("stock:") ? href("stock", c.slice(6)) : href("talk", c));

  const talkLinks = (
    <>
      {[...threads, ...talks].map(({ c, count: n, called }) => {
        const t = channelTitle(c, state, me);
        return (
          <a key={c} href={openTalk(c)} aria-current={route.page === "talk" && picked === c ? "page" : undefined}>
            <span>{t.title}{t.about && c.startsWith("order:") ? `, ${t.about}` : ""}</span>
            {n > 0 && <span className={`count${called ? " called" : ""}`}>{n}<span className="sr">{called ? "개, 나를 부름" : "개 안 읽음"}</span></span>}
          </a>
        );
      })}
    </>
  );

  let detail: React.ReactNode, channel: string | undefined;
  const issue = todo.find((t) => t.id === picked);
  if (route.page === "todo" && issue) {
    channel = issue.channel;
    if (issue.id.startsWith("order:")) detail = <OrderDetail key={issue.id} order={state.orders[issue.id.slice(6)]} {...{ state, now, notify }} issue={issue.id} />;
    else {
      const receipt = issue.kind === "receipt" ? state.receipts[issue.id.slice(8)] : undefined;
      const p = receipt?.product ?? (issue.id.slice(6) as keyof State["products"]);
      detail = <StockDetail key={issue.id} product={state.products[p]} {...{ receipt, now, notify }} issue={issue.id} />;
    }
  } else if (route.page === "orders" && picked && state.orders[picked]) {
    channel = orderChannel(picked);
    detail = <OrderDetail key={picked} order={state.orders[picked]} {...{ state, now, notify }} />;
  } else if (route.page === "stock" && picked && picked in state.products) {
    channel = productChannel(picked);
    detail = <StockDetail key={picked} product={state.products[picked as keyof State["products"]]} {...{ now, notify }} />;
  }
  const talkCount = channel ? state.messages.filter((m) => m.channel === channel && m.by).length : 0;
  const side = channel && <Talk channel={channel} title={channel.startsWith("order:") ? "이 주문의 대화" : "이 상품의 대화"} />;
  const opened = !!detail || (route.page === "talk" && !!picked && (picked.startsWith("team:") || picked.startsWith("dm:")));
  const split = !three || route.page === "orders";

  return (
    <div className={`app${phone && opened ? " opened" : ""}`}>
      <a className="skip" href="#main" onClick={(e) => (e.preventDefault(), main.current?.focus())}>본문으로 건너뛰기</a>
      <nav className="side" aria-label="메뉴">
        <p className="shop">온담상회</p>
        <button type="button" className="find" onClick={() => setFinding(true)}><Icon name="find" /><span>찾기</span><kbd>Ctrl K</kbd></button>
        {PAGES.map(([p, name]) => (
          <a key={p} href={href(p)} aria-current={route.page === p ? "page" : undefined}><Icon name={p} /><span>{name}</span>{p === "todo" && todo.length > 0 && <span className="count">{todo.length}</span>}</a>
        ))}
        <a className="only-phone" href={href("talk")} aria-current={route.page === "talk" ? "page" : undefined}><Icon name="talk" /><span>대화</span>{talkUnread > 0 && <span className="count">{talkUnread}</span>}</a>
        <p className="group">대화</p>
        <div className="talks">{talkLinks}</div>
        <Me me={me} notify={notify} />
      </nav>

      <main ref={main} id="main" tabIndex={-1} className={`${route.page}${split ? " split" : ""}`}>
        {route.page === "todo" && <div className="column"><TodoList {...{ todo, picked, state, now }} count={count} notify={notify} />{todo.length > 0 && <Glance state={state} open={(g) => (setGroup(g), go("orders"))} />}</div>}
        {route.page === "orders" && <OrderTable {...{ state, picked, now, group, setGroup, notify }} count={count} />}
        {route.page === "stock" && <StockList {...{ state, picked }} />}
        {route.page === "talk" && phone && !opened && <section className="list"><header><h1>대화</h1></header><div className="talks big">{talkLinks}</div><Me me={me} notify={notify} /></section>}
        {route.page === "talk" && picked && opened && <div className="pane whole">{phone && <Back page="talk" />}<Talk key={picked} channel={picked} {...channelTitle(picked, state, me)} /></div>}
        {detail && (
          <div className="pane">
            {phone && <Back page={route.page} />}
            {split && (
              <div className="tabs" role="tablist" aria-label="내용과 대화">
                <button type="button" role="tab" aria-selected={tab === "info"} onClick={() => setTab("info")}>내용</button>
                <button type="button" role="tab" aria-selected={tab === "talk"} onClick={() => setTab("talk")}>대화{talkCount > 0 && ` ${talkCount}`}</button>
              </div>
            )}
            {split && tab === "talk" ? side : detail}
          </div>
        )}
        {!split && side}
      </main>

      <div className="toast" role="status">
        {toast && (
          <p key={toast.key}>{toast.text}
            {toast.event && <button type="button" onClick={() => (act({ type: "undo", target: toast.event! }), setToast({ text: "되돌렸어요", key: Date.now() }))}>되돌리기</button>}
          </p>
        )}
      </div>
      <Finder open={finding} close={() => setFinding(false)} />
    </div>
  );
}

const Back = ({ page }: { page: Page }) => <a className="back" href={href(page)}>목록으로</a>;

function Me({ me, notify }: { me: PersonId; notify: Notify }) {
  const other = personIds.find((p) => p !== me)!;
  const second = () => {
    const url = new URL(location.href);
    url.searchParams.set("as", other);
    window.open(url, "_blank", "popup,noopener,width=1240,height=820");
  };
  return (
    <div className="me">
      <label><Face who={me} size={36} /><span className="sr">내 이름</span>
        <select value={me} onChange={(e) => (setMe(e.target.value as PersonId), notify(`이제 ${PEOPLE[e.target.value as PersonId].name} 님이에요`))}>
          {personIds.map((p) => <option key={p} value={p}>{PEOPLE[p].name}, {PEOPLE[p].role}</option>)}
        </select>
      </label>
      <button type="button" className="text wide" onClick={second}>{PEOPLE[other].name} 창 하나 더 열기</button>
      <button type="button" className="text wide" onClick={() => (reset(), go("todo"), notify("처음 상태로 되돌렸어요"))}>처음 상태로</button>
    </div>
  );
}

type Count = (c: string) => { count: number; called: boolean };

function TodoList({ todo, picked, state, now, count, notify }: { todo: ReturnType<typeof issues>; picked?: string; state: State; now: number; count: Count; notify: Notify }) {
  const done = [...state.done].reverse();
  const ready = Object.values(state.orders).filter((o) => o.status === "ready").length;
  return (
    <section className="list" aria-label="처리할 일">
      <header>
        <h1>{todo.length ? <>오늘 정할 일이<br />{todo.length}개 있어요</> : "오늘 할 일을 다 했어요"}</h1>
        <div className="progress" role="img" aria-label={`${done.length + todo.length}개 중 ${done.length}개 끝냄`}><i style={{ width: `${(done.length / (done.length + todo.length || 1)) * 100}%` }} /></div>
        <p className="mute">{done.length ? `${done.length}개 끝냈어요` : "급한 것부터 모아 뒀어요"}</p>
      </header>
      <ul onKeyDown={listKeys}>
        {todo.map((t) => {
          const n = count(t.channel);
          return (
            <li key={t.id}>
              <a data-row href={href("todo", t.id)} aria-current={t.id === picked ? "true" : undefined} >
                <Thing id={t.product} size={46} />
                <span className="words"><b>{t.title}</b><span className="sub">{t.about}</span></span>
                <span className="aside">{n.count ? <span className="new">대화 {n.count}</span> : t.urgent ? <span className="hot">급해요</span> : ago(t.since, now)}</span>
              </a>
            </li>
          );
        })}
      </ul>
      {!todo.length && (
        <div className="next">
          {ready > 0 && <a className="btn main" href={href("orders")}>보낼 주문 {ready}건 보기</a>}
          <a className="btn" href={href("stock")}>재고 살펴보기</a>
        </div>
      )}
      {done.length > 0 && (
        <details className="done" open={!todo.length}>
          <summary>처리한 일 {done.length}건</summary>
          <ul>{done.map((d) => (
            <li key={d.event}><span>{d.text}</span><span className="mute">{PEOPLE[d.by].name}, {when(d.at, now)}</span>
              <button type="button" className="text" onClick={() => (act({ type: "undo", target: d.event }), notify("되돌렸어요"))}>되돌리기<span className="sr"> {d.text}</span></button></li>
          ))}</ul>
        </details>
      )}
    </section>
  );
}

/** 할 일 아래에 붙는 작은 카드 둘: 배송이 어디까지 왔는지, 다음으로 떨어질 재고 */
function Glance({ state, open }: { state: State; open: (group: number) => void }) {
  const orders = Object.values(state.orders);
  const next = Object.values(state.products).filter((p) => daysLeft(p) > 1 || p.incoming).sort((a, b) => a.count / a.daily - b.count / b.daily).slice(0, 2);
  return (
    <>
      <section className="card glance">
        <h2>배송 현황</h2>
        <div className="tally">
          {[1, 2, 3, 4].map((g) => {
            const n = orders.filter((o) => GROUPS[g][1](o.status)).length;
            return <button key={g} type="button" onClick={() => open(g)}><b className={g === 1 && n ? "warn" : ""}>{n}</b><span>{GROUPS[g][0]}</span></button>;
          })}
        </div>
      </section>
      <section className="card glance">
        <h2>다음에 채울 재고</h2>
        {next.map((p) => (
          <a key={p.id} className="item" href={href("stock", p.id)}><Thing id={p.id} size={40} /><span><b>{p.name}</b><span className="mute">{daysText(p)}</span></span><span className="chev" aria-hidden="true">›</span></a>
        ))}
      </section>
    </>
  );
}

const GROUPS: [string, (s: Status) => boolean][] = [["전체", () => true], ["확인 필요", needsWork], ["출고 준비", (s) => s === "ready"], ["배송 중", (s) => s === "moving"], ["끝남", (s) => s === "arrived" || s === "refunded"]];

function OrderTable({ state, picked, now, count, group, setGroup, notify }: { state: State; picked?: string; now: number; count: Count; group: number; setGroup: (g: number) => void; notify: Notify }) {
  const all = Object.values(state.orders).sort((a, b) => b.placedAt - a.placedAt);
  const rows = all.filter((o) => GROUPS[group][1](o.status));
  return (
    <section className="list table" aria-label="주문">
      <header><h1>주문</h1></header>
      <div className="filters" role="group" aria-label="상태로 거르기">
        {GROUPS.map(([name, test], i) => <button key={name} type="button" aria-pressed={i === group} onClick={() => setGroup(i)}>{name} <span>{all.filter((o) => test(o.status)).length}</span></button>)}
      </div>
      <div className="rows" onKeyDown={listKeys}>
        <table>
          <thead><tr><th>번호</th><th>고객</th><th>상품</th><th className="num">금액</th><th>상태</th><th>담당</th><th className="num">대화</th><th><span className="sr">바로 처리</span></th></tr></thead>
          <tbody>
            {rows.map((o) => {
              const talk = state.messages.filter((m) => m.channel === orderChannel(o.id) && m.by).length;
              return (
                <tr key={o.id} className={o.id === picked ? "on" : ""} onClick={() => go("orders", o.id)}>
                  <td className="no"><a data-row href={href("orders", o.id)} aria-current={o.id === picked ? "true" : undefined} onClick={(e) => e.stopPropagation()}>{o.id}</a></td>
                  <td className="name">{o.customer}</td>
                  <td className="what"><Thing id={o.product} size={34} />{state.products[o.product].name} {o.qty}개</td>
                  <td className="num">{won(o.amount)}</td>
                  <td className="state"><span className={`dot ${needsWork(o.status) ? "bad" : o.status === "moving" ? "go" : ""}`}>{STATUS[o.status]}</span></td>
                  <td className="owner">{PEOPLE[o.owner].name}</td>
                  <td className="num talkn">{count(orderChannel(o.id)).count ? <b className="new">새 {count(orderChannel(o.id)).count}</b> : talk || ""}</td>
                  <td className="quick">
                    {o.status === "ready" ? (
                      <button type="button" className="btn soft small" onClick={(e) => {
                        e.stopPropagation();
                        const id = act({ type: "ship", order: o.id });
                        notify(id ? `${o.customer} 님 주문을 출고했어요` : "다른 창에서 먼저 처리했어요", id);
                      }}>출고<span className="sr"> {o.customer}</span></button>
                    ) : <span className="chev" aria-hidden="true">›</span>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!rows.length && <p className="empty">지금은 {GROUPS[group][0]} 주문이 없어요</p>}
      </div>
      <p className="sr">{when(now, now)} 기준</p>
    </section>
  );
}

function StockList({ state, picked }: { state: State; picked?: string }) {
  const list = Object.values(state.products).sort((a, b) => a.count / a.daily - b.count / b.daily);
  const max = 20;
  return (
    <section className="list" aria-label="재고">
      <header><h1>재고</h1><p className="mute">먼저 떨어질 것부터예요</p></header>
      <ul onKeyDown={listKeys}>
        {list.map((p) => (
          <li key={p.id}>
            <a data-row href={href("stock", p.id)} aria-current={p.id === picked ? "true" : undefined} className={daysLeft(p) <= 1 && !p.incoming ? "low" : ""}>
              <Thing id={p.id} size={46} />
              <span className="words"><b>{p.name}</b><span className="sub">{daysText(p)}</span></span>
              <span className="aside"><b>{p.count}개</b></span>
              <span className="bar" aria-hidden="true"><i style={{ width: `${Math.min(100, (p.count / p.daily / max) * 100)}%` }} /></span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
