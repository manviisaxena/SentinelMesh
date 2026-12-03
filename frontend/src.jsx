import React,{useEffect,useState} from 'react';import{createRoot}from'react-dom/client';import{Shield,Activity,AlertTriangle,Radio,RefreshCw,X,Clock,User,Server,AlertCircle,CheckCircle,Search,HeartPulse}from'lucide-react';import'./style.css';

const API_KEY='sentinel-demo-key-2026';
const apiFetch=(url,opts={})=>fetch(url,{...opts,headers:{'X-Api-Key':API_KEY,'Content-Type':'application/json',...(opts.headers||{})}});

function App(){
  const[logs,setLogs]=useState([]),[threats,setThreats]=useState([]),[incidents,setIncidents]=useState([]);
  const[ip,setIp]=useState('198.51.100.23'),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
  const[selected,setSelected]=useState(null);

  async function load(){setBusy(true);try{const[a,b,c]=await Promise.all(['/api/logs','/api/threats','/api/incidents'].map(u=>apiFetch(u).then(r=>r.ok?r.json():[])));setLogs(a);setThreats(b);setIncidents(c)}catch(e){setNotice('API unavailable — check that the stack is running.')}finally{setBusy(false)}}
  async function sample(){try{const r=await apiFetch('/api/logs',{method:'POST',body:JSON.stringify({source_ip:ip,username:'admin',event_type:'login_failed',message:'Dashboard-generated simulated failed login'})});if(!r.ok)throw Error();setNotice('Synthetic event submitted. Detection is asynchronous; refresh in a moment.');setTimeout(load,1200)}catch(e){setNotice('Could not submit event. Check gateway and service health.')}}
  useEffect(()=>{load();const t=setInterval(load,8000);return()=>clearInterval(t)},[]);

  const high=incidents.filter(x=>['high','critical'].includes(x.severity)&&(x.status==='open'||x.status==='acknowledged')).length;
  const openIncidents=incidents.filter(x=>x.status==='open'||x.status==='acknowledged').length;
  const linkedThreat=selected?threats.find(t=>t.id===selected.threat_id):null;
  function handleStatusChange(){load();}

  return <main><header><div className="brand"><Shield/><div><b>SENTINELMESH</b><small>CYBER THREAT OPERATIONS</small></div></div><div style={{display:'flex',gap:10}}><a href="/health.html" style={{textDecoration:'none'}}><button><HeartPulse size={16}/> Service Health</button></a><button onClick={load}><RefreshCw size={16}/> Refresh</button></div></header><section className="hero"><div><span className="eyebrow">SECURITY OPERATIONS CENTER</span><h1>Threat monitoring<br/><em>at a glance.</em></h1><p>Simulated event ingestion, rule-based detection and incident triage.</p></div><div className="heroicon"><Shield size={72}/><span>DEFENSIVE MONITORING</span></div></section>
  <div className="metrics"><Metric icon={<Activity/>}label="Events ingested"value={logs.length}/><Metric icon={<AlertTriangle/>}label="Threat signals"value={threats.length}/><Metric icon={<Radio/>}label="High / critical"value={high}/><Metric icon={<Shield/>}label="Unresolved incidents"value={openIncidents}/></div>
  <section className="panel simulate"><div><span className="eyebrow">SAFE TEST INPUT</span><h2>Generate a synthetic event</h2><p>Send a failed-login event into the pipeline. Repeat five times from one IP to exercise the brute-force rule.</p></div><div className="form"><input value={ip} onChange={e=>setIp(e.target.value)} aria-label="Source IP"/><button onClick={sample}>Send test event</button></div></section>
  {notice&&<p className="notice">{notice}</p>}
  <section className="panel"><PanelTitle title="Recent threat signals" subtitle="Grouped by source IP — click to expand"/><ThreatRows rows={threats} empty="No threat signals yet."/></section>
  <section className="panel"><PanelTitle title="Incident queue" subtitle="Grouped by attack campaign — click to expand"/><IncidentRows rows={incidents} onStatusChange={handleStatusChange} onSelect={setSelected}/></section>
  <section className="panel"><PanelTitle title="Recent security events" subtitle="Grouped by event type — click to expand"/><EventRows rows={logs} empty="No events received yet."/></section>
  <footer>SentinelMesh · Educational prototype · Synthetic data only · {busy?'Refreshing…':'Auto-refresh every 8 seconds'}</footer>
  {selected&&<IncidentModal incident={incidents.find(x=>x.id===selected.id)||selected} threat={linkedThreat} onClose={()=>setSelected(null)} onStatusChange={handleStatusChange}/>}
  </main>;
}

