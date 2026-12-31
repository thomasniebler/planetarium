// Local-only synthetic capacity experiment. Server is a separate child process;
// no visitor data, network endpoint argument, persistence or model requests.
import { fork } from 'node:child_process';
import { monitorEventLoopDelay, performance } from 'node:perf_hooks';
import { WebSocket } from 'ws';
import { createLive } from '../server/index.js';
import { ROOM_MAX } from '../server/rooms.js';
import { LIVE_PROTOCOL, LIVE_WORLD, liveQuery } from '../server/protocol.js';

const ORIGIN = 'http://localhost', MAX = 200, SCENARIOS = ['idle','distributed','hotspot','churn','slow-reader'];
const wait = ms => new Promise(r=>setTimeout(r,ms));
const r3 = n => +n.toFixed(3);
function stats(values) {
  const sorted = [...values].sort((a,b)=>a-b);
  const at = p => sorted.length ? r3(sorted[Math.ceil(sorted.length*p)-1]) : null;
  return { samples: values.length,p50:at(.5),p95:at(.95),p99:at(.99),max:at(1) };
}
if (process.argv[2] === '--worker') {
  let measurement = null;
  const cpu = process.cpuUsage, loop = monitorEventLoopDelay({resolution:10});
  const metric = (key,n) => {
    if(!measurement)return;
    const c=measurement.counters;
    if(key==='tickMs'||key==='skyMs') measurement[key].push(n);
    else if(key==='backlog') c.maxQueued=Math.max(c.maxQueued,n);
    else c[key]=(c[key]??0)+n;
  };
  const server = createLive({origins:[ORIGIN],door:null,most:MAX,metric});
  const port = await server.listen(0,'127.0.0.1');
  process.send({type:'ready',port});
  process.on('message', async m => {
    if(m==='begin'){
      measurement={start:performance.now(),cpu:cpu(),rss:process.memoryUsage().rss,tickMs:[],skyMs:[],
        counters:{inBytes:0,outBytes:0,inMessages:0,outMessages:0,poseRecords:0,skyRecords:0,connected:0,disconnected:0,rejected:0,slow:0,maxQueued:0}};
      loop.reset();loop.enable();process.send({type:'started'});
    } else if(m==='end'&&measurement) {
      const q=measurement;measurement=null;loop.disable();
      const elapsed=(performance.now()-q.start)/1000, usage=cpu(q.cpu);
      process.send({type:'result',elapsedSeconds:r3(elapsed),online:server.rooms.size,...q.counters,
        inMBps:r3(q.counters.inBytes/elapsed/1e6),outMBps:r3(q.counters.outBytes/elapsed/1e6),
        tickMs:stats(q.tickMs),skyMs:stats(q.skyMs),cpuPercentOfOneCore:r3((usage.user+usage.system)/10000/elapsed),
        rssStartMB:r3(q.rss/1e6),rssEndMB:r3(process.memoryUsage().rss/1e6),eventLoopMs:{p95:r3(loop.percentile(95)/1e6),p99:r3(loop.percentile(99)/1e6),max:r3(loop.max/1e6)}});
    } else if(m==='stop'){await server.close();process.disconnect();}
  });
} else {
  const n=Number(process.argv[2]??50), seconds=Number(process.argv[3]??5), scenario=process.argv[4]??'distributed';
  if(!Number.isInteger(n)||n<2||n>MAX||!Number.isInteger(seconds)||seconds<2||seconds>60||!SCENARIOS.includes(scenario)){
    console.error('Usage: node tools/bench-live.mjs [2–200 clients] [2–60 seconds] ['+SCENARIOS.join('|')+']');process.exit(1);
  }
  const worker=fork(new URL(import.meta.url),['--worker'],{stdio:['ignore','ignore','inherit','ipc']});
  const next=type=>new Promise((resolve,reject)=>{
    const timeout=setTimeout(()=>{clean();reject(new Error('worker timeout: '+type));},10000);
    function clean(){clearTimeout(timeout);worker.off('message',message);worker.off('exit',exit);}
    function message(m){if(m.type!==type)return;clean();resolve(m);}
    function exit(code){clean();reject(new Error('worker exited: '+code));}
    worker.on('message',message);worker.once('exit',exit);
  });
  const clients=new Map(), samples=[], sent=new Map();let sequence=0, measured=false, disconnects=0, clientBacklog=0, busy=false;
  const timers=[];let port;
  const size=scenario==='distributed'||scenario==='churn'?4:ROOM_MAX;
  const place=(i,step)=>{
    // Hotspots have near neighbours; distributed players occupy distant longitudes.
    const a=2*Math.PI*(i%size)/size * (scenario==='distributed'||scenario==='churn'?1:.00001) + step*.0000001;
    return [Math.sin(a),0,Math.cos(a)];
  };
  const send=(c,m)=>{if(c.ws.readyState===WebSocket.OPEN){clientBacklog=Math.max(clientBacklog,c.ws.bufferedAmount);c.ws.send(JSON.stringify(m));}};
  async function visit(i){
    const ws=new WebSocket(liveQuery('ws://127.0.0.1:'+port+'/live'),{origin:ORIGIN});
    const c={ws,i,room:'Sun/World '+Math.floor(i/size),near:'World '+Math.floor(i/size),id:null};
    clients.set(i,c);
    await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(new Error('client handshake timeout')),5000);
      ws.on('error',reject);ws.on('close',()=>{clearTimeout(timeout);if(measured)disconnects++;if(clients.get(i)===c)clients.delete(i);if(c.id!==null)sent.delete(c.id);reject(new Error('client closed during handshake'));});
      ws.on('message',raw=>{
        const m=JSON.parse(raw);
        if(m.t==='hi'){c.id=m.id;sent.set(c.id,new Map());send(c,{t:'join',room:c.room,R:6371000,pose:{u:place(i,0),h:0,yaw:0,doing:'walk'}});}
        else if(m.t==='here'){send(c,{t:'where',mode:'ground',star:'Sun',near:c.near,u:place(i,0)});clearTimeout(timeout);resolve();}
        else if(measured && m.t==='at'&&m.players.length){
          // Sample one record per received packet, not every player. The sender and receiver clocks are the same process.
          const p=m.players[0],t=sent.get(p.id)?.get(p.h);
          if(t!==undefined&&samples.length<100000)samples.push(performance.now()-t);
        }
      });
    });
    return c;
  }
  try{
    ({port}=await next('ready'));
    for(let i=0;i<n;i+=20)await Promise.all(Array.from({length:Math.min(20,n-i)},(_,k)=>visit(i+k)));
    if(scenario!=='idle'){
      timers.push(setInterval(()=>{
        const step=++sequence, t=performance.now();
        for(const c of clients.values()){
          const hist=sent.get(c.id);if(!hist)continue;
          hist.set(step,t);if(hist.size>20)hist.delete(hist.keys().next().value);
          const u=place(c.i,step);
          send(c,{t:'at',u,h:step,yaw:0.1,doing:'walk'});
          if(step%10===0)send(c,{t:'where',mode:'ground',star:'Sun',near:c.near,u});
        }
      },100));
      if(scenario==='churn')timers.push(setInterval(async()=>{
        if(busy)return;busy=true;
        const i=sequence%n,c=clients.get(i);
        try{if(c){await new Promise(r=>{c.ws.once('close',r);c.ws.close();});await visit(i);}}catch(e){console.error('churn:',e.message);}finally{busy=false;}
      },500));
    }
    await wait(1500);
    if(scenario==='slow-reader')clients.get(0)?.ws._socket.pause();
    const started=next('started');worker.send('begin');await started;measured=true;
    await wait(seconds*1000);measured=false;
    const result=next('result');worker.send('end');
    console.log(JSON.stringify({version:1,protocol:LIVE_PROTOCOL,world:LIVE_WORLD,scenario,clients:n,roomSize:size,sampleSeconds:seconds,server:await result,client:{disconnects,maxQueued:clientBacklog,roomDeliveryMs:stats(samples)}},null,2));
  } finally{
    for(const timer of timers)clearInterval(timer);
    for(const c of clients.values()){c.ws._socket?.resume();c.ws.terminate();}
    if(worker.connected)worker.send('stop');
    const kill=setTimeout(()=>worker.kill(),3000);kill.unref();worker.once('exit',()=>clearTimeout(kill));
  }
}
