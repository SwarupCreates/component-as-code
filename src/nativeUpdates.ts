import { getVersion } from '@tauri-apps/api/app';
import { Channel, invoke } from '@tauri-apps/api/core';
import type { Native } from './releases';

export const desktop: Native = {
  version: getVersion,
  verify: (version,nightly)=>invoke('check_update',{version,nightly}),
  download: notify=>{
    const progress=new Channel<[number,number|null]>();
    progress.onmessage=([current,total])=>notify(current,total ?? undefined);
    return invoke('download_update',{progress});
  },
  install: ()=>invoke('install_update'),
};