function Metric({icon,label,value}){return <div className="metric"><div className="metricicon">{icon}</div><div><strong>{value}</strong><span>{label}</span></div></div>}
function PanelTitle({title,subtitle}){return <div className="paneltitle"><div><h2>{title}</h2><small>{subtitle}</small></div><span className="live">● LIVE</span></div>}
function Rows({rows,empty,fields}){return !rows.length?<p className="empty">{empty}</p>:<div className="tablewrap"><table><thead><tr>{fields.map(f=><th key={f}>{f.replace('_',' ')}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={r.id||i}>{fields.map(f=><td key={f}>{f==='severity'||f==='status'?<span className={'tag '+String(r[f]||'').toLowerCase()}>{r[f]}</span>:String(r[f]??'—')}</td>)}</tr>)}</tbody></table></div>}

function ThreatRows({rows,empty}){
  const[expanded,setExpanded]=useState(new Set());
  function toggle(ip){setExpanded(prev=>{const n=new Set(prev);n.has(ip)?n.delete(ip):n.add(ip);return n;});}
  if(!rows.length)return <p className="empty">{empty}</p>;
  // group by source_ip
  const map=new Map();
  for(const r of rows){
    if(!map.has(r.source_ip))map.set(r.source_ip,{ip:r.source_ip,items:[],maxScore:0,worstSev:'low',enrichment:r.enrichment_status});
    const g=map.get(r.source_ip);
    g.items.push(r);
    if(r.risk_score>g.maxScore){g.maxScore=r.risk_score;g.worstSev=r.severity;g.enrichment=r.enrichment_status;}
  }
  const groups=[...map.values()].sort((a,b)=>b.maxScore-a.maxScore);
  return <div className="tablewrap"><table><thead><tr><th>source ip</th><th>signals</th><th>severity</th><th>max score</th><th>enrichment</th></tr></thead><tbody>
    {groups.map(g=>{
      const isOpen=expanded.has(g.ip);
      return <React.Fragment key={g.ip}>
        <tr className="incident-row campaign-row" onClick={()=>toggle(g.ip)} title="Click to expand">
          <td><span className="campaign-name">{isOpen?'▾':'▸'} {g.ip}</span></td>
          <td><span className="count-badge">{g.items.length}</span></td>
          <td><span className={'tag '+String(g.worstSev||'').toLowerCase()}>{g.worstSev}</span></td>
          <td><strong>{g.maxScore}</strong></td>
          <td><span style={{color:'#8292a8',fontSize:'11px'}}>{g.enrichment}</span></td>
        </tr>
        {isOpen&&g.items.map((r,i)=><tr key={r.id||i} className="sub-row">
          <td style={{paddingLeft:'24px',color:'#94a3b8'}}>↳ {r.event_type||'—'}</td>
          <td></td>
          <td><span className={'tag '+String(r.severity||'').toLowerCase()}>{r.severity}</span></td>
          <td><strong>{r.risk_score}</strong></td>
          <td><span style={{color:'#8292a8',fontSize:'11px'}}>{r.enrichment_status}</span></td>
        </tr>)}
      </React.Fragment>;
    })}
  </tbody></table></div>;
}

function EventRows({rows,empty}){
  const[expanded,setExpanded]=useState(new Set());
  function toggle(et){setExpanded(prev=>{const n=new Set(prev);n.has(et)?n.delete(et):n.add(et);return n;});}
  if(!rows.length)return <p className="empty">{empty}</p>;
  const EVENT_LABEL={login_failed:'Login Failures',access_denied:'Access Denied',other:'Recon / Path Scan'};
  const map=new Map();
  for(const r of rows){
    const et=r.event_type||'other';
    if(!map.has(et))map.set(et,{et,label:EVENT_LABEL[et]||et,items:[],ips:new Set()});
    const g=map.get(et);
    g.items.push(r);
    g.ips.add(r.source_ip);
  }
  const groups=[...map.values()].sort((a,b)=>b.items.length-a.items.length);
  return <div className="tablewrap"><table><thead><tr><th>event type</th><th>events</th><th>unique ips</th><th>latest ip</th></tr></thead><tbody>
    {groups.map(g=>{
      const isOpen=expanded.has(g.et);
      const latest=g.items[0];
      return <React.Fragment key={g.et}>
        <tr className="incident-row campaign-row" onClick={()=>toggle(g.et)} title="Click to expand">
          <td><span className="campaign-name">{isOpen?'▾':'▸'} {g.label}</span></td>
          <td><span className="count-badge">{g.items.length}</span></td>
          <td><span className="count-badge">{g.ips.size}</span></td>
          <td style={{color:'#8292a8',fontSize:'11px'}}>{latest?.source_ip||'—'}</td>
        </tr>
        {isOpen&&g.items.slice(0,10).map((r,i)=><tr key={r.id||i} className="sub-row">
          <td style={{paddingLeft:'24px',color:'#94a3b8'}}>↳ {r.source_ip}</td>
          <td style={{color:'#8292a8',fontSize:'11px'}}>{r.username||'—'}</td>
          <td></td>
          <td style={{color:'#8292a8',fontSize:'11px',maxWidth:'200px',overflow:'hidden',textOverflow:'ellipsis',whiteSpace:'nowrap'}}>{r.message||'—'}</td>
        </tr>)}
        {isOpen&&g.items.length>10&&<tr className="sub-row"><td colSpan={4} style={{paddingLeft:'24px',color:'#5a6a7e',fontSize:'11px'}}>… and {g.items.length-10} more</td></tr>}
      </React.Fragment>;
    })}
  </tbody></table></div>;
}

