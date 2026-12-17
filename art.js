const shapes={
  moon:'<path d="M20.9 14a9.3 9.3 0 0 1-11-11A9.35 9.35 0 1 0 20.9 14Z"/><path d="M17 3v6m-3-3h6" stroke-width="1.8"/>',
  sun:'<circle cx="12" cy="12" r="4.5"/><path d="M12 1.5V4m0 16v2.5M1.5 12H4m16 0h2.5M4.6 4.6l1.8 1.8m11.2 11.2 1.8 1.8m0-14.8-1.8 1.8M6.4 17.6l-1.8 1.8"/>',
  practice:'<path d="M12 6c-3-2.2-6.6-2.5-10-1v14c3.4-1.5 7-1.2 10 1 3-2.2 6.6-2.5 10-1V5c-3.4-1.5-7-1.2-10 1Zm0 0v14"/>',
  tests:'<rect x="4" y="4.5" width="16" height="17" rx="2.7"/><rect x="8" y="2" width="8" height="5" rx="1.6" fill="var(--surface)"/><path d="m8.5 14 2.3 2.3 4.9-5.1"/>',
  review:'<path d="M3.5 11a8.6 8.6 0 1 1 2.2 6.8M3.5 5.5V11H9m3-3v4l3 2"/>',
  bookmark:'<path d="M5 4.8A2.3 2.3 0 0 1 7.3 2.5h9.4A2.3 2.3 0 0 1 19 4.8V21l-7-4.6L5 21Z"/>',
  on:'<path d="M3 9h3.5L12 4.5v15L6.5 15H3zM16 8q3.5 4 0 8m3-11q6 7 0 14"/>',
  off:'<path d="M3 9h3.5L12 4.5v15L6.5 15H3zM16.5 9.5l5 5m0-5-5 5"/>',
  layers:'<path d="m12 3 10 5-10 5L2 8zM2 12.5l10 5 10-5M2 17l10 5 10-5"/>',
  trend:'<path d="m2 17 7-7 4.4 4.4L22 6m-6.5 0H22v6.5"/>',
  slider:'<path d="M3 7h4m5 0h9M3 17h9m5 0h4"/><circle cx="9.5" cy="7" r="2.6"/><circle cx="14.5" cy="17" r="2.6"/>',
  edit:'<path d="m4 15 12-12c2-2 7 3 5 5L9 20l-6 1zM14 5l5 5"/>',
  down:'<path d="m6 9 6 6 6-6"/>',
  check:'<path d="m4 12.5 5 5L20 6.5" stroke-width="3"/>',
  close:'<path d="m6 6 12 12M6 18 18 6" stroke-width="2.8"/>',
  info:'<circle cx="12" cy="12" r="9.5"/><path d="M9.5 9a2.55 2.55 0 1 1 4.3 2c-1.6 1.2-1.8 1.3-1.8 2.5M12 17v-.1"/>',
  star:'<path d="M12 2.5l3 6 6.7 1-4.85 4.7L18 21l-6-3.2L6 21l1.2-6.8-4.9-4.7L9 8.5z"/>',
  timer:'<circle cx="12" cy="13.5" r="8"/><path d="M10 2h4m-2 0v3.5m6 2 2-2m-8 4v4l2 1.5"/>',
  fire:'<g stroke="none"><path fill="#FF711F" d="M4 8.1Q3 11.3 3 14a9.1 9.1 0 1 0 18.2 0C21.2 8.8 18.4 4 12.2.9c-1.1-.5-1.8 0-1.5 1.3.7 3.1-.9 6.2-3.1 8C6.7 9.8 6.2 8.6 6 8c-.3-1-1.5-1-2 .1"/><path fill="#FFCA28" d="M7.9 18.1c0-2.5 2.6-4 3.9-7.2 2.1 1 4.8 4.3 4.8 7.1a4.35 4.35 0 1 1-8.7.1"/></g>',
  bolt:'<path d="M13.2 1.7c.6-.8 1.8-.3 1.6.7l-1.1 7h5.7c.9 0 1.2.9.6 1.7L10.6 22c-.7 1-1.9.5-1.7-.6l1.3-7.1H4.5c-.9 0-1.3-.9-.7-1.7Z" stroke="#ffaf13" stroke-width="1.6" fill="#ffce1c"/>',
};
const icon=(name,size=22)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${shapes[name]}</svg>`;
const logo=`<svg aria-hidden="true" viewBox="0 0 57 55" width="48" height="46" fill="none">
 <path d="M12 22C13 14 20 9 26 9C21 2 26 0 32 6C33-1 39 1 39 8Q52 12 51 28C49 49 32 55 14 48Q1 42 1 23Q3 21 12 25" fill="#4367fa"/>
 <path d="M22 45c0-12 8-20 18-19q9 0 10 7c-5 14-18 20-28 16" fill="#b1eaff"/>
 <path d="M26 33Q15 37 4 29q-5-3-3 3C5 48 22 49 28 39Q31 34 26 33" fill="#2949d9"/>
 <ellipse cx="37" cy="20.5" rx="4.2" ry="5.2" fill="#172953"/><circle cx="38" cy="18.6" r="1.5" fill="white"/>
 <path d="M46 22q1-5 5-2l5 3q2 1 0 3l-7 3q-4 1-3-7" fill="#ffac14"/>
 </svg>`;

// The illustrated goal card uses a single shared coordinate system for the landscape and its mascot.
function scene(won=false){
return `<svg viewBox="0 0 328 200" class="scene" preserveAspectRatio="xMaxYMax meet" aria-hidden="true">
<defs>
<linearGradient id="feather" x1=".25" y1="0" x2=".65" y2="1"><stop stop-color="#439dff"/><stop offset=".45" stop-color="#3379fe"/><stop offset="1" stop-color="#2447d4"/></linearGradient>
<linearGradient id="wing" x2="0" y2="1"><stop stop-color="#368bff"/><stop offset="1" stop-color="#2254e3"/></linearGradient>
<linearGradient id="bib" x2="0.25" y2="1"><stop stop-color="white"/><stop offset=".64" stop-color="#f7fcff"/><stop offset="1" stop-color="#c1e6ff"/></linearGradient>
<linearGradient id="gold" x2="0" y2="1"><stop stop-color="#ffe869"/><stop offset="1" stop-color="#ffb217"/></linearGradient>
<g id="coin"><rect x="-17" y="-4" width="34" height="9" rx="4.5" fill="#e48b14"/><rect x="-17" y="-5" width="34" height="8" rx="4" fill="#ffb61b"/><path d="M-11-1h4M6-1h2" stroke="#ffe36c" stroke-width="6"/><ellipse rx="16.7" ry="3.5" cy="-3.5" fill="#ffdf4d"/><ellipse rx="13" ry="2" cy="-3.5" fill="#ffbf1d"/></g>
<path id="spark" d="M0-10Q1.8-2 8 0Q1.8 2 0 10Q-1.8 2-8 0Q-1.8-2 0-10Z"/>
</defs>
<g class="night-sky" fill="#c4ddff">
 <path fill="#ffe4a2" d="M292 16a14 14 0 1 0 13 19 15 15 0 0 1-13-19"/>
 <circle cx="201" cy="24" r="2"/><circle cx="179" cy="79" r="1.7"/><circle cx="311" cy="59" r="1.8"/><circle cx="138" cy="83" r="1.3"/><circle cx="270" cy="21" r="1.3"/>
