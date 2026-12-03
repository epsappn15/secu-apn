import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Bell, BookOpen, Check, CheckCircle2, Download, FileClock, FilePlus2,
  FileText, History, LogOut, Menu, QrCode, Search, ShieldCheck,
  UploadCloud, UserCheck, Users, WifiOff, X, Bookmark, BookmarkCheck, RefreshCw,
  Activity, FileCheck2, Gauge, ClipboardList, UserRoundCheck, Pencil, Trash2, Library
} from 'lucide-react';

type User = { id: number; email: string; displayName: string; organization?: string; role: string; status?: string };
type Doc = {
  id: string; title: string; summary: string; activity: string; resource_type: string;
  current_version: number; published_version?: number; published_at: string; author: string;
  status?: string; latest_version_status?: string; latest_change_note?: string; version_count?: number;
};
type AdminUser = { id: number; email: string; display_name: string; organization?: string; role: string; status: string; created_at: string };
type PendingDoc = {
  document_id: string; title: string; summary: string; activity: string; resource_type: string;
  document_status: string; published_version: number; email: string; display_name: string;
  version_id: number; version_number: number; original_filename: string; file_size: number; change_note?: string; created_at: string;
};
type Notification = { id: number; title: string; body: string; document_id?: string; read_at?: string; created_at: string };
type Version = { id: number; version_number: number; original_filename: string; file_size: number; change_note?: string; status: string; created_at: string; reviewed_at?: string };
type ManagedDoc = Doc & { owner_id: number; author_email: string; created_at: string; updated_at: string; latest_version_status?: string };
type AdminStats = { totalUsers: number; pendingUsers: number; approvedUsers: number; suspendedUsers: number; moderators: number; totalDocuments: number; publishedDocuments: number; awaitingReview: number; totalVersions: number };
type AuditEvent = { id: number; action: string; entity_type: string; entity_id?: string; detail?: string; created_at: string; actor_name?: string; actor_email?: string };
const auditLabels: Record<string, string> = { admin_bootstrap: 'Initialisation administrateur', user_approved: 'Compte validé', user_rejected: 'Compte refusé', user_suspended: 'Compte suspendu', user_pending: 'Compte remis en attente', user_role_changed: 'Rôle modifié', document_version_reviewed: 'Version documentaire examinée', document_metadata_updated: 'Fiche modifiée', document_deleted: 'Fiche supprimée' };

const activities = ['Toutes', 'Randonnée', 'VTT', 'Escalade', 'Canoë-kayak', 'Course d’orientation', 'Voile', 'Stand Up Paddle', 'Autres activités de pleine nature'];
const resourceTypes = ['Fiche pratique', 'Fiche réflexe', 'Protocole', 'Fiche technique', 'Support pédagogique', 'Réglementation', 'Retour d’expérience'];
const statusLabels: Record<string, string> = {
  pending: 'En attente de validation', approved: 'Compte validé', rejected: 'Compte refusé', suspended: 'Compte suspendu',
  pending_review: 'En attente de modération', published: 'Publié', changes_requested: 'Corrections demandées', archived: 'Archivé'
};

