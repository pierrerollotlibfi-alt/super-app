import { useState } from "react";
import { useApp } from "../App";
import { Modal, fmtDate } from "./Shared";

export default function Challenges({ currentUser, isManager }) {
  const { users, mandats, prospection, challenges, setChallenges } = useApp();
  const [showForm, setShowForm] = useState(false);
  const [editing,  setEditing]  = useState(null);

  const agenceId = currentUser.agenceId;
  const agents   = users.filter(u=>u.role==="agent"&&u.actif);
  const today    = new Date().toISOString().slice(0,10);

  const actifs   = challenges.filter(c=>c.agenceId===agenceId&&c.actif&&c.fin>=today);
  const termines = challenges.filter(c=>c.agenceId===agenceId&&(!c.actif||c.fin<today));

  // Calcule la progression d'un agent sur un challenge
  function getProgression(challenge, agentId) {
    const debut = challenge.debut;
    const fin   = challenge.fin;
    if (challenge.type==="prospection") {
      return prospection.filter(a=>
        a.agentId===agentId && a.agenceId===agenceId &&
        a.date>=debut && a.date<=fin
      ).length;
    }
    if (challenge.type==="mandat") {
      return mandats.filter(m=>
        m.agentId===agentId && m.agenceId===agenceId &&
        m.statut!=="vendu" && m.typeMandat==="exclusif" &&
        m.dateMandat>=debut && m.dateMandat<=fin
      ).length;
    }
    if (challenge.type==="vente") {
      return mandats.filter(m=>
        m.agentId===agentId && m.agenceId===agenceId &&
        m.statut==="vendu" && m.dateSignature>=debut && m.dateSignature<=fin
      ).length;
    }
    return 0;
  }

  const save = (form) => {
    const data = {...form, agenceId, id:editing?.id||"ch-"+Date.now(), actif:true};
    setChallenges(prev=>{const ex=prev.find(c=>c.id===data.id);return ex?prev.map(c=>c.id===data.id?data:c):[...prev,data];});
    setShowForm(false); setEditing(null);
  };

  const archiver = (id) => setChallenges(prev=>prev.map(c=>c.id===id?{...c,actif:false}:c));

  return (
    <div>
      {/* Header */}
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:16}}>
        <div style={{display:"flex",gap:10}}>
          <div style={{background:"#FEF2F2",borderRadius:10,padding:"8px 16px",textAlign:"center"}}>
            <div style={{fontSize:22,fontWeight:900,color:"#E63946"}}>{actifs.length}</div>
            <div style={{fontSize:10,color:"#E63946",fontWeight:700}}>En cours</div>
          </div>
          <div style={{background:"#F0FDF4",borderRadius:10,padding:"8px 16px",textAlign:"center"}}>
            <div style={{fontSize:22,fontWeight:900,color:"#10B981"}}>{termines.length}</div>
            <div style={{fontSize:10,color:"#10B981",fontWeight:700}}>Terminés</div>
          </div>
        </div>
        {isManager && (
          <button onClick={()=>{setEditing(null);setShowForm(true);}}
            style={{background:"#E63946",border:"none",color:"#fff",padding:"8px 18px",borderRadius:8,fontWeight:700,fontSize:12,cursor:"pointer"}}>
            🏆 Créer un challenge
          </button>
        )}
      </div>

      {/* Challenges actifs */}
      {actifs.length===0 && (
        <div style={{textAlign:"center",padding:"32px",color:"#94A3B8"}}>
          <div style={{fontSize:36,marginBottom:8}}>🏆</div>
          {isManager?"Aucun challenge actif. Créez-en un pour motiver l'équipe !":"Aucun challenge en cours. Votre manager va bientôt en créer un !"}
        </div>
      )}

      <div style={{display:"flex",flexDirection:"column",gap:14}}>
        {actifs.map(ch=>{
          const daysLeft = Math.max(0, Math.ceil((new Date(ch.fin)-new Date())/(1000*3600*24)));
          const myProg = getProgression(ch, currentUser.id);
          const myPct = Math.min(Math.round(myProg/ch.cible*100),100);
          const myDone = myProg>=ch.cible;
          return (
            <div key={ch.id} style={{background:"#fff",borderRadius:14,border:"0.5px solid #E2E8F0",overflow:"hidden"}}>
              {/* En-tête */}
              <div style={{background:"linear-gradient(135deg,#1D3557,#2a4a7a)",padding:"14px 18px",display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
                <div>
                  <div style={{color:"#fff",fontWeight:800,fontSize:15,marginBottom:3}}>🏆 {ch.titre}</div>
                  <div style={{color:"rgba(255,255,255,0.6)",fontSize:12}}>{ch.description}</div>
                </div>
                <div style={{textAlign:"right",flexShrink:0,marginLeft:12}}>
                  <div style={{background:daysLeft<=3?"#EF4444":"rgba(255,255,255,0.15)",color:"#fff",padding:"4px 10px",borderRadius:20,fontSize:11,fontWeight:700}}>
                    {daysLeft===0?"Dernier jour !":daysLeft<=3?`${daysLeft}j restants`:`J-${daysLeft}`}
                  </div>
                  <div style={{color:"rgba(255,255,255,0.5)",fontSize:10,marginTop:3}}>{fmtDate(ch.debut)} → {fmtDate(ch.fin)}</div>
                </div>
              </div>

              {/* Ma progression (vue agent) */}
              {!isManager && (
                <div style={{padding:"14px 18px",borderBottom:"0.5px solid #F1F5F9",background:myDone?"#F0FDF4":"#FAFAFA"}}>
                  <div style={{display:"flex",justifyContent:"space-between",marginBottom:8}}>
                    <span style={{fontWeight:700,fontSize:13,color:"#1D3557"}}>Ma progression</span>
                    <span style={{fontWeight:800,fontSize:14,color:myDone?"#10B981":myPct>=70?"#F59E0B":"#EF4444"}}>{myProg} / {ch.cible} {myDone&&"🎉"}</span>
                  </div>
                  <div style={{height:10,background:"#E2E8F0",borderRadius:5,overflow:"hidden",marginBottom:6}}>
                    <div style={{height:"100%",width:`${myPct}%`,background:myDone?"#10B981":myPct>=70?"#F59E0B":"#E63946",borderRadius:5,transition:"width .5s"}}/>
                  </div>
                  <div style={{fontSize:11,color:"#64748B"}}>
                    {myDone ? "✅ Objectif atteint !" : `Encore ${ch.cible-myProg} ${ch.type==="prospection"?"action(s)":"vente(s)"} pour atteindre l'objectif`}
                  </div>
                  {ch.recompense && <div style={{marginTop:6,fontSize:12,color:"#8B5CF6",fontWeight:700}}>🎁 Récompense : {ch.recompense}</div>}
                </div>
              )}

              {/* Classement agents (vue manager ou tous) */}
              {isManager && (
                <div style={{padding:"12px 18px"}}>
                  <div style={{fontWeight:700,color:"#1D3557",fontSize:12,marginBottom:10}}>Classement équipe</div>
                  {[...agents].map(a=>({...a,prog:getProgression(ch,a.id)}))
                    .sort((a,b)=>b.prog-a.prog)
                    .map((a,i)=>{
                    const pct=Math.min(Math.round(a.prog/ch.cible*100),100);
                    const done=a.prog>=ch.cible;
                    const medals=["🥇","🥈","🥉"];
                    return (
                      <div key={a.id} style={{display:"flex",alignItems:"center",gap:10,marginBottom:8}}>
                        <span style={{fontSize:16,width:24,textAlign:"center"}}>{medals[i]||`${i+1}.`}</span>
                        <span style={{fontSize:13,fontWeight:600,color:"#334155",width:120,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{a.nom}</span>
                        <div style={{flex:1,height:8,background:"#E2E8F0",borderRadius:4,overflow:"hidden"}}>
                          <div style={{height:"100%",width:`${pct}%`,background:done?"#10B981":pct>=70?"#F59E0B":"#E63946",borderRadius:4}}/>
                        </div>
                        <span style={{fontSize:12,fontWeight:700,color:done?"#10B981":"#334155",width:56,textAlign:"right"}}>{a.prog}/{ch.cible}</span>
                        {done && <span style={{fontSize:14}}>🏆</span>}
                      </div>
                    );
                  })}
                  {ch.recompense && <div style={{marginTop:8,fontSize:12,color:"#8B5CF6",fontWeight:700}}>🎁 {ch.recompense}</div>}
                  <div style={{marginTop:10,display:"flex",justifyContent:"flex-end"}}>
                    <button onClick={()=>archiver(ch.id)}
                      style={{background:"none",border:"0.5px solid #E2E8F0",borderRadius:7,padding:"4px 12px",cursor:"pointer",fontSize:11,color:"#64748B"}}>
                      Archiver
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {showForm && isManager && (
        <ChallengeForm initial={editing||{}} onSave={save} onClose={()=>{setShowForm(false);setEditing(null);}}/>
      )}
    </div>
  );
}

function ChallengeForm({ initial, onSave, onClose }) {
  const today = new Date().toISOString().slice(0,10);
  const [f,setF]=useState({titre:"",description:"",type:"prospection",cible:5,debut:today,fin:"",recompense:"",...initial});
  const set=(k,v)=>setF(p=>({...p,[k]:v}));
  return (
    <Modal title="🏆 Nouveau challenge" onClose={onClose}
      footer={<><button className="btn btn-secondary" onClick={onClose}>Annuler</button><button className="btn btn-primary" onClick={()=>onSave(f)}>Créer</button></>}>
      <div className="form-grid-2">
        <div className="form-group" style={{gridColumn:"1/-1"}}><label className="form-label">Titre</label>
          <input className="form-input" value={f.titre} onChange={e=>set("titre",e.target.value)} placeholder="Ex: 5 boîtages cette semaine"/>
        </div>
        <div className="form-group" style={{gridColumn:"1/-1"}}><label className="form-label">Description</label>
          <input className="form-input" value={f.description} onChange={e=>set("description",e.target.value)} placeholder="Détails du challenge"/>
        </div>
        <div className="form-group"><label className="form-label">Type</label>
          <select className="form-select" value={f.type} onChange={e=>set("type",e.target.value)}>
            <option value="prospection">📬 Actions de prospection</option>
            <option value="mandat">📋 Mandats exclusifs</option>
            <option value="vente">🏆 Ventes actées</option>
          </select>
        </div>
        <div className="form-group"><label className="form-label">Objectif (nombre)</label>
          <input className="form-input" type="number" value={f.cible} onChange={e=>set("cible",Number(e.target.value))}/>
        </div>
        <div className="form-group"><label className="form-label">Date début</label>
          <input className="form-input" type="date" value={f.debut} onChange={e=>set("debut",e.target.value)}/>
        </div>
        <div className="form-group"><label className="form-label">Date fin</label>
          <input className="form-input" type="date" value={f.fin} onChange={e=>set("fin",e.target.value)}/>
        </div>
        <div className="form-group" style={{gridColumn:"1/-1"}}><label className="form-label">Récompense</label>
          <input className="form-input" value={f.recompense} onChange={e=>set("recompense",e.target.value)} placeholder="Ex: Bon cadeau 50€, Badge Prospecteur..."/>
        </div>
      </div>
    </Modal>
  );
}
