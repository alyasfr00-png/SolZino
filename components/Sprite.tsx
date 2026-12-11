const SPRITE = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<linearGradient id="sg" gradientUnits="userSpaceOnUse" x1="360.9" y1="351.5" x2="141.2" y2="-69.3"><stop offset="0" stop-color="#00ffa3"/><stop offset="1" stop-color="#dc1fff"/></linearGradient>
<linearGradient id="gd" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#6b3d0a"/><stop offset=".2" stop-color="#d9992a"/><stop offset=".38" stop-color="#fff0b3"/><stop offset=".55" stop-color="#e2a437"/><stop offset=".82" stop-color="#8a5412"/><stop offset="1" stop-color="#4f2d08"/></linearGradient>
<linearGradient id="gv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9a0"/><stop offset=".5" stop-color="#d99a2b"/><stop offset="1" stop-color="#7a4710"/></linearGradient>
<linearGradient id="gm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b2680"/><stop offset="1" stop-color="#150c34"/></linearGradient>
<linearGradient id="tg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2068"/><stop offset=".4" stop-color="#1a0a38"/><stop offset="1" stop-color="#050210"/></linearGradient>
<linearGradient id="tg2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3a2890"/><stop offset=".35" stop-color="#7a62c8"/><stop offset="1" stop-color="#2a1a70"/></linearGradient>
<linearGradient id="lg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#a090d0"/><stop offset="1" stop-color="#4a32a8"/></linearGradient>
<linearGradient id="tg3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b0a0e0"/><stop offset=".5" stop-color="#6a52b8"/><stop offset="1" stop-color="#2a1a68"/></linearGradient>
<radialGradient id="gl"><stop offset="0" stop-color="#180430" stop-opacity=".35"/><stop offset=".42" stop-color="#3a1078" stop-opacity=".92"/><stop offset=".72" stop-color="#1c0848" stop-opacity=".55"/><stop offset="1" stop-color="#080214" stop-opacity="0"/></radialGradient></defs>
<symbol id="sol" viewBox="0 0 398 312"><path fill="url(#sg)" d="M64.6 237.9c2.4-2.4 5.7-3.8 9.2-3.8h317.4c5.8 0 8.7 7 4.6 11.1l-62.7 62.7c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1l62.7-62.7zM64.6 3.8C67.1 1.4 70.4 0 73.8 0h317.4c5.8 0 8.7 7 4.6 11.1l-62.7 62.7c-2.4 2.4-5.7 3.8-9.2 3.8H6.5c-5.8 0-8.7-7-4.6-11.1L64.6 3.8zM333.1 120.1c-2.4-2.4-5.7-3.8-9.2-3.8H6.5c-5.8 0-8.7 7-4.6 11.1l62.7 62.7c2.4 2.4 5.7 3.8 9.2 3.8h317.4c5.8 0 8.7-7 4.6-11.1l-62.7-62.7z"/></symbol>
<symbol id="cup" viewBox="0 0 24 24"><path d="M6.5 5.5H4c0 3.200 1.400 5 3.600 5.400M17.500 5.500H20c0 3.200-1.400 5-3.600 5.400" fill="none" stroke="#c98a22" stroke-width="1.700" stroke-linecap="round"/><path fill="url(#gd)" d="M6 3h12v5.200c0 3.700-2.400 6.200-6 6.200S6 11.900 6 8.200z"/><path fill="#fff" opacity=".4" d="M7.600 4.200h1.500v4c0 1.800.6 3 1.600 3.800-1.900-.6-3.100-2.200-3.100-4.500z"/><path fill="url(#gv)" d="M10.800 14h2.400l.6 3.300h-3.600z"/><rect x="7.500" y="17.300" width="9" height="3.200" rx="1" fill="url(#gd)"/><rect x="9" y="18.300" width="6" height="1.200" rx=".6" fill="#4a2a08" opacity=".6"/></symbol>
<symbol id="crown" viewBox="0 0 24 24"><path fill="#f5c04a" d="M3 8l4.500 4L12 5l4.500 7L21 8l-2 11H5z"/></symbol>
<symbol id="star" viewBox="0 0 24 24"><path fill="#f5c04a" d="M12 2l2.900 6.300 6.900.8-5.100 4.700 1.400 6.800L12 17.200 5.900 20.600l1.400-6.800L2.200 9.100l6.900-.8z"/></symbol>
<symbol id="bolt" viewBox="0 0 24 24"><path fill="#9b7bff" d="M13 2L4 14h6l-1 8 9-12h-6z"/></symbol>
<symbol id="trophy" viewBox="0 0 280 230"><circle cx="140" cy="112" r="128" fill="url(#gl)"/>
<ellipse cx="140" cy="196" rx="148" ry="32" fill="#120428" opacity=".95" style="filter:blur(18px)"/>
<ellipse cx="140" cy="196" rx="124" ry="24" fill="rgba(124,92,255,.1)" stroke="#7c5cff" stroke-opacity=".55" stroke-width="2"/>
<ellipse cx="140" cy="196" rx="96" ry="17" fill="#0e0a28" stroke="#6a58a8" stroke-opacity=".9" stroke-width="2"/>
<ellipse cx="140" cy="192" rx="70" ry="11" fill="#16103a"/>
<path d="M82 176h116v13c0 5-4 8-9 8H91c-5 0-9-3-9-8z" fill="url(#gm)"/><path d="M82 176h116" stroke="#8d78e0" stroke-opacity=".7" stroke-width="1.500"/><path d="M84 189h112" stroke="#000" stroke-opacity=".35"/>
<rect x="103" y="180" width="74" height="10" rx="2" fill="url(#gd)"/><path d="M110 185h60" stroke="#4a2a08" stroke-opacity=".55" stroke-width="2" stroke-dasharray="6 3"/>
<path d="M97 163h86l5 13H92z" fill="url(#gd)"/><path d="M97 163h86" stroke="#fff3c4" stroke-opacity=".8" stroke-width="1.500"/>
<path d="M126 124h28c1 16 5 30 9 39h-46c4-9 8-23 9-39z" fill="url(#gd)"/><path d="M133 126c-1 16-4 28-8 37" stroke="#fff" stroke-opacity=".35" stroke-width="2" fill="none"/>
<ellipse cx="140" cy="138" rx="19" ry="7" fill="url(#gd)"/><path d="M121 138c4 5 34 5 38 0" fill="none" stroke="#4a2a08" stroke-opacity=".5" stroke-width="1.500"/><ellipse cx="140" cy="135.500" rx="14" ry="3" fill="#fff" opacity=".3"/>
<path d="M80 46C38 40 30 100 100 122M200 46c42-6 50 54-20 76" fill="none" stroke="#5b330a" stroke-width="15" stroke-linecap="round"/>
<path d="M80 46C38 40 30 100 100 122M200 46c42-6 50 54-20 76" fill="none" stroke="url(#gv)" stroke-width="10" stroke-linecap="round"/>
<path d="M78 43C45 40 38 76 60 100" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="2" stroke-linecap="round"/>
<path d="M74 24h132v62c0 34-26 56-48 64-11 3.500-19 3.500-30 0-22-8-54-30-54-64z" fill="url(#gd)"/>
<path d="M74 24h132v10H74z" fill="#7a4710" opacity=".35"/>
<ellipse cx="140" cy="24" rx="66" ry="12" fill="url(#gv)"/><ellipse cx="140" cy="26" rx="56" ry="8.500" fill="#2e1704"/><ellipse cx="140" cy="28" rx="48" ry="5" fill="#8a5412" opacity=".55"/>
<path d="M86 42h9v44c0 16 6 28 15 36-17-8-24-22-24-40z" fill="#fff" opacity=".42"/><path d="M190 46h6v36c0 16-6 28-18 38 14-10 12-30 12-74z" fill="#3a1d05" opacity=".35"/>
<circle cx="140" cy="76" r="25" fill="#5b330a"/><circle cx="140" cy="76" r="22" fill="url(#gv)"/><circle cx="140" cy="76" r="17" fill="url(#gm)" stroke="#f3c869" stroke-width="1.200"/>
<path d="M140 62l3.800 8 8.700 1.100-6.400 6 1.700 8.700-7.800-4.300-7.800 4.300 1.700-8.700-6.400-6 8.700-1.100z" fill="#ffd978"/>
<path d="M214 30l2 6 6 2-6 2-2 6-2-6-6-2 6-2zM58 22l1.500 4.500 4.500 1.500-4.500 1.500L58 34l-1.500-4.500L52 28l4.500-1.500z" fill="#fff" opacity=".85"/></symbol></defs></svg>`;

export function Sprite() {
  return <div aria-hidden style={{ position: "absolute", width: 0, height: 0, overflow: "hidden" }} dangerouslySetInnerHTML={{ __html: SPRITE }} />;
}
