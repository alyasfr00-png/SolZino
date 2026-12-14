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
<ellipse cx="140" cy="203" rx="132" ry="17" fill="rgba(124,92,255,.14)" stroke="#8f6bff" stroke-opacity=".75" stroke-width="3"/>
<ellipse cx="140" cy="203" rx="102" ry="12" fill="#0e0626" stroke="#7a5cf0" stroke-opacity=".85" stroke-width="2.500"/>
<ellipse cx="140" cy="203" rx="72" ry="8" fill="#1a0e46" stroke="#5a3cc8" stroke-opacity=".7" stroke-width="2"/>
<path d="M68 44H46C36 44 33 52 36 62C42 86 60 100 90 108M212 44H234C244 44 247 52 244 62C238 86 220 100 190 108" fill="none" stroke="#12062c" stroke-width="21" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M68 44H46C36 44 33 52 36 62C42 86 60 100 90 108M212 44H234C244 44 247 52 244 62C238 86 220 100 190 108" fill="none" stroke="url(#th)" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/>
<path d="M121 134H159C157 150 161 161 170 171H110C119 161 123 150 121 134Z" fill="#4c31b4" stroke="#12062c" stroke-width="5" stroke-linejoin="round"/>
<path d="M78 191C78 179 102 172 118 170H162C178 172 202 179 202 191C202 199 176 203 140 203C104 203 78 199 78 191Z" fill="url(#tf)" stroke="#12062c" stroke-width="5" stroke-linejoin="round"/>
<path d="M88 188C108 194 172 194 192 188" fill="none" stroke="#a48bff" stroke-opacity=".5" stroke-width="2.500" stroke-linecap="round"/>
<path d="M140 146l5 6-5 6-5-6z" fill="#cdbfff"/>
<path d="M60 26H220V70C220 114 188 140 140 140C92 140 60 114 60 70Z" fill="url(#tb)" stroke="#12062c" stroke-width="6" stroke-linejoin="round"/>
<path d="M140 26H220V70C220 114 188 140 140 140Z" fill="#1a0c4a" opacity=".28"/>
<path d="M72 38h13v32c0 20 8 36 22 48-24-8-35-27-35-52z" fill="#fff" opacity=".22"/>
<ellipse cx="140" cy="26" rx="80" ry="12" fill="#7a5cf0" stroke="#12062c" stroke-width="5"/>
<ellipse cx="140" cy="27" rx="69" ry="7.500" fill="#2a1670" stroke="#b7a2ff" stroke-opacity=".6" stroke-width="2"/>
<path d="M111 90L107 58L125 71L140 48L155 71L173 58L169 90Z" fill="#e1d8ff" stroke="#b7a2ff" stroke-width="2" stroke-linejoin="round"/><rect x="110" y="97" width="60" height="7" rx="3.500" fill="#e1d8ff"/>
<path d="M26 24L28.8 31.2 36 34L28.8 36.8 26 44L23.2 36.8 16 34L23.2 31.2zM254 24L256.8 31.2 264 34L256.8 36.8 254 44L251.2 36.8 244 34L251.2 31.2zM30 144L31.7 148.3 36 150L31.7 151.7 30 156L28.3 151.7 24 150L28.3 148.3zM250 144L251.7 148.3 256 150L251.7 151.7 250 156L248.3 151.7 244 150L248.3 148.3z" fill="#b9a4ff"/></symbol></defs></svg>`;

export function Sprite() {
  return <div aria-hidden style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }} dangerouslySetInnerHTML={{ __html: SPRITE }} />;
}
