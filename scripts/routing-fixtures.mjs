import assert from 'node:assert/strict';

export async function checkMovement(page,board,shot) {
  const sample = () => board.evaluate(el => {
    const pills = [...el.querySelectorAll('.graph-pill')];
    return [...el.querySelectorAll('.graph-line')].map((l,i) => {
      const {left,top} = pills[i].style;
      const x=parseFloat(left), y=parseFloat(top);
      const d=l.getAttribute('d');
      const attached=l.isPointInStroke(new DOMPoint(x,y));
      return {d,x,y,attached};
    });
  });
  const initial = await sample();
  const icons = await board.locator('.graph-pill').evaluateAll(ps=>ps.map(p=>[p.title,p.firstElementChild.innerHTML]));
  assert.notEqual(icons.find(([t])=>t.startsWith('Click'))[1],icons.find(([t])=>t.startsWith('Press'))[1]);
  const node=board.locator('.graph-node').nth(1);
  const b=await node.boundingBox();
  const x=b.x+b.width/2, y=b.y+b.height/2;
  await page.mouse.move(x,y);
  await page.mouse.down();
  let prev=initial;
  // Cross the next card's x, then return above its y without dropping on it.
  for(const [i,[dx,dy]] of [[30,90],[170,185],[320,190],[370,75],[350,-130],[150,-185],[60,-150]].entries()){
    await page.mouse.move(x+dx,y+dy,{steps:10});
    await page.waitForFunction(({left,top})=>{
      const rect=document.querySelectorAll('.graph-node')[1].getBoundingClientRect();
      return Math.abs(rect.left-left)<2 && Math.abs(rect.top-top)<2;
    },{left:b.x+dx,top:b.y+dy});
    const now=await sample();
    assert.ok(now.some((r,j)=>r.d!==prev[j].d));
    assert.ok(now.every((r,j)=>r.d.match(/[CQ]/g)?.join('')===initial[j].d.match(/[CQ]/g)?.join('') && r.attached));
    assert.ok(now.some((r,j)=>r.d===initial[j].d));
    await shot('move-'+i);
    prev=now;
  }
  await page.mouse.up();
  await shot('release');
  assert.deepEqual(await sample(),prev);
  await page.getByLabel('Undo (Ctrl+Z)',{exact:true}).click();
  assert.deepEqual(await sample(),initial);
  await page.getByLabel('Redo (Ctrl+Shift+Z)',{exact:true}).click();
  assert.deepEqual(await sample(),prev);
  assert.equal(await page.evaluate(()=>performance.getEntriesByType('measure').filter(e=>e.name.startsWith('cac:compile')).length),0);
  await page.reload();
  await page.getByRole('tab',{name:'Prototype',exact:true}).click();
  await board.waitFor();
  assert.deepEqual(await sample(),prev);
}
