import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { BookOpen, UploadCloud, ShieldCheck, Search, LogIn, LogOut, Menu, X, QrCode, Bell, Download, Mountain } from 'lucide-react';

type User = {id:number;email:string;displayName:string;role:string;status?:string};
type Doc = {id:string;title:string;summary:string;activity:string;resource_type:string;current_version:number;published_at:string;author:string};
const activities = ['Toutes','Randonnée','VTT','Escalade','Canoë-kayak','Course d’orientation','Voile','Stand Up Paddle','Autres activités de pleine nature'];
async function api(url:string, options:RequestInit={}) {
  const res = await fetch(url,{credentials:'include',...options});
  const data = await res.json().catch(()=>({}));
  if (!res.ok) throw new Error(data.error || 'Erreur de communication avec le serveur.');
  return data;
}
export default function App(){
  const [tab,setTab]=useState('Bibliothèque'),[docs,setDocs]=useState<Doc[]>([]),[query,setQuery]=useState(''),[activity,setActivity]=useState('Toutes');
  const [user,setUser]=useState<User|null>(null),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[displayName,setDisplayName]=useState(''),[organization,setOrganization]=useState('');
  const [title,setTitle]=useState(''),[summary,setSummary]=useState(''),[resourceType,setResourceType]=useState('Fiche pratique'),[file,setFile]=useState<File|null>(null),[uploadActivity,setUploadActivity]=useState('Randonnée');
  const [message,setMessage]=useState(''),[busy,setBusy]=useState(false),[mobileMenu,setMobileMenu]=useState(false),[pending,setPending]=useState<any[]>([]),[qr,setQr]=useState<string|null>(null),[register,setRegister]=useState(false);
  async function loadDocs(){try{const d=await api(`/api/documents?activity=${encodeURIComponent(activity)}&q=${encodeURIComponent(query)}`);setDocs(d.documents)}catch(e){setMessage((e as Error).message)}}
  async function loadMe(){try{const d=await api('/api/auth/me');setUser(d.user)}catch{}}
  useEffect(()=>{loadMe()},[]);
  useEffect(()=>{loadDocs()},[activity,query]);
  async function submitAuth(e:React.FormEvent){e.preventDefault();setBusy(true);setMessage('');try{
    if(register){const d=await api('/api/auth/register',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,displayName,organization})});setMessage(d.message);setRegister(false)}
    else{const d=await api('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password})});setUser(d.user);setMessage('Connexion réussie.')}
  }catch(e){setMessage((e as Error).message)}finally{setBusy(false)}}
  async function logout(){await api('/api/auth/logout',{method:'POST'});setUser(null);setMessage('Vous êtes déconnecté.')}
  async function submitDoc(e:React.FormEvent){e.preventDefault();if(!file)return;setBusy(true);setMessage('');try{
    const f=new FormData();f.append('file',file);f.append('title',title);f.append('summary',summary);f.append('activity',uploadActivity);f.append('resourceType',resourceType);
    const d=await api('/api/documents',{method:'POST',body:f});setMessage(d.message);setTitle('');setSummary('');setFile(null);
  }catch(e){setMessage((e as Error).message)}finally{setBusy(false)}}
  async function loadPending(){try{const d=await api('/api/admin/pending');setPending(d.documents)}catch(e){setMessage((e as Error).message)}}
  async function review(id:string,decision:string){const note=decision==='changes_requested'?'Merci de compléter la fiche et ses références.':'';try{await api(`/api/admin/documents/${id}/review`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({decision,note})});setMessage('Décision enregistrée.');loadPending()}catch(e){setMessage((e as Error).message)}}
  async function makeQR(id:string){const url=`${location.origin}/f/${id}`;setQr(await QRCode.toDataURL(url,{width:260,margin:2}));}
  const nav=['Bibliothèque','Déposer','Mon compte',...(user?.role==='admin'||user?.role==='moderator'?['Modération']:[])];
  return <div className="shell">
    <header className="topbar"><a className="brand" href="#"><span className="brand-icon"><Mountain/></span><span><b>SÉCU'APN</b><small>SÉCURITÉ · PARTAGE · PÉDAGOGIE</small></span></a>
      <button className="menu-button" onClick={()=>setMobileMenu(!mobileMenu)} aria-label="Menu">{mobileMenu?<X/>:<Menu/>}</button>
      <nav className={mobileMenu?'open':''}>{nav.map(t=><button key={t} className={tab===t?'active':''} onClick={()=>{setTab(t);setMobileMenu(false);if(t==='Modération')loadPending()}}>{t}</button>)}</nav>
      <div className="session">{user?<><span>{user.displayName}</span><button className="outline small" onClick={logout}><LogOut size={15}/> Sortir</button></>:<span className="muted">Espace éducateurs</span>}</div>
    </header>
    <main><section className="hero"><div><p className="eyebrow">LA COMMUNAUTÉ DES ÉDUCATEURS APN</p><h1>La sécurité<br/>se partage.</h1><p>Retrouvez, partagez et actualisez les ressources de sécurité des activités de pleine nature.</p></div><div className="hero-mark"><ShieldCheck size={74}/><span>PRÉVENIR · PARTAGER · PROGRESSER</span></div></section>
      {message&&<div className="notice">{message}</div>}
      {tab==='Bibliothèque'&&<section className="section"><div className="section-heading"><div><p className="eyebrow">RESSOURCES VALIDÉES</p><h2>Bibliothèque documentaire</h2></div><span className="count">{docs.length} document(s)</span></div>
        <div className="search-row"><Search/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Rechercher une fiche, un risque, une activité…"/></div>
        <div className="filters">{activities.map(a=><button key={a} className={activity===a?'selected':''} onClick={()=>setActivity(a)}>{a}</button>)}</div>
        {docs.length?<div className="doc-grid">{docs.map(d=><article className="doc-card" key={d.id}><span className="tag">{d.activity}</span><h3>{d.title}</h3><p>{d.summary}</p><footer><span>{d.resource_type} · v{d.current_version}</span><span>{new Date(d.published_at).toLocaleDateString('fr-FR')}</span></footer><div className="card-actions"><a href={`/api/documents/${d.id}/download`}><Download size={15}/> PDF</a><button onClick={()=>makeQR(d.id)}><QrCode size={15}/> QR Code</button></div></article>)}</div>:<div className="empty"><BookOpen size={34}/><h3>Aucune ressource publiée pour le moment</h3><p>Les documents apparaîtront ici après validation par la modération.</p></div>}
        {qr&&<div className="modal" onClick={()=>setQr(null)}><div className="modal-card" onClick={e=>e.stopPropagation()}><button className="close" onClick={()=>setQr(null)}>×</button><h3>QR Code de la fiche</h3><img src={qr}/><p>Scannez pour retrouver cette ressource.</p><a download="secu-apn-qr.png" href={qr}>Télécharger le QR Code</a></div></div>}
      </section>}
      {tab==='Déposer'&&<section className="section narrow"><p className="eyebrow">CONTRIBUTION</p><h2>Déposer une ressource</h2><p className="muted">PDF uniquement, 20 Mo maximum. Chaque dépôt est examiné avant publication.</p>
        {!user?<div className="notice warning">Connectez-vous avec un compte validé pour déposer une ressource.</div>:<form className="form" onSubmit={submitDoc}>
          <label>Titre du document<input required maxLength={160} value={title} onChange={e=>setTitle(e.target.value)}/></label>
          <label>Activité<select value={uploadActivity} onChange={e=>setUploadActivity(e.target.value)}>{activities.slice(1).map(a=><option key={a}>{a}</option>)}</select></label>
          <label>Type de ressource<select value={resourceType} onChange={e=>setResourceType(e.target.value)}>{['Fiche pratique','Fiche réflexe','Protocole','Fiche technique','Support pédagogique','Réglementation','Retour d’expérience'].map(a=><option key={a}>{a}</option>)}</select></label>
          <label>Résumé<textarea required maxLength={3000} rows={4} value={summary} onChange={e=>setSummary(e.target.value)}/></label>
          <label className="file-input"><UploadCloud/> Sélectionner un PDF<input required type="file" accept="application/pdf,.pdf" onChange={e=>setFile(e.target.files?.[0]||null)}/>{file&&<small>{file.name} · {(file.size/1024/1024).toFixed(1)} Mo</small>}</label>
          <button className="primary" disabled={busy}>{busy?'Envoi…':'Transmettre à la modération'}</button>
        </form>}</section>}
      {tab==='Mon compte'&&<section className="section narrow"><p className="eyebrow">ESPACE PERSONNEL</p><h2>{register?'Créer un compte éducateur':'Connexion'}</h2>{user?<div className="notice">Connecté en tant que {user.email} — rôle : {user.role}.</div>:<form className="form" onSubmit={submitAuth}>
        {register&&<><label>Nom et prénom<input required value={displayName} onChange={e=>setDisplayName(e.target.value)}/></label><label>Structure<input value={organization} onChange={e=>setOrganization(e.target.value)}/></label></>}
        <label>Adresse e-mail<input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Mot de passe<input type="password" minLength={12} required value={password} onChange={e=>setPassword(e.target.value)}/></label>
        <button className="primary" disabled={busy}>{register?'Envoyer ma demande d’inscription':'Se connecter'}</button></form>}
        {!user&&<button className="outline full" onClick={()=>setRegister(!register)}>{register?'J’ai déjà un compte':'Créer un compte'}</button>}
      </section>}
      {tab==='Modération'&&<section className="section"><p className="eyebrow">ADMINISTRATION</p><h2>Documents en attente</h2><button className="outline" onClick={loadPending}>Actualiser</button>{pending.map(d=><article className="doc-card pending" key={d.id}><span className="tag">{d.activity}</span><h3>{d.title}</h3><p>{d.summary}</p><small>Déposé par {d.display_name} ({d.email}) · {d.original_filename}</small><div className="card-actions"><button onClick={()=>review(d.id,'published')}>Valider</button><button onClick={()=>review(d.id,'changes_requested')}>Demander correction</button><button onClick={()=>review(d.id,'rejected')}>Refuser</button></div></article>)}</section>}
    </main>
    <footer className="site-footer"><b>SÉCU'APN</b><span>La sécurité des activités de pleine nature, partagée par les éducateurs.</span><small>Version 1.0 — architecture Render</small></footer>
  </div>;
}