</g>
<path fill="var(--cloud,white)" opacity=".7" d="M328 84h-50a10 9 0 0 1 10-9c2-14 19-20 29-10 3-6 6-8 11-8Zm-202 38h97a16 13 0 0 0-10-10c0-22-27-33-42-12a13 13 0 0 0-23 8q-18-2-22 14"/>
<path fill="var(--horizon,#c3e5ff)" d="M328 99Q290 95 261 117C203 154 181 117 124 148Q94 161 0 144H-700v56H328"/>
<path fill="var(--hill,#afd9ff)" opacity=".8" d="M-700 162H0C62 153 93 192 197 163Q297 140 328 125v75H-700"/>
<ellipse cx="242" cy="161" rx="73" ry="7" fill="#649fee" opacity=".32"/>
<use href="#spark" fill="#ffbf20" transform="translate(169 53) scale(1.05)"/><use href="#spark" fill="#fff" transform="translate(298 36) scale(.8)"/><use href="#spark" fill="#ffbe1b" transform="translate(310 101) scale(.74)"/><use href="#spark" fill="#fff" transform="translate(148 113) scale(.63)"/>
<g transform="translate(0 1)">
<path d="M264 135c15-10 29-26 38-20q5 4-3 11c11-2 9 10-1 13 5 6-18 12-33 4" fill="#2856da"/>
<path d="M211 141q-2 9-12 13-7 6 6 7h17q6-2 1-16m23-2 2 9q-12 9-1 10l18-1q8-1-4-18" fill="#ff9f10"/>
<path d="M187 106c-20-6-23-26-32-27-8 0-6 18-1 26 8 13 15 19 34 20" fill="url(#wing)"/>
<path d="M229 38c-6-5-14-15-9-17 5-3 12 0 20 8-2-13 5-14 11-6q4 6 3 15c24 5 36 33 32 58-3 21 1 45-25 54-25 9-66 4-77-18-6-11-3-23-2-37-4-28 10-54 47-57" fill="url(#feather)"/>
<path d="M225 70Q203 45 189 76C171 120 193 147 221 151c24 5 48-5 49-34 0-10-5-14-4-26 2-20-17-44-41-21" fill="url(#bib)"/>
<path d="M278 89c11 6 20 32 9 42q-10 7-21-9-8-12-3-23" fill="url(#wing)"/>
<g transform="rotate(-7 226 89)">
<ellipse cx="199" cy="99" rx="8" ry="4.6" fill="#ffaea4"/><ellipse cx="251" cy="99" rx="8" ry="4.6" fill="#ffaea4"/>
<g fill="#16254e">
${won?'<path d="M198 84q6-10 12 0m25 0q6-10 12 0" stroke="#16254e" fill="none" stroke-linecap="round" stroke-width="4"/>':'<ellipse cx="204" cy="82" rx="5.3" ry="7.6"/><ellipse cx="241" cy="82" rx="5.3" ry="7.6"/><circle cx="205.6" cy="79" r="2" fill="white"/><circle cx="242.6" cy="79" r="2" fill="white"/>'}
</g>
<g stroke="#132652" fill="none" stroke-width="4.6"><circle cx="201" cy="81" r="18.5"/><circle cx="243" cy="81" r="18.5"/><path d="M219 80q3-3 6 0m36 0 19-5M182 79l-4-2"/></g>
<path d="M214 96q8 22 17-1z" fill="#bc4419"/><path d="M218 102q3-4 9-1-4 5-9 1" fill="#ff8673"/><path d="M211 96q11-15 22 0-11 6-22 0" fill="#ffa40d"/><path d="M213 94q10-11 18 0-9 4-18 0" fill="#ffcb18"/>
</g>
<path d="m218 124 5 4 4-5m5 11 4 3 4-4" fill="none" stroke="#d6eeff" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"/>
</g>
<g transform="translate(170 157)"><use href="#coin"/><use href="#coin" y="-7"/><use href="#coin" y="-14"/>
<g transform="translate(8 -31) rotate(-14)"><circle r="17" cy="2" fill="#ed9414"/><circle r="17" fill="url(#gold)"/><circle r="13" stroke="#f39f0e" fill="#ffbe16" stroke-width="1.6"/><path stroke="#fff38a" stroke-width="2.6" fill="none" stroke-linecap="round" d="M4-6Q-4-9-4-4Q-5-1 0 0T4 4Q4 8-4 6M0-9V9"/></g></g>
<g transform="translate(290 158) scale(.85)"><use href="#coin"/><use href="#coin" y="-7"/><use href="#coin" y="-14"/><use href="#coin" y="-21"/></g>
</svg>`}

