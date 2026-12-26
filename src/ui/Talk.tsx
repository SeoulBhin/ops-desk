import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { mentions, PEOPLE, type PersonId, personIds, type State } from "../core";
import { go, when } from "../lib";
import { Face } from "./Art";
import { act, markRead, sendTyping, useDesk } from "../store";

/** @이름은 강조하고, 있는 주문 번호는 누를 수 있게 만든다 */
function Rich({ text, state }: { text: string; state: State }) {
  const names = personIds.map((id) => `@${PEOPLE[id].name}`).join("|");
  return text.split(new RegExp(`(${names}|(?<!\\d)1\\d{4}(?!\\d))`)).map((part, i) => {
    if (part.startsWith("@") && i % 2) return <b key={i} className="at">{part}</b>;
    if (i % 2 && state.orders[part]) return <button key={i} type="button" className="ref" onClick={() => go("orders", part)}>{part}</button>;
    return part;
  });
}

export function Talk({ channel, title, about }: { channel: string; title: string; about?: string }) {
  const desk = useDesk();
  const { state, me, now } = desk;
  const list = state.messages.filter((m) => m.channel === channel);
  const closed = !!state.closed[channel];
  const canClose = !channel.startsWith("team:") && !channel.startsWith("dm:") && list.some((m) => m.by);
  const typing = desk.typing[channel];
  const box = useRef<HTMLDivElement>(null);
  const last = list.at(-1)?.at ?? 0;

  useLayoutEffect(() => {
    if (box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [channel, list.length, typing]);

  useEffect(() => {
    const seen = () => document.visibilityState === "visible" && last && markRead(channel, last);
    seen();
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, [channel, last, me]);

  return (
    <section className="talk" aria-label={title}>
      <header>
        <div>
          <h2>{title}</h2>
          {about && <p className="mute">{about}</p>}
        </div>
        {canClose && (
          <button type="button" className="text" onClick={() => act({ type: "close", channel, closed: !closed })}>
            {closed ? "다시 열기" : "마무리"}
          </button>
        )}
      </header>
      <div className="lines" ref={box} role="log" aria-live="polite" tabIndex={0} aria-label="대화 내용">
        {list.length === 0 && <p className="empty">아직 대화가 없어요. 여기에 남기면 이 일과 함께 보관돼요</p>}
        {list.map((m, i) => {
          if (!m.by) return <p key={m.id} className="system">{m.text} <time>{when(m.at, now)}</time></p>;
          const prev = list[i - 1];
          const same = prev?.by === m.by && m.at - prev.at < 5 * 60_000;
          return (
            <div key={m.id} className={`line${same ? " same" : ""}${m.by === me ? " mine" : ""}${m.by !== me && mentions(m.text, me) ? " called" : ""}`}>
              {!same && m.by !== me && <Face who={m.by} />}
              <div>
                {!same && <p className="who">{m.by !== me ? <b>{PEOPLE[m.by].name}</b> : <span className="sr">나</span>} <time>{when(m.at, now)}</time></p>}
                <p className="bubble"><Rich text={m.text} state={state} /></p>
              </div>
            </div>
          );
        })}
        {typing && typing !== me && <p className="typing">{PEOPLE[typing].name} 님이 쓰고 있어요</p>}
      </div>
      <Composer key={channel} channel={channel} me={me} />
    </section>
  );
}

function Composer({ channel, me }: { channel: string; me: PersonId }) {
  const [text, setText] = useState("");
  const [pick, setPick] = useState(0);
  const area = useRef<HTMLTextAreaElement>(null);
  const [caret, setCaret] = useState(0);
  const [hidden, setHidden] = useState(false);
  const query = text.slice(0, caret).match(/(?:^|\s)@([가-힣]*)$/)?.[1];
  const people = query === undefined || hidden ? [] : personIds.filter((p) => p !== me && PEOPLE[p].name.includes(query));
  const chosen = people[Math.min(pick, people.length - 1)];

  useLayoutEffect(() => {
    const a = area.current;
    if (!a) return;
    a.style.height = "auto";
    a.style.height = `${Math.min(a.scrollHeight, 140)}px`;
  }, [text]);

  const put = (who: PersonId) => {
    const before = text.slice(0, caret).replace(/@[가-힣]*$/, `@${PEOPLE[who].name} `);
    setText(before + text.slice(caret));
    setCaret(before.length);
    requestAnimationFrame(() => {
      area.current?.focus();
      area.current?.setSelectionRange(before.length, before.length);
    });
  };
  const send = () => {
    if (!text.trim()) return;
    act({ type: "say", channel, text });
    sendTyping(channel, false);
    setText("");
    setCaret(0);
  };

  return (
    <form className="composer" onSubmit={(e) => (e.preventDefault(), send())}>
      {people.length > 0 && (
        <ul className="picker" role="listbox" id="people" aria-label="부를 사람">
          {people.map((p) => (
            <li key={p} id={`pick-${p}`} role="option" aria-selected={p === chosen} onMouseDown={(e) => (e.preventDefault(), put(p))}>
              <Face who={p} />{PEOPLE[p].name}<span className="mute">{PEOPLE[p].role}</span>
            </li>
          ))}
        </ul>
      )}
      <textarea
        ref={area} rows={1} value={text} placeholder="메시지 보내기, @로 부르기" aria-label="메시지"
        role="combobox" aria-expanded={people.length > 0} aria-controls="people" aria-activedescendant={people.length ? `pick-${chosen}` : undefined}
        onChange={(e) => {
          setText(e.target.value);
          setCaret(e.target.selectionStart);
          setPick(0);
          setHidden(false);
          sendTyping(channel, !!e.target.value);
        }}
        onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return; // 한글 조합 중 Enter 가 두 번 보내지 않게
          if (people.length) {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setPick((pick + (e.key === "ArrowDown" ? 1 : people.length - 1)) % people.length);
              return;
            }
            if (e.key === "Enter" || e.key === "Tab") return e.preventDefault(), put(chosen);
            if (e.key === "Escape") return e.stopPropagation(), setHidden(true);
          }
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            send();
          }
        }}
      />
      <button type="submit" className="send" disabled={!text.trim()}>보내기</button>
    </form>
  );
}
