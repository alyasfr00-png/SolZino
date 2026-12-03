const SPRITE = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<linearGradient id="sg" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#3fe0c0"/><stop offset="1" stop-color="#9b6bff"/></linearGradient>
<linearGradient id="tg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2068"/><stop offset=".4" stop-color="#1a0a38"/><stop offset="1" stop-color="#050210"/></linearGradient>
<linearGradient id="tg2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3a2890"/><stop offset=".35" stop-color="#7a62c8"/><stop offset="1" stop-color="#2a1a70"/></linearGradient>
<linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a090d0"/><stop offset="1" stop-color="#4a32a8"/></linearGradient>
<linearGradient id="tg3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b0a0e0"/><stop offset=".5" stop-color="#6a52b8"/><stop offset="1" stop-color="#2a1a68"/></linearGradient>
<radialGradient id="gl"><stop offset="0" stop-color="#180430" stop-opacity=".35"/><stop offset=".42" stop-color="#3a1078" stop-opacity=".92"/><stop offset=".72" stop-color="#1c0848" stop-opacity=".55"/><stop offset="1" stop-color="#080214" stop-opacity="0"/></radialGradient></defs>
<symbol id="sol" viewBox="0 0 24 24"><path fill="url(#sg)" d="M5 4h17l-3.5 4H1.5zM1.5 10H19l3.5 4H5zM5 16h17l-3.5 4H1.5z"/></symbol>
<symbol id="cup" viewBox="0 0 24 24"><path fill="#7a68c8" d="M7 3h10v2h3v3c0 2.2-1.6 4-3.8 4.4A5 5 0 0 1 13 15.9V18h3v3H8v-3h3v-2.1A5 5 0 0 1 7.800 12.400C5.600 12 4 10.200 4 8V5h3zm-1 4v1c0 1 .6 1.800 1.500 2.200A8 8 0 0 1 7 8V7zm12 0h-1v1a8 8 0 0 1-.5 2.200C17.400 9.800 18 9 18 8z"/></symbol>
<symbol id="crown" viewBox="0 0 24 24"><path fill="#f5c04a" d="M3 8l4.500 4L12 5l4.500 7L21 8l-2 11H5z"/></symbol>
<symbol id="star" viewBox="0 0 24 24"><path fill="#f5c04a" d="M12 2l2.900 6.300 6.900.8-5.100 4.700 1.400 6.800L12 17.200 5.900 20.600l1.400-6.800L2.200 9.100l6.900-.8z"/></symbol>
<symbol id="bolt" viewBox="0 0 24 24"><path fill="#9b7bff" d="M13 2L4 14h6l-1 8 9-12h-6z"/></symbol>
<symbol id="trophy" viewBox="0 0 280 230"><circle cx="140" cy="112" r="128" fill="url(#gl)"/>
<ellipse cx="140" cy="196" rx="148" ry="32" fill="#120428" opacity=".95" style="filter:blur(18px)"/>
<ellipse cx="140" cy="196" rx="124" ry="24" fill="rgba(124,92,255,.1)" stroke="#7c5cff" stroke-opacity=".55" stroke-width="2"/>
<ellipse cx="140" cy="196" rx="96" ry="17" fill="#0e0a28" stroke="#6a58a8" stroke-opacity=".9" stroke-width="2"/>
<ellipse cx="140" cy="192" rx="70" ry="11" fill="#16103a"/><ellipse cx="140" cy="190" rx="58" ry="8" fill="#3a2a80" opacity=".85"/>
<path d="M118 150h44l6 32h-56z" fill="#1a1030"/><path d="M98 188c0-6 10-10 42-10s42 4 42 10c0 5-12 9-42 9s-42-4-42-9z" fill="#2a1848"/>
<path d="M80 52H52c-4 38 16 62 48 70M200 52h28c4 38-16 62-48 70" fill="none" stroke="url(#tg3)" stroke-width="15" stroke-linecap="round"/><path d="M200 46c0 40-24 72-60 78" fill="none" stroke="#fff" stroke-opacity=".3" stroke-width="3" stroke-linecap="round"/>
<path d="M74 28h132v58c0 40-30 68-66 68S74 126 74 86z" fill="#2a1848"/>
<ellipse cx="140" cy="28" rx="66" ry="11" fill="#4a3878"/><ellipse cx="140" cy="30" rx="56" ry="7" fill="#2a1a60" opacity=".75"/>
<path d="M88 44h12v50c0 18 6 30 14 38-16-8-26-26-26-48z" fill="#fff" opacity=".28"/>
<path d="M112 102l-5-30 19 14 14-22 14 22 19-14-5 30z" fill="#6a58a8" opacity=".85"/><rect x="112" y="104" width="56" height="7" rx="3" fill="#6a58a8" opacity=".85"/></symbol></defs></svg>`;

export function Sprite() {
  return <div aria-hidden style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }} dangerouslySetInnerHTML={{ __html: SPRITE }} />;
}
