// 상품 그림과 직원 얼굴, 메뉴 아이콘. 전부 코드로 그린다.
import type { ReactNode } from "react";
import type { PersonId, ProductId } from "../core";
import type { Page } from "../lib";

const PRODUCT: Record<ProductId, { back: string; art: ReactNode }> = {
  bottle: { back: "#dcefff", art: <>
    <rect x="25" y="9" width="14" height="8" rx="2.5" fill="#c08a5a" />
    <path d="M26 17h12v5c0 3 7 5 7 12v16a6 6 0 0 1-6 6H25a6 6 0 0 1-6-6V34c0-7 7-9 7-12z" fill="#fff" opacity=".85" />
    <path d="M19 37h26v13a6 6 0 0 1-6 6H25a6 6 0 0 1-6-6z" fill="#6bb8f2" />
    <path d="M24 33v15" stroke="#fff" strokeWidth="3" strokeLinecap="round" /></> },
  apron: { back: "#fbeedd", art: <>
    <path d="M24 20c0-14 16-14 16 0" fill="none" stroke="#a9835a" strokeWidth="3" />
    <path d="M23 18h18l3 14 6 3v18a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4V35l6-3z" fill="#e2c39a" />
    <path d="M23 40h18v7a4 4 0 0 1-4 4H27a4 4 0 0 1-4-4z" fill="#c9a272" />
    <path d="M14 36l-6-3M50 36l6-3" stroke="#a9835a" strokeWidth="3" strokeLinecap="round" /></> },
  mug: { back: "#ffe6e0", art: <>
    <path d="M43 27h4a8 8 0 0 1 0 16h-4" fill="none" stroke="#e8745a" strokeWidth="5" />
    <path d="M15 21h30v24a9 9 0 0 1-9 9H24a9 9 0 0 1-9-9z" fill="#f08c74" />
    <ellipse cx="30" cy="21" rx="15" ry="4.5" fill="#7a4433" />
    <path d="M25 13c-3-3 2-4 0-7M34 13c-3-3 2-4 0-7" fill="none" stroke="#e9b7a9" strokeWidth="2.5" strokeLinecap="round" /></> },
  board: { back: "#eaf1dc", art: <>
    <path d="M27 6h10a4 4 0 0 1 4 4v8h2a7 7 0 0 1 7 7v26a7 7 0 0 1-7 7H21a7 7 0 0 1-7-7V25a7 7 0 0 1 7-7h2v-8a4 4 0 0 1 4-4z" fill="#d39a5f" />
    <circle cx="32" cy="12" r="2.8" fill="#eaf1dc" />
    <path d="M21 29c7 3 14-3 22 0M21 38c7 3 14-3 22 0M21 47c7 3 14-3 22 0" fill="none" stroke="#b97e44" strokeWidth="2.2" strokeLinecap="round" /></> },
  cutlery: { back: "#e8e6f7", art: <>
    <path d="M18 9v11a6 6 0 0 0 12 0V9M24 9v46" fill="none" stroke="#7d80a8" strokeWidth="4" strokeLinecap="round" />
    <path d="M42 9c8 4 8 20 0 24V9z" fill="#9da0c4" />
    <path d="M42 9v46" stroke="#7d80a8" strokeWidth="4" strokeLinecap="round" /></> },
};
export const Thing = ({ id, size = 48 }: { id: ProductId; size?: number }) => (
  <svg className="thing" width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" style={{ background: PRODUCT[id].back, borderRadius: size * 0.28 }}>{PRODUCT[id].art}</svg>
);

const FACE: Record<PersonId, { back: string; hair: string; top: string; art: ReactNode }> = {
  minji: { back: "#cfe0ff", hair: "#3d2b24", top: "#4f7be0", art: <path d="M10 25C7 8 33 8 30 25l-1 6h-3V20c-5 0-9-2-11-4-1 3-1 9-1 15h-3z" fill="#3d2b24" /> },
  dohyun: { back: "#ffe0bd", hair: "#26211e", top: "#3f4a57", art: <path d="M11 20c-1-13 19-13 18 0-3-1-4-4-5-5-3 2-8 2-11 1-1 1-1 3-2 4z" fill="#26211e" /> },
  seoyeon: { back: "#c9efdd", hair: "#7a4a2c", top: "#e8745a", art: <><circle cx="20" cy="7" r="4.5" fill="#7a4a2c" /><path d="M11 21C9 7 31 7 29 21c-2-5-5-7-9-7s-7 2-9 7z" fill="#7a4a2c" /></> },
};
export const Face = ({ who, size = 32 }: { who: PersonId; size?: number }) => {
  const f = FACE[who];
  return (
    <svg className="face" width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" style={{ background: f.back }}>
      <path d="M6 42c0-9 6-12 14-12s14 3 14 12z" fill={f.top} /><path d="M17 25h6v6a3 3 0 0 1-6 0z" fill="#eebf9f" />
      <circle cx="20" cy="20" r="8.6" fill="#fad3b7" />{f.art}
      <circle cx="17" cy="21" r="1" fill="#3a2a22" /><circle cx="23" cy="21" r="1" fill="#3a2a22" /><path d="M17.8 24.4c1.3 1.3 3.1 1.3 4.4 0" fill="none" stroke="#b5654b" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  );
};

const ICON: Record<Page | "find", ReactNode> = {
  todo: <path fillRule="evenodd" d="M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4zm9.8 6.7a1.1 1.1 0 0 0-1.6-1.5L10.8 13l-2-2a1.1 1.1 0 0 0-1.6 1.6l2.9 2.8a1.1 1.1 0 0 0 1.6 0z" />,
  orders: <path fillRule="evenodd" d="M8 7a4 4 0 0 1 8 0h2.2a2 2 0 0 1 2 1.8l.9 9.9A2.1 2.1 0 0 1 19 21H5a2.1 2.1 0 0 1-2.1-2.3l.9-9.9a2 2 0 0 1 2-1.8zm2 0h4a2 2 0 0 0-4 0z" />,
  stock: <path d="M11 2.6a2 2 0 0 1 2 0l7 3.9-8 4.4-8-4.4zM3.2 8.2l7.9 4.4v8.8l-6.9-3.8a2 2 0 0 1-1-1.8zM20.8 8.2l-7.9 4.4v8.8l6.9-3.8a2 2 0 0 0 1-1.8z" />,
  talk: <path d="M12 3c5.5 0 9.5 3.6 9.5 8.2s-4 8.2-9.5 8.2c-.9 0-1.8-.1-2.6-.3L5 21.3a.8.8 0 0 1-1.1-.9l.7-3.2a7.7 7.7 0 0 1-2.1-6C2.500 6.600 6.500 3 12 3z" />,
  find: <path fillRule="evenodd" d="M10.500 3a7.500 7.500 0 0 1 6 12l3.700 3.600a1.200 1.200 0 0 1-1.700 1.700L14.900 16.600A7.500 7.500 0 1 1 10.500 3zm0 2.400a5.100 5.100 0 1 0 0 10.200 5.100 5.100 0 0 0 0-10.200z" />,
};
export const Icon = ({ name }: { name: Page | "find" }) => <svg className="icon" width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{ICON[name]}</svg>;
