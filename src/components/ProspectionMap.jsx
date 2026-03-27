import { useState, useEffect, useRef, useCallback } from "react";
import { useApp } from "../App";
import { Modal, fmtDate, avatarColor } from "./Shared";

const MAPBOX_TOKEN = "pk.eyJ1Ijoib3JwaWRlY2xpY2ltbW8iLCJhIjoiY21uOHB5c2duMDBrZzJycXd6cmQ5cXNwcCJ9.k4utkv8sd__3bxpSFBjijA";

const TYPES_ACTION = [
  { id:"boitage", label:"Boîtage flyers",     icon:"📬", color:"#3B82F6" },
  { id:"porte",   label:"Porte-à-porte",       icon:"🚪", color:"#8B5CF6" },
  { id:"visite",  label:"Visite de bien",       icon:"🏠", color:"#10B981" },
  { id:"projet",  label:"Projet vente 6 mois", icon:"📅", color:"#F59E0B" },
];

function diffMois(dateStr) {
  if (!dateStr) return 999;
  const d = new Date(dateStr);
  const now = new Date();
  return (now.getFullYear()-d.getFullYear())*12+(now.getMonth()-d.getMonth());
}

function couleurStatut(actions, delai) {
  if (!actions || actions.length === 0) return "#EF4444";
  const derniere = [...actions].sort((a,b)=>b.date.localeCompare(a.date))[0];
  return diffMois(derniere.date) > delai ? "#F59E0B" : "#10B981";
}