async function api(url: string, options: RequestInit = {}) {
  const response = await fetch(url, { credentials: 'include', ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Erreur de communication avec le serveur.');
  return data;
}
const formatDate = (value?: string) => value ? new Date(value).toLocaleDateString('fr-FR') : '—';
const formatSize = (bytes?: number) => bytes ? `${(bytes / 1024 / 1024).toFixed(1)} Mo` : '—';
const statusLabel = (status?: string) => statusLabels[status || ''] || status || '—';
const roleLabel = (role: string) => role === 'admin' ? 'Administrateur' : role === 'moderator' ? 'Modérateur' : 'Éducateur';

export default function App() {
  const [tab, setTab] = useState('Bibliothèque');
  const [docs, setDocs] = useState<Doc[]>([]);
  const [query, setQuery] = useState('');
  const [activity, setActivity] = useState('Toutes');
  const [user, setUser] = useState<User | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [organization, setOrganization] = useState('');
  const [register, setRegister] = useState(false);
  const [title, setTitle] = useState('');
  const [summary, setSummary] = useState('');
  const [resourceType, setResourceType] = useState('Fiche pratique');
  const [file, setFile] = useState<File | null>(null);
  const [uploadActivity, setUploadActivity] = useState('Randonnée');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const [historyDoc, setHistoryDoc] = useState<Doc | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [myDocs, setMyDocs] = useState<Doc[]>([]);
  const [followedDocs, setFollowedDocs] = useState<Doc[]>([]);
  const [followedIds, setFollowedIds] = useState<string[]>([]);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [pending, setPending] = useState<PendingDoc[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUser[]>([]);
  const [managedDocs, setManagedDocs] = useState<ManagedDoc[]>([]);
  const [editingDoc, setEditingDoc] = useState<Doc | null>(null);
  const [editDraft, setEditDraft] = useState({ title: '', summary: '', activity: 'Randonnée', resourceType: 'Fiche pratique' });
  const [deleteTarget, setDeleteTarget] = useState<Doc | null>(null);
  const [adminSection, setAdminSection] = useState<'Vue d’ensemble' | 'Comptes' | 'Documents' | 'Catalogue' | 'Journal'>('Vue d’ensemble');
  const [adminStats, setAdminStats] = useState<AdminStats | null>(null);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [userFilter, setUserFilter] = useState('pending');
  const [versionFiles, setVersionFiles] = useState<Record<string, File | undefined>>({});
  const [versionNotes, setVersionNotes] = useState<Record<string, string>>({});
  const [reviewNotes, setReviewNotes] = useState<Record<number, string>>({});
  const [offlineSaved, setOfflineSaved] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('secuapn-offline-pdfs') || '[]'); } catch { return []; }
  });
  const [online, setOnline] = useState(navigator.onLine);

  // Onglet Administration toujours visible ; les contenus et API restent protégés par rôle.
  const nav = ['Bibliothèque', 'Déposer', 'Mon espace', 'Alertes'];
  const unreadCount = notifications.filter((item) => !item.read_at).length;

  async function loadDocs() {
    try {
      const data = await api(`/api/documents?activity=${encodeURIComponent(activity)}&q=${encodeURIComponent(query)}`);
      setDocs(data.documents || []);
    } catch (error) { setMessage((error as Error).message); }
  }
  async function loadMe() {
    try {
      const data = await api('/api/auth/me');
      setUser(data.user);
    } catch { setUser(null); }
  }
  async function loadPersonal() {
    if (!user) return;
    try {
      const [mine, followed, alerts] = await Promise.all([
        api('/api/me/documents'), api('/api/me/followed'), api('/api/notifications')
      ]);
      setMyDocs(mine.documents || []);
      setFollowedDocs(followed.documents || []);
      setFollowedIds((followed.documents || []).map((item: Doc) => item.id));
      setNotifications(alerts.notifications || []);
    } catch (error) { setMessage((error as Error).message); }
  }
  async function loadPending() {
    try { const data = await api('/api/admin/pending'); setPending(data.documents || []); }
    catch (error) { setMessage((error as Error).message); }
  }
  async function loadAdminUsers() {
    try { const data = await api(`/api/admin/users?status=${encodeURIComponent(userFilter)}`); setAdminUsers(data.users || []); }
    catch (error) { setMessage((error as Error).message); }
  }
  async function loadAdminDocuments() {
    try { const data = await api('/api/admin/documents'); setManagedDocs(data.documents || []); }
    catch (error) { setMessage((error as Error).message); }
  }
  async function loadAdminOverview() {
    try { const data = await api('/api/admin/overview'); setAdminStats(data.stats || null); }
    catch (error) { setMessage((error as Error).message); }
  }
  async function loadAuditEvents() {
    try { const data = await api('/api/admin/audit'); setAuditEvents(data.events || []); }
    catch (error) { setMessage((error as Error).message); }
  }

  function openAdministration() {
    setTab('Administration');
    setMobileMenu(false);
  }

  useEffect(() => { loadMe(); loadDocs(); }, []);
  useEffect(() => { loadDocs(); }, [activity, query]);
  useEffect(() => { if (user) loadPersonal(); else { setMyDocs([]); setFollowedDocs([]); setFollowedIds([]); setNotifications([]); } }, [user]);
  useEffect(() => {
    const onlineHandler = () => setOnline(true);
    const offlineHandler = () => setOnline(false);
    window.addEventListener('online', onlineHandler);
    window.addEventListener('offline', offlineHandler);
    const messageHandler = (event: MessageEvent) => {
      if (event.data?.type === 'PDF_CACHED') {
        if (event.data.ok) {
          const id = String(event.data.documentId || '');
          setOfflineSaved((old) => {
            const next = Array.from(new Set([...old, id]));
            localStorage.setItem('secuapn-offline-pdfs', JSON.stringify(next));
            return next;
          });
          setMessage('PDF enregistré pour une consultation hors connexion sur cet appareil.');
        } else setMessage(event.data.error || 'Impossible d’enregistrer le PDF hors connexion.');
      }
    };
    navigator.serviceWorker?.addEventListener('message', messageHandler);
    return () => {
      window.removeEventListener('online', onlineHandler);
      window.removeEventListener('offline', offlineHandler);
      navigator.serviceWorker?.removeEventListener('message', messageHandler);
    };
  }, []);
  useEffect(() => {
    if (tab === 'Administration') {
      if (user?.role === 'admin' || user?.role === 'moderator') loadPending();
      if (user?.role === 'admin') { loadAdminUsers(); loadAdminOverview(); loadAuditEvents(); loadAdminDocuments(); }
    }
  }, [tab, userFilter, user]);
  useEffect(() => {
    if (user?.role === 'moderator') setAdminSection('Documents');
    else if (user?.role === 'admin') setAdminSection('Vue d’ensemble');
  }, [user]);

  async function submitAuth(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      if (register) {
        const data = await api('/api/auth/register', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, displayName, organization }) });
        setMessage(data.message); setRegister(false); setPassword('');
      } else {
        const data = await api('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
        setUser(data.user); setPassword(''); setMessage('Connexion réussie.');
      }
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  }
  async function logout() {
    try { await api('/api/auth/logout', { method: 'POST' }); setUser(null); setTab('Bibliothèque'); setMessage('Vous êtes déconnecté.'); }
    catch (error) { setMessage((error as Error).message); }
  }
  async function submitDoc(event: React.FormEvent) {
    event.preventDefault(); if (!file) return;
    setBusy(true); setMessage('');
    try {
      const form = new FormData();
      form.append('file', file); form.append('title', title); form.append('summary', summary);
      form.append('activity', uploadActivity); form.append('resourceType', resourceType);
      const data = await api('/api/documents', { method: 'POST', body: form });
      setMessage(data.message); setTitle(''); setSummary(''); setFile(null); setTab('Mon espace');
      await loadPersonal();
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  }
  async function submitVersion(docId: string) {
    const selected = versionFiles[docId];
    const note = (versionNotes[docId] || '').trim();
    if (!selected || !note) { setMessage('Choisis un PDF et décris les changements de cette version.'); return; }
    setBusy(true);
    try {
      const form = new FormData(); form.append('file', selected); form.append('changeNote', note);
      const data = await api(`/api/documents/${docId}/versions`, { method: 'POST', body: form });
      setMessage(data.message);
      setVersionFiles((old) => ({ ...old, [docId]: undefined }));
      setVersionNotes((old) => ({ ...old, [docId]: '' }));
      await loadPersonal();
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  }
  async function makeQR(docId: string) {
    const url = `${location.origin}/f/${docId}`;
    setQr(await QRCode.toDataURL(url, { width: 280, margin: 2, color: { dark: '#A2122A', light: '#ffffff' } }));
  }
  async function showHistory(doc: Doc) {
    try {
      const data = await api(`/api/documents/${doc.id}/history`);
      setVersions(data.versions || []); setHistoryDoc(doc);
    } catch (error) { setMessage((error as Error).message); }
  }
  async function toggleFollow(doc: Doc) {
    if (!user) { setMessage('Connecte-toi pour suivre une fiche et recevoir ses mises à jour.'); setTab('Mon espace'); return; }
    try {
      const following = followedIds.includes(doc.id);
      await api(`/api/documents/${doc.id}/follow`, { method: following ? 'DELETE' : 'POST' });
      setFollowedIds((old) => following ? old.filter((id) => id !== doc.id) : [...old, doc.id]);
      await loadPersonal();
      setMessage(following ? 'Tu ne suis plus cette fiche.' : 'Fiche suivie : tu recevras une alerte lorsqu’une nouvelle version sera publiée.');
    } catch (error) { setMessage((error as Error).message); }
  }
  async function saveOffline(doc: Doc) {
    if (!('serviceWorker' in navigator)) { setMessage('La consultation hors connexion n’est pas prise en charge par ce navigateur.'); return; }
    try {
      const registration = await navigator.serviceWorker.ready;
      const worker = navigator.serviceWorker.controller || registration.active;
      if (!worker) { setMessage('Le service hors connexion est en cours d’activation. Recharge la page et réessaie.'); return; }
      worker.postMessage({ type: 'CACHE_PDF', documentId: `${doc.id}:${doc.current_version}`, url: `/api/documents/${doc.id}/download?version=${doc.current_version}` });
      setMessage('Enregistrement du PDF hors connexion en cours…');
    } catch { setMessage('Impossible de préparer la consultation hors connexion.'); }
  }
  async function markRead(id: number) {
    try { await api(`/api/notifications/${id}/read`, { method: 'POST' }); await loadPersonal(); }
    catch (error) { setMessage((error as Error).message); }
  }
  async function markAllRead() {
    try { await api('/api/notifications/read-all', { method: 'POST' }); await loadPersonal(); }
    catch (error) { setMessage((error as Error).message); }
  }
  async function reviewVersion(item: PendingDoc, decision: string) {
    const note = (reviewNotes[item.version_id] || '').trim();
    if (decision !== 'published' && !note) { setMessage('Ajoute un commentaire pour expliquer les corrections ou le refus.'); return; }
    try {
      await api(`/api/admin/versions/${item.version_id}/review`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ decision, note }) });
      setMessage(decision === 'published' ? 'Version publiée. Les abonnés ont été alertés.' : 'Décision de modération enregistrée.');
      if (user?.role === 'admin') { loadAdminOverview(); loadAuditEvents(); }
      setReviewNotes((old) => ({ ...old, [item.version_id]: '' }));
      await loadPending(); await loadDocs();
    } catch (error) { setMessage((error as Error).message); }
  }
  async function updateUserStatus(target: AdminUser, status: string) {
    try {
      await api(`/api/admin/users/${target.id}/status`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }) });
      setMessage(`Compte ${target.email} : ${statusLabel(status).toLowerCase()}.`); await loadAdminUsers(); await loadAdminOverview(); await loadAuditEvents();
    } catch (error) { setMessage((error as Error).message); }
  }
  async function updateUserRole(target: AdminUser, role: string) {
    try {
      await api(`/api/admin/users/${target.id}/role`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ role }) });
      setMessage(`Rôle de ${target.email} mis à jour.`); await loadAdminUsers(); await loadAdminOverview(); await loadAuditEvents();
    } catch (error) { setMessage((error as Error).message); }
  }

  function openDocumentEditor(doc: Doc) {
    setEditingDoc(doc);
    setEditDraft({ title: doc.title, summary: doc.summary, activity: doc.activity, resourceType: doc.resource_type });
  }
  async function saveDocumentMetadata(event: React.FormEvent) {
    event.preventDefault();
    if (!editingDoc) return;
    setBusy(true);
    try {
      const data = await api(`/api/documents/${editingDoc.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...editDraft })
      });
      setMessage(data.message || 'Fiche mise à jour.');
      setEditingDoc(null);
      await Promise.all([loadDocs(), loadPersonal()]);
      if (user?.role === 'admin') { await loadAdminDocuments(); await loadAdminOverview(); await loadAuditEvents(); }
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  }
  async function confirmDeleteDocument() {
    if (!deleteTarget) return;
    const target = deleteTarget;
    setBusy(true);
    try {
      const data = await api(`/api/documents/${target.id}`, { method: 'DELETE' });
      const worker = navigator.serviceWorker?.controller;
      worker?.postMessage({ type: 'REMOVE_DOCUMENT_PDFS', documentId: target.id });
      setOfflineSaved((old) => old.filter((key) => !key.startsWith(`${target.id}:`)));
      localStorage.setItem('secuapn-offline-pdfs', JSON.stringify(offlineSaved.filter((key) => !key.startsWith(`${target.id}:`))));
      setMessage(data.message || 'Document supprimé.');
      setDeleteTarget(null);
      await Promise.all([loadDocs(), loadPersonal()]);
      if (user?.role === 'admin') { await loadAdminDocuments(); await loadAdminOverview(); await loadAuditEvents(); }
    } catch (error) { setMessage((error as Error).message); }
    finally { setBusy(false); }
  }

  return <div className="shell">
    {!online && <div className="offline-banner"><WifiOff size={16}/> Mode hors connexion : les ressources enregistrées sur cet appareil restent consultables.</div>}
    <header className="topbar">
      <a className="brand" href="#" onClick={(event) => { event.preventDefault(); setTab('Bibliothèque'); }} aria-label="SÉCU’APN — Accueil">
        <img className="application-logo" src="/logos/secu-apn-logo.png?v=1.4.1" alt="SÉCU’APN — Sécurité et gestion des Activités de Pleine Nature" />
      </a>
      <button className="menu-button" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Menu">{mobileMenu ? <X/> : <Menu/>}</button>
      <button
        type="button"
        className={`admin-entry ${tab === 'Administration' ? 'active' : ''}`}
        aria-label="Ouvrir l’espace Administration — accès réservé aux comptes autorisés"
        aria-current={tab === 'Administration' ? 'page' : undefined}
        onClick={openAdministration}
      ><ShieldCheck size={16}/><span>Administration</span></button>
      <nav className={mobileMenu ? 'open' : ''} aria-label="Navigation principale">
        {nav.map((item) => <button key={item} className={tab === item ? 'active' : ''} aria-label={item} onClick={() => { setTab(item); setMobileMenu(false); if (item === 'Mon espace' || item === 'Alertes') loadPersonal(); }}>
          {item === 'Alertes' ? <>{item}{unreadCount > 0 && <span className="nav-count">{unreadCount}</span>}</> : item}
        </button>)}
      </nav>
      <div className="session">{user ? <><span>{user.displayName}</span><button className="outline small" onClick={logout}><LogOut size={15}/> Sortir</button></> : <span className="muted">Espace éducateurs</span>}</div>
    </header>

    <main>
      <section className="hero">
        <div><p className="eyebrow">LA COMMUNAUTÉ DES ÉDUCATEURS APN</p><h1>La sécurité<br/>se partage.</h1><p>Retrouvez, partagez et actualisez les ressources de sécurité des activités de pleine nature.</p></div>
        <div className="hero-mark"><ShieldCheck size={74}/><span>PRÉVENIR · PARTAGER · PROGRESSER</span></div>
      </section>
      {message && <div className="notice" role="status">{message}<button className="notice-close" onClick={() => setMessage('')} aria-label="Fermer">×</button></div>}

      {tab === 'Bibliothèque' && <section className="section">
        <div className="section-heading"><div><p className="eyebrow">RESSOURCES VALIDÉES</p><h2>Bibliothèque documentaire</h2></div><span className="count">{docs.length} document(s)</span></div>
        <div className="search-row"><Search/><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Rechercher une fiche, un risque, une activité…"/></div>
        <div className="filters">{activities.map((item) => <button key={item} className={activity === item ? 'selected' : ''} onClick={() => setActivity(item)}>{item}</button>)}</div>
        {docs.length ? <div className="doc-grid">{docs.map((doc) => <article className="doc-card" key={doc.id}>
          <span className="tag">{doc.activity}</span><h3>{doc.title}</h3><p>{doc.summary}</p>
          <footer><span>{doc.resource_type} · v{doc.current_version}</span><span>{formatDate(doc.published_at)}</span></footer>
          <p className="doc-author">Par {doc.author}{(doc.version_count || 0) > 1 ? ` · ${doc.version_count} versions validées` : ''}</p>
          <div className="card-actions">
            <a href={`/api/documents/${doc.id}/download?version=${doc.current_version}`}><Download size={15}/> PDF</a>
            <button onClick={() => makeQR(doc.id)}><QrCode size={15}/> QR Code</button>
            <button onClick={() => showHistory(doc)}><History size={15}/> Versions</button>
            <button onClick={() => toggleFollow(doc)}>{followedIds.includes(doc.id) ? <BookmarkCheck size={15}/> : <Bookmark size={15}/>} {followedIds.includes(doc.id) ? 'Suivi' : 'Suivre'}</button>
            <button onClick={() => saveOffline(doc)} disabled={offlineSaved.includes(`${doc.id}:${doc.current_version}`)}><Download size={15}/> {offlineSaved.includes(`${doc.id}:${doc.current_version}`) ? 'Hors ligne' : 'Enregistrer hors ligne'}</button>
          </div>
        </article>)}</div> : <div className="empty"><BookOpen size={34}/><h3>Aucune ressource publiée pour le moment</h3><p>Les documents apparaîtront ici après validation par la modération.</p></div>}
      </section>}

      {tab === 'Déposer' && <section className="section narrow">
        <p className="eyebrow">CONTRIBUTION</p><h2>Déposer une ressource</h2><p className="muted">PDF uniquement, 20 Mo maximum. Chaque dépôt est examiné avant publication.</p>
        {!user ? <div className="notice warning">Connecte-toi avec un compte validé pour déposer une ressource. <button className="inline-link" onClick={() => setTab('Mon espace')}>Accéder à mon compte</button></div> : <form className="form" onSubmit={submitDoc}>
          <label>Titre du document<input required maxLength={160} value={title} onChange={(event) => setTitle(event.target.value)}/></label>
          <label>Activité<select value={uploadActivity} onChange={(event) => setUploadActivity(event.target.value)}>{activities.slice(1).map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Type de ressource<select value={resourceType} onChange={(event) => setResourceType(event.target.value)}>{resourceTypes.map((item) => <option key={item}>{item}</option>)}</select></label>
          <label>Résumé<textarea required maxLength={3000} rows={4} value={summary} onChange={(event) => setSummary(event.target.value)}/></label>
          <label className="file-input"><UploadCloud/> Sélectionner un PDF<input required type="file" accept="application/pdf,.pdf" onChange={(event) => setFile(event.target.files?.[0] || null)}/>{file && <small>{file.name} · {formatSize(file.size)}</small>}</label>
          <button className="primary" disabled={busy}>{busy ? 'Envoi…' : 'Transmettre à la modération'}</button>
        </form>}
      </section>}

      {tab === 'Mon espace' && <section className="section narrow">
        <p className="eyebrow">ESPACE PERSONNEL</p><h2>{user ? 'Mon espace éducateur' : register ? 'Créer un compte éducateur' : 'Connexion'}</h2>
        {user ? <>
          <div className="profile-panel"><div className="profile-icon"><UserCheck/></div><div><b>{user.displayName}</b><span>{user.email}</span><small>{user.organization || 'Structure non renseignée'} · {roleLabel(user.role)}</small></div><span className="status-pill approved">{statusLabel(user.status || 'approved')}</span></div>
          <div className="subheading"><h3>Mes contributions</h3><span>{myDocs.length} fiche(s)</span></div>
          {myDocs.length ? <div className="stack-list">{myDocs.map((doc) => <article className="personal-card" key={doc.id}>
            <div className="personal-card-head"><div><span className="tag">{doc.activity}</span><h3>{doc.title}</h3><p>{doc.resource_type} · version déposée v{doc.current_version}{doc.published_version ? ` · version publique v${doc.published_version}` : ''}</p></div><span className={`status-pill ${doc.status === 'published' ? 'approved' : 'waiting'}`}>{statusLabel(doc.latest_version_status || doc.status)}</span></div>
            {doc.latest_change_note && <p className="muted">Dernière note : {doc.latest_change_note}</p>}
            {Number(doc.published_version || 0) > 0 && <div className="card-actions"><a href={`/api/documents/${doc.id}/download?version=${doc.published_version}`}><Download size={15}/> Version publiée</a><button onClick={() => showHistory(doc)}><History size={15}/> Historique</button></div>}
            <div className="card-actions document-manage-actions"><button onClick={() => openDocumentEditor(doc)}><Pencil size={14}/> Modifier les informations</button><button className="danger-button" onClick={() => setDeleteTarget(doc)}><Trash2 size={14}/> Supprimer la fiche</button></div>
            <details className="version-form"><summary><FilePlus2 size={16}/> Proposer une nouvelle version</summary>
              <div className="form compact"><label>Changements apportés<textarea rows={3} value={versionNotes[doc.id] || ''} onChange={(event) => setVersionNotes((old) => ({ ...old, [doc.id]: event.target.value }))} placeholder="Précisez les éléments actualisés…"/></label>
                <label className="file-input">Nouveau PDF<input type="file" accept="application/pdf,.pdf" onChange={(event) => setVersionFiles((old) => ({ ...old, [doc.id]: event.target.files?.[0] }))}/>{versionFiles[doc.id] && <small>{versionFiles[doc.id]?.name} · {formatSize(versionFiles[doc.id]?.size)}</small>}</label>
                <button className="primary" disabled={busy} onClick={() => submitVersion(doc.id)}>Envoyer la nouvelle version</button>
              </div>
            </details>
          </article>)}</div> : <div className="empty compact-empty"><FileText/><p>Tu n’as pas encore déposé de ressource.</p><button className="outline" onClick={() => setTab('Déposer')}>Déposer une première fiche</button></div>}
          <div className="subheading"><h3>Fiches suivies</h3><span>{followedDocs.length}</span></div>
          {followedDocs.length ? <div className="stack-list">{followedDocs.map((doc) => <div className="followed-row" key={doc.id}><div><b>{doc.title}</b><small>{doc.activity} · v{doc.current_version}</small></div><button className="outline small" onClick={() => toggleFollow(doc)}>Ne plus suivre</button></div>)}</div> : <p className="muted">Aucune fiche suivie pour le moment. Utilise « Suivre » dans la bibliothèque pour être alerté des mises à jour.</p>}
        </> : <>
          <form className="form" onSubmit={submitAuth}>
            {register && <><label>Nom et prénom<input required maxLength={120} value={displayName} onChange={(event) => setDisplayName(event.target.value)}/></label><label>Structure / établissement<input maxLength={160} value={organization} onChange={(event) => setOrganization(event.target.value)}/></label></>}
            <label>Adresse e-mail<input type="email" required autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)}/></label>
            <label>Mot de passe<input type="password" minLength={12} required autoComplete={register ? 'new-password' : 'current-password'} value={password} onChange={(event) => setPassword(event.target.value)}/>{register && <small className="muted">12 caractères minimum. Votre compte sera validé par l’équipe avant la première connexion.</small>}</label>
            <button className="primary" disabled={busy}>{register ? 'Envoyer ma demande d’inscription' : 'Se connecter'}</button>
          </form>
          <button className="outline full" onClick={() => setRegister(!register)}>{register ? 'J’ai déjà un compte' : 'Créer un compte éducateur'}</button>
        </>}
      </section>}

      {tab === 'Alertes' && <section className="section narrow">
        <div className="section-heading"><div><p className="eyebrow">MISES À JOUR ET MODÉRATION</p><h2>Mes alertes</h2></div>{unreadCount > 0 && <button className="outline small" onClick={markAllRead}><Check size={15}/> Tout marquer comme lu</button>}</div>
        {!user ? <div className="notice warning">Connecte-toi pour consulter tes alertes et suivre les mises à jour documentaires.</div> : notifications.length ? <div className="stack-list">{notifications.map((item) => <article className={`notification-card ${item.read_at ? 'read' : 'unread'}`} key={item.id}>
          <div className="notification-icon"><Bell size={18}/></div><div className="notification-content"><b>{item.title}</b><p>{item.body}</p><small>{formatDate(item.created_at)}</small></div>
          {!item.read_at && <button className="outline small" onClick={() => markRead(item.id)}>Marquer comme lu</button>}
          {item.document_id && <button className="outline small" onClick={() => { setTab('Bibliothèque'); setQuery(''); setActivity('Toutes'); }}>Bibliothèque</button>}
        </article>)}</div> : <div className="empty"><Bell size={32}/><h3>Aucune alerte</h3><p>Les décisions de modération et les mises à jour des fiches suivies apparaîtront ici.</p></div>}
      </section>}

      {tab === 'Administration' && <section className="section">
        {!user ? <div className="admin-access-card">
          <p className="eyebrow">ESPACE RÉSERVÉ</p><h2>Administration SÉCU’APN</h2>
          <div className="notice warning admin-access-notice"><ShieldCheck size={20}/><div><b>Connexion administrateur requise</b><p>Connectez-vous avec un compte administrateur ou modérateur pour accéder aux outils de gestion de la plateforme.</p></div></div>
          <button className="primary" onClick={() => setTab('Mon espace')}>Se connecter à mon espace</button>
        </div> : !['admin', 'moderator'].includes(user.role) ? <div className="admin-access-card">
          <p className="eyebrow">ESPACE RÉSERVÉ</p><h2>Administration SÉCU’APN</h2>
          <div className="notice warning admin-access-notice"><ShieldCheck size={20}/><div><b>Accès non autorisé</b><p>Votre compte est connecté en tant qu’éducateur. Les fonctions d’administration sont réservées aux administrateurs et aux modérateurs.</p></div></div>
          <button className="outline" onClick={() => setTab('Mon espace')}>Retour à mon espace</button>
        </div> : <>
        <p className="eyebrow">GESTION DE LA PLATEFORME</p><h2>Administration SÉCU’APN</h2>
        <div className="admin-tabs">
          {user?.role === 'admin' && <button className={adminSection === 'Vue d’ensemble' ? 'selected' : ''} onClick={() => { setAdminSection('Vue d’ensemble'); loadAdminOverview(); }}><Gauge size={16}/> Vue d’ensemble</button>}
          {user?.role === 'admin' && <button className={adminSection === 'Comptes' ? 'selected' : ''} onClick={() => { setAdminSection('Comptes'); loadAdminUsers(); }}><Users size={16}/> Comptes utilisateurs</button>}
          <button className={adminSection === 'Documents' ? 'selected' : ''} onClick={() => { setAdminSection('Documents'); loadPending(); }}><ShieldCheck size={16}/> Modération <span className="tab-count">{pending.length}</span></button>
          {user?.role === 'admin' && <button className={adminSection === 'Catalogue' ? 'selected' : ''} onClick={() => { setAdminSection('Catalogue'); loadAdminDocuments(); }}><Library size={16}/> Catalogue publié</button>}
          {user?.role === 'admin' && <button className={adminSection === 'Journal' ? 'selected' : ''} onClick={() => { setAdminSection('Journal'); loadAuditEvents(); }}><ClipboardList size={16}/> Journal d’activité</button>}
        </div>
        {adminSection === 'Vue d’ensemble' && user?.role === 'admin' && <>
          <div className="admin-dashboard-head"><div><h3>Tableau de bord</h3><p className="muted">Vue générale de l’activité et des actions à traiter.</p></div><button className="outline small" onClick={() => { loadAdminOverview(); loadPending(); loadAdminUsers(); loadAuditEvents(); }}><RefreshCw size={14}/> Actualiser</button></div>
          {adminStats ? <div className="admin-stats-grid">
            <button className="admin-stat-card alert" onClick={() => { setUserFilter('pending'); setAdminSection('Comptes'); }}><span><UserRoundCheck size={19}/> Inscriptions à valider</span><strong>{adminStats.pendingUsers}</strong><small>Demandes en attente</small></button>
            <button className="admin-stat-card alert" onClick={() => { setAdminSection('Documents'); loadPending(); }}><span><FileCheck2 size={19}/> Documents à examiner</span><strong>{adminStats.awaitingReview}</strong><small>Versions en attente</small></button>
            <div className="admin-stat-card"><span><Users size={19}/> Comptes utilisateurs</span><strong>{adminStats.totalUsers}</strong><small>{adminStats.approvedUsers} validés · {adminStats.suspendedUsers} suspendus</small></div>
            <div className="admin-stat-card"><span><ShieldCheck size={19}/> Modérateurs</span><strong>{adminStats.moderators}</strong><small>Équipe de modération</small></div>
            <div className="admin-stat-card"><span><BookOpen size={19}/> Fiches publiées</span><strong>{adminStats.publishedDocuments}</strong><small>{adminStats.totalDocuments} fiches au total</small></div>
            <div className="admin-stat-card"><span><History size={19}/> Versions documentaires</span><strong>{adminStats.totalVersions}</strong><small>Historique conservé</small></div>
          </div> : <div className="empty compact-empty"><Activity/><p>Chargement des indicateurs…</p></div>}
          <div className="admin-quick-grid">
            <button className="admin-quick-card" onClick={() => { setUserFilter('pending'); setAdminSection('Comptes'); loadAdminUsers(); }}><UserCheck/><span><b>Valider les éducateurs</b><small>Examiner les demandes d’inscription</small></span><strong>{adminStats?.pendingUsers ?? '—'}</strong></button>
            <button className="admin-quick-card" onClick={() => { setAdminSection('Documents'); loadPending(); }}><ShieldCheck/><span><b>Traiter la modération</b><small>Publier, refuser ou demander une correction</small></span><strong>{adminStats?.awaitingReview ?? '—'}</strong></button>
          </div>
          <div className="admin-recent"><div className="admin-dashboard-head"><div><h3>Activité récente</h3><p className="muted">Dernières actions réalisées dans l’administration.</p></div><button className="inline-link" onClick={() => { setAdminSection('Journal'); loadAuditEvents(); }}>Voir le journal complet</button></div>
            {auditEvents.length ? auditEvents.slice(0,6).map((event) => <div className="admin-audit-row" key={event.id}><span className="audit-dot"/><div><b>{auditLabels[event.action] || event.action}</b><small>{event.actor_name || 'Système'} · {event.entity_type}{event.entity_id ? ` #${event.entity_id}` : ''}</small></div><time>{formatDate(event.created_at)}</time></div>) : <p className="muted">Aucune action enregistrée pour le moment.</p>}
          </div>
        </>}
        {adminSection === 'Catalogue' && user?.role === 'admin' && <>
          <div className="section-heading admin-heading"><div><h3>Gestion du catalogue</h3><p className="muted">Modifie les informations publiques ou supprime une fiche et ses PDF.</p></div><button className="outline small" onClick={loadAdminDocuments}><RefreshCw size={14}/> Actualiser</button></div>
          {managedDocs.length ? <div className="stack-list">{managedDocs.map((doc) => <article className="personal-card" key={doc.id}>
            <div className="personal-card-head"><div><span className="tag">{doc.activity} · {doc.resource_type}</span><h3>{doc.title}</h3><p>{doc.author} ({doc.author_email}) · {Number(doc.published_version || 0) > 0 ? `version publique v${doc.published_version}` : 'Aucune version publiée'}</p><p>{doc.summary}</p></div><span className={`status-pill ${doc.status === 'published' ? 'approved' : 'waiting'}`}>{statusLabel(doc.status)}</span></div>
            <div className="card-actions document-manage-actions"><button onClick={() => openDocumentEditor(doc)}><Pencil size={14}/> Modifier</button><button className="danger-button" onClick={() => setDeleteTarget(doc)}><Trash2 size={14}/> Supprimer définitivement</button></div>
          </article>)}</div> : <div className="empty"><Library size={34}/><h3>Aucun document dans le catalogue</h3><p>Les documents déposés apparaîtront ici pour leur gestion.</p></div>}
        </>}
        {adminSection === 'Journal' && user?.role === 'admin' && <div className="admin-recent"><div className="admin-dashboard-head"><div><h3>Journal d’activité</h3><p className="muted">Historique des actions administratives et de modération.</p></div><button className="outline small" onClick={loadAuditEvents}><RefreshCw size={14}/> Actualiser</button></div>
          {auditEvents.length ? auditEvents.map((event) => <div className="admin-audit-row" key={event.id}><span className="audit-dot"/><div><b>{auditLabels[event.action] || event.action}</b><small>{event.actor_name || 'Système'} ({event.actor_email || '—'}) · {event.entity_type}{event.entity_id ? ` #${event.entity_id}` : ''}</small></div><time>{formatDate(event.created_at)}</time></div>) : <div className="empty"><ClipboardList/><h3>Aucune activité enregistrée</h3></div>}
        </div>}
        {adminSection === 'Comptes' && user?.role === 'admin' && <>
          <div className="section-heading admin-heading"><div><h3>Comptes éducateurs</h3><p className="muted">Valide les inscriptions et attribue le rôle de modérateur.</p></div>
            <select className="filter-select" value={userFilter} onChange={(event) => setUserFilter(event.target.value)}><option value="pending">En attente</option><option value="approved">Validés</option><option value="rejected">Refusés</option><option value="suspended">Suspendus</option><option value="all">Tous les statuts</option></select>
          </div>
          {adminUsers.length ? <div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>Personne</th><th>Structure</th><th>Rôle</th><th>Inscription</th><th>Statut</th><th>Actions</th></tr></thead><tbody>
            {adminUsers.map((target) => <tr key={target.id}><td><b>{target.display_name}</b><small>{target.email}</small></td><td>{target.organization || '—'}</td><td><select value={target.role} disabled={target.role === 'admin'} onChange={(event) => updateUserRole(target, event.target.value)}><option value="educator">Éducateur</option><option value="moderator">Modérateur</option></select></td><td>{formatDate(target.created_at)}</td><td><span className={`status-pill ${target.status === 'approved' ? 'approved' : 'waiting'}`}>{statusLabel(target.status)}</span></td><td><div className="table-actions">{target.status !== 'approved' && <button className="primary tiny" onClick={() => updateUserStatus(target, 'approved')}>Valider</button>}{target.status !== 'rejected' && target.status !== 'suspended' && <button className="outline tiny" onClick={() => updateUserStatus(target, 'rejected')}>Refuser</button>}{target.status === 'approved' && <button className="outline tiny" onClick={() => updateUserStatus(target, 'suspended')}>Suspendre</button>}</div></td></tr>)}
          </tbody></table></div> : <div className="empty"><Users/><h3>Aucun compte dans cette catégorie</h3></div>}
        </>}
        {adminSection === 'Documents' && <>
          <div className="section-heading admin-heading"><div><h3>File de modération</h3><p className="muted">Chaque nouvelle fiche et chaque nouvelle version doit être examinée.</p></div><button className="outline small" onClick={loadPending}><RefreshCw size={14}/> Actualiser</button></div>
          {pending.length ? <div className="stack-list">{pending.map((item) => <article className="moderation-card" key={item.version_id}>
            <div className="moderation-head"><div><span className="tag">{item.activity} · Version {item.version_number}</span><h3>{item.title}</h3><p>{item.resource_type} · {item.display_name} ({item.email})</p></div><span className="status-pill waiting">À examiner</span></div>
            <p>{item.summary}</p><div className="version-meta"><span><FileText size={14}/> {item.original_filename}</span><span>{formatSize(item.file_size)}</span><span>Reçu le {formatDate(item.created_at)}</span><a className="history-download" href={`/api/admin/versions/${item.version_id}/preview`} target="_blank" rel="noreferrer"><Download size={14}/> Consulter le PDF</a></div>
            {item.change_note && <blockquote className="change-note">{item.change_note}</blockquote>}
            <label className="review-note">Commentaire de modération<textarea rows={2} value={reviewNotes[item.version_id] || ''} onChange={(event) => setReviewNotes((old) => ({ ...old, [item.version_id]: event.target.value }))} placeholder="Obligatoire en cas de refus ou de corrections demandées…"/></label>
            <div className="moderation-actions"><button className="primary" onClick={() => reviewVersion(item, 'published')}><CheckCircle2 size={15}/> Publier cette version</button><button className="outline" onClick={() => reviewVersion(item, 'changes_requested')}>Demander une correction</button><button className="danger-button" onClick={() => reviewVersion(item, 'rejected')}>Refuser</button></div>
          </article>)}</div> : <div className="empty"><ShieldCheck size={34}/><h3>Aucun document en attente</h3><p>La file de modération est à jour.</p></div>}
        </>}
        </>}
      </section>}
    </main>

    <footer className="site-footer">
      <b>SÉCU’APN</b>
      <span>Une ressource partagée, une pratique mieux préparée.</span>
      <small>Les documents ne remplacent pas les consignes officielles ni les formations adaptées.</small>
      <strong className="site-credit">Nicolas Hayer - 2026</strong>
    </footer>

    {qr && <div className="modal" onClick={() => setQr(null)}><div className="modal-card" onClick={(event) => event.stopPropagation()}><button className="close" onClick={() => setQr(null)}>×</button><h3>QR Code de la fiche</h3><img src={qr} alt="QR Code de la fiche"/><p>Scanne pour retrouver cette ressource.</p><a download="secu-apn-qr.png" href={qr}>Télécharger le QR Code</a></div></div>}
    {editingDoc && <div className="modal" onClick={() => setEditingDoc(null)}><div className="modal-card document-editor-modal" onClick={(event) => event.stopPropagation()}><button className="close" onClick={() => setEditingDoc(null)}>×</button><p className="eyebrow">GESTION DOCUMENTAIRE</p><h3>Modifier la fiche</h3><p className="muted">Les informations publiques sont mises à jour immédiatement. Le remplacement du PDF passe toujours par une nouvelle version et la modération.</p><form className="form compact" onSubmit={saveDocumentMetadata}>
      <label>Titre<input required maxLength={160} value={editDraft.title} onChange={(event) => setEditDraft((old) => ({ ...old, title: event.target.value }))}/></label>
      <label>Catégorie / activité<select value={editDraft.activity} onChange={(event) => setEditDraft((old) => ({ ...old, activity: event.target.value }))}>{activities.slice(1).map((item) => <option key={item}>{item}</option>)}</select></label>
      <label>Type de ressource<select value={editDraft.resourceType} onChange={(event) => setEditDraft((old) => ({ ...old, resourceType: event.target.value }))}>{resourceTypes.map((item) => <option key={item}>{item}</option>)}</select></label>
      <label>Résumé / commentaires publics<textarea required maxLength={3000} rows={5} value={editDraft.summary} onChange={(event) => setEditDraft((old) => ({ ...old, summary: event.target.value }))}/></label>
      <div className="modal-actions"><button type="button" className="outline" onClick={() => setEditingDoc(null)}>Annuler</button><button className="primary" disabled={busy}>{busy ? 'Enregistrement…' : 'Enregistrer les modifications'}</button></div>
    </form></div></div>}
    {deleteTarget && <div className="modal" onClick={() => !busy && setDeleteTarget(null)}><div className="modal-card document-delete-modal" onClick={(event) => event.stopPropagation()}><button className="close" disabled={busy} onClick={() => setDeleteTarget(null)}>×</button><div className="delete-warning-icon"><Trash2 size={25}/></div><h3>Supprimer définitivement cette fiche ?</h3><p><b>{deleteTarget.title}</b></p><p className="muted">Cette action supprime la fiche du catalogue, ses versions PDF, son historique de modération, les suivis et les alertes associées. Elle ne peut pas être annulée.</p><div className="modal-actions"><button className="outline" disabled={busy} onClick={() => setDeleteTarget(null)}>Annuler</button><button className="danger-button" disabled={busy} onClick={confirmDeleteDocument}>{busy ? 'Suppression…' : 'Supprimer définitivement'}</button></div></div></div>}

    {historyDoc && <div className="modal" onClick={() => setHistoryDoc(null)}><div className="modal-card history-modal" onClick={(event) => event.stopPropagation()}><button className="close" onClick={() => setHistoryDoc(null)}>×</button><p className="eyebrow">SUIVI DOCUMENTAIRE</p><h3>Historique des versions</h3><p className="muted">{historyDoc.title}</p>
      <div className="history-list">{versions.map((version) => <div className="history-row" key={version.id}><div className="history-marker"><FileClock size={17}/></div><div className="history-detail"><b>Version {version.version_number}</b><span>{formatDate(version.created_at)} · {formatSize(version.file_size)}</span>{version.change_note && <p>{version.change_note}</p>}</div><span className={`status-pill ${version.status === 'published' ? 'approved' : 'waiting'}`}>{statusLabel(version.status)}</span>{version.status === 'published' && <a className="history-download" href={`/api/documents/${historyDoc.id}/download?version=${version.version_number}`}><Download size={14}/> PDF</a>}</div>)}</div>
    </div></div>}
  </div>;
}
