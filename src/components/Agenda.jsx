import { useState } from "react";
import { useApp } from "../App";
import { Modal, fmtDate } from "./Shared";

const TYPES_RAPPEL = [
  {id:"relance",  label:"Relance vendeur",  icon:"📞", color:"#E63946"},
  {id:"visite",   label:"RDV visite",        icon:"🏠", color:"#10B981"},
  {id:"signature",label:"Signature",         icon:"✍️", color:"#8B5CF6"},
  {id:"bilan",    label:"Bilan hebdo",       icon:"📊", color:"#F59E0B"},
  {id:"autre",    label:"Autre",             icon:"📌", color:"#64748B"},
];

export default function Agenda({ currentUser, isManager }) {
  const { users, mandats, rappels, setRappels } = useApp();
  const [showForm,  setShowForm]  = useState(false);
  const [editing,   setEditing]   = useState(null);
  const [filterDone, setFilterDone] = useState(false);
  const [filterAgent, setFilterAgent] = useState(isManager?"":currentUser.id);

  const agents   = users.filter(u=>u.role==="agent"&&u.actif);
  const agenceId = currentUser.agenceId;
  const today    = new Date().toISOString().slice(0,10);

  const myRappels = rappels
    .filter(r => r.agenceId===agenceId)
    .filter(r => isManager ? (!filterAgent||r.agentId===filterAgent) : r.agentId===currentUser.id)
    .filter(r => filterDone ? r.fait : !r.fait)
    .sort((a,b)=>a.dateRappel.localeCompare(b.dateRappel));

  const urgents = myRappels.filter(r=>!r.fait && r.dateRappel<=today).length;

  const save = (form) => {
    const data = {
      ...form,
      agentId: isManager && form.agentId ? form.agentId : currentUser.id,
      agenceId,
      id: editing?.id||"rap-"+Date.now(),
      fait: false,
    };
    setRappels(prev=>{const ex=prev.find(r=>r.id===data.id);return ex?prev.map(r=>r.id===data.id?data:r):[...prev,data];});
    setShowForm(false); setEditing(null);
  };

  const toggle = (id) => setRappels(prev=>prev.map(r=>r.id===id?{...r,fait:!r.fait}:r));
  const del    = (id) => setRappels(prev=>prev.filter(r=>r.id!==id));

  return (
    <div>
      {/* Stats */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:10,marginBottom:16}}>
        {[
          {label:"À faire aujourd'hui", value:urgents, color:"#E63946", bg:"#FEF2F2"},
          {label:"Cette semaine",value:myRappels.filter(r=>!r.fait&&r.dateRappel<=new Date(Date.now()+7*864e5).toISOString().slice(0,10)).length,color:"#F59E0B",bg:"#FFFBEB"},
          {label:"Terminés ce mois",value:rappels.filter(r=>r.agenceId===agenceId&&r.fait&&r.dateRappel>=new Date().toISOString().slice(0,8)+"01").length,color:"#10B981",bg:"#F0FDF4"},
        ].map(k=>(
          <div key={k.label} style={{background:k.bg,borderRadius:12,padding:"12px 16px",border:`1px solid ${k.color}22`}}>
            <div style={{fontSize:9,color:k.color,fontWeight:700,textTransform:"uppercase",letterSpacing:1,marginBottom:4}}>{k.label}</div>
            <div style={{fontSize:24,fontWeight:900,color:k.color}}>{k.value}</div>
          </div>
        ))}
      </div>

      {/* Toolbar */}
      <div style={{display:"flex",gap:8,marginBottom:12,flexWrap:"wrap",alignItems:"center"}}>
        {isManager && (
          <select value={filterAgent} onChange={e=>setFilterAgent(e.target.value)}
            style={{border:"0.5px solid #E2E8F0",borderRadius:7,padding:"6px 10px",fontSize:12,background:"#fff"}}>
            <option value="">Tous les agents</option>
            {agents.map(a=><option key={a.id} value={a.id}>{a.nom}</option>)}
          </select>
        )}
        <div style={{display:"flex",gap:3,background:"#F1F5F9",borderRadius:7,padding:3}}>
          <button onClick={()=>setFilterDone(false)} style={{padding:"4px 12px",borderRadius:5,border:"none",fontWeight:700,fontSize:11,cursor:"pointer",background:!filterDone?"#fff":"transparent",color:!filterDone?"#1D3557":"#94A3B8"}}>À faire</button>
          <button onClick={()=>setFilterDone(true)} style={{padding:"4px 12px",borderRadius:5,border:"none",fontWeight:700,fontSize:11,cursor:"pointer",background:filterDone?"#fff":"transparent",color:filterDone?"#1D3557":"#94A3B8"}}>Terminés</button>
        </div>
        <div style={{flex:1}}/>
        <button onClick={()=>{setEditing(null);setShowForm(true);}}
          style={{background:"#E63946",border:"none",color:"#fff",padding:"7px 16px",borderRadius:8,fontWeight:700,fontSize:12,cursor:"pointer"}}>
          + Rappel
        </button>
      </div>

      {/* Liste */}
      <div style={{display:"flex",flexDirection:"column",gap:8}}>
        {myRappels.length===0 && (
          <div style={{textAlign:"center",padding:"32px",color:"#94A3B8"}}>
            <div style={{fontSize:36,marginBottom:8}}>📅</div>
            {filterDone?"Aucun rappel terminé":"Aucun rappel en attente — c'est parfait !"}
          </div>
        )}
        {myRappels.map(r=>{
          const type  = TYPES_RAPPEL.find(t=>t.id===r.type)||TYPES_RAPPEL[4];
          const agent = agents.find(a=>a.id===r.agentId);
          const mandat = mandats.find(m=>m.id===r.lienMandatId);
          const enRetard = !r.fait && r.dateRappel < today;
          const aujourd = !r.fait && r.dateRappel === today;
          return (
            <div key={r.id} style={{
              background:"#fff", borderRadius:12,
              border:`0.5px solid ${enRetard?"#FECACA":aujourd?"#FDE68A":"#E2E8F0"}`,
              padding:"12px 16px", display:"flex", alignItems:"flex-start", gap:12,
              opacity:r.fait?0.6:1
            }}>
              <button onClick={()=>toggle(r.id)}
                style={{width:22,height:22,borderRadius:"50%",border:`2px solid ${r.fait?"#10B981":type.color}`,
                  background:r.fait?"#10B981":"transparent",cursor:"pointer",flexShrink:0,marginTop:1,
                  display:"flex",alignItems:"center",justifyContent:"center",fontSize:11,color:"#fff"}}>
                {r.fait?"✓":""}
              </button>
              <div style={{flex:1,minWidth:0}}>
                <div style={{display:"flex",alignItems:"center",gap:6,marginBottom:3}}>
                  <span style={{fontSize:15}}>{type.icon}</span>
                  <span style={{fontWeight:700,fontSize:13,color:"#1D3557",textDecoration:r.fait?"line-through":"none"}}>{r.titre}</span>
                  {enRetard && <span style={{background:"#FEF2F2",color:"#DC2626",padding:"1px 7px",borderRadius:20,fontSize:10,fontWeight:700}}>En retard</span>}
                  {aujourd && <span style={{background:"#FFFBEB",color:"#D97706",padding:"1px 7px",borderRadius:20,fontSize:10,fontWeight:700}}>Aujourd'hui</span>}
                </div>
                <div style={{fontSize:11,color:"#64748B",display:"flex",gap:12,flexWrap:"wrap"}}>
                  <span>📅 {fmtDate(r.dateRappel)}</span>
                  {agent && <span>👤 {agent.nom}</span>}
                  {mandat && <span>🏠 {mandat.ref} — {mandat.adresse}</span>}
                </div>
                {r.notes && <div style={{fontSize:11,color:"#475569",marginTop:4,fontStyle:"italic"}}>"{r.notes}"</div>}
              </div>
              <div style={{display:"flex",gap:4,flexShrink:0}}>
                <button onClick={()=>{setEditing(r);setShowForm(true);}}
                  style={{background:"#F1F5F9",border:"none",borderRadius:6,padding:"4px 8px",cursor:"pointer",fontSize:12}}>✏️</button>
                <button onClick={()=>del(r.id)}
                  style={{background:"#FEF2F2",border:"none",borderRadius:6,padding:"4px 8px",cursor:"pointer",fontSize:12,color:"#EF4444"}}>🗑</button>
              </div>
            </div>
          );
        })}
      </div>

      {showForm && (
        <RappelForm
          initial={editing||{agentId:currentUser.id}}
          agents={agents}
          mandats={mandats.filter(m=>m.agenceId===agenceId&&m.statut!=="vendu")}
          isManager={isManager}
          onSave={save}
          onClose={()=>{setShowForm(false);setEditing(null);}}
        />
      )}
    </div>
  );
}

