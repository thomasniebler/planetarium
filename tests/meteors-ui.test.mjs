import { test } from 'node:test';
import assert from 'node:assert/strict';

test('meteor controls switch modes, look up IAU IDs, and draw all three canvases', async () => {
  class Element extends EventTarget {
    constructor(id) {
      super(); this.id=id; this.value=''; this.hidden=false; this.dataset={};
      this.attributes={}; this.options=[]; this.textContent='';
    }
    get valueAsNumber() {return this.value===''?NaN:Number(this.value);}
    setAttribute(k,v) {this.attributes[k]=v;}
    add(option) {this.options.push(option);}
    getBoundingClientRect() {return {width:390,height:470};}
  }
  const elements=new Map(), get=id=> {
    if(!elements.has(id))elements.set(id,new Element(id));return elements.get(id);
  };
  let plotted=[];
  const ctx=new Proxy({}, {get(target,key) {
    if(key==='moveTo')return (x,y)=>plotted.push([x,y]);
    if(key==='createLinearGradient')return ()=>({addColorStop(){}});
    return target[key]??(()=>{});
  }});
  get('meteor-canvas').getContext=()=>ctx;
  const buttons=['orbit','earth','sky'].map(mode=>Object.assign(new Element(mode),{dataset:{mode}}));
  globalThis.document={body:new Element('body'),getElementById:get,querySelectorAll:()=>buttons};
  globalThis.location=new URL('https://example.test/meteors.html?iau=007&view=earth');
  globalThis.history={replaceState(_,__,url){globalThis.location=new URL(url);}};
  globalThis.matchMedia=()=>new EventTarget();
  globalThis.devicePixelRatio=1;
  let queue=[];
  globalThis.requestAnimationFrame=cb=>queue.push(cb);
  globalThis.ResizeObserver=class {constructor(cb){this.cb=cb;} observe(){this.cb();}};
  globalThis.Option=class {constructor(text,value){Object.assign(this,{text,value});}};
  const frame=(ms=0)=>{const prev=queue;queue=[];prev.forEach(fn=>fn(ms));};
  const fire=(id,type)=>get(id).dispatchEvent(new Event(type,{cancelable:true}));
  await import('../src/meteors/main.mjs');
  frame();
  assert.equal(get('shower-name').textContent,'Perseids');
  assert.equal(document.body.dataset.sky,'meteor-earth');
  assert.equal(get('shower').options.length,37);
  buttons[0].dispatchEvent(new Event('click'));frame();
  assert.equal(document.body.dataset.sky,'meteor-orbit');
  assert.equal(get('zoom-controls').hidden,false);
  const position=plotted.at(-1);
  fire('zoom-in','click');frame();
  const zoomed=plotted.at(-1);
  assert.notDeepEqual(zoomed,position);
  fire('zoom-out','click');frame();
  assert.ok(Math.hypot(...plotted.at(-1).map((v,i)=>v-position[i]))<1e-8);

  get('iau').value='004';fire('lookup','submit');frame();
  assert.equal(get('shower-name').textContent,'Geminids');
  assert.equal(location.searchParams.get('iau'),'4');
  get('iau').value='9999';fire('lookup','submit');
  assert.equal(get('unknown-iau').hidden,false);
  assert.match(get('unknown-iau').href,/iau-9999$/);
  buttons[2].dispatchEvent(new Event('click'));frame();
  assert.equal(document.body.dataset.sky,'meteor-sky');
  assert.equal(get('observer').hidden,false);
  assert.equal(get('zoom-controls').hidden,true);
  get('observer-time').value='2026-12-14T01:00';fire('observer-time','input');
  frame();
  assert.match(get('scene-status').textContent,/Radiant.*horizon/);
  fire('play','click');frame(90);frame(120);
  assert.equal(get('play').textContent,'Pause');
  fire('reset','click');frame();
  assert.equal(get('play').textContent,'Play');
});
