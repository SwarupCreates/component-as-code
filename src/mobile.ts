export const mobile = typeof __CAC_PLATFORM__ !== 'undefined' && (__CAC_PLATFORM__ === 'android' || __CAC_PLATFORM__ === 'ipados');
type Port = {postMessage(message:string):void};

function send(action:'copy'|'save'|'open', data:string, name?:string) {
  const host = window as Window & {cacMobile?:Port;webkit?:{messageHandlers:{cacMobile?:Port}}};
  const port = host.cacMobile ?? host.webkit?.messageHandlers.cacMobile;
  if (!port || window !== window.top) throw Error('Native service unavailable');
  port.postMessage(JSON.stringify({action,data,name}));
}

export async function copyText(data:string) {
  if (mobile) send('copy', data);
  else await navigator.clipboard.writeText(data);
}

export async function saveMobile(blob:Blob, name:string) {
  if (blob.size > 50*1024*1024) throw Error('Mobile export exceeds 50 MiB');
  const reader = new FileReader();
  const data = await new Promise<string>((resolve,reject)=>{
    reader.onload=()=>resolve(String(reader.result).split(',')[1]);
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(blob);
  });
  send('save',data,name);
}

if (mobile && typeof document !== 'undefined') document.addEventListener('click',event=>{
  const link = event.target instanceof Element && event.target.closest('a');
  if (link && link.protocol==='https:' && link.origin!==location.origin) {
    event.preventDefault();
    send('open',link.href);
  }
});
