import assert from 'node:assert/strict';
import { chromium, webkit } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { selectVariant } from './variant-fixture.mjs';

const out=process.env.CAC_QA_CAPTURE;
if(out)await mkdir(out,{recursive:true});
const layers=[],base={},shapes=['rectangle','ellipse','triangle'];
const props=(x,y,width,height,color,opacity=1)=>({x,y,width,height,strokeWidth:0,cornerRadius:0,
  fill:color,fillPaint:{kind:'solid',color,opacity}});
for(const [i,id] of shapes.entries()){
  const group={id,kind:'group',name:id,childrenIds:[],visible:true};
  layers.push(group);
  base[id]=props((i-1)*212,0,200,208,'#ffffff');
  function add(key,style,extra={}){
    const child=id+key;
    group.childrenIds.push(child);
    layers.push({id:child,parentId:id,kind:'shape',shapeType:'rectangle',visible:true,name:child,...extra});
    base[child]=style;
  }
  add('base',props(0,0,192,198,'#ffffff'));
  for(let y=0;y<5;y++)for(let x=0;x<10;x++)if((x+y)%2===0)
    add('tile'+x+y,props(x*18-81,4-y*16,18,16,'#000000'));
  add('color',props(-36,40,88,46,'#1653dd'));
  add('top',props(33,50,85,56,'#ff8031'));
  add('text',props(0,13,180,64,'#151515'),{kind:'text',text:'Glass',
    typography:{size:42,sizing:'fixed',lineHeight:1.2,align:'center',wrap:true,letterSpacing:0}});
  add('glass',{...props(0,0,160,160,'#00ffff',0),strokeWidth:3,stroke:'#242424'},{shapeType:id});
  add('front',props(0,-53,10,10,'#cc0044'));
}
const states=[[0,0],[8,0],[32,0],[32,.35],[32,1]].map(([blur,opacity],i)=>{
  const layerMap=i?{}:base;
  for(const id of shapes){
    const key=id+'glass';
    layerMap[key]={...base[key],fillPaint:{kind:'solid',opacity,color:'#00ffff'},
      effects:[{type:'background-blur',id:'fx',blur,x:0,y:0,visible:true,color:'#000000',opacity:.2,spread:0}]};
  }
  return {id:'v'+i,name:'Sample '+i,isBase:!i,root:{},layers:layerMap,interactions:[]};
});
const project={fileName:'GlassMatrix',motionEngine:'css',layers,states};
for(const type of [chromium,webkit]){
  const browser=await type.launch(type===chromium?{channel:'chrome'}:{});
  try{
    const page=await browser.newPage({viewport:{width:1540,height:900},reducedMotion:'reduce'});
    page.setDefaultTimeout(8000);
    await page.route(/^https?:\/\/(?!127\.0\.0\.1:)/,r=>r.abort());
    await page.addInitScript(project=>{
      localStorage.setItem('cac.saved-components.v1',JSON.stringify([{id:'fixture',updatedAt:1,project}]));
      localStorage.setItem('cac.active-component-id.v1','fixture');
    },project);
    await page.goto('http://127.0.0.1:4317/#playground');
    const center=page.locator('.artboard [data-layer-id=ellipseglass]').first();
    await center.waitFor();await page.locator('.cac-startup').waitFor({state:'hidden'});
    const results=[];
    for(const [i,state] of states.entries()){
      if(i)await selectVariant(page,state.name);
      await page.waitForTimeout(420);
      const rect=await center.boundingBox();
      const clip={x:Math.round(rect.x+rect.width/2)-318,y:Math.round(rect.y+rect.height/2)-110,width:636,height:220};
      const png=await page.screenshot({clip,path:out&&out+'/'+type.name()+'-sample-'+i+'.png'});
      const metrics=await page.evaluate(async data=>{
        const image=new Image();image.src='data:image/png;base64,'+data;await image.decode();
        const canvas=document.createElement('canvas');canvas.width=636;canvas.height=220;
        const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
        return [106,318,530].map(x=>{
          const red=(dx,dy)=>ctx.getImageData(x+dx,110+dy,1,1).data[0];
          const contrast=(y)=>Math.abs(red(-9,y)-red(9,y));
          return {tiles:contrast(28),text:red(0,-10),front:red(0,53),outside:red(-84,28),
            seam:red(-9,28),colors:red(0,-48),stroke:red(0,78)};
        });
      },png.toString('base64'));
      console.log(type.name(),i,JSON.stringify(metrics));results.push(metrics);
    }
    for(let i=0;i<3;i++){
      const [a,b,c,d,e]=results.map(frame=>frame[i]);
      assert.ok(Math.abs(c.text-a.text)>40 && Math.abs(c.colors-a.colors)>25);
      assert.ok(a.tiles>b.tiles && b.tiles>c.tiles && c.tiles<25);
      assert.ok(Math.abs(c.seam*.65-d.seam)<6 && e.seam<5);
      for(const v of [b,c,d,e]){
        assert.ok(Math.abs(v.front-a.front)<3 && Math.abs(v.outside-a.outside)<3);
        assert.ok(Math.abs(v.stroke-a.stroke)<5);
      }
    }
  }finally{await browser.close()}
}
