import fs from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const file='dist-mobile/index.html';
let html=fs.readFileSync(file,'utf8');
function inlineAsset(pattern,closingTag) {
  const match=html.match(pattern);
  assert(match,'Unexpected iPad entry point');
  html=html.replace(match[0],'');
  const content=fs.readFileSync('dist-mobile'+match[1],'utf8').replace(/\r\n?/g,'\n');
  assert(!content.toLowerCase().includes('</'+closingTag));
  return '<'+closingTag+'>'+content+'</'+closingTag+'>';
}
const script=inlineAsset(/<script type="module" crossorigin src="(\/assets\/[\w-]+\.js)"><\/script>/,'script');
const style=inlineAsset(/<link rel="stylesheet" crossorigin href="(\/assets\/[\w-]+\.css)">/,'style');
const diagnostic='<script>addEventListener("error", event => {if (!document.querySelector("#root > *")) document.getElementById("boot").textContent="CAC startup failed · "+(event.error?.name||"Script error")+" · line "+event.lineno;});setTimeout(()=>{if(!document.querySelector("#root > *"))document.getElementById("boot").hidden=false},7000)</script>';
html=html.replace('</head>',()=>style+'</head>').replace('</body>',()=>'<p id="boot" hidden>Unable to start CAC. Close and reopen the app.</p>'+diagnostic+script+'</body>');
const hashes=Array.from(html.matchAll(/<script[^>]*>(.*?)<\/script>/gs),m=>"'sha256-"+createHash('sha256').update(m[1]).digest('base64')+"'");
assert.equal(hashes.length,3);
const csp=JSON.parse(fs.readFileSync('src-tauri/tauri.conf.json')).app.security.csp;
const policy=csp.replace("script-src 'self'","script-src "+hashes.join(' '));
fs.writeFileSync(file,html.replace('<head>', '<head><meta http-equiv="Content-Security-Policy" content="'+policy+'">'));
