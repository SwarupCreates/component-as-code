// Imported by the test browser only. Mount the shared hook outside the editor.
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { useGraphPlayback } from '../src/playground/playback.ts';

export async function lifecycle() {
  Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>[]});
  const root = createRoot(document.body.appendChild(document.createElement('div')));
  const listeners = new Map(), timers = new Set(), frames = new Set();
  const originals = {};
  function wrap(name,fn) {
    originals[name] = window[name];
    window[name] = fn(window[name].bind(window));
  }
  const links = [];
  const count = () => [[...listeners.values()].reduce((a,b)=>a+b.size,0),timers.size,frames.size,links.length];
  const transition = {animation:'instant',easing:'quick',durationMs:0};
  const link = {id:'alarm',trigger:'after-delay',action:'open-link',url:'https://example.org/',delayMs:100,transition};
  const states = [
    {id:'a',name:'A',interactions:[link,
      {...link,id:'click',trigger:'on-click',transition:{...transition,delayMs:100}},
      {id:'key',trigger:'key-gamepad',key:'k',gamepadButton:1,action:'change-to',destinationStateId:'b',transition}]},
    {id:'b',name:'B',interactions:[]},
  ];
  function Test(options) {
    const {handlers,current}=useGraphPlayback(states,options.start,transition,options);
    return createElement('button',handlers,current.id);
  }
  const mount = (session,start='a',enabled=true) =>
    flushSync(()=>root.render(createElement(Test,{enabled,session,start})));
  const wait = ms=>new Promise(resolve=>originals.setTimeout.call(window,resolve,ms));
  try {
    wrap('open',()=>url=>links.push(url));
    wrap('addEventListener',fn=>(type,cb,...rest)=>{
      if(['keydown','pointerup','pointercancel','blur'].includes(type)) {
        if(!listeners.has(type)) listeners.set(type,new Set());
        listeners.get(type).add(cb);
      }
      fn(type,cb,...rest);
    });
    wrap('removeEventListener',fn=>(type,cb,...rest)=>{listeners.get(type)?.delete(cb);fn(type,cb,...rest);});
    wrap('setTimeout',fn=>(cb,ms,...args)=>{
      const id=fn(()=>{timers.delete(id);cb(...args);},ms);
      if(ms===100) timers.add(id);
      return id;
    });
    wrap('clearTimeout',fn=>id=>{timers.delete(id);fn(id);});
    wrap('requestAnimationFrame',fn=>cb=>{
      const id=fn(t=>{frames.delete(id);cb(t);});
      if(cb.name==='poll') frames.add(id);
      return id;
    });
    wrap('cancelAnimationFrame',fn=>id=>{frames.delete(id);fn(id);});
    for(let i=0;i<10;i++){
      mount(i);
      mount(i,'a',false);
    }
    const disabled=count();
    mount('old');
    const button=document.querySelector('[data-playback-state]');
    button.click();
    const pending=count();
    mount('new','b');
    await wait(160);
    const switched=[button.textContent,...count()];
    mount('third','a');
    await wait(20);
    const restarted=button.textContent;
    root.unmount();
    await wait(160);
    return {disabled,pending,switched,restarted,unmounted:count()};
  } finally { Object.assign(window,originals); }
}
