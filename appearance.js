'use strict';
// Read the profile before the first paint and reuse it for the study session. The mobile bridge
// supplies the same preference without touching browser storage.
const device=window.FinchDevice,saveKey='finch-cfa-v1';
const appearanceOptions=[['system','System'],['light','Light'],['dark','Night']];
const validAppearance=value=>appearanceOptions.some(([id])=>id===value);
const systemAppearance=window.matchMedia?.('(prefers-color-scheme: dark)');
let initialProfile,persistent=true,loadError;
try{
 const text=device?device.read():localStorage.getItem(saveKey);
 if(text)initialProfile=JSON.parse(text);
}catch{
 persistent=false;
 loadError='Could not read saved progress. Changes will last for this visit only.';
}

function applyAppearance(value){
 const dark=value==='dark'||(value==='system'&&(device?.systemDark()??systemAppearance?.matches));
 document.documentElement.dataset.theme=dark?'dark':'light';
 document.querySelector('meta[name="theme-color"]').content=dark?'#172337':'#f6f8fc';
 device?.appearance(value);
}
applyAppearance(initialProfile?.levels&&validAppearance(initialProfile.theme)?initialProfile.theme:'system');
