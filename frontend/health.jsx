import React,{useEffect,useState,useRef} from 'react';import{createRoot}from'react-dom/client';
import{Shield,CheckCircle,XCircle,AlertTriangle,RefreshCw,Activity,ArrowLeft,Zap,Database,Radio,Server,Play,Square,RotateCcw,GitBranch,MessageSquare,Lock,Unlock,ChevronRight}from'lucide-react';
import'./style.css';

const API_KEY='sentinel-demo-key-2026';
const apiFetch=(url,opts={})=>fetch(url,{...opts,headers:{'X-Api-Key':API_KEY,'Content-Type':'application/json',...(opts.headers||{})}});

const SERVICES=[
  {key:'ingestion',    name:'Ingestion',    port:'8001', icon:<Activity size={18}/>,  desc:'Accepts raw events, publishes to RabbitMQ',  call:'async',  color:'#5cb87a'},
  {key:'detection',    name:'Detection',    port:'8002', icon:<Zap size={18}/>,       desc:'Scores events, runs brute-force rules',       call:'async',  color:'#7cb8e8'},
  {key:'intelligence', name:'Intelligence', port:'8003', icon:<Radio size={18}/>,     desc:'IP reputation — VirusTotal enrichment',       call:'sync',   color:'#f3cf83'},
  {key:'incident',     name:'Incident',     port:'8004', icon:<Server size={18}/>,    desc:'Creates incidents from high-score threats',   call:'async',  color:'#ff9ca5'},
];

function sc(s){return s==='up'?'#5cb87a':s==='down'?'#ff4d6d':'#f3cf83';}
function sbg(s){return s==='up'?'#0f2a1a':s==='down'?'#2a0f14':'#1a1a0f';}
function cbc(s){return s==='closed'?'#5cb87a':s==='open'?'#ff4d6d':'#f3cf83';}

function Pill({label,value,color}){
  const c=color||'#8292a8';
  return <span style={{background:c+'18',border:`1px solid ${c}33`,borderRadius:4,padding:'2px 8px',fontSize:10,color:c,fontFamily:"'DM Mono',monospace",fontWeight:700,textTransform:'uppercase',marginRight:6,display:'inline-block'}}>{label}: {String(value)}</span>;
}

function EventLog({events}){
  const ref=useRef(null);
  useEffect(()=>{if(ref.current)ref.current.scrollTop=ref.current.scrollHeight;},[events]);
  return <div ref={ref} style={{background:'#060e18',border:'1px solid #1a2a3a',borderRadius:8,padding:'10px 14px',height:220,overflowY:'auto',fontFamily:"'DM Mono',monospace",fontSize:11}}>
    {!events.length&&<div style={{color:'#3a4a5e',marginTop:8}}>Waiting for activity…</div>}
    {events.map((e,i)=><div key={i} style={{color:e.color||'#8292a8',marginBottom:3,lineHeight:1.5}}>
      <span style={{color:'#3a5a7e',marginRight:8}}>{e.time}</span>{e.msg}
    </div>)}
  </div>;
}