// ─── COMPOSANT PRINCIPAL ──────────────────────────────────────────────────────
export default function ProspectionMap({ currentUser, isManager }) {
  const { users, prospection, setProspection, prospConfig, setProspConfig } = useApp();
  const mapContainer = useRef(null);
  const map          = useRef(null);
  const markersRef   = useRef([]);
  const popupRef     = useRef(null);

  const [mapLoaded,       setMapLoaded]       = useState(false);
  const [selectedRue,     setSelectedRue]     = useState(null);
  const [showActionForm,  setShowActionForm]  = useState(false);
  const [showConfig,      setShowConfig]      = useState(false);
  const [styleMode,       setStyleMode]       = useState("streets"); // streets | satellite
  const [zoom,            setZoom]            = useState(12);
  const [stats,           setStats]           = useState({ prospectees:0, rappel:0, total:0 });

  const delai  = prospConfig?.delaiRappelMois ?? 2;
  const agents = users.filter(u => u.role==="agent" && u.actif);

  const actionsRue = selectedRue
    ? prospection.filter(a => a.rueId === selectedRue.id).sort((a,b)=>b.date.localeCompare(a.date))
    : [];

  // ── Charge Mapbox GL JS depuis CDN ──────────────────────────────────────────
  useEffect(() => {
    if (window.mapboxgl) { initMap(); return; }
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = "https://api.mapbox.com/mapbox-gl-js/v3.3.0/mapbox-gl.css";
    document.head.appendChild(link);
    const script = document.createElement("script");
    script.src = "https://api.mapbox.com/mapbox-gl-js/v3.3.0/mapbox-gl.js";
    script.onload = initMap;
    document.head.appendChild(script);
    return () => { if (map.current) { map.current.remove(); map.current = null; } };
  }, []);

  function initMap() {
    if (map.current || !mapContainer.current) return;
    window.mapboxgl.accessToken = MAPBOX_TOKEN;
    map.current = new window.mapboxgl.Map({
      container: mapContainer.current,
      style: "mapbox://styles/mapbox/streets-v12",
      center: [2.2945, 49.8942],
      zoom: 12,
      language: "fr",
    });
    map.current.addControl(new window.mapboxgl.NavigationControl(), "top-right");
    map.current.addControl(new window.mapboxgl.ScaleControl({ unit:"metric" }), "bottom-left");
    map.current.on("load", () => {
      setMapLoaded(true);
      addRoadLayer();
    });
    map.current.on("zoom", () => setZoom(Math.round(map.current.getZoom())));
  }

  // ── Layer rues colorées ──────────────────────────────────────────────────────
  function addRoadLayer() {
    if (!map.current) return;
    // Couche de surbrillance des rues prospectées
    if (!map.current.getSource("prospection-roads")) {
      map.current.addSource("prospection-roads", {
        type: "geojson",
        data: { type:"FeatureCollection", features:[] }
      });
      map.current.addLayer({
        id: "prospection-roads-layer",
        type: "line",
        source: "prospection-roads",
        layout: { "line-join":"round", "line-cap":"round" },
        paint: {
          "line-color": ["get","color"],
          "line-width": 5,
          "line-opacity": 0.85,
        }
      });
    }
  }

  // ── Mise à jour des marqueurs ────────────────────────────────────────────────
  useEffect(() => {
    if (!mapLoaded || !map.current) return;
    markersRef.current.forEach(m => m.remove());
    markersRef.current = [];

    // Groupe par rue
    const ruesProsp = {};
    prospection.forEach(a => {
      if (!a.rueId) return;
      if (!ruesProsp[a.rueId]) ruesProsp[a.rueId] = { actions:[], coords:a.coords, nom:a.rueNom };
      ruesProsp[a.rueId].actions.push(a);
    });

    let prospectees=0, rappelCount=0;
    Object.entries(ruesProsp).forEach(([rueId, data]) => {
      if (!data.coords) return;
      const couleur = couleurStatut(data.actions, delai);
      if (couleur === "#10B981") prospectees++;
      else if (couleur === "#F59E0B") rappelCount++;

      const el = document.createElement("div");
      el.style.cssText = `
        width:28px;height:28px;border-radius:50%;
        background:${couleur};border:3px solid #fff;
        box-shadow:0 2px 8px rgba(0,0,0,0.3);
        cursor:pointer;display:flex;align-items:center;justify-content:center;
        font-size:11px;font-weight:800;color:#fff;
      `;
      el.textContent = data.actions.length;
      el.title = data.nom;

      const marker = new window.mapboxgl.Marker({ element:el, anchor:"center" })
        .setLngLat(data.coords)
        .addTo(map.current);

      el.addEventListener("click", e => {
        e.stopPropagation();
        setSelectedRue({ id:rueId, nom:data.nom, coords:data.coords });
      });
      markersRef.current.push(marker);
    });

    setStats({ prospectees, rappel:rappelCount, total:Object.keys(ruesProsp).length });
  }, [mapLoaded, prospection, delai]);

  // ── Changement de style (streets / satellite) ────────────────────────────────
  useEffect(() => {
    if (!map.current || !mapLoaded) return;
    const style = styleMode === "satellite"
      ? "mapbox://styles/mapbox/satellite-streets-v12"
      : "mapbox://styles/mapbox/streets-v12";
    map.current.setStyle(style);
    map.current.once("styledata", () => addRoadLayer());
  }, [styleMode]);

  // ── Clic sur la carte pour sélectionner une rue ─────────────────────────────
  useEffect(() => {
    if (!mapLoaded || !map.current) return;
    const handleClick = (e) => {
      if (zoom < 14) return; // seulement en zoom rue
      const features = map.current.queryRenderedFeatures(e.point, {
        layers: ["road-label", "road-street", "road-secondary-tertiary", "road-primary", "road-minor"]
      });
      if (features.length > 0) {
        const f = features[0];
        const nom = f.properties?.name || f.properties?.ref || "Rue sans nom";
        const rueId = "rue-" + nom.toLowerCase().replace(/[^a-z0-9]/g,"_");
        setSelectedRue({ id:rueId, nom, coords:[e.lngLat.lng, e.lngLat.lat] });
      }
    };
    map.current.on("click", handleClick);
    return () => map.current?.off("click", handleClick);
  }, [mapLoaded, zoom]);

  const handleSaveAction = (action) => {
    setProspection(prev => [...prev, {
      ...action,
      id: "p-"+Date.now(),
      rueId: selectedRue.id,
      rueNom: selectedRue.nom,
      coords: selectedRue.coords,
      agenceId: currentUser.agenceId,
    }]);
    setShowActionForm(false);
  };

  return (
    <div style={{display:"flex",flexDirection:"column",gap:12}}>

      {/* ── BARRE DE STATUT ── */}
      <div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"center"}}>
        {[
          {label:"Rues prospectées",  count:stats.prospectees, color:"#059669", bg:"#F0FDF4", icon:"🟢"},
          {label:`Rappel > ${delai}m`,count:stats.rappel,      color:"#D97706", bg:"#FFFBEB", icon:"🟡"},
          {label:"Total suivi",       count:stats.total,        color:"#1D3557", bg:"#EFF6FF", icon:"📍"},
        ].map(s=>(
          <div key={s.label} style={{background:s.bg,border:`1px solid ${s.color}33`,borderRadius:10,padding:"8px 14px",display:"flex",alignItems:"center",gap:8}}>
            <span style={{fontSize:14}}>{s.icon}</span>
            <div>
              <div style={{fontWeight:800,fontSize:18,color:s.color,lineHeight:1}}>{s.count}</div>
              <div style={{fontSize:11,color:s.color,fontWeight:600}}>{s.label}</div>
            </div>
          </div>
        ))}
        <div style={{flex:1}}/>

        {/* Style toggle */}
        <div style={{display:"flex",gap:4,background:"#F1F5F9",borderRadius:8,padding:3}}>
          {[{v:"streets",l:"🗺️ Plan"},{v:"satellite",l:"🛰️ Satellite"}].map(s=>(
            <button key={s.v} onClick={()=>setStyleMode(s.v)}
              style={{padding:"5px 12px",borderRadius:6,border:"none",fontWeight:700,fontSize:12,cursor:"pointer",
                background:styleMode===s.v?"#fff":"transparent",
                color:styleMode===s.v?"var(--navy)":"var(--g400)",
                boxShadow:styleMode===s.v?"0 1px 4px #0002":"none"}}>
              {s.l}
            </button>
          ))}
        </div>

        {isManager && (
          <button onClick={()=>setShowConfig(true)}
            style={{background:"var(--g100)",border:"none",borderRadius:8,padding:"7px 14px",cursor:"pointer",fontSize:12,fontWeight:700,color:"var(--g700)"}}>
            ⚙️ Délai : {delai} mois
          </button>
        )}
      </div>

      {/* ── HINT ZOOM ── */}
      {zoom < 14 && (
        <div style={{background:"#EFF6FF",border:"1px solid #BFDBFE",borderRadius:8,padding:"8px 14px",fontSize:12,color:"#1D4ED8",fontWeight:600}}>
          💡 Zoomez sur une rue (niveau {zoom}/14+) pour pouvoir la sélectionner et enregistrer une action de prospection
        </div>
      )}

      <div style={{display:"grid",gridTemplateColumns:"1fr 340px",gap:14}}>

        {/* ── CARTE MAPBOX ── */}
        <div style={{borderRadius:14,overflow:"hidden",border:"0.5px solid var(--g200)",boxShadow:"0 1px 8px #0001",position:"relative",minHeight:520}}>
          <div ref={mapContainer} style={{width:"100%",height:"100%",minHeight:520}}/>
          {!mapLoaded && (
            <div style={{position:"absolute",inset:0,display:"flex",alignItems:"center",justifyContent:"center",background:"#F8FAFC",flexDirection:"column",gap:12}}>
              <div style={{fontSize:32}}>🗺️</div>
              <div style={{fontWeight:700,color:"var(--navy)"}}>Chargement de la carte…</div>
            </div>
          )}
          {/* Badge niveau zoom */}
          <div style={{position:"absolute",bottom:32,right:10,background:"rgba(255,255,255,0.92)",borderRadius:7,padding:"4px 10px",fontSize:11,fontWeight:700,color:"var(--navy)",boxShadow:"0 1px 4px #0002",pointerEvents:"none"}}>
            Zoom : {zoom}
          </div>
        </div>

        {/* ── PANNEAU LATÉRAL ── */}
        <div style={{display:"flex",flexDirection:"column",gap:12}}>
          {selectedRue ? (
            <RuePanel
              rue={selectedRue}
              actions={actionsRue}
              delai={delai}
              agents={agents}
              currentUser={currentUser}
              isManager={isManager}
              onAddAction={()=>setShowActionForm(true)}
              onClose={()=>setSelectedRue(null)}
              onDelete={(id)=>{
                const a = prospection.find(x=>x.id===id);
                if (isManager || a?.agentId===currentUser.id)
                  setProspection(prev=>prev.filter(x=>x.id!==id));
              }}
            />
          ) : (
            <div style={{background:"#fff",borderRadius:14,border:"0.5px solid var(--g200)",padding:24,textAlign:"center",color:"var(--g400)"}}>
              <div style={{fontSize:40,marginBottom:10}}>🗺️</div>
              <div style={{fontWeight:700,fontSize:14,color:"var(--navy)",marginBottom:6}}>Sélectionnez une rue</div>
              <div style={{fontSize:12,lineHeight:1.6}}>
                Zoomez sur la carte jusqu'au niveau rue, puis cliquez sur une rue pour voir son historique et ajouter une action de prospection.
              </div>
            </div>
          )}

          {/* Dernières rues prospectées */}
          <DernieresRues prospection={prospection} delai={delai} onSelect={(rueId,rueNom,coords)=>setSelectedRue({id:rueId,nom:rueNom,coords})} map={map}/>
        </div>
      </div>

      {/* ── TABLEAU ACTIONS RÉCENTES ── */}
      <ActionsRecentes
        prospection={prospection}
        agents={agents}
        currentUser={currentUser}
        isManager={isManager}
        setProspection={setProspection}
      />

      {/* ── MODALS ── */}
      {showActionForm && selectedRue && (
        <ActionForm
          rue={selectedRue}
          agents={agents}
          currentUser={currentUser}
          isManager={isManager}
          onSave={handleSaveAction}
          onClose={()=>setShowActionForm(false)}
        />
      )}
      {showConfig && (
        <ConfigModal
          delai={delai}
          onSave={v=>{setProspConfig({...prospConfig,delaiRappelMois:v});setShowConfig(false);}}
          onClose={()=>setShowConfig(false)}
        />
      )}
    </div>
  );
}

