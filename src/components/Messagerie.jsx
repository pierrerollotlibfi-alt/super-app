import { useState, useEffect, useRef } from "react";
import { useApp } from "../App";
import { avatarColor } from "./Shared";

// ─── MESSAGERIE INSTANTANÉE ───────────────────────────────────────────────────
// Conversations : 1 canal général + conversations privées entre users
// Les messages sont stockés dans localStorage via App.jsx (messages + convs)

export default function Messagerie({ currentUser, isManager, onUnread }) {
  const { users, messages, setMessages } = useApp();
  const [convActive, setConvActive] = useState("general");
  const [texte, setTexte]           = useState("");
  const [recherche, setRecherche]   = useState("");
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);

  const agents = users.filter(u => u.actif && u.id !== currentUser.id);
  const agenceId = currentUser.agenceId;

  // ── Conversations disponibles ─────────────────────────────────────────────
  const convs = [
    { id:"general", nom:"Équipe", icon:"👥", type:"group", description:"Canal général de l'agence" },
    { id:"managers", nom:"Managers", icon:"👔", type:"group", description:"Canal managers uniquement" },
    ...agents.map(u => ({
      id: `priv-${[currentUser.id, u.id].sort().join("-")}`,
      nom: u.nom,
      icon: null,
      type: "private",
      userId: u.id,
      avatar: u.avatar || u.nom[0],
      color: avatarColor(u.nom),
    }))
  ].filter(c => {
    if (c.id === "managers" && !isManager) return false;
    return true;
  });

  // ── Messages de la conversation active ───────────────────────────────────
  const msgsActifs = (messages || [])
    .filter(m => m.convId === convActive && m.agenceId === agenceId)
    .sort((a,b) => a.ts.localeCompare(b.ts));

  // ── Nombre de non-lus par conversation ────────────────────────────────────
  function getNonLus(convId) {
    return (messages||[]).filter(m =>
      m.convId === convId &&
      m.agenceId === agenceId &&
      m.auteurId !== currentUser.id &&
      !m.lus?.includes(currentUser.id)
    ).length;
  }

  const totalNonLus = convs.reduce((s,c) => s + getNonLus(c.id), 0);

  useEffect(() => {
    if (onUnread) onUnread(totalNonLus);
  }, [totalNonLus]);

  // ── Marquer comme lus en changeant de conv ────────────────────────────────
  useEffect(() => {
    setMessages(prev => (prev||[]).map(m => {
      if (m.convId !== convActive || m.agenceId !== agenceId) return m;
      if (m.auteurId === currentUser.id) return m;
      if (m.lus?.includes(currentUser.id)) return m;
      return { ...m, lus: [...(m.lus||[]), currentUser.id] };
    }));
  }, [convActive]);

  // ── Auto-scroll bas ───────────────────────────────────────────────────────
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior:"smooth" });
  }, [msgsActifs.length, convActive]);

  // ── Envoyer un message ────────────────────────────────────────────────────
  const envoyer = () => {
    const t = texte.trim();
    if (!t) return;
    const msg = {
      id:      "msg-"+Date.now(),
      convId:  convActive,
      agenceId,
      auteurId: currentUser.id,
      auteurNom: currentUser.nom,
      auteurAvatar: currentUser.avatar || currentUser.nom[0],
      texte:   t,
      ts:      new Date().toISOString(),
      lus:     [currentUser.id],
    };
    setMessages(prev => [...(prev||[]), msg]);
    setTexte("");
    inputRef.current?.focus();
  };

  // ── Formatage heure ───────────────────────────────────────────────────────
  function fmtHeure(ts) {
    const d = new Date(ts);
    const now = new Date();
    const isToday = d.toDateString() === now.toDateString();
    if (isToday) return d.toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"});
    return d.toLocaleDateString("fr-FR",{day:"numeric",month:"short"}) + " " + d.toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"});
  }

  // ── Grouper messages consécutifs du même auteur ───────────────────────────
  const msgsGroupes = msgsActifs.reduce((acc, m, i) => {
    const prev = msgsActifs[i-1];
    const first = !prev || prev.auteurId !== m.auteurId ||
      (new Date(m.ts) - new Date(prev.ts)) > 5*60*1000;
    acc.push({...m, first});
    return acc;
  }, []);

  const convInfo = convs.find(c=>c.id===convActive);

  // ── Filtrer par recherche ─────────────────────────────────────────────────
  const convsFiltrees = convs.filter(c =>
    !recherche || c.nom.toLowerCase().includes(recherche.toLowerCase())
  );

  return (
    <div style={{display:"flex",height:"calc(100vh - 120px)",minHeight:480,background:"#fff",borderRadius:14,border:"0.5px solid #E2E8F0",overflow:"hidden"}}>

      {/* ── SIDEBAR CONVS ── */}
      <div style={{width:260,borderRight:"0.5px solid #E2E8F0",display:"flex",flexDirection:"column",background:"#F8FAFC",flexShrink:0}}>
        <div style={{padding:"12px 14px",borderBottom:"0.5px solid #E2E8F0"}}>
          <div style={{fontWeight:800,color:"#1D3557",fontSize:14,marginBottom:8}}>
            💬 Messages
            {totalNonLus>0 && (
              <span style={{marginLeft:8,background:"#E63946",color:"#fff",borderRadius:20,padding:"1px 8px",fontSize:11,fontWeight:700}}>{totalNonLus}</span>
            )}
          </div>
          <input
            placeholder="Rechercher..."
            value={recherche}
            onChange={e=>setRecherche(e.target.value)}
            style={{width:"100%",border:"0.5px solid #E2E8F0",borderRadius:8,padding:"7px 10px",fontSize:12,background:"#fff",boxSizing:"border-box",outline:"none"}}
          />
        </div>

        <div style={{flex:1,overflowY:"auto"}}>
          {/* Groupes */}
          <div style={{padding:"8px 10px 2px",fontSize:9,fontWeight:700,color:"#94A3B8",letterSpacing:1,textTransform:"uppercase"}}>Canaux</div>
          {convsFiltrees.filter(c=>c.type==="group").map(c=>{
            const nl = getNonLus(c.id);
            const dernierMsg = [...(messages||[])].filter(m=>m.convId===c.id&&m.agenceId===agenceId).sort((a,b)=>b.ts.localeCompare(a.ts))[0];
            return (
              <button key={c.id} onClick={()=>setConvActive(c.id)}
                style={{display:"flex",alignItems:"center",gap:10,padding:"10px 14px",width:"100%",border:"none",background:convActive===c.id?"#EFF6FF":"transparent",cursor:"pointer",textAlign:"left",borderLeft:convActive===c.id?"3px solid #E63946":"3px solid transparent"}}>
                <div style={{width:36,height:36,borderRadius:"50%",background:convActive===c.id?"#E63946":"#E2E8F0",display:"flex",alignItems:"center",justifyContent:"center",fontSize:16,flexShrink:0}}>
                  {c.icon}
                </div>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                    <span style={{fontWeight:nl>0?800:600,fontSize:13,color:"#1D3557"}}>{c.nom}</span>
                    {nl>0 && <span style={{background:"#E63946",color:"#fff",borderRadius:20,padding:"1px 7px",fontSize:10,fontWeight:800}}>{nl}</span>}
                  </div>
                  {dernierMsg && <div style={{fontSize:11,color:"#94A3B8",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{dernierMsg.auteurNom.split(" ")[0]} : {dernierMsg.texte}</div>}
                </div>
              </button>
            );
          })}

          {/* Privés */}
          <div style={{padding:"10px 10px 2px",fontSize:9,fontWeight:700,color:"#94A3B8",letterSpacing:1,textTransform:"uppercase"}}>Messages privés</div>
          {convsFiltrees.filter(c=>c.type==="private").map(c=>{
            const nl = getNonLus(c.id);
            const dernierMsg = [...(messages||[])].filter(m=>m.convId===c.id&&m.agenceId===agenceId).sort((a,b)=>b.ts.localeCompare(a.ts))[0];
            const userOnline = false;
            return (
              <button key={c.id} onClick={()=>setConvActive(c.id)}
                style={{display:"flex",alignItems:"center",gap:10,padding:"10px 14px",width:"100%",border:"none",background:convActive===c.id?"#EFF6FF":"transparent",cursor:"pointer",textAlign:"left",borderLeft:convActive===c.id?"3px solid #E63946":"3px solid transparent"}}>
                <div style={{position:"relative",flexShrink:0}}>
                  <div style={{width:36,height:36,borderRadius:"50%",background:c.color,display:"flex",alignItems:"center",justifyContent:"center",fontSize:13,fontWeight:800,color:"#fff"}}>
                    {c.avatar}
                  </div>
                </div>
                <div style={{flex:1,minWidth:0}}>
                  <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
                    <span style={{fontWeight:nl>0?800:600,fontSize:13,color:"#1D3557"}}>{c.nom}</span>
                    {nl>0 && <span style={{background:"#E63946",color:"#fff",borderRadius:20,padding:"1px 7px",fontSize:10,fontWeight:800}}>{nl}</span>}
                  </div>
                  {dernierMsg
                    ? <div style={{fontSize:11,color:"#94A3B8",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{dernierMsg.texte}</div>
                    : <div style={{fontSize:11,color:"#CBD5E1"}}>Aucun message</div>
                  }
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── ZONE MESSAGES ── */}
      <div style={{flex:1,display:"flex",flexDirection:"column",minWidth:0}}>
        {/* Header conv */}
        <div style={{padding:"12px 18px",borderBottom:"0.5px solid #E2E8F0",display:"flex",alignItems:"center",gap:12,background:"#fff",flexShrink:0}}>
          {convInfo?.type==="group" ? (
            <div style={{width:38,height:38,borderRadius:"50%",background:"#E63946",display:"flex",alignItems:"center",justifyContent:"center",fontSize:18}}>{convInfo.icon}</div>
          ) : (
            <div style={{width:38,height:38,borderRadius:"50%",background:convInfo?.color,display:"flex",alignItems:"center",justifyContent:"center",fontWeight:800,color:"#fff",fontSize:14}}>{convInfo?.avatar}</div>
          )}
          <div>
            <div style={{fontWeight:800,color:"#1D3557",fontSize:14}}>{convInfo?.nom}</div>
            <div style={{fontSize:11,color:"#94A3B8"}}>{convInfo?.description||"Conversation privée"}</div>
          </div>
        </div>

        {/* Messages */}
        <div style={{flex:1,overflowY:"auto",padding:"16px 18px",display:"flex",flexDirection:"column",gap:2,background:"#FAFBFC"}}>
          {msgsGroupes.length===0 && (
            <div style={{flex:1,display:"flex",alignItems:"center",justifyContent:"center",flexDirection:"column",gap:10,color:"#CBD5E1"}}>
              <div style={{fontSize:40}}>💬</div>
              <div style={{fontSize:14,fontWeight:600}}>Aucun message pour l'instant</div>
              <div style={{fontSize:12}}>Soyez le premier à écrire !</div>
            </div>
          )}

          {msgsGroupes.map((m, i) => {
            const moi = m.auteurId === currentUser.id;
            return (
              <div key={m.id} style={{display:"flex",flexDirection:moi?"row-reverse":"row",alignItems:"flex-end",gap:8,marginTop:m.first?10:2}}>
                {/* Avatar */}
                {!moi && m.first && (
                  <div style={{width:30,height:30,borderRadius:"50%",background:avatarColor(m.auteurNom),display:"flex",alignItems:"center",justifyContent:"center",fontWeight:800,color:"#fff",fontSize:11,flexShrink:0,marginBottom:2}}>
                    {m.auteurAvatar}
                  </div>
                )}
                {!moi && !m.first && <div style={{width:30,flexShrink:0}}/>}

                <div style={{maxWidth:"68%",display:"flex",flexDirection:"column",alignItems:moi?"flex-end":"flex-start"}}>
                  {m.first && !moi && (
                    <span style={{fontSize:11,color:"#94A3B8",marginBottom:3,marginLeft:4}}>{m.auteurNom}</span>
                  )}
                  <div style={{
                    background: moi ? "#E63946" : "#fff",
                    color: moi ? "#fff" : "#1D3557",
                    padding:"9px 14px",
                    borderRadius: moi ? "18px 18px 4px 18px" : "18px 18px 18px 4px",
                    fontSize:13,
                    lineHeight:1.5,
                    border: moi ? "none" : "0.5px solid #E2E8F0",
                    wordBreak:"break-word",
                  }}>
                    {m.texte}
                  </div>
                  <span style={{fontSize:10,color:"#CBD5E1",marginTop:3,marginLeft:4,marginRight:4}}>
                    {fmtHeure(m.ts)}
                    {moi && " ✓✓"}
                  </span>
                </div>
              </div>
            );
          })}
          <div ref={messagesEndRef}/>
        </div>

        {/* Zone saisie */}
        <div style={{padding:"12px 16px",borderTop:"0.5px solid #E2E8F0",background:"#fff",display:"flex",gap:8,alignItems:"flex-end",flexShrink:0}}>
          <textarea
            ref={inputRef}
            value={texte}
            onChange={e=>setTexte(e.target.value)}
            onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();envoyer();}}}
            placeholder="Écrire un message... (Entrée pour envoyer)"
            rows={1}
            style={{
              flex:1,border:"0.5px solid #E2E8F0",borderRadius:22,padding:"10px 16px",
              fontSize:13,resize:"none",outline:"none",fontFamily:"inherit",
              maxHeight:100,overflowY:"auto",lineHeight:1.5,
              background:"#F8FAFC",
            }}
          />
          <button onClick={envoyer}
            disabled={!texte.trim()}
            style={{
              width:40,height:40,borderRadius:"50%",border:"none",
              background:texte.trim()?"#E63946":"#E2E8F0",
              color:texte.trim()?"#fff":"#94A3B8",
              cursor:texte.trim()?"pointer":"default",
              fontSize:16,display:"flex",alignItems:"center",justifyContent:"center",
              flexShrink:0,transition:"all .15s"
            }}>
            ➤
          </button>
        </div>
      </div>
    </div>
  );
}
