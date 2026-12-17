// Build once, then ship the same immutable document in both native targets.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const font=fs.readFileSync(path.join(root,'nunito.ttf')).toString('base64');
const css=read('style.css').replace('url(nunito.ttf)',`url(data:font/ttf;base64,${font})`)+'\n'+read('mobile/assets/mobile.css');
let html=read('index.html').replace('<link rel="stylesheet" href="style.css">',()=>`<style>${css}</style>`)
  .replace('<script src="appearance.js">','<script src="mobile/assets/device.js"></script><script src="appearance.js">')
  .replace('<div role="status" id="toast">',()=>`<div id="storage-warning" role="alert" hidden>Unable to save progress on this device. Free some space and try again.</div>
    <template id="policy">${read('mobile/store/privacy-content.html')}</template>
    <template id="credits"><pre>${esc(read('LICENSE')+'\n'+read('OFL.txt'))}</pre></template>
    <div role="status" id="toast">`);
const hashes=[];
html=html.replace(/<script src="([^"]+)"><\/script>/g,(_,file)=>{
  const js=read(file).replace(/\r\n?/g,'\n');
  if(/<\/script/i.test(js))throw Error('Unsafe script terminator in '+file);
  hashes.push("'sha256-"+crypto.createHash('sha256').update(js).digest('base64')+"'");
  return '<script>'+js+'</script>';
});
const policy=`default-src 'none'; script-src ${hashes.join(' ')}; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'; object-src 'none'`;
html=html.replace('<head>',`<head>\n  <meta http-equiv="Content-Security-Policy" content="${policy}">`);
if(hashes.length<2||!html.includes('window.FinchDevice=')||/<(?:script|iframe|audio|video|img)\b[^>]+src=|href="style.css"|@import\b/i.test(html))throw Error('Unexpected external resource');
const out=path.join(__dirname,'build','www','finch.html');
fs.mkdirSync(path.dirname(out),{recursive:true});
fs.writeFileSync(out,html);
console.log('Offline document',Buffer.byteLength(html),'bytes',crypto.createHash('sha256').update(html).digest('hex'));