// ─── PANNEAU RUE ──────────────────────────────────────────────────────────────
function RuePanel({ rue, actions, delai, agents, currentUser, isManager, onAddAction, onClose, onDelete }) {
  const derniere = actions[0];
  const mois = derniere ? diffMois(derniere.date) : null;
  const statut = !derniere ? "jamais" : mois > delai ? "rappel" : "ok";
  const couleur = statut==="ok"?"#059669":statut==="rappel"?"#D97706":"#DC2626";
  const bg = statut==="ok"?"#F0FDF4":statut==="rappel"?"#FFFBEB":"#FEF2F2";

  return (
    <div style={{background:"#fff",borderRadius:14,border:"0.5px solid var(--g200)",overflow:"hidden",boxShadow:"0 1px 8px #0001"}}>
      <div style={{background:"var(--navy)",padding:"12px 16px",display:"flex",justifyContent:"space-between",alignItems:"flex-start"}}>
        <div>
          <div style={{color:"#fff",fontWeight:800,fontSize:14,marginBottom:2}}>📍 {rue.nom}</div>
          <div style={{color:"rgba(255,255,255,0.5)",fontSize:11}}>
            {actions.length} action{actions.length!==1?"s":""} enregistrée{actions.length!==1?"s":""}
          </div>
        </div>
        <button onClick={onClose} style={{background:"none",border:"none",color:"rgba(255,255,255,0.5)",fontSize:20,cursor:"pointer",lineHeight:1,padding:0}}>×</button>
      </div>

      <div style={{padding:"10px 14px",background:bg,display:"flex",justifyContent:"space-between",alignItems:"center"}}>
        <span style={{fontSize:12,fontWeight:700,color:couleur}}>
          {statut==="ok"?`✅ Il y a ${mois} mois`:statut==="rappel"?`⚠️ ${mois} mois — rappel requis`:"🔴 Jamais prospectée"}
        </span>
        <button onClick={onAddAction}
          style={{background:"#E63946",border:"none",color:"#fff",padding:"5px 12px",borderRadius:7,fontWeight:700,fontSize:11,cursor:"pointer"}}>
          + Action
        </button>
      </div>

      <div style={{maxHeight:260,overflowY:"auto",padding:"10px 14px"}}>
        {actions.length===0 ? (
          <div style={{textAlign:"center",color:"var(--g400)",fontSize:12,padding:"16px 0"}}>
            Aucune action enregistrée sur cette rue
          </div>
        ) : actions.map(a => {
          const agent = agents.find(x=>x.id===a.agentId);
          const type  = TYPES_ACTION.find(t=>t.id===a.type);
          const canDel = isManager || a.agentId===currentUser.id;
          return (
            <div key={a.id} style={{marginBottom:10,padding:"10px 12px",background:"var(--g50)",borderRadius:10,border:"0.5px solid var(--g100)"}}>
              <div style={{display:"flex",justifyContent:"space-between",alignItems:"flex-start",marginBottom:4}}>
                <div style={{display:"flex",alignItems:"center",gap:6}}>
                  <span style={{fontSize:16}}>{type?.icon||"📌"}</span>
                  <span style={{fontWeight:700,fontSize:12,color:"var(--navy)"}}>{type?.label||a.type}</span>
                </div>
                {canDel && <button onClick={()=>onDelete(a.id)} style={{background:"none",border:"none",color:"#EF4444",cursor:"pointer",fontSize:13}}>✕</button>}
              </div>
              <div style={{fontSize:11,color:"var(--g500)",marginBottom:3}}>{fmtDate(a.date)} · {agent?.nom||"—"}</div>
              {a.notes && <div style={{fontSize:11,color:"var(--g700)",fontStyle:"italic",marginBottom:4}}>"{a.notes}"</div>}
              {/* Photos */}
              {a.photos && a.photos.length > 0 && (
                <div style={{display:"flex",gap:6,flexWrap:"wrap",marginTop:6}}>
                  {a.photos.map((p,i) => (
                    <img key={i} src={p} alt={`photo-${i}`}
                      style={{width:64,height:64,objectFit:"cover",borderRadius:7,border:"0.5px solid var(--g200)",cursor:"pointer"}}
                      onClick={()=>window.open(p,"_blank")}/>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ─── DERNIÈRES RUES ──────────────────────────────────────────────────────────
function DernieresRues({ prospection, delai, onSelect, map }) {
  const rues = {};
  prospection.forEach(a => {
    if (!a.rueId) return;
    if (!rues[a.rueId]) rues[a.rueId] = { id:a.rueId, nom:a.rueNom, coords:a.coords, actions:[] };
    rues[a.rueId].actions.push(a);
  });

  const rappel = Object.values(rues)
    .filter(r => {
      const d = [...r.actions].sort((a,b)=>b.date.localeCompare(a.date))[0];
      return diffMois(d?.date) > delai;
    })
    .sort((a,b) => {
      const da = [...a.actions].sort((x,y)=>y.date.localeCompare(x.date))[0];
      const db = [...b.actions].sort((x,y)=>y.date.localeCompare(x.date))[0];
      return diffMois(da?.date) - diffMois(db?.date);
    })
    .slice(0, 6);

  if (rappel.length === 0) return null;

  return (
    <div style={{background:"#FFFBEB",borderRadius:12,border:"1px solid #FDE68A",overflow:"hidden"}}>
      <div style={{padding:"10px 14px",borderBottom:"1px solid #FDE68A",fontWeight:800,color:"#92400E",fontSize:12}}>
        ⚠️ Rues à re-prospecter
      </div>
      <div style={{padding:"8px 10px",display:"flex",flexDirection:"column",gap:5}}>
        {rappel.map(r => {
          const d = [...r.actions].sort((a,b)=>b.date.localeCompare(a.date))[0];
          return (
            <button key={r.id} onClick={()=>{
              onSelect(r.id,r.nom,r.coords);
              if(map.current && r.coords) map.current.flyTo({center:r.coords,zoom:16});
            }}
              style={{display:"flex",justifyContent:"space-between",alignItems:"center",background:"#fff",border:"0.5px solid #FDE68A",borderRadius:7,padding:"6px 10px",cursor:"pointer",textAlign:"left",width:"100%"}}>
              <span style={{fontSize:12,fontWeight:700,color:"#92400E",overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap",maxWidth:180}}>{r.nom}</span>
              <span style={{fontSize:11,color:"#B45309",fontWeight:600,flexShrink:0,marginLeft:8}}>{diffMois(d?.date)} mois</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── ACTIONS RÉCENTES ─────────────────────────────────────────────────────────
function ActionsRecentes({ prospection, agents, currentUser, isManager, setProspection }) {
  const recentes = [...prospection].sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10);
  if (recentes.length === 0) return null;
  return (
    <div style={{background:"#fff",borderRadius:14,border:"0.5px solid var(--g200)",overflow:"hidden"}}>
      <div style={{padding:"12px 16px",borderBottom:"0.5px solid var(--g100)",fontWeight:800,color:"var(--navy)",fontSize:14}}>
        📋 Dernières actions de prospection
      </div>
      <div style={{overflowX:"auto"}}>
        <table style={{width:"100%",borderCollapse:"collapse",fontSize:12}}>
          <thead>
            <tr style={{background:"var(--g50)"}}>
              {["Date","Rue","Type","Agent","Notes","Photos",""].map(h=>(
                <th key={h} style={{padding:"9px 12px",textAlign:"left",fontSize:10,color:"var(--g400)",fontWeight:700,letterSpacing:.8,textTransform:"uppercase",borderBottom:"0.5px solid var(--g100)"}}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {recentes.map(a => {
              const agent = agents.find(x=>x.id===a.agentId);
              const type  = TYPES_ACTION.find(t=>t.id===a.type);
              const canDel = isManager || a.agentId===currentUser.id;
              return (
                <tr key={a.id} style={{borderBottom:"0.5px solid var(--g100)"}}>
                  <td style={{padding:"9px 12px",fontWeight:700,color:"var(--navy)",whiteSpace:"nowrap"}}>{fmtDate(a.date)}</td>
                  <td style={{padding:"9px 12px",fontWeight:600,maxWidth:160,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{a.rueNom||"—"}</td>
                  <td style={{padding:"9px 12px"}}>
                    <span style={{background:type?.color+"22",color:type?.color,padding:"2px 8px",borderRadius:6,fontWeight:700,fontSize:11,whiteSpace:"nowrap"}}>
                      {type?.icon} {type?.label||a.type}
                    </span>
                  </td>
                  <td style={{padding:"9px 12px",whiteSpace:"nowrap"}}>{agent?.nom||"—"}</td>
                  <td style={{padding:"9px 12px",color:"var(--g500)",fontStyle:"italic",maxWidth:140,overflow:"hidden",textOverflow:"ellipsis",whiteSpace:"nowrap"}}>{a.notes||"—"}</td>
                  <td style={{padding:"9px 12px"}}>
                    {a.photos?.length>0 && (
                      <div style={{display:"flex",gap:4}}>
                        {a.photos.slice(0,3).map((p,i)=>(
                          <img key={i} src={p} alt="" style={{width:32,height:32,objectFit:"cover",borderRadius:5,cursor:"pointer"}} onClick={()=>window.open(p,"_blank")}/>
                        ))}
                        {a.photos.length>3 && <span style={{fontSize:11,color:"var(--g400)",alignSelf:"center"}}>+{a.photos.length-3}</span>}
                      </div>
                    )}
                  </td>
                  <td style={{padding:"9px 12px"}}>
                    {canDel && <button onClick={()=>setProspection(prev=>prev.filter(x=>x.id!==a.id))} style={{background:"none",border:"none",color:"#EF4444",cursor:"pointer",fontSize:13}}>✕</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ─── FORMULAIRE ACTION + PHOTOS ───────────────────────────────────────────────
function ActionForm({ rue, agents, currentUser, isManager, onSave, onClose }) {
  const today = new Date().toISOString().slice(0,10);
  const [f, setF] = useState({
    type:"boitage", date:today,
    agentId: isManager ? "" : currentUser.id,
    notes:"", photos:[]
  });
  const [uploading, setUploading] = useState(false);
  const set = (k,v) => setF(p=>({...p,[k]:v}));

  const handlePhotos = (e) => {
    const files = Array.from(e.target.files);
    setUploading(true);
    Promise.all(files.map(file => new Promise(resolve => {
      const reader = new FileReader();
      reader.onload = ev => resolve(ev.target.result);
      reader.readAsDataURL(file);
    }))).then(results => {
      setF(p=>({...p, photos:[...p.photos,...results]}));
      setUploading(false);
    });
  };

  const removePhoto = (i) => setF(p=>({...p, photos:p.photos.filter((_,idx)=>idx!==i)}));

  const valid = f.type && f.date && f.agentId;

  return (
    <Modal title={`📌 Nouvelle action — ${rue.nom}`} onClose={onClose}
      footer={<>
        <button className="btn btn-secondary" onClick={onClose}>Annuler</button>
        <button className="btn btn-primary" onClick={()=>valid&&onSave(f)} style={{opacity:valid?1:0.5}}>
          Enregistrer
        </button>
      </>}>

      <div className="form-grid-2">
        <div className="form-group">
          <label className="form-label">Type d'action</label>
          <select className="form-select" value={f.type} onChange={e=>set("type",e.target.value)}>
            {TYPES_ACTION.map(t=><option key={t.id} value={t.id}>{t.icon} {t.label}</option>)}
          </select>
        </div>
        <div className="form-group">
          <label className="form-label">Date</label>
          <input className="form-input" type="date" value={f.date} onChange={e=>set("date",e.target.value)}/>
        </div>
        <div className="form-group" style={{gridColumn:"1/-1"}}>
          <label className="form-label">Agent commercial</label>
          {isManager ? (
            <select className="form-select" value={f.agentId} onChange={e=>set("agentId",e.target.value)}>
              <option value="">— Choisir —</option>
              {agents.map(a=><option key={a.id} value={a.id}>{a.nom}</option>)}
            </select>
          ) : (
            <input className="form-input" value={currentUser.nom} disabled style={{background:"var(--g50)",color:"var(--g500)"}}/>
          )}
        </div>
        <div className="form-group" style={{gridColumn:"1/-1"}}>
          <label className="form-label">Notes (optionnel)</label>
          <textarea className="form-input" rows={3}
            placeholder="Ex: 50 flyers distribués rue entière, contact intéressé au n°12..."
            value={f.notes} onChange={e=>set("notes",e.target.value)}
            style={{resize:"vertical",fontFamily:"inherit"}}/>
        </div>
      </div>

      {/* ── UPLOAD PHOTOS ── */}
      <div style={{marginTop:4}}>
        <label className="form-label" style={{marginBottom:8,display:"block"}}>
          📷 Photos (flyer, terrain, document...)
        </label>
        <label style={{
          display:"flex",alignItems:"center",justifyContent:"center",gap:8,
          border:"2px dashed var(--g200)",borderRadius:10,padding:"14px",
          cursor:"pointer",background:"var(--g50)",marginBottom:10
        }}>
          <input type="file" accept="image/*" multiple onChange={handlePhotos} style={{display:"none"}}/>
          <span style={{fontSize:20}}>📎</span>
          <span style={{fontSize:13,color:"var(--g500)",fontWeight:600}}>
            {uploading ? "Chargement…" : "Cliquez pour ajouter des photos"}
          </span>
        </label>

        {f.photos.length > 0 && (
          <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
            {f.photos.map((p,i)=>(
              <div key={i} style={{position:"relative"}}>
                <img src={p} alt="" style={{width:80,height:80,objectFit:"cover",borderRadius:9,border:"0.5px solid var(--g200)"}}/>
                <button onClick={()=>removePhoto(i)}
                  style={{position:"absolute",top:-6,right:-6,width:20,height:20,borderRadius:"50%",
                    background:"#EF4444",border:"2px solid #fff",color:"#fff",fontSize:11,
                    cursor:"pointer",display:"flex",alignItems:"center",justifyContent:"center",fontWeight:800,lineHeight:1}}>
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div style={{background:"var(--g50)",borderRadius:10,padding:"10px 14px",fontSize:12,color:"var(--g700)",marginTop:10}}>
        📍 Rue sélectionnée : <strong>{rue.nom}</strong>
      </div>
    </Modal>
  );
}

// ─── CONFIG DÉLAI ─────────────────────────────────────────────────────────────
function ConfigModal({ delai, onSave, onClose }) {
  const [val, setVal] = useState(delai);
  return (
    <Modal title="⚙️ Délai de re-prospection" onClose={onClose}
      footer={<>
        <button className="btn btn-secondary" onClick={onClose}>Annuler</button>
        <button className="btn btn-primary" onClick={()=>onSave(Number(val))}>Enregistrer</button>
      </>}>
      <div style={{marginBottom:16,background:"#EFF6FF",border:"1px solid #BFDBFE",borderRadius:10,padding:"10px 14px",fontSize:13,color:"#1D4ED8",fontWeight:600}}>
        Délai au-delà duquel une rue apparaît en orange sur la carte.
      </div>
      <div className="form-group">
        <label className="form-label">Délai</label>
        <select className="form-select" value={val} onChange={e=>setVal(e.target.value)}>
          {[1,2,3,4,6,12].map(v=><option key={v} value={v}>{v} mois</option>)}
        </select>
      </div>
    </Modal>
  );
}
