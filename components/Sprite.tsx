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
<symbol id="trophy" viewBox="0 0 280 230"><defs>
<linearGradient id="tb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8d70f2"/><stop offset=".55" stop-color="#6a49d8"/><stop offset="1" stop-color="#432a9e"/></linearGradient>
<linearGradient id="th" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9a80ff"/><stop offset="1" stop-color="#5a3cc8"/></linearGradient>
<linearGradient id="tf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6a49d8"/><stop offset="1" stop-color="#341f80"/></linearGradient></defs>
<circle cx="140" cy="112" r="128" fill="url(#gl)"/>
<ellipse cx="140" cy="197" rx="122" ry="16" fill="rgba(124,92,255,.14)" stroke="#8f6bff" stroke-opacity=".75" stroke-width="3"/>
<ellipse cx="140" cy="197" rx="94" ry="11.500" fill="#0e0626" stroke="#7a5cf0" stroke-opacity=".85" stroke-width="2.500"/>
<ellipse cx="140" cy="197" rx="64" ry="7" fill="#1a0e46" stroke="#5a3cc8" stroke-opacity=".7" stroke-width="2"/>
<path d="M84 38H64C56 38 54 44 56 52C60 74 72 88 96 98M196 38H216C224 38 226 44 224 52C220 74 208 88 184 98" fill="none" stroke="#12062c" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M84 38H64C56 38 54 44 56 52C60 74 72 88 96 98M196 38H216C224 38 226 44 224 52C220 74 208 88 184 98" fill="none" stroke="url(#th)" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M128 128H152C151 146 154 158 158 168H122C126 158 129 146 128 128Z" fill="#4c31b4" stroke="#12062c" stroke-width="4" stroke-linejoin="round"/>
<path d="M96 187C96 177 112 171 124 169H156C168 171 184 177 184 187C184 193 164 197 140 197C116 197 96 193 96 187Z" fill="url(#tf)" stroke="#12062c" stroke-width="4" stroke-linejoin="round"/>
<path d="M140 143l4 5-4 5-4-5z" fill="#cdbfff"/>
<path d="M82 24H198V66C198 104 174 130 140 130C106 130 82 104 82 66Z" fill="url(#tb)" stroke="#12062c" stroke-width="5" stroke-linejoin="round"/>
<path d="M140 24H198V66C198 104 174 130 140 130Z" fill="#1a0c4a" opacity=".28"/>
<path d="M92 34h10v30c0 18 7 32 18 42-18-7-28-22-28-42z" fill="#fff" opacity=".2"/>
<ellipse cx="140" cy="24" rx="58" ry="9" fill="#7a5cf0" stroke="#12062c" stroke-width="4"/>
<ellipse cx="140" cy="25" rx="49" ry="5.500" fill="#2a1670" stroke="#b7a2ff" stroke-opacity=".55" stroke-width="1.500"/>
<path d="M121 78L118 56L130 65L140 50L150 65L162 56L159 78Z" fill="#e1d8ff"/><rect x="118" y="83" width="44" height="5" rx="2.500" fill="#e1d8ff"/>
<path d="M40 55L43.1 62.9 51 66L43.1 69.1 40 77L36.9 69.1 29 66L36.9 62.9zM240 55L243.1 62.9 251 66L243.1 69.1 240 77L236.9 69.1 229 66L236.9 62.9zM56 118L57.7 122.3 62 124L57.7 125.7 56 130L54.3 125.7 50 124L54.3 122.3zM224 118L225.7 122.3 230 124L225.7 125.7 224 130L222.3 125.7 218 124L222.3 122.3z" fill="#b9a4ff"/></symbol></defs></svg>`;

export function Sprite() {
  return <div aria-hidden style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }} dangerouslySetInnerHTML={{ __html: SPRITE }} />;
}
