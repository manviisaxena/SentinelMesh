import React,{useEffect,useState} from 'react';import{createRoot}from'react-dom/client';import{Shield,Activity,AlertTriangle,Radio,RefreshCw,X,Clock,User,Server,AlertCircle,CheckCircle,Search}from'lucide-react';import'./style.css';

const API_KEY='sentinel-demo-key-2026';
const apiFetch=(url,opts={})=>fetch(url,{...opts,headers:{'X-Api-Key':API_KEY,'Content-Type':'application/json',...(opts.headers||{})}});

function App(){
  const[logs,setLogs]=useState([]),[threats,setThreats]=useState([]),[incidents,setIncidents]=useState([]);
  const[ip,setIp]=useState('198.51.100.23'),[busy,setBusy]=useState(false),[notice,setNotice]=useState('');
  const[selected,setSelected]=useState(null);

  async function load(){setBusy(true);try{const[a,b,c]=await Promise.all(['/api/logs','/api/threats','/api/incidents'].map(u=>apiFetch(u).then(r=>r.ok?r.json():[])));setLogs(a);setThreats(b);setIncidents(c)}catch(e){setNotice('API unavailable — check that the stack is running.')}finally{setBusy(false)}}
  async function sample(){try{const r=await apiFetch('/api/logs',{method:'POST',body:JSON.stringify({source_ip:ip,username:'admin',event_type:'login_failed',message:'Dashboard-generated simulated failed login'})});if(!r.ok)throw Error();setNotice('Synthetic event submitted. Detection is asynchronous; refresh in a moment.');setTimeout(load,1200)}catch(e){setNotice('Could not submit event. Check gateway and service health.')}}
  useEffect(()=>{load();const t=setInterval(load,8000);return()=>clearInterval(t)},[]);

  const high=threats.filter(x=>['high','critical'].includes(x.severity)).length;
  const openIncidents=incidents.filter(x=>x.status==='open'||x.status==='acknowledged').length;
  const linkedThreat=selected?threats.find(t=>t.id===selected.threat_id):null;
  function handleStatusChange(){load();}

  return <main><header><div className="brand"><Shield/><div><b>SENTINELMESH</b><small>CYBER THREAT OPERATIONS</small></div></div><button onClick={load}><RefreshCw size={16}/> Refresh</button></header><section className="hero"><div><span className="eyebrow">SECURITY OPERATIONS CENTER</span><h1>Threat monitoring<br/><em>at a glance.</em></h1><p>Simulated event ingestion, rule-based detection and incident triage.</p></div><div className="heroicon"><Shield size={72}/><span>DEFENSIVE MONITORING</span></div></section>
  <div className="metrics"><Metric icon={<Activity/>}label="Events ingested"value={logs.length}/><Metric icon={<AlertTriangle/>}label="Threat signals"value={threats.length}/><Metric icon={<Radio/>}label="High / critical"value={high}/><Metric icon={<Shield/>}label="Unresolved incidents"value={openIncidents}/></div>
  <section className="panel simulate"><div><span className="eyebrow">SAFE TEST INPUT</span><h2>Generate a synthetic event</h2><p>Send a failed-login event into the pipeline. Repeat five times from one IP to exercise the brute-force rule.</p></div><div className="form"><input value={ip} onChange={e=>setIp(e.target.value)} aria-label="Source IP"/><button onClick={sample}>Send test event</button></div></section>
  {notice&&<p className="notice">{notice}</p>}
  <div className="columns">
    <section className="panel"><PanelTitle title="Recent threat signals" subtitle="Rule-based risk scoring"/><Rows rows={threats} empty="No threat signals yet." fields={['source_ip','severity','risk_score','enrichment_status']}/></section>
    <section className="panel"><PanelTitle title="Incident queue" subtitle="Click any row for full details"/><IncidentRows rows={incidents} onStatusChange={handleStatusChange} onSelect={setSelected}/></section>
  </div>
  <section className="panel"><PanelTitle title="Recent security events" subtitle="Latest accepted log records"/><Rows rows={logs} empty="No events received yet." fields={['source_ip','username','event_type']}/></section>
  <footer>SentinelMesh · Educational prototype · Synthetic data only · {busy?'Refreshing…':'Auto-refresh every 8 seconds'}</footer>
  {selected&&<IncidentModal incident={incidents.find(x=>x.id===selected.id)||selected} threat={linkedThreat} onClose={()=>setSelected(null)} onStatusChange={handleStatusChange}/>}
  </main>;
}

function Metric({icon,label,value}){return <div className="metric"><div className="metricicon">{icon}</div><div><strong>{value}</strong><span>{label}</span></div></div>}
function PanelTitle({title,subtitle}){return <div className="paneltitle"><div><h2>{title}</h2><small>{subtitle}</small></div><span className="live">● LIVE</span></div>}
function Rows({rows,empty,fields}){return !rows.length?<p className="empty">{empty}</p>:<div className="tablewrap"><table><thead><tr>{fields.map(f=><th key={f}>{f.replace('_',' ')}</th>)}</tr></thead><tbody>{rows.map((r,i)=><tr key={r.id||i}>{fields.map(f=><td key={f}>{f==='severity'||f==='status'?<span className={'tag '+String(r[f]||'').toLowerCase()}>{r[f]}</span>:String(r[f]??'—')}</td>)}</tr>)}</tbody></table></div>}

function IncidentRows({rows,onStatusChange,onSelect}){
  const[busy,setBusy]=useState(null);
  async function patch(e,id,status){
    e.stopPropagation();setBusy(id);
    try{await apiFetch(`/api/incidents/${id}/status`,{method:'PATCH',body:JSON.stringify({status})});}
    catch(err){}
    finally{setBusy(null);onStatusChange();}
  }
  if(!rows.length)return <p className="empty">No incidents raised yet. Send 5+ failed logins from the same IP to trigger one.</p>;
  return <div className="tablewrap"><table><thead><tr><th>source ip</th><th>severity</th><th>risk score</th><th>status</th><th>action</th></tr></thead><tbody>
    {rows.map((r,i)=><tr key={r.id||i} className="incident-row" onClick={()=>onSelect(r)} title="Click for full details">
      <td>{r.source_ip}</td>
      <td><span className={'tag '+String(r.severity||'').toLowerCase()}>{r.severity}</span></td>
      <td><strong>{r.risk_score}</strong></td>
      <td><span className={'tag '+String(r.status||'').toLowerCase()}>{r.status==='open'?'🔴 Open':r.status==='acknowledged'?'🟡 Investigating':'✅ Resolved'}</span></td>
      <td className="actions">
        {r.status==='open'&&<button className="act-btn ack" disabled={busy===r.id} onClick={e=>patch(e,r.id,'acknowledged')}>Acknowledge →</button>}
        {r.status==='acknowledged'&&<button className="act-btn res" disabled={busy===r.id} onClick={e=>patch(e,r.id,'resolved')}>Mark Resolved →</button>}
        {r.status==='resolved'&&<span className="resolved-label">— closed</span>}
      </td>
    </tr>)}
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