function groupIncidents(rows){
  // Group by dominant reason + 10-minute time bucket
  const CAMPAIGN_LABEL={
    possible_brute_force:'API Brute Force',sustained_brute_force:'API Brute Force',
    repeated_access_denied:'Credential Attack',recon_probe:'Recon / Path Scan',
    high_ip_reputation_score:'Known Threat Actor',failed_login:'Login Brute Force',
  };
  function campaignKey(inc){
    const rs=(inc.reasons||'').split(',').map(r=>r.trim()).filter(Boolean);
    for(const r of rs){if(CAMPAIGN_LABEL[r])return CAMPAIGN_LABEL[r];}
    return 'Unknown Activity';
  }
  function bucket(ts){return Math.floor(new Date(ts).getTime()/(10*60*1000));}
  const map=new Map();
  for(const inc of rows){
    const key=campaignKey(inc)+'|'+bucket(inc.created_at);
    if(!map.has(key))map.set(key,{campaign:campaignKey(inc),items:[],maxScore:0,worstSev:'low',statuses:new Set(),firstAt:inc.created_at});
    const g=map.get(key);
    g.items.push(inc);
    if(inc.risk_score>g.maxScore){g.maxScore=inc.risk_score;g.worstSev=inc.severity;}
    g.statuses.add(inc.status);
  }
  return [...map.values()].sort((a,b)=>new Date(b.firstAt)-new Date(a.firstAt));
}

function groupStatus(statuses){
  if(statuses.has('open'))return 'open';
  if(statuses.has('acknowledged'))return 'acknowledged';
  return 'resolved';
}

function IncidentRows({rows,onStatusChange,onSelect}){
  const[expanded,setExpanded]=useState(new Set());
  const[busy,setBusy]=useState(null);
  async function patch(e,id,status){
    e.stopPropagation();setBusy(id);
    try{await apiFetch(`/api/incidents/${id}/status`,{method:'PATCH',body:JSON.stringify({status})});}
    catch(err){}
    finally{setBusy(null);onStatusChange();}
  }
  function toggle(key){setExpanded(prev=>{const n=new Set(prev);n.has(key)?n.delete(key):n.add(key);return n;});}
  if(!rows.length)return <p className="empty">No incidents raised yet. Run an attack simulation to trigger one.</p>;
  const groups=groupIncidents(rows);
  return <div className="tablewrap"><table><thead><tr><th>campaign</th><th>ips</th><th>severity</th><th>max score</th><th>status</th><th>action</th></tr></thead><tbody>
    {groups.map((g,gi)=>{
      const key=g.campaign+'|'+gi;
      const isOpen=expanded.has(key);
      const st=groupStatus(g.statuses);
      const sevCls=String(g.worstSev||'').toLowerCase();
      return <React.Fragment key={key}>
        <tr className="incident-row campaign-row" onClick={()=>toggle(key)} title="Click to expand">
          <td><span className="campaign-name">{isOpen?'▾':'▸'} {g.campaign}</span></td>
          <td><span className="count-badge">{g.items.length} IP{g.items.length>1?'s':''}</span></td>
          <td><span className={'tag '+sevCls}>{g.worstSev}</span></td>
          <td><strong>{g.maxScore}</strong></td>
          <td><span className={'tag '+st}>{st==='open'?'🔴 Open':st==='acknowledged'?'🟡 Investigating':'✅ Resolved'}</span></td>
          <td className="actions"><span style={{color:'#8292a8',fontSize:'10px'}}>{isOpen?'collapse':'expand'}</span></td>
        </tr>
        {isOpen&&g.items.map((r,i)=><tr key={r.id||i} className="incident-row sub-row" onClick={()=>onSelect(r)} title="Click for full details">
          <td style={{paddingLeft:'24px',color:'#94a3b8'}}>↳ {r.source_ip}</td>
          <td></td>
          <td><span className={'tag '+String(r.severity||'').toLowerCase()}>{r.severity}</span></td>
          <td><strong>{r.risk_score}</strong></td>
          <td><span className={'tag '+String(r.status||'').toLowerCase()}>{r.status==='open'?'🔴 Open':r.status==='acknowledged'?'🟡 Investigating':'✅ Resolved'}</span></td>
          <td className="actions">
            {r.status==='open'&&<button className="act-btn ack" disabled={busy===r.id} onClick={e=>patch(e,r.id,'acknowledged')}>Ack →</button>}
            {r.status==='acknowledged'&&<button className="act-btn res" disabled={busy===r.id} onClick={e=>patch(e,r.id,'resolved')}>Resolve →</button>}
            {r.status==='resolved'&&<span className="resolved-label">— closed</span>}
          </td>
        </tr>)}
      </React.Fragment>;
    })}
  </tbody></table></div>;
}