function App(){
  const[health,setHealth]=useState({});
  const[overrides,setOverrides]=useState({}); // immediate kill/restore state
  const[loading,setLoading]=useState(true);
  const[events,setEvents]=useState([]);
  const[acting,setActing]=useState(null);
  const[lastChecked,setLastChecked]=useState(null);

  function log(msg,color='#8292a8'){
    const time=new Date().toLocaleTimeString();
    setEvents(prev=>[...prev.slice(-80),{msg,color,time}]);
  }

  async function checkHealth(){
    setLoading(true);
    const results={};
    await Promise.all(SERVICES.map(async svc=>{
      try{
        const ctrl=new AbortController();
        const tid=setTimeout(()=>ctrl.abort(),3000);
        const r=await apiFetch(`/api/health/${svc.key}`,{signal:ctrl.signal});
        clearTimeout(tid);
        results[svc.key]=r.ok?await r.json():null;
      }catch{results[svc.key]=null;}
    }));
    setHealth(results);
    // clear overrides for services that are confirmed back up
    setOverrides(prev=>{
      const next={...prev};
      for(const key of Object.keys(next)){
        if(next[key]==='down'&&results[key]===null) continue; // still down, keep override
        if(next[key]==='up'&&results[key]) delete next[key];  // confirmed up, clear
      }
      return next;
    });
    setLastChecked(new Date());setLoading(false);
  }

  // effective status: override wins, then HTTP health
  function status(key){
    if(overrides[key]) return overrides[key];
    return health[key]?'up':'down';
  }

  async function act(action,service){
    setActing(`${action}:${service}`);
    const svc=SERVICES.find(s=>s.key===service);
    try{
      if(action==='kill'){
        log(`⬇ Killing ${svc.name} (kubectl scale --replicas=0)…`,'#ff8c42');
        await apiFetch(`/api/demo/kill/${service}`,{method:'POST'});
        setOverrides(prev=>({...prev,[service]:'down'})); // immediate red
        log(`✗ ${svc.name} scaled to 0 — pod terminating`,'#ff4d6d');
        log(`→ RabbitMQ will buffer events while ${svc.name} is down`,'#f3cf83');
      } else if(action==='restore'){
        log(`⬆ Restoring ${svc.name} (kubectl scale --replicas=1)…`,'#f3cf83');
        await apiFetch(`/api/demo/restore/${service}`,{method:'POST'});
        setOverrides(prev=>({...prev,[service]:'up'})); // immediate green
        log(`✓ ${svc.name} scaled to 1 — pod starting`,'#5cb87a');
        if(service==='detection') log(`→ Buffered RabbitMQ messages will process in burst`,'#7cb8e8');
        if(service==='intelligence') log(`→ Circuit breaker will reset after 10s`,'#7cb8e8');
      } else if(action==='fire'){
        log(`⚡ Firing attack simulation against gateway…`,'#7cb8e8');
        const ips=['185.220.101.47','80.82.77.33','192.42.116.16','23.129.64.131'];
        for(const ip of ips){
          await fetch('/api/logs',{method:'POST',headers:{'Content-Type':'application/json','X-Forwarded-For':ip}});
          log(`  → HTTP 401 from ${ip} — NGINX blocked (no API key)`,'#8292a8');
          await new Promise(r=>setTimeout(r,120));
        }
        log(`✓ 4 events fired — log-watcher detected them → ingestion → RabbitMQ`,'#5cb87a');
      }
    }catch(e){log(`✗ Action failed: ${e.message}`,'#ff4d6d');}
    finally{setActing(null);setTimeout(checkHealth,2000);}
  }

  useEffect(()=>{
    log('Health monitor started — polling all services','#5cb87a');
    checkHealth();
    const t=setInterval(()=>{checkHealth();},5000);
    return()=>clearInterval(t);
  },[]);

  const upCount=SERVICES.filter(s=>status(s.key)==='up').length;
  const allUp=upCount===SERVICES.length;

  return <main>
    <header>
      <div className="brand"><Shield/><div><b>SENTINELMESH</b><small>DEMO CONSOLE</small></div></div>
      <div style={{display:'flex',gap:10,alignItems:'center'}}>
        <span style={{font:`11px 'DM Mono'`,color:loading?'#f3cf83':'#5cb87a'}}>{loading?'● checking…':`● ${lastChecked?.toLocaleTimeString()}`}</span>
        <a href="/" style={{textDecoration:'none'}}><button><ArrowLeft size={16}/> Dashboard</button></a>
        <button onClick={checkHealth}><RefreshCw size={16}/> Refresh</button>
      </div>
    </header>

    {/* Architecture flow */}
    <div style={{background:'#0d1623',border:'1px solid #1e2e42',borderRadius:12,padding:'18px 24px',marginTop:22}}>
      <div style={{font:`700 10px 'DM Mono'`,color:'#8292a8',letterSpacing:2,marginBottom:14,textTransform:'uppercase'}}>Live Architecture Flow</div>
      <div style={{display:'flex',alignItems:'center',gap:0,flexWrap:'wrap',rowGap:8}}>
        {[
          {label:'Attacker',sub:'spoofed IP',color:'#ff4d6d',icon:'☠'},
          {arrow:'→ HTTP 401/404',note:'sync',color:'#ff8c42'},
          {label:'NGINX Gateway',sub:'API key guard',color:'#f3cf83',icon:'⬡'},
          {arrow:'→ log-watcher',note:'sidecar',color:'#8292a8'},
          {label:'Ingestion',sub:':8001',color:'#5cb87a',icon:'⬇',key:'ingestion'},
          {arrow:'→ RabbitMQ',note:'async publish',color:'#7cb8e8'},
          {label:'Detection',sub:':8002',color:'#7cb8e8',icon:'⚡',key:'detection'},
          {arrow:'↕ sync HTTP',note:'circuit breaker',color:'#f3cf83'},
          {label:'Intelligence',sub:':8003',color:'#f3cf83',icon:'◎',key:'intelligence'},
          {arrow:'→ RabbitMQ',note:'async publish',color:'#7cb8e8'},
          {label:'Incident',sub:':8004',color:'#ff9ca5',icon:'🚨',key:'incident'},
        ].map((n,i)=>{
          if(n.arrow)return <div key={i} style={{display:'flex',flexDirection:'column',alignItems:'center',gap:2,padding:'0 4px'}}>
            <span style={{color:n.color,fontSize:11,whiteSpace:'nowrap'}}>{n.arrow}</span>
            <span style={{font:`9px 'DM Mono'`,color:'#4a6a8e',whiteSpace:'nowrap'}}>{n.note}</span>
          </div>;
          const svcHealth=n.key?status(n.key):null;
          const isDown=n.key&&svcHealth==='down'&&!loading;
          const dotColor=n.key?(isDown?'#ff4d6d':'#5cb87a'):n.color;
          return <div key={i} style={{background:'#111b29',border:`1px solid ${dotColor}44`,borderRadius:8,padding:'8px 12px',textAlign:'center',minWidth:80}}>
            <div style={{fontSize:16}}>{n.icon}</div>
            <div style={{fontSize:11,color:n.color,fontWeight:700}}>{n.label}</div>
            <div style={{font:`9px 'DM Mono'`,color:'#5a6a7e'}}>{n.sub}</div>
            {n.key&&<div style={{width:6,height:6,borderRadius:'50%',background:dotColor,margin:'4px auto 0',boxShadow:`0 0 4px ${dotColor}`}}/>}
          </div>;
        })}
      </div>
    </div>

    <div style={{display:'grid',gridTemplateColumns:'1fr 380px',gap:16,marginTop:16}}>
      {/* Service cards */}
      <div style={{display:'flex',flexDirection:'column',gap:12}}>
        {SERVICES.map(svc=>{
          const d=health[svc.key];
          const s=status(svc.key);
          const cb=d?.circuit_breaker;
          const isActing=acting?.endsWith(svc.key);
          return <div key={svc.key} style={{background:sbg(s),border:`1px solid ${sc(s)}44`,borderRadius:10,padding:'16px 20px'}}>
            <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',marginBottom:10}}>
              <div style={{display:'flex',alignItems:'center',gap:10}}>
                <div style={{color:sc(s),background:sc(s)+'18',padding:8,borderRadius:8}}>{svc.icon}</div>
                <div>
                  <div style={{fontWeight:700,color:'#e8edf5'}}>{svc.name} <span style={{font:`10px 'DM Mono'`,color:'#5a6a7e'}}>:{svc.port}</span></div>
                  <div style={{fontSize:11,color:'#8292a8',marginTop:2}}>{svc.desc}</div>
                </div>
              </div>
              <div style={{display:'flex',alignItems:'center',gap:8}}>
                <div style={{display:'flex',alignItems:'center',gap:5,background:sc(s)+'18',border:`1px solid ${sc(s)}44`,borderRadius:5,padding:'3px 10px'}}>
                  <span style={{width:7,height:7,borderRadius:'50%',background:sc(s),display:'inline-block',boxShadow:`0 0 5px ${sc(s)}`}}/>
                  <span style={{font:`700 10px 'DM Mono'`,color:sc(s),textTransform:'uppercase'}}>{loading?'…':s}</span>
                </div>
              </div>
            </div>

            <div style={{display:'flex',flexWrap:'wrap',gap:4,marginBottom:10}}>
              <Pill label="call type" value={svc.call} color={svc.call==='sync'?'#f3cf83':'#7cb8e8'}/>
              {cb&&<Pill label="circuit breaker" value={cb} color={cbc(cb)}/>}
              {d?.queue_depth!=null&&<Pill label="queue depth" value={d.queue_depth} color={d.queue_depth>0?'#f3cf83':'#5cb87a'}/>}
              {d?.vt_configured!=null&&<Pill label="virustotal" value={d.vt_configured?'live':'off'} color={d.vt_configured?'#5cb87a':'#8292a8'}/>}
              {d?.total_incidents!=null&&<Pill label="incidents" value={d.total_incidents} color='#ff9ca5'/>}
              {d?.open_incidents!=null&&<Pill label="open" value={d.open_incidents} color={d.open_incidents>0?'#ff4d6d':'#5cb87a'}/>}
            </div>

            <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>
              <button className="act-btn" style={{background:'#2a0f14',borderColor:'#ff4d6d44',color:'#ff8080',fontSize:11,minWidth:'auto',padding:'4px 12px'}}
                disabled={!!acting||s==='down'} onClick={()=>act('kill',svc.key)}>
                <Square size={11} style={{marginRight:4}}/>{isActing&&acting?.startsWith('kill')?'killing…':'Kill'}
              </button>
              <button className="act-btn" style={{background:'#0f2a1a',borderColor:'#5cb87a44',color:'#80e0a0',fontSize:11,minWidth:'auto',padding:'4px 12px'}}
                disabled={!!acting||s==='up'} onClick={()=>act('restore',svc.key)}>
                <RotateCcw size={11} style={{marginRight:4}}/>{isActing&&acting?.startsWith('restore')?'restoring…':'Restore'}
              </button>
              {svc.key==='ingestion'&&<button className="act-btn" style={{background:'#1a1f35',borderColor:'#7cb8e844',color:'#7cb8e8',fontSize:11,minWidth:'auto',padding:'4px 12px'}}
                disabled={!!acting} onClick={()=>act('fire',svc.key)}>
                <Play size={11} style={{marginRight:4}}/>Fire attack
              </button>}
            </div>
          </div>;
        })}
      </div>

      {/* Event log + demo scenarios */}
      <div style={{display:'flex',flexDirection:'column',gap:12}}>
        <div style={{background:'#0d1623',border:'1px solid #1e2e42',borderRadius:10,padding:'16px 18px'}}>
          <div style={{font:`700 10px 'DM Mono'`,color:'#8292a8',letterSpacing:2,marginBottom:10,textTransform:'uppercase'}}>Live Event Log</div>
          <EventLog events={events}/>
        </div>

        <div style={{background:'#0d1623',border:'1px solid #1e2e42',borderRadius:10,padding:'16px 18px'}}>
          <div style={{font:`700 10px 'DM Mono'`,color:'#8292a8',letterSpacing:2,marginBottom:12,textTransform:'uppercase'}}>Demo Scenarios</div>
          {[
            {title:'Circuit Breaker Demo',steps:['Kill Intelligence','Fire attack (Detection calls Intelligence)','Watch circuit breaker: closed → open','Restore Intelligence → resets after 10s'],color:'#f3cf83',icon:<GitBranch size={14}/>},
            {title:'Message Queue Buffer Demo',steps:['Kill Detection','Fire attack (events publish to RabbitMQ)','Queue depth rises on Ingestion health card','Restore Detection → events process in burst'],color:'#7cb8e8',icon:<MessageSquare size={14}/>},
            {title:'Self-Healing Demo',steps:['Kill any service','Watch it go red on health cards','K8s liveness probe detects failure','Pod restarts automatically — goes green'],color:'#5cb87a',icon:<RotateCcw size={14}/>},
            {title:'API Gateway Auth Demo',steps:['Fire attack fires requests with no API key','NGINX intercepts → returns 401','Log-watcher detects 401 in access.log','Events flow through pipeline as access_denied'],color:'#ff9ca5',icon:<Lock size={14}/>},
          ].map(s=><div key={s.title} style={{marginBottom:12,background:'#070f1a',border:`1px solid ${s.color}22`,borderRadius:7,padding:'10px 12px'}}>
            <div style={{display:'flex',alignItems:'center',gap:6,marginBottom:6,color:s.color,font:`700 11px 'DM Mono'`}}>{s.icon}{s.title}</div>
            {s.steps.map((step,i)=><div key={i} style={{display:'flex',gap:6,fontSize:11,color:'#8292a8',marginBottom:3}}>
              <span style={{color:s.color,minWidth:14}}>{i+1}.</span>{step}
            </div>)}
          </div>)}
        </div>
      </div>
    </div>

    <footer>SentinelMesh · Demo Console · {loading?'Checking…':lastChecked?`Last checked ${lastChecked.toLocaleTimeString()}`:'—'}</footer>
  </main>;
}

createRoot(document.getElementById('root')).render(<App/>);
