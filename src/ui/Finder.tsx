import { useEffect, useMemo, useRef, useState } from "react";
import { directChannel, orderChannel, PEOPLE, personIds, productChannel, STATUS, TEAMS, teamChannel } from "../core";
import { go } from "../lib";
import { useDesk } from "../store";

export function Finder({ open, close }: { open: boolean; close: () => void }) {
  const { state, me } = useDesk();
  const box = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (open && !box.current?.open) {
      setQ("");
      setAt(0);
      box.current?.showModal();
    } else if (!open) box.current?.close();
  }, [open]);

  const all = useMemo(() => [
    ...Object.values(state.orders).sort((a, b) => b.placedAt - a.placedAt).map((o) => ({ key: orderChannel(o.id), name: `${o.customer}, 주문 ${o.id}`, more: STATUS[o.status], find: `${o.id} ${o.customer} ${state.products[o.product].name} ${STATUS[o.status]}`, run: () => go("orders", o.id) })),
    ...Object.values(state.products).map((p) => ({ key: productChannel(p.id), name: p.name, more: `재고 ${p.count}개`, find: `${p.name} 재고`, run: () => go("stock", p.id) })),
    ...TEAMS.map((t) => ({ key: teamChannel(t), name: t, more: "대화", find: `${t} 대화`, run: () => go("talk", teamChannel(t)) })),
    ...personIds.filter((p) => p !== me).map((p) => ({ key: p, name: PEOPLE[p].name, more: `대화, ${PEOPLE[p].role}`, find: `${PEOPLE[p].name} ${PEOPLE[p].role} 대화`, run: () => go("talk", directChannel(me, p)) })),
  ], [state, me]);
  const words = q.trim().split(/\s+/).filter(Boolean);
  const found = all.filter((i) => words.every((w) => i.find.replaceAll(" ", "").includes(w))).slice(0, 8);
  const now = Math.min(at, found.length - 1);
  const pick = (i: number) => (found[i]?.run(), close());

  return (
    <dialog ref={box} className="finder" aria-label="찾기" onClose={close} onClick={(e) => e.target === box.current && close()}>
      <input
        value={q} placeholder="주문 번호, 이름, 상품" aria-label="찾을 말" autoFocus role="combobox" aria-expanded aria-controls="found" aria-activedescendant={found.length ? `found-${now}` : undefined}
        onChange={(e) => (setQ(e.target.value), setAt(0))}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || !found.length) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setAt((now + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length);
          } else if (e.key === "Enter") e.preventDefault(), pick(now);
        }}
      />
      <ul id="found" role="listbox" aria-label="찾은 것">
        {found.map((i, n) => <li key={i.key} id={`found-${n}`} role="option" aria-selected={n === now} onPointerMove={() => setAt(n)} onClick={() => pick(n)}>{i.name}<span className="mute">{i.more}</span></li>)}
      </ul>
      {!found.length && <p className="empty">"{q}"에 맞는 게 없어요</p>}
    </dialog>
  );
}
