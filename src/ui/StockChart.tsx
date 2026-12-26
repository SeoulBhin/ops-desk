import { useLayoutEffect, useRef, useState } from "react";
import { type Product, stockLine } from "../core";
import { dayLabel } from "../lib";

const H = 220, TOP = 28, BOTTOM = 26, LEFT = 34, RIGHT = 12;

export function StockChart({ product, now }: { product: Product; now: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(560);
  const [hover, setHover] = useState<number>();
  useLayoutEffect(() => {
    const o = new ResizeObserver(([e]) => setW(Math.max(240, e.contentRect.width)));
    o.observe(box.current!);
    return () => o.disconnect();
  }, []);

  const { past, future, empty, arrives } = stockLine(product, now);
  const first = past[0].day, last = future.at(-1)!.day;
  const max = Math.max(...past.map((p) => p.count), ...future.map((p) => p.count));
  const step = [5, 10, 20, 25, 50, 100, 200].find((s) => max / s <= 4) ?? 500;
  const top = Math.ceil(max / step) * step;
  const x = (d: number) => LEFT + ((d - first) / (last - first)) * (w - LEFT - RIGHT);
  const y = (n: number) => TOP + (1 - n / top) * (H - TOP - BOTTOM);
  const path = (list: { day: number; count: number }[]) => list.map((p) => `${x(p.day).toFixed(1)},${y(p.count).toFixed(1)}`).join(" ");
  // 다 떨어진 뒤 0으로 이어지는 구간은 그리지 않는다
  const guess = empty === undefined ? [future] : [future.filter((p) => p.day <= empty), arrives && arrives.day >= empty ? future.filter((p) => p.day >= arrives.day) : []];
  const tight = empty !== undefined && x(empty) + 120 > w;
  // 날짜마다 한 값: 입고가 있는 날은 들어온 뒤의 값
  const days = new Map([...past, ...future.filter((p) => Number.isInteger(p.day))].map((p) => [p.day, p.count]));
  const at = hover === undefined ? undefined : days.get(hover);
  const ticks = w < 420 ? [first, 0, last] : [first, -7, 0, last];
  const near = (e: React.PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    const d = Math.round(((e.clientX - r.left - LEFT) / (w - LEFT - RIGHT)) * (last - first) + first);
    setHover(Math.min(last, Math.max(first, d)));
  };
  const emptyDay = empty === undefined ? undefined : Math.floor(empty);
  const summary = `${product.name} 재고. 지금 ${product.count}개. ${emptyDay === undefined ? "앞으로 8일 안에는 떨어지지 않음" : `${dayLabel(now, emptyDay)}에 떨어질 예상`}${arrives ? `. ${dayLabel(now, arrives.day)}에 ${arrives.qty}개 입고` : ""}`;

  return (
    <figure className="chart" ref={box}>
      <svg width={w} height={H} role="img" aria-label={summary} onPointerMove={near} onPointerDown={near} onPointerLeave={() => setHover(undefined)}>
        {Array.from({ length: top / step + 1 }, (_, i) => i * step).map((v) => (
          <g key={v}>
            <line x1={LEFT} x2={w - RIGHT} y1={y(v)} y2={y(v)} className={v ? "grid" : "axis"} />
            <text x={LEFT - 8} y={y(v) + 4} textAnchor="end">{v}</text>
          </g>
        ))}
        {ticks.map((d) => <text key={d} x={x(d)} y={H - 6} textAnchor={d === first ? "start" : d === last ? "end" : "middle"}>{dayLabel(now, d)}</text>)}
        <polyline points={path(past)} className="real" />
        {guess.map((part, i) => <polyline key={i} points={path(part)} className="guess" />)}
        <circle cx={x(0)} cy={y(product.count)} r="4.5" className="dot" />
        {empty !== undefined && <circle cx={x(empty)} cy={y(0)} r="4.5" className="dot bad" />}
        {empty !== undefined && !(arrives && arrives.day >= empty) && <text x={tight ? w - RIGHT : x(empty) + 9} y={y(0) - (tight ? 30 : 9)} textAnchor={tight ? "end" : "start"} className="strong">{dayLabel(now, emptyDay!)}에 떨어져요</text>}
        {arrives && days.has(arrives.day) && <text x={x(arrives.day) + 6} y={y(days.get(arrives.day)!) - 8} className="strong">{arrives.qty}개 들어와요</text>}
        {hover !== undefined && at !== undefined && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={TOP} y2={y(0)} className="cross" />
            <circle cx={x(hover)} cy={y(at)} r="4.5" className="dot" />
          </g>
        )}
      </svg>
      {hover !== undefined && at !== undefined && (
        <div className="tip" style={{ left: Math.min(w - 118, Math.max(0, x(hover) - 55)) }}>
          <b>{Math.round(at)}개</b> <span>{dayLabel(now, hover)}{hover > 0 && " 예상"}</span>
        </div>
      )}
      <figcaption>
        <span className="key real">실제</span><span className="key guess">지금 속도로 팔릴 때</span>
        <details>
          <summary>표로 보기</summary>
          <div className="scroll" tabIndex={0} role="region" aria-label="날짜별 재고">
            <table><thead><tr><th>날짜</th><th>재고</th></tr></thead><tbody>
              {[...days].map(([d, n]) => <tr key={d}><td>{dayLabel(now, d)}{d > 0 && " 예상"}</td><td>{Math.round(n)}개</td></tr>)}
            </tbody></table>
          </div>
        </details>
      </figcaption>
    </figure>
  );
}
