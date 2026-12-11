import React, { useEffect, useMemo, useState } from "react";
import { CalendarDays, Camera, MapPin, Plus, Upload, ArrowLeft, Image as ImageIcon, RefreshCw, Trash2, Clock3 } from "lucide-react";
import * as exifr from "exifr";

const API = "http://localhost:5000/api";
const emptyForm = { title: "", description: "", startAt: "", endAt: "", latitude: "", longitude: "", radiusMeters: 500 };
const distanceMeters = (a, b, c, d) => {
  const rad = (n) => n * Math.PI / 180;
  const x = Math.sin(rad(c-a)/2)**2 + Math.cos(rad(a))*Math.cos(rad(c))*Math.sin(rad(d-b)/2)**2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1-x));
};
const dateLabel = (value) => value ? new Date(value).toLocaleString() : "Capture time unavailable";

export default function App() {
  const [events, setEvents] = useState([]);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function loadEvents() {
    try {
      const response = await fetch(`${API}/events`);
      if (!response.ok) throw new Error("Could not load events");
      setEvents(await response.json());
    } catch { setNotice("Cannot connect to the API. Start the server with npm run dev."); }
  }
  useEffect(() => { loadEvents(); }, []);

  async function openEvent(id) {
    const response = await fetch(`${API}/events/${id}`);
    if (response.ok) { setSelected(await response.json()); setNotice(""); }
  }
  async function createEvent(e) {
    e.preventDefault(); setBusy(true); setNotice("");
    try {
      const response = await fetch(`${API}/events`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message);
      setForm(emptyForm); setShowForm(false); await loadEvents(); await openEvent(data.id);
      setNotice("Event created. Open it to sync photos.");
    } catch (error) { setNotice(error.message); }
    finally { setBusy(false); }
  }

  async function uploadFiles(event, filesWithMeta) {
    if (!filesWithMeta.length) return;
    const body = new FormData();
    filesWithMeta.forEach(({ file }) => body.append("photos", file, file.name));
    body.append("metadata", JSON.stringify(filesWithMeta.map(({ file, meta }) => ({
      name: file.name, capturedAt: meta.capturedAt || null,
      latitude: meta.latitude ?? null, longitude: meta.longitude ?? null
    }))));
    const response = await fetch(`${API}/events/${event.id}/photos`, { method: "POST", body });
    const data = await response.json();
    if (!response.ok) throw new Error(data.message);
    await openEvent(event.id);
    await loadEvents();
    return data.added.length;
  }

  async function syncFolder() {
    if (!selected) return;
    if (!window.showDirectoryPicker) {
      setNotice("Folder sync is supported in Chrome/Edge. You can use Upload photos as a fallback."); return;
    }
    setBusy(true); setNotice("Choose the folder containing event photos…");
    try {
      const directory = await window.showDirectoryPicker({ mode: "read" });
      const matched = [];
      let scanned = 0;
      for await (const entry of directory.values()) {
        if (entry.kind !== "file" || !/\.(jpe?g|png|heic|webp)$/i.test(entry.name)) continue;
        scanned++;
        const file = await entry.getFile();
        let meta = {};
        try { meta = await exifr.parse(file, { gps: true, tiff: true, exif: true }) || {}; } catch {}
        const captured = meta.DateTimeOriginal || meta.CreateDate || meta.ModifyDate;
        const capturedDate = captured ? new Date(captured) : null;
        const start = new Date(selected.startAt), end = new Date(selected.endAt);
        const hasGps = Number.isFinite(meta.latitude) && Number.isFinite(meta.longitude);
        if (!capturedDate || capturedDate < start || capturedDate > end || !hasGps) continue;
        const distance = distanceMeters(selected.latitude, selected.longitude, meta.latitude, meta.longitude);
        if (distance <= selected.radiusMeters) matched.push({ file, meta: { capturedAt: capturedDate.toISOString(), latitude: meta.latitude, longitude: meta.longitude } });
      }
      if (!matched.length) {
        setNotice(`Scanned ${scanned} image(s). No photos matched this event's time and GPS radius. Check that photo location metadata is enabled.`); return;
      }
      const count = await uploadFiles(selected, matched);
      setNotice(`Sync complete: ${count} new photo(s) added from ${scanned} scanned image(s).`);
    } catch (error) {
      if (error.name !== "AbortError") setNotice(error.message || "Folder sync failed.");
    } finally { setBusy(false); }
  }

  async function manualUpload(e) {
    const files = Array.from(e.target.files || []);
    if (!files.length || !selected) return;
    setBusy(true);
    try {
      const prepared = [];
      for (const file of files) {
        let meta = {};
        try { meta = await exifr.parse(file, { gps: true }) || {}; } catch {}
        const captured = meta.DateTimeOriginal || meta.CreateDate;
        prepared.push({ file, meta: { capturedAt: captured ? new Date(captured).toISOString() : null, latitude: meta.latitude ?? null, longitude: meta.longitude ?? null } });
      }
      const count = await uploadFiles(selected, prepared);
      setNotice(`${count} photo(s) uploaded.`);
    } catch (error) { setNotice(error.message); }
    finally { setBusy(false); e.target.value = ""; }
  }

  async function deletePhoto(photoId) {
    if (!confirm("Delete this photo from the event?")) return;
    await fetch(`${API}/events/${selected.id}/photos/${photoId}`, { method: "DELETE" });
    await openEvent(selected.id);
  }

  const eventCount = events.length;
  return <div className="app-shell">
    <header className="topbar"><div className="brand"><span className="brand-icon"><Camera size={20}/></span><span>Lens<span>End</span></span></div><div className="top-tag">EVENT PHOTO SHARING</div></header>
    <main className="main">
      {selected ? <>
        <button className="back-btn" onClick={() => { setSelected(null); setNotice(""); }}><ArrowLeft size={16}/> All events</button>
        <section className="event-hero">
          <div><div className="eyebrow">EVENT GALLERY</div><h1>{selected.title}</h1><p>{selected.description || "Every moment, together in one place."}</p>
            <div className="event-meta"><span><CalendarDays size={15}/>{dateLabel(selected.startAt)}</span><span><MapPin size={15}/>{selected.latitude.toFixed(4)}, {selected.longitude.toFixed(4)}</span></div>
          </div>
          <div className="photo-total"><strong>{selected.photos.length}</strong><span>PHOTOS</span></div>
        </section>
        <section className="sync-panel"><div className="sync-icon"><RefreshCw size={21}/></div><div className="sync-copy"><h3>Bring the event moments together</h3><p>Scan a permitted photo folder. LensEnd matches image capture time and GPS location to this event.</p></div>
          <div className="sync-actions"><button className="primary-btn" disabled={busy} onClick={syncFolder}><RefreshCw size={16}/>{busy ? "Working…" : "Sync a photo folder"}</button><label className="secondary-btn"><Upload size={16}/>Upload photos<input type="file" accept="image/*" multiple onChange={manualUpload} hidden/></label></div>
        </section>
        <div className="section-heading"><div><h2>Shared moments</h2><p>Photos matched to this event</p></div><span className="count-pill">{selected.photos.length} total</span></div>
        {selected.photos.length ? <div className="photo-grid">{selected.photos.map(photo => <article className="photo-card" key={photo.id}><img src={photo.url} alt={photo.originalName}/><div className="photo-info"><strong title={photo.originalName}>{photo.originalName}</strong><small>{dateLabel(photo.capturedAt)}</small><button aria-label="Delete photo" onClick={() => deletePhoto(photo.id)}><Trash2 size={15}/></button></div></article>)}</div> : <div className="empty-gallery"><ImageIcon size={34}/><h3>No photos yet</h3><p>Sync a folder or upload photos to start this event gallery.</p></div>}
      </> : <>
        <section className="welcome"><div className="eyebrow">YOUR MOMENTS, ONE PLACE</div><h1>Every event has a story.<br/><span>Keep every photo together.</span></h1><p>Create an event and LensEnd can match photos by capture time and location, then organize them in one shared gallery.</p><button className="primary-btn large" onClick={() => setShowForm(!showForm)}><Plus size={18}/> Create an event</button><div className="welcome-art"><div className="art-card art-one"><Camera size={26}/><span>Moments</span></div><div className="art-card art-two"><MapPin size={25}/><span>Location</span></div><div className="art-card art-three"><CalendarDays size={25}/><span>Event day</span></div><div className="art-orbit"/></div></section>
        {showForm && <section className="form-card"><div className="section-heading"><div><h2>Create your event</h2><p>Set the event details and location coordinates.</p></div></div>
          <form onSubmit={createEvent} className="event-form">
            <label>Event name<input required value={form.title} onChange={e=>setForm({...form,title:e.target.value})} placeholder="e.g. College Fest 2026"/></label>
            <label>Description<textarea value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="A little about this event"/></label>
            <div className="form-row"><label>Start date & time<input required type="datetime-local" value={form.startAt} onChange={e=>setForm({...form,startAt:e.target.value})}/></label><label>End date & time<input required type="datetime-local" value={form.endAt} onChange={e=>setForm({...form,endAt:e.target.value})}/></label></div>
            <div className="form-row"><label>Latitude<input required type="number" step="any" value={form.latitude} onChange={e=>setForm({...form,latitude:e.target.value})} placeholder="17.3850"/></label><label>Longitude<input required type="number" step="any" value={form.longitude} onChange={e=>setForm({...form,longitude:e.target.value})} placeholder="78.4867"/></label></div>
            <label>Location matching radius (meters)<input type="number" min="25" max="50000" value={form.radiusMeters} onChange={e=>setForm({...form,radiusMeters:e.target.value})}/></label>
            <div className="form-actions"><button type="button" className="secondary-btn" onClick={()=>setShowForm(false)}>Cancel</button><button className="primary-btn" disabled={busy}>{busy ? "Creating…" : "Create event"}</button></div>
          </form>
        </section>}
        <section className="events-section"><div className="section-heading"><div><h2>Your events</h2><p>{eventCount} event{eventCount===1?"":"s"} created</p></div></div>
          {events.length ? <div className="event-list">{events.map(event=><button className="event-row" key={event.id} onClick={()=>openEvent(event.id)}><div className="event-row-icon"><CalendarDays size={20}/></div><div className="event-row-copy"><strong>{event.title}</strong><span>{dateLabel(event.startAt)}</span></div><span className="event-photo-count"><ImageIcon size={15}/>{event.photoCount}</span><span className="arrow">→</span></button>)}</div> : <div className="empty-events"><div className="empty-icon"><CalendarDays size={25}/></div><h3>Your event space is ready</h3><p>Create your first event to start collecting memories.</p></div>}
        </section>
      </>}
      {notice && <div className="notice" role="status">{notice}</div>}
    </main>
    <footer>LensEnd <span>·</span> Made to bring moments together</footer>
  </div>;
}