function IncidentModal({incident,threat,onClose,onStatusChange}){
  const[busy,setBusy]=useState(false);
  async function patch(status){
    setBusy(true);
    try{await apiFetch(`/api/incidents/${incident.id}/status`,{method:'PATCH',body:JSON.stringify({status})});}
    catch(e){}
    finally{setBusy(false);onStatusChange();}
  }
  const reasons=(incident.reasons||'').split(',').filter(Boolean);
  const fmt=ts=>{try{return new Date(ts).toLocaleString();}catch{return ts;}};
  const sevColor={critical:'#ff4d6d',high:'#ff8c42',medium:'#f3cf83',low:'#8be2bd'}[incident.severity]||'#aaa';
  return <div className="modal-overlay" onClick={onClose}>
    <div className="modal" onClick={e=>e.stopPropagation()}>
      <div className="modal-header">
        <div className="modal-title-row">
          <span className="modal-id">INC-{String(incident.id).padStart(4,'0')}</span>
          <span className="tag" style={{background:sevColor+'22',color:sevColor,border:`1px solid ${sevColor}55`,fontSize:'11px',padding:'3px 10px'}}>{incident.severity?.toUpperCase()}</span>
          <span className={'tag '+incident.status} style={{fontSize:'11px',padding:'3px 10px'}}>{incident.status==='open'?'🔴 Open':incident.status==='acknowledged'?'🟡 Investigating':'✅ Resolved'}</span>
        </div>
        <button className="modal-close" onClick={onClose}><X size={18}/></button>
      </div>
      <div className="modal-body">
        <div className="modal-grid">
          <div className="modal-section"><div className="modal-section-title"><Server size={14}/> Source</div><div className="modal-field"><span>IP Address</span><strong>{incident.source_ip}</strong></div><div className="modal-field"><span>Username</span><strong>{incident.username||'—'}</strong></div></div>
          <div className="modal-section"><div className="modal-section-title"><AlertCircle size={14}/> Risk Assessment</div><div className="modal-field"><span>Risk Score</span><strong style={{color:sevColor,fontSize:'22px'}}>{incident.risk_score}</strong></div><div className="modal-field"><span>Severity</span><strong style={{color:sevColor}}>{incident.severity}</strong></div></div>
          <div className="modal-section"><div className="modal-section-title"><Clock size={14}/> Timeline</div><div className="modal-field"><span>Raised at</span><strong>{fmt(incident.created_at)}</strong></div><div className="modal-field"><span>Last updated</span><strong>{fmt(incident.updated_at)}</strong></div></div>
          <div className="modal-section"><div className="modal-section-title"><User size={14}/> Status</div><div className="modal-field"><span>Current</span><strong>{incident.status}</strong></div><div className="modal-field"><span>Threat ID</span><strong>THR-{String(incident.threat_id).padStart(4,'0')}</strong></div></div>
        </div>
        <div className="modal-section full-width"><div className="modal-section-title"><Search size={14}/> Detection Reasons</div><div className="reasons-list">{reasons.map(r=><span key={r} className="reason-tag">{r.replace(/_/g,' ')}</span>)}</div></div>
        {threat&&<div className="modal-section full-width"><div className="modal-section-title"><AlertTriangle size={14}/> Linked Threat Signal</div><div className="modal-grid small"><div className="modal-field"><span>Event Type</span><strong>{threat.event_type||'—'}</strong></div><div className="modal-field"><span>Enrichment</span><strong>{threat.enrichment_status||'—'}</strong></div><div className="modal-field"><span>IP Category</span><strong>{threat.ip_category||'—'}</strong></div><div className="modal-field"><span>IP Reputation</span><strong>{threat.ip_reputation??'—'}</strong></div></div></div>}
        <div className="modal-actions">
          {incident.status==='open'&&<button className="act-btn ack" disabled={busy} onClick={()=>patch('acknowledged')}>Acknowledge Incident →</button>}
          {incident.status==='acknowledged'&&<button className="act-btn res" disabled={busy} onClick={()=>patch('resolved')}>Mark as Resolved →</button>}
          {incident.status==='resolved'&&<div className="modal-resolved"><CheckCircle size={16}/> This incident has been resolved.</div>}
          <button className="act-btn close-btn" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  </div>;
}

createRoot(document.getElementById('root')).render(<App/>);
