import { useState, useMemo } from "react";
import { useApp } from "../App";
import { Modal, fmt, fmtDate, avatarColor } from "./Shared";

export default function Acquereurs({ currentUser, isManager }) {
  const { users, mandats, acquereurs, setAcquereurs } = useApp();
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing]   = useState(null);
  const [filterAgent, setFilterAgent] = useState(isManager ? "" : currentUser.id);
  const [showMatches, setShowMatches] = useState(null);

  const agents = users.filter(u => u.role==="agent" && u.actif);
  const agenceId = currentUser.agenceId;

  const myAcq = acquereurs.filter(a =>
    a.agenceId === agenceId &&
    (isManager ? (!filterAgent || a.agentId===filterAgent) : a.agentId===currentUser.id) &&
    a.statut === "actif"
  );

  // Matching acquéreur ↔ mandats actifs
  function getMatches(acq) {
    return mandats.filter(m => {
      if (m.agenceId !== agenceId) return false;
      if (m.statut !== "mandat") return false;
      if (m.prix < acq.budget * 0.85 || m.prix > acq.budgetMax * 1.05) return false;
      return true;
    });
  }

  const save = (form) => {
    const data = {
      ...form,
      agentId: isManager && form.agentId ? form.agentId : currentUser.id,
      agenceId,
      id: editing?.id || "acq-"+Date.now(),
      dateCreation: editing?.dateCreation || new Date().toISOString().slice(0,10),
      statut: "actif",
    };
    setAcquereurs(prev => {
      const ex = prev.find(a => a.id===data.id);
      return ex ? prev.map(a=>a.id===data.id?data:a) : [...prev,data];
    });
    setShowForm(false); setEditing(null);
  };

  const archive = (id) => setAcquereurs(prev=>prev.map(a=>a.id===id?{...a,statut:"archivé"}:a));

  // Stats matching global
  const totalMatches = useMemo(()=>{
    let n=0;
    myAcq.forEach(a=>{ n+=getMatches(a).length; });
    return n;
  },[myAcq, mandats]);

  return (
    <div>
      {/* KPIs */}
      <div style={{display:"grid",gridTemplateColumns:"repeat(3,1fr)",gap:10,marginBottom:16}}>
        {[
          {label:"Acquéreurs actifs", value:myAcq.length, color:"#1D3557", icon:"👥"},
          {label:"Correspondances trouvées", value:totalMatches, color:"#10B981", icon:"🎯"},
          {label:"Budget moyen", value:fmt(myAcq.length?Math.round(myAcq.reduce((s,a)=>s+(a.budget+a.budgetMax)/2,0)/myAcq.length):0), color:"#8B5CF6", icon:"💶"},
        ].map(k=>(
          <div key={k.label} style={{background:"#fff",borderRadius:12,padding:"12px 16px",border:"0.5px solid #E2E8F0",borderLeft:`3px solid ${k.color}`}}>
            <div style={{fontSize:9,color:"#94A3B8",fontWeight:700,textTransform:"uppercase",letterSpacing:1,marginBottom:4}}>{k.label}</div>
            <div style={{fontSize:20,fontWeight:800,color:"#1D3557"}}>{k.value}</div>
          </div>
        ))}
      </div>

      {/* Filtres + bouton */}
      <div style={{display:"flex",gap:8,marginBottom:12,alignItems:"center",flexWrap:"wrap"}}>
        {isManager && (
          <select value={filterAgent} onChange={e=>setFilterAgent(e.target.value)}
            style={{border:"0.5px solid #E2E8F0",borderRadius:7,padding:"6px 10px",fontSize:12,background:"#fff"}}>
            <option value="">Tous les agents</option>
            {agents.map(a=><option key={a.id} value={a.id}>{a.nom}</option>)}
          </select>
        )}
        <div style={{flex:1}}/>
        <button onClick={()=>{setEditing(null);setShowForm(true);}}
          style={{background:"#E63946",border:"none",color:"#fff",padding:"7px 16px",borderRadius:8,fontWeight:700,fontSize:12,cursor:"pointer"}}>
          + Acquéreur
        </button>
      </div>

      {/* Liste acquéreurs */}
      <div style={{display:"flex",flexDirection:"column",gap:10}}>
        {myAcq.length===0 && (
          <div style={{textAlign:"center",padding:"32px 0",color:"#94A3B8",fontSize:14}}>
            <div style={{fontSize:36,marginBottom:8}}>👥</div>
            Aucun acquéreur enregistré. Ajoutez-en un !
          </div>
        )}
        {myAcq.map(acq => {
          const agent = agents.find(x=>x.id===acq.agentId);
          const matches = getMatches(acq);
          return (
            <div key={acq.id} style={{background:"#fff",borderRadius:12,border:"0.5px solid #E2E8F0",overflow:"hidden"}}>
              <div style={{display:"flex",alignItems:"center",gap:12,padding:"12px 16px"}}>
                <div style={{width:40,height:40,borderRadius:"50%",background:avatarColor(acq.nom),display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",fontWeight:800,fontSize:14,flexShrink:0}}>
                  {acq.prenom[0]}{acq.nom[0]}
                </div>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{fontWeight:800,color:"#1D3557",fontSize:14}}>{acq.prenom} {acq.nom}</div>
                  <div style={{fontSize:12,color:"#64748B"}}>{acq.tel} · {acq.email}</div>
                </div>
                <div style={{textAlign:"right",flexShrink:0}}>
                  <div style={{fontSize:13,fontWeight:700,color:"#1D3557"}}>{fmt(acq.budget)} – {fmt(acq.budgetMax)}</div>
                  <div style={{fontSize:11,color:"#64748B"}}>{acq.typeBien} · {acq.surfaceMin}m² min · {acq.chambresMin} ch.</div>
                </div>
              </div>

              <div style={{padding:"8px 16px",background:"#F8FAFC",borderTop:"0.5px solid #F1F5F9",display:"flex",alignItems:"center",gap:10,flexWrap:"wrap"}}>
                <div style={{display:"flex",gap:5,flex:1,flexWrap:"wrap"}}>
                  {acq.secteurs?.map(s=>(
                    <span key={s} style={{background:"#EFF6FF",color:"#1D4ED8",padding:"2px 8px",borderRadius:20,fontSize:10,fontWeight:700}}>{s}</span>
                  ))}
                  {acq.jardin && <span style={{background:"#F0FDF4",color:"#065F46",padding:"2px 8px",borderRadius:20,fontSize:10,fontWeight:700}}>🌿 Jardin</span>}
                  {acq.parking && <span style={{background:"#F0FDF4",color:"#065F46",padding:"2px 8px",borderRadius:20,fontSize:10,fontWeight:700}}>🅿️ Parking</span>}
                </div>
                {agent && <span style={{fontSize:11,color:"#64748B"}}>Agent : {agent.nom}</span>}
                <button onClick={()=>setShowMatches(showMatches===acq.id?null:acq.id)}
                  style={{background:matches.length>0?"#10B981":"#E2E8F0",border:"none",color:matches.length>0?"#fff":"#64748B",padding:"4px 12px",borderRadius:7,fontWeight:700,fontSize:11,cursor:"pointer"}}>
                  {matches.length>0 ? `🎯 ${matches.length} bien(s) correspondant(s)` : "Aucune correspondance"}
                </button>
                <button onClick={()=>{setEditing(acq);setShowForm(true);}}
                  style={{background:"none",border:"0.5px solid #E2E8F0",borderRadius:7,padding:"4px 10px",fontSize:11,cursor:"pointer",color:"#64748B"}}>✏️</button>
                <button onClick={()=>archive(acq.id)}
                  style={{background:"none",border:"0.5px solid #FECACA",borderRadius:7,padding:"4px 10px",fontSize:11,cursor:"pointer",color:"#EF4444"}}>Archiver</button>
              </div>

              {showMatches===acq.id && matches.length>0 && (
                <div style={{padding:"10px 16px",background:"#F0FDF4",borderTop:"0.5px solid #A7F3D0"}}>
                  <div style={{fontWeight:700,color:"#065F46",fontSize:12,marginBottom:8}}>🎯 Biens correspondants</div>
                  {matches.map(m=>(
                    <div key={m.id} style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"6px 10px",background:"#fff",borderRadius:8,marginBottom:5,border:"0.5px solid #D1FAE5"}}>
                      <div>
                        <div style={{fontWeight:700,fontSize:12,color:"#1D3557"}}>{m.ref} — {m.adresse}</div>
                        <div style={{fontSize:11,color:"#64748B"}}>{m.typeMandat==="exclusif"?"⭐ Exclusif":"Simple"}</div>
                      </div>
                      <div style={{fontWeight:800,color:"#059669",fontSize:13}}>{fmt(m.prix)}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {showForm && (
        <AcquereurForm
          initial={editing||{agentId:currentUser.id}}
          agents={agents}
          isManager={isManager}
          onSave={save}
          onClose={()=>{setShowForm(false);setEditing(null);}}
        />
      )}
    </div>
  );
}

function AcquereurForm({ initial, agents, isManager, onSave, onClose }) {
  const [f,setF] = useState({
    prenom:"",nom:"",tel:"",email:"",
    budget:"",budgetMax:"",
    typeBien:"appartement",surfaceMin:"",chambresMin:"",
    etage:false,parking:false,jardin:false,
    secteurs:[],notes:"",agentId:"",
    ...initial
  });
  const set=(k,v)=>setF(p=>({...p,[k]:v}));
  const SECTEURS = ["Amiens Centre","Saint-Leu","Henriville","Montplaisir","Étouvie","Jules Verne","Amiens Nord","Amiens Sud","Longueau","Rivery","Camon","Dury","Salouel","Boves","Glisy"];
  const toggleSecteur=(s)=>setF(p=>({...p,secteurs:p.secteurs?.includes(s)?p.secteurs.filter(x=>x!==s):[...(p.secteurs||[]),s]}));

  return (
    <Modal title={initial.id?"✏️ Modifier acquéreur":"👥 Nouvel acquéreur"} onClose={onClose}
      footer={<><button className="btn btn-secondary" onClick={onClose}>Annuler</button><button className="btn btn-primary" onClick={()=>onSave(f)}>Enregistrer</button></>}>
      <div className="form-grid-2">
        <div className="form-group"><label className="form-label">Prénom</label><input className="form-input" value={f.prenom} onChange={e=>set("prenom",e.target.value)}/></div>
        <div className="form-group"><label className="form-label">Nom</label><input className="form-input" value={f.nom} onChange={e=>set("nom",e.target.value)}/></div>
        <div className="form-group"><label className="form-label">Téléphone</label><input className="form-input" value={f.tel} onChange={e=>set("tel",e.target.value)}/></div>
        <div className="form-group"><label className="form-label">Email</label><input className="form-input" type="email" value={f.email} onChange={e=>set("email",e.target.value)}/></div>
        <div className="form-group"><label className="form-label">Budget min (€)</label><input className="form-input" type="number" value={f.budget} onChange={e=>set("budget",Number(e.target.value))}/></div>
        <div className="form-group"><label className="form-label">Budget max (€)</label><input className="form-input" type="number" value={f.budgetMax} onChange={e=>set("budgetMax",Number(e.target.value))}/></div>
        <div className="form-group"><label className="form-label">Type de bien</label>
          <select className="form-select" value={f.typeBien} onChange={e=>set("typeBien",e.target.value)}>
            <option value="appartement">Appartement</option><option value="maison">Maison</option><option value="tous">Indifférent</option>
          </select>
        </div>
        <div className="form-group"><label className="form-label">Surface min (m²)</label><input className="form-input" type="number" value={f.surfaceMin} onChange={e=>set("surfaceMin",Number(e.target.value))}/></div>
        <div className="form-group"><label className="form-label">Chambres min</label><input className="form-input" type="number" value={f.chambresMin} onChange={e=>set("chambresMin",Number(e.target.value))}/></div>
        {isManager && (
          <div className="form-group"><label className="form-label">Agent</label>
            <select className="form-select" value={f.agentId} onChange={e=>set("agentId",e.target.value)}>
              <option value="">— Choisir —</option>{agents.map(a=><option key={a.id} value={a.id}>{a.nom}</option>)}
            </select>
          </div>
        )}
        <div className="form-group" style={{gridColumn:"1/-1"}}>
          <label className="form-label">Critères</label>
          <div style={{display:"flex",gap:12}}>
            {[["jardin","🌿 Jardin"],["parking","🅿️ Parking"],["etage","🏢 Étage accepté"]].map(([k,l])=>(
              <label key={k} style={{display:"flex",alignItems:"center",gap:5,cursor:"pointer",fontSize:13,fontWeight:600}}>
                <input type="checkbox" checked={!!f[k]} onChange={e=>set(k,e.target.checked)}/>{l}
              </label>
            ))}
          </div>
        </div>
        <div className="form-group" style={{gridColumn:"1/-1"}}>
          <label className="form-label">Secteurs recherchés</label>
          <div style={{display:"flex",gap:6,flexWrap:"wrap",marginTop:4}}>
            {SECTEURS.map(s=>(
              <button key={s} type="button" onClick={()=>toggleSecteur(s)}
                style={{padding:"4px 10px",borderRadius:20,border:"1px solid",fontSize:11,fontWeight:700,cursor:"pointer",
                  background:f.secteurs?.includes(s)?"#1D3557":"#fff",
                  color:f.secteurs?.includes(s)?"#fff":"#64748B",
                  borderColor:f.secteurs?.includes(s)?"#1D3557":"#E2E8F0"}}>
                {s}
              </button>
            ))}
          </div>
        </div>
        <div className="form-group" style={{gridColumn:"1/-1"}}>
          <label className="form-label">Notes</label>
          <textarea className="form-input" rows={3} value={f.notes} onChange={e=>set("notes",e.target.value)} style={{resize:"vertical",fontFamily:"inherit"}}/>
        </div>
      </div>
    </Modal>
  );
}
