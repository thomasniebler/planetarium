import { simulateGenesis, genesisAt, STAGES, END_MYR } from '../galaxy/genesis.js';

export function setupGenesis(panel) {
  const el = id => panel.querySelector('#' + id);
  const form = panel.querySelector('form'), status = el('genesis-status'), picture = el('genesis-chart');
  const controls = el('genesis-replay'), time = el('genesis-time'), events = el('genesis-events'), save = el('genesis-save');
  let run, cursor;
  const x = t => 96 + t / END_MYR * 253, y = level => 153 - level * 31;
  const svg = (tag, attrs, content) => {
    const n = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [k,v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (content !== undefined) n.textContent = content;
    picture.append(n); return n;
  };
  function drawChart() {
    picture.replaceChildren();
    STAGES.forEach((stage, i) => {
      svg('line', {x1:96,x2:349,y1:y(i),y2:y(i),stroke:'#435166','stroke-dasharray':'3 4'});
      svg('text', {x:91,y:y(i)+3,'text-anchor':'end',fill:'#b9c9dd','font-size':9}, stage);
    });
    for (let t=0;t<=END_MYR;t+=1000) svg('text',{x:x(t),y:169,'text-anchor':'middle',fill:'#b9c9dd','font-size':10},String(t/1000));
    svg('text',{x:223,y:185,'text-anchor':'middle',fill:'#b9c9dd','font-size':10},'Planet age (billion years)');
    const t = x(run.recipe.interventionMyr);
    svg('line',{x1:t,x2:t,y1:17,y2:153,stroke:'#e8edf5','stroke-dasharray':'2 4',opacity:0.6});
    const line = points => points.slice(1).reduce((d,p) => d+' H'+x(p.myr).toFixed(2)+' V'+y(p.stage), 'M'+x(0)+','+y(0));
    svg('path',{d:line(run.baseline),fill:'none',stroke:'#ffba68','stroke-width':3,'stroke-dasharray':'5 3'});
    svg('path',{d:line(run.fork),fill:'none',stroke:'#8adfff','stroke-width':1.5});
    cursor = svg('line',{x1:349,x2:349,y1:17,y2:153,stroke:'#fff','stroke-width':1});
  }
  const age = n => (n/1000).toFixed(2)+' Gyr';
  function render() {
    if (!run) return;
    const t = time.valueAsNumber, data = genesisAt(run,t);
    el('genesis-age').textContent = age(t);
    time.setAttribute('aria-valuetext',age(t));
    cursor.setAttribute('x1',x(t)); cursor.setAttribute('x2',x(t));
    const text = s => STAGES[s.stage]+' · '+s.setbacks+' setbacks'+(s.firstSpaceMyr === null ? '' : ' · first spaceflight at '+age(s.firstSpaceMyr));
    status.textContent = 'Original: '+text(data.baseline)+'\nIntervention: '+text(data.fork)+'\nIntervention at '+age(run.recipe.interventionMyr)+(t<=run.recipe.interventionMyr?' (not yet affecting history).':'.');
    const milestones = [...data.baseline.events.map(e=>({...e,branch:'Original'})), ...data.fork.events.map(e=>({...e,branch:'Intervention'}))]
      .sort((a,b)=>a.myr-b.myr).slice(-12).reverse();
    events.replaceChildren();
    for (const p of milestones) {
      const row = document.createElement('li');
      row.textContent = age(p.myr)+' · '+p.branch+' · '+(p.event === 'setback'?'Setback to ':'Reached ')+STAGES[p.stage];
      events.append(row);
    }
    if (!milestones.length) { const row=document.createElement('li');row.textContent='No evolutionary milestones yet.';events.append(row); }
  }
  function generate() {
    try {
      const options = Object.fromEntries([...new FormData(form)].map(([k,v])=>[k, Number(v)]));
      run = simulateGenesis({version:1,...options});
      controls.hidden = false;save.disabled = false;
      time.value = END_MYR; drawChart();render();
    } catch (e) { status.textContent=e.message;run=null;controls.hidden=true;save.disabled=true; }
  }
  form.onsubmit = e => { e.preventDefault(); generate(); };
  form.oninput = () => { run=null; controls.hidden=true; save.disabled=true;status.textContent='Run again to compare the changed recipe.'; };
  time.oninput = render;
  save.onclick = () => {
    if (!run) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(run,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='genesis-'+run.recipe.seed+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  return { enter() { if (!run && form.checkValidity()) generate(); } };
}