function RappelForm({ initial, agents, mandats, isManager, onSave, onClose }) {
  const [f,setF] = useState({type:"relance",titre:"",dateRappel:"",agentId:"",lienMandatId:"",notes:"",...initial});
  const set=(k,v)=>setF(p=>({...p,[k]:v}));
  return (
    <Modal title={initial.id?"✏️ Modifier rappel":"📅 Nouveau rappel"} onClose={onClose}
      footer={<><button className="btn btn-secondary" onClick={onClose}>Annuler</button><button className="btn btn-primary" onClick={()=>onSave(f)}>Enregistrer</button></>}>
      <div className="form-grid-2">
        <div className="form-group"><label className="form-label">Type</label>
          <select className="form-select" value={f.type} onChange={e=>set("type",e.target.value)}>
            {TYPES_RAPPEL.map(t=><option key={t.id} value={t.id}>{t.icon} {t.label}</option>)}
          </select>
        </div>
        <div className="form-group"><label className="form-label">Date du rappel</label>
          <input className="form-input" type="date" value={f.dateRappel} onChange={e=>set("dateRappel",e.target.value)}/>
        </div>
        <div className="form-group" style={{gridColumn:"1/-1"}}><label className="form-label">Titre</label>
          <input className="form-input" value={f.titre} onChange={e=>set("titre",e.target.value)} placeholder="Ex: Relance M. Dupont suite à la visite"/>
        </div>
        {isManager && (
          <div className="form-group"><label className="form-label">Agent</label>
            <select className="form-select" value={f.agentId} onChange={e=>set("agentId",e.target.value)}>
              <option value="">— Choisir —</option>{agents.map(a=><option key={a.id} value={a.id}>{a.nom}</option>)}
            </select>
          </div>
        )}
        <div className="form-group"><label className="form-label">Mandat lié (optionnel)</label>
          <select className="form-select" value={f.lienMandatId||""} onChange={e=>set("lienMandatId",e.target.value)}>
            <option value="">— Aucun —</option>{mandats.map(m=><option key={m.id} value={m.id}>{m.ref} — {m.adresse}</option>)}
          </select>
        </div>
        <div className="form-group" style={{gridColumn:"1/-1"}}><label className="form-label">Notes</label>
          <textarea className="form-input" rows={3} value={f.notes} onChange={e=>set("notes",e.target.value)} style={{resize:"vertical",fontFamily:"inherit"}}/>
        </div>
      </div>
    </Modal>
  );
}
