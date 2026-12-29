import { useEffect, useState, type FormEvent } from "react";
import { CircleMarker, MapContainer, Popup, TileLayer } from "react-leaflet";
import "leaflet/dist/leaflet.css";
import "./App.css";
import { categoryText, copy, statusText, type Language } from "./translations";

type Page = "home" | "report" | "track" | "admin";
type Triage = { suggested_category:Category; confidence:number; reason:string; method:"ai"|"rules"; possible_duplicate:boolean };
type Analytics = { total:number; open:number; resolved:number; resolution_rate:number; by_status:Record<string,number>; by_category:Record<string,number>; map_points:{id:string; title:string; location_text:string; category:Category; status:ComplaintStatus; latitude:number; longitude:number}[] };
type Category = "roads" | "water_drainage" | "waste_cleanliness" | "streetlights" | "other";
type ComplaintStatus = "submitted" | "under_review" | "in_progress" | "resolved" | "closed";
type CreateResponse = { reference_code: string; tracking_code: string; status: ComplaintStatus; message: string };
type TimelineEvent = { from_status: ComplaintStatus | null; to_status: ComplaintStatus; public_message: string; created_at: string };
type TrackedComplaint = {
  has_photo:boolean; reference_code: string; category: Category; title: string; description: string;
  location_text: string; status: ComplaintStatus; created_at: string; updated_at: string;
  timeline: TimelineEvent[];
};
type Submission = CreateResponse & { title: string; place: string; categoryLabel: string };
type ApiProblem = { detail?: string | { msg?: string }[] };
type AdminSummary = { id: string; reference_code: string; category: Category; title: string; location_text: string; status: ComplaintStatus; created_at: string };
type AdminDetail = AdminSummary & { has_photo:boolean; description: string; updated_at: string; contact_type: "email" | "phone" | null; contact_value: string | null; timeline: TimelineEvent[] };
type AdminQueue = { items: AdminSummary[]; total: number; limit: number; offset: number };
const nextStatuses: Record<ComplaintStatus, ComplaintStatus[]> = {
  submitted: ["under_review"], under_review: ["in_progress"], in_progress: ["resolved"],
  resolved: ["in_progress", "closed"], closed: [],
};

const categories = ["Roads & sidewalks", "Water & drainage", "Waste & cleanliness", "Streetlights", "Other"];
const categoryValues: Record<string, Category> = {
  "Roads & sidewalks": "roads", "Water & drainage": "water_drainage",
  "Waste & cleanliness": "waste_cleanliness", Streetlights: "streetlights", Other: "other",
};
const API_BASE = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");

async function apiError(response: Response): Promise<string> {
  try {
    const problem = (await response.json()) as ApiProblem;
    if (typeof problem.detail === "string") return problem.detail;
    if (Array.isArray(problem.detail)) {
      const messages = problem.detail.map((issue) => issue.msg).filter(Boolean);
      if (messages.length) return messages.join(" ");
    }
  } catch {
    // Fall through to a generic message for non-JSON responses.
  }
  return "The request could not be completed. Please try again.";
}

function App() {
  const [page, setPage] = useState<Page>("home");
  const [language, setLanguage] = useState<Language>("en");
  const ui=copy[language];
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [assistantQuestion, setAssistantQuestion] = useState("");
  const [assistantAnswer, setAssistantAnswer] = useState("");
  const [assistantUseAi, setAssistantUseAi] = useState(false);
  const [assistantBusy, setAssistantBusy] = useState(false);
  const [assistantMode, setAssistantMode] = useState<"ai"|"faq"|"">("");
  const [triageUseAi, setTriageUseAi] = useState(false);
  const [coords, setCoords] = useState<{latitude:number;longitude:number}|null>(null);
  const [geoMessage, setGeoMessage] = useState("");
  const [triage, setTriage] = useState<Triage|null>(null);
  const [triageBusy, setTriageBusy] = useState(false);
  const [triageError, setTriageError] = useState("");
  const [analytics, setAnalytics] = useState<Analytics|null>(null);
  const [category, setCategory] = useState(categories[0]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [place, setPlace] = useState("");
  const [contact, setContact] = useState("");
  const [photoFile, setPhotoFile] = useState<File|null>(null);
  const [photoMessage, setPhotoMessage] = useState("");
  const [trackedPhotoUrl, setTrackedPhotoUrl] = useState("");
  const [submission, setSubmission] = useState<Submission | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [copyFeedback, setCopyFeedback] = useState("");
  const [reference, setReference] = useState("");
  const [privateCode, setPrivateCode] = useState("");
  const [trackedReport, setTrackedReport] = useState<TrackedComplaint | null>(null);
  const [isTracking, setIsTracking] = useState(false);
  const [trackingError, setTrackingError] = useState("");
  const [lookup, setLookup] = useState(false);
  const [adminUser, setAdminUser] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("");
  const [adminQueue, setAdminQueue] = useState<AdminSummary[]>([]);
  const [adminFilter, setAdminFilter] = useState<ComplaintStatus | "all">("submitted");
  const [selectedAdmin, setSelectedAdmin] = useState<AdminDetail | null>(null);
  const [adminNextStatus, setAdminNextStatus] = useState<ComplaintStatus>("under_review");
  const [adminMessage, setAdminMessage] = useState("");
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminError, setAdminError] = useState("");

  function navigate(nextPage: Page) {
    if (nextPage !== "track" && trackedPhotoUrl) { URL.revokeObjectURL(trackedPhotoUrl); setTrackedPhotoUrl(""); }
    if (submission) {
      setSubmission(null);
      setCopyFeedback("");
    }
    setPage(nextPage);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsSubmitting(true);
    setSubmitError("");
    setPhotoMessage("");
    const contactValue = contact.trim();
    const payload = {
      category: categoryValues[category], title, description, location_text: place, ...(coords || {}),
      ...(contactValue ? {
        contact_type: contactValue.includes("@") ? "email" : "phone",
        contact_value: contactValue,
      } : {}),
    };
    try {
      const response = await fetch(`${API_BASE}/api/v1/complaints`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
      });
      if (!response.ok) throw new Error(await apiError(response));
      const result = (await response.json()) as CreateResponse;
      if (photoFile) {
        const form = new FormData(); form.append("reference_code", result.reference_code); form.append("tracking_code", result.tracking_code); form.append("image", photoFile);
        try { const upload = await fetch(`${API_BASE}/api/v1/complaints/photo`, { method:"POST", body:form }); if (!upload.ok) throw new Error(await apiError(upload)); setPhotoMessage("Your photo is attached to the report."); }
        catch { setPhotoMessage("Your report was saved, but the photo upload did not finish. You can still continue with the tracking details."); }
      }
      setSubmission({ ...result, title: title.trim(), place: place.trim(), categoryLabel: category });
      setReference(result.reference_code);
      setPrivateCode("");
      setCopyFeedback("");
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : "Could not reach CivicLens. Check that the API is running.");
    } finally {
      setIsSubmitting(false);
    }
  }

  async function copyTrackingCode() {
    if (!submission) return;
    try {
      await navigator.clipboard.writeText(submission.tracking_code);
      setCopyFeedback("Copied. Save this code somewhere private.");
    } catch {
      setCopyFeedback("Copy is unavailable. Select and copy the code above, then save it somewhere private.");
    }
  }

  async function findReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsTracking(true);
    setTrackingError("");
    setTrackedReport(null);
    if (trackedPhotoUrl) URL.revokeObjectURL(trackedPhotoUrl); setTrackedPhotoUrl("");
    setLookup(false);
    try {
      const response = await fetch(`${API_BASE}/api/v1/complaints/track`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference_code: reference, tracking_code: privateCode }),
      });
      if (!response.ok) throw new Error(await apiError(response));
      const report = (await response.json()) as TrackedComplaint;
      setTrackedReport(report);
      if (report.has_photo) { const photo = await fetch(`${API_BASE}/api/v1/complaints/photo/view`, { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({reference_code:reference,tracking_code:privateCode}) }); if(photo.ok) setTrackedPhotoUrl(URL.createObjectURL(await photo.blob())); }
      setLookup(true);
    } catch (error) {
      setTrackingError(error instanceof Error ? error.message : "Could not reach CivicLens. Check that the API is running.");
    } finally {
      setIsTracking(false);
    }
  }
  async function checkReport() {
    setTriageBusy(true); setTriageError(""); setTriage(null);
    try {
      const response = await fetch(`${API_BASE}/api/v1/complaints/check`, { method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify({title,description,location_text:place,use_ai:triageUseAi}) });
      if (!response.ok) throw new Error(await apiError(response));
      setTriage(await response.json() as Triage);
    } catch(error) { setTriageError(error instanceof Error ? error.message : "Could not check this report."); }
    finally { setTriageBusy(false); }
  }

  async function locateReport() {
    setGeoMessage("");
    if (!navigator.geolocation) { setGeoMessage("Location sharing is unavailable in this browser."); return; }
    navigator.geolocation.getCurrentPosition(position => {
      setCoords({ latitude: Number(position.coords.latitude.toFixed(3)), longitude: Number(position.coords.longitude.toFixed(3)) });
      setGeoMessage("Approximate map pin added. You can remove it before submitting.");
    }, () => setGeoMessage("Location was not shared. You can still report using the area name."), { enableHighAccuracy:false, timeout:10000, maximumAge:60000 });
  }

  async function loadAnalytics() {
    const response = await fetch(`${API_BASE}/api/v1/admin/analytics`, { credentials:"include" });
    if (!response.ok) throw new Error(await apiError(response));
    setAnalytics(await response.json() as Analytics);
  }

  async function answerAssistant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setAssistantBusy(true); setAssistantAnswer(""); setAssistantMode("");
    try {
      const response = await fetch(`${API_BASE}/api/v1/assistant/chat`, {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({message:assistantQuestion,language,use_ai:assistantUseAi})});
      if (!response.ok) throw new Error(await apiError(response));
      const result=await response.json() as {reply:string;mode:"ai"|"faq"};
      setAssistantAnswer(result.reply); setAssistantMode(result.mode);
    } catch { setAssistantAnswer(language === "hi" ? "सहायक अभी उपलब्ध नहीं है। कृपया थोड़ी देर बाद फिर प्रयास करें।" : language === "gu" ? "સહાયક અત્યારે ઉપલબ્ધ નથી. થોડી વાર પછી ફરી પ્રયાસ કરો." : "The guide is unavailable right now. Please try again shortly."); }
    finally { setAssistantBusy(false); }
  }

  async function loadAdminQueue() {
    const query = adminFilter === "all" ? "" : `?status=${adminFilter}`;
    const response = await fetch(`${API_BASE}/api/v1/admin/complaints${query}`, { credentials: "include" });
    if (!response.ok) throw new Error(await apiError(response));
    const result = (await response.json()) as AdminQueue;
    setAdminQueue(result.items);
  }

  async function checkAdminSession() {
    setAdminError("");
    try {
      const response = await fetch(`${API_BASE}/api/v1/admin/session`, { credentials: "include" });
      if (response.status === 401) { setAdminUser(""); return; }
      if (!response.ok) throw new Error(await apiError(response));
      const result = (await response.json()) as { email: string };
      setAdminUser(result.email);
    } catch (error) {
      setAdminError(error instanceof Error ? error.message : "Could not reach the CivicLens API.");
    }
  }

  useEffect(() => {
    if (page === "admin") void checkAdminSession();
  }, [page]);

  async function adminLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setAdminBusy(true); setAdminError("");
    try {
      const response = await fetch(`${API_BASE}/api/v1/admin/login`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: adminEmail, password: adminPassword }),
      });
      if (!response.ok) throw new Error(await apiError(response));
      const result = (await response.json()) as { email: string };
      setAdminUser(result.email); setAdminPassword("");
    } catch (error) {
      setAdminError(error instanceof Error ? error.message : "Sign-in failed. Please try again.");
    } finally { setAdminBusy(false); }
  }

  async function adminLogout() {
    await fetch(`${API_BASE}/api/v1/admin/logout`, { method: "POST", credentials: "include" });
    setAdminUser(""); setAdminQueue([]); setSelectedAdmin(null); setAdminError("");
  }

  async function openAdminComplaint(item: AdminSummary) {
    setAdminBusy(true); setAdminError("");
    try {
      const response = await fetch(`${API_BASE}/api/v1/admin/complaints/${item.id}`, { credentials: "include" });
      if (!response.ok) throw new Error(await apiError(response));
      const result = (await response.json()) as AdminDetail;
      setSelectedAdmin(result);
      setAdminNextStatus(nextStatuses[result.status][0] || result.status);
      setAdminMessage("");
    } catch (error) {
      setAdminError(error instanceof Error ? error.message : "Could not load this report.");
    } finally { setAdminBusy(false); }
  }

  async function saveAdminStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!selectedAdmin) return;
    setAdminBusy(true); setAdminError("");
    try {
      const response = await fetch(`${API_BASE}/api/v1/admin/complaints/${selectedAdmin.id}/status`, {
        method: "PATCH", credentials: "include", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: adminNextStatus, public_message: adminMessage }),
      });
      if (!response.ok) throw new Error(await apiError(response));
      const result = (await response.json()) as { complaint: AdminSummary; event: TimelineEvent };
      setSelectedAdmin({ ...selectedAdmin, ...result.complaint, timeline: [...selectedAdmin.timeline, result.event] });
      setAdminMessage("");
      await loadAdminQueue();
    } catch (error) {
      setAdminError(error instanceof Error ? error.message : "Could not save the status update.");
    } finally { setAdminBusy(false); }
  }
  useEffect(() => {
    if (page === "admin" && adminUser) {
      void loadAdminQueue().catch(error => setAdminError(error instanceof Error ? error.message : "Could not load reports."));
      void loadAnalytics().catch(() => setAnalytics(null));
    }
  }, [adminFilter, page, adminUser]);
  return (
    <div className="app">
      <a className="skip" href="#main">Skip to content</a>
      <header className="header">
        <button className="brand" onClick={() => navigate("home")} aria-label="CivicLens home">
          <span className="brand-mark">✳</span><span>Civic<span className="brand-soft">Lens</span><small>SMART CITY ASSISTANT</small></span>
        </button>
        <nav aria-label="Main navigation">
          <button className={page === "home" ? "nav active" : "nav"} onClick={() => navigate("home")}>{ui.explore}</button>
          <button className={page === "report" ? "nav active" : "nav"} onClick={() => navigate("report")}>{ui.services}</button>
          <button className={page === "track" ? "nav active" : "nav"} onClick={() => navigate("track")}>{ui.track}</button>
          <button className={page === "admin" ? "nav active" : "nav"} onClick={() => navigate("admin")}>{ui.staff}</button>
        </nav>
        <label className="language-select" aria-label="Choose language"><select value={language} onChange={e => setLanguage(e.target.value as Language)}><option value="en">EN</option><option value="gu">ગુજરાતી</option><option value="hi">हिन्दी</option></select></label>
        <button className="staff-shortcut" onClick={() => navigate("admin")}>{ui.staff}</button>
        <button className="my-reports" onClick={() => navigate("track")}>My reports <span>↗</span></button>
      </header>

      <main id="main">
        {page === "home" && <>
          <section className="hero">
            <div className="hero-text">
              <div className="eyebrow"><span /> {ui.heroEyebrow}</div>
              <h1>{ui.heroTitle}<br /><em>{ui.heroAccent}</em></h1>
              <p>{ui.heroDescription}</p>
              <div className="hero-buttons">
                <button className="primary" onClick={() => navigate("report")}>{ui.reportIssue} <span>→</span></button>
                <button className="secondary" onClick={() => navigate("track")}><b>⌕</b> {ui.trackAction}</button>
              </div>
              <div className="trust">♧ <span>Thoughtful, transparent, community-first</span></div>
            </div>
            <div className="city-card">
              <div className="card-top"><span><i /> YOUR CITY, IN FOCUS</span><small>DEMO PREVIEW</small></div>
              <div className="map">
                <svg viewBox="0 0 600 340" role="img" aria-label="Illustrative neighborhood map with sample report locations">
                  <rect width="600" height="340" fill="#edf2e8"/>
                  <path d="M-20 75 620 250M70-20 190 370M430-20 335 370M-10 270 610 85M270-20 370 370" stroke="#d8e2d2" strokeWidth="32"/>
                  <path d="M-20 75 620 250M70-20 190 370M430-20 335 370M-10 270 610 85M270-20 370 370" stroke="#fffdf8" strokeWidth="20"/>
                  <path d="M35 35h78v42H35zM230 24h94v56h-94zM478 39h68v52h-68zM28 149h75v55H28zM215 114h81v51h-81zM390 132h83v62h-83zM82 278h92v48H82zM244 220h70v61h-70zM498 218h63v52h-63z" fill="#d8e4ce"/>
                  <path d="M153 167c36-21 51 26 83 6s44-42 78-23 37 55 74 33 53-51 91-30" stroke="#83a38b" strokeWidth="3" strokeDasharray="4 8" fill="none"/>
                  <g><circle cx="160" cy="151" r="17" fill="#d9e8d3"/><circle cx="160" cy="151" r="9" fill="#397456"/><circle cx="160" cy="151" r="3" fill="white"/></g>
                  <g><circle cx="342" cy="179" r="17" fill="#e6eddd"/><circle cx="342" cy="179" r="9" fill="#769c79"/><circle cx="342" cy="179" r="3" fill="white"/></g>
                  <g><circle cx="451" cy="137" r="16" fill="#f1e9d8"/><circle cx="451" cy="137" r="9" fill="#c99855"/><circle cx="451" cy="137" r="3" fill="white"/></g>
                  <text x="112" y="222">RIVERFRONT</text><text x="358" y="71">OLD TOWN</text><text x="248" y="315">CENTRAL WARD</text>
                </svg>
                <div className="map-caption">⌖ &nbsp; Neighborhood overview <span>·</span> Illustrative map</div>
              </div>
              <div className="card-bottom"><div><small>COMMUNITY REPORTS</small><strong>Small actions, <em>shared impact.</em></strong></div><div className="avatars"><i>R</i><i>M</i><i>A</i><b>+</b></div></div>
              <div className="float-note"><b>✓</b><span><strong>Every report matters</strong><small>Start with what you notice.</small></span></div>
            </div>
          </section>

          <section className="impact">
            <div><small>{ui.cityListens}</small><strong>{ui.betterTogether}</strong><label>{ui.samplePreview}</label></div>
            <div className="stat"><b className="round green">▤</b><span><strong>42</strong><small>{ui.reportsReceived}</small></span><i>+8 this week</i></div>
            <div className="stat"><b className="round sand">◷</b><span><strong>12</strong><small>{ui.inProgress}</small></span><i>Sample areas</i></div>
            <div className="stat"><b className="round blue">✓</b><span><strong>86%</strong><small>{ui.resolved}</small></span><i>Demo data</i></div>
          </section>

          <section className="services">
            <div className="section-head"><div><small>{ui.servicesEyebrow}</small><h2>{ui.servicesHeadline}</h2></div><button onClick={() => navigate("report")}>{ui.exploreServices} <span>→</span></button></div>
            <div className="service-grid">{categories.slice(0, 4).map((item, index) =>
              <button className="service" key={item} onClick={() => { setCategory(item); navigate("report"); }}>
                <b className={"service-icon s" + index}>{["⌁", "◌", "♧", "☼"][index]}</b><strong>{categoryText[language][categoryValues[item]]}</strong>
                <small>{[ui.serviceRoads,ui.serviceWater,ui.serviceWaste,ui.serviceLights][index]}</small><span>›</span>
              </button>)}</div>
          </section>
          <section className="cta"><span className="cta-mark">✳</span><div><small>YOUR CITY, YOUR VOICE</small><h2>{ui.ctaHeadline}</h2><p>{ui.ctaBody}</p></div><button onClick={() => navigate("report")}>{ui.startReport} <span>→</span></button></section>
        </>}

        {page === "report" && <section className="page">
          <button className="back" onClick={() => navigate("home")}>← &nbsp; {ui.back}</button>
          <div className="page-title"><small>{ui.reportEyebrow}</small><h1>{ui.reportTitle}<br /><em>{ui.reportTitleAccent}</em></h1><p>{ui.reportIntro}</p></div>
          <form className="form-card" onSubmit={submit}>
            <div className="form-heading"><b>01</b><span><strong>{ui.issueDetails}</strong><small>{ui.issueHelp}</small></span></div>
            <label className="field-title">{ui.category} <i>*</i></label>
            <div className="category-grid">{categories.map((item, index) => <button type="button" key={item} className={category === item ? "category selected" : "category"} onClick={() => setCategory(item)} aria-pressed={category === item}><b className={"service-icon s" + index}>{["⌁", "◌", "♧", "☼", "· · ·"][index]}</b>{categoryText[language][categoryValues[item]]}{category === item && <span>✓</span>}</button>)}</div>
            <label className="field-title" htmlFor="title">{ui.title} <i>*</i><small>{ui.titleHelp}</small></label>
            <input id="title" value={title} onChange={e => setTitle(e.target.value)} maxLength={90} placeholder={ui.titlePlaceholder} required />
            <small className="count">{title.length}/90</small>
            <label className="field-title" htmlFor="description">{ui.description} <i>*</i><small>{ui.descriptionHelp}</small></label>
            <textarea id="description" value={description} onChange={e => setDescription(e.target.value)} maxLength={1000} rows={5} placeholder={ui.descriptionPlaceholder} required />
            <small className="count">{description.length}/1000</small>
            <div className="form-heading location-heading"><b>02</b><span><strong>{ui.where}</strong><small>{ui.whereHelp}</small></span></div>
            <label className="field-title" htmlFor="place">{ui.location} <i>*</i></label>
            <input id="place" value={place} onChange={e => setPlace(e.target.value)} maxLength={180} placeholder={ui.placePlaceholder} required />
            <label className="field-title" htmlFor="issue-photo">{ui.photo} <small>{ui.photoHelp}</small></label><input id="issue-photo" type="file" accept="image/jpeg,image/png,image/webp" onChange={e=>{const f=e.target.files?.[0]||null;if(f&&f.size>5*1024*1024){setPhotoFile(null);setPhotoMessage(ui.photoTooLarge);e.target.value="";}else{setPhotoFile(f);setPhotoMessage(f?`${f.name} selected`:"");}}}/> {photoMessage && <small className="photo-feedback" role="status">{photoMessage}</small>}
            <label className="consent-row"><input type="checkbox" checked={triageUseAi} onChange={e=>setTriageUseAi(e.target.checked)}/><span>{ui.aiConsent}</span></label><button type="button" className="secondary triage-button" onClick={checkReport} disabled={triageBusy || !title.trim() || !description.trim() || !place.trim()}>{triageBusy ? ui.triageBusy : `✳ ${ui.checkReport}`}</button>{triage && <aside className="triage-result"><b>{ui.suggested} {categoryText[language][triage.suggested_category]}</b><small>{triage.reason} {triage.method === "ai" ? ui.reviewSuggestion : `${ui.rulesEstimate}: ${Math.round(triage.confidence*100)}% (prototype)`}</small>{triage.possible_duplicate && <small className="duplicate-note">{ui.possibleDuplicate}</small>}<button type="button" className="text-button" onClick={()=>setCategory(categories[Object.values(categoryValues).indexOf(triage.suggested_category)] || categories[4])}>{ui.useSuggestion}</button></aside>}{triageError && <p className="form-error">{triageError}</p>}
            <div className="geo-tools"><button type="button" className="secondary" onClick={locateReport}>⌖ {ui.geoAdd}</button>{coords && <button type="button" className="text-button" onClick={() => {setCoords(null);setGeoMessage(ui.removePinFeedback);}}>{ui.geoRemove}</button>}<small>{geoMessage || ui.geoPrivacy}</small></div>
            <label className="field-title" htmlFor="contact">{ui.contact} <small>{ui.contactHelp}</small></label>
            <input id="contact" value={contact} onChange={e => setContact(e.target.value)} maxLength={180} placeholder={ui.replyPlaceholder} />
            <aside className="demo-note"><b>✳</b><span><strong>{ui.prototypeNote.split(":")[0]}:</strong> {ui.prototypeNote.split(":")[1]}</span></aside>
            {submitError && <p className="form-error" role="alert">{submitError}</p>}<button className="primary submit" type="submit" disabled={isSubmitting || !!submission}>{isSubmitting ? ui.submitting : submission ? ui.submitted : ui.submit} <span>→</span></button>
            <small className="disclaimer">♧ &nbsp; {ui.emergency}</small>
          </form>
          {submission && <article className="result submission-success" role="status" aria-live="polite"><small>{ui.reportReceived.toUpperCase()} · {ui.saveCode.toUpperCase()}</small><h2>{ui.reportReceived}</h2><p>{submission.message}</p>{photoMessage && <p className="photo-feedback" role="status">{photoMessage}</p>}<div className="submission-details"><span><small>{ui.reference.toUpperCase()}</small><b>{submission.reference_code}</b></span><span><small>{ui.issue}</small><b>{submission.title}</b></span><span><small>{ui.area}</small><b>{submission.place}</b></span></div><div className="private-code"><span><small>{ui.privateCode.toUpperCase()} · SAVE IT NOW</small><b>{submission.tracking_code}</b></span><button onClick={copyTrackingCode} type="button">{ui.copyCode}</button></div><p className="copy-feedback" aria-live="polite">{copyFeedback || ui.codeOnce}</p><button className="primary" onClick={() => navigate("track")} type="button">{ui.continueTrack} <span>→</span></button></article>}
        </section>}

        {page === "track" && <section className="page track-page">
          <button className="back" onClick={() => navigate("home")}>← &nbsp; {ui.back}</button>
          <div className="page-title"><small>{ui.trackEyebrow}</small><h1>{ui.trackTitle}<br /><em>{ui.trackAccent}</em></h1><p>{ui.trackIntro}</p></div>
          <div className="track-layout">
            <form className="form-card track-form" onSubmit={findReport}>
              <div className="form-heading"><b>⌕</b><span><strong>{ui.findReport}</strong><small>{ui.privateHelp}</small></span></div>
              <label className="field-title" htmlFor="reference">{ui.reference}</label>
              <input id="reference" value={reference} onChange={e => { setReference(e.target.value); setLookup(false); setTrackedReport(null); setTrackingError(""); if(trackedPhotoUrl) URL.revokeObjectURL(trackedPhotoUrl); setTrackedPhotoUrl(""); }} placeholder={ui.trackReferencePlaceholder} required />
              <label className="field-title" htmlFor="code">{ui.privateCode}</label>
              <input id="code" value={privateCode} onChange={e => { setPrivateCode(e.target.value); setLookup(false); setTrackedReport(null); setTrackingError(""); if(trackedPhotoUrl) URL.revokeObjectURL(trackedPhotoUrl); setTrackedPhotoUrl(""); }} placeholder={ui.trackCodePlaceholder} autoComplete="off" required />
              <button className="primary submit" type="submit" disabled={isTracking}>{isTracking ? ui.triageBusy : ui.viewStatus} <span>→</span></button>{trackingError && <p className="form-error" role="alert">{trackingError}</p>}
              <small className="disclaimer">♧ &nbsp; {ui.privateHelpShort}</small>
            </form>
            <aside className="track-help"><b>♧</b><small>{ui.privateByDesign}</small><h2>{ui.yourReport}</h2><p>{ui.reportPrivate}</p></aside>
          </div>
          {lookup && trackedReport && <article className="result tracking-result" role="status"><div><small>{ui.privateReport.toUpperCase()} · {statusText[language][trackedReport.status].toUpperCase()}</small><h2>{trackedReport.title}</h2><p>{trackedReport.location_text} · {categoryText[language][trackedReport.category]}</p></div><strong className="status">● {statusText[language][trackedReport.status]}</strong><hr/><small>{ui.reference.toUpperCase()}</small><b>{trackedReport.reference_code}</b><p>{trackedReport.description}</p><div className="timeline"><h3>{ui.timeline}</h3>{trackedReport.timeline.map((event,index)=><div className="timeline-item" key={`${event.to_status}-${event.created_at}-${index}`}><i/><span><b>{statusText[language][event.to_status]}</b><small>{new Date(event.created_at).toLocaleString()}</small><p>{event.public_message}</p></span></div>)}</div></article>}</section>}
        {page === "admin" && <section className="page admin-page">
          <div className="admin-heading"><div><small>{ui.staffWorkspace}</small><h1>{ui.adminTitle}</h1><p>{ui.adminIntro}</p></div>{adminUser && <div className="admin-account"><span>{ui.signedIn} <b>{adminUser}</b></span><button className="secondary" onClick={adminLogout}>{ui.signOut}</button></div>}</div>
          {adminError && <p className="form-error" role="alert">{adminError}</p>}
          {!adminUser ? <form className="form-card admin-login" onSubmit={adminLogin}><div className="form-heading"><b>↗</b><span><strong>Staff sign in</strong><small>{ui.loginHint}</small></span></div><label className="field-title" htmlFor="admin-email">{ui.workEmail}</label><input id="admin-email" type="email" value={adminEmail} onChange={e => setAdminEmail(e.target.value)} autoComplete="username" required/><label className="field-title" htmlFor="admin-password">{ui.password}</label><input id="admin-password" type="password" value={adminPassword} onChange={e => setAdminPassword(e.target.value)} autoComplete="current-password" required/><button className="primary submit" type="submit" disabled={adminBusy}>{adminBusy ? ui.triageBusy : ui.signIn} <span>→</span></button><small className="disclaimer">{ui.localWorkspace}</small></form> : <>
            {analytics && <section className="analytics-panel"><div className="section-head"><div><small>LIVE CIVIC DATA · STAFF ONLY</small><h2>{ui.cityOverview}</h2></div><span className="live-indicator">● {ui.updatedFromReports}</span></div><div className="analytics-cards"><article><small>{ui.totalReports}</small><strong>{analytics.total}</strong></article><article><small>{ui.openReports}</small><strong>{analytics.open}</strong></article><article><small>{ui.resolved}</small><strong>{analytics.resolved}</strong></article><article><small>{ui.resolutionRate}</small><strong>{analytics.resolution_rate}%</strong></article></div><div className="analytics-grid"><div className="analytics-map"><h3>{ui.reportedLocations} <small>{analytics.map_points.length} {ui.sharedPins}</small></h3><div className="analytics-map-canvas"><MapContainer center={[23.0225,72.5714]} zoom={12} scrollWheelZoom={false} aria-label="Interactive Ahmedabad complaint map"><TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>' url={import.meta.env.VITE_MAP_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png"}/>{analytics.map_points.map(point=><CircleMarker key={point.id} center={[point.latitude,point.longitude]} radius={8} pathOptions={{color:"#fff",weight:2,fillColor:point.status === "resolved" || point.status === "closed" ? "#739a72" : "#c18a4c",fillOpacity:.92}}><Popup><strong>{point.title}</strong><br/>{point.location_text}<br/>{statusText[language][point.status]} · {categoryText[language][point.category]}</Popup></CircleMarker>)}</MapContainer></div><p>{ui.mapPrivacy} © OpenStreetMap contributors · <a href="https://www.openstreetmap.org/fixthemap" target="_blank" rel="noreferrer">{ui.mapIssue}</a></p></div><div className="category-analytics"><h3>{ui.byCategory}</h3>{Object.entries(analytics.by_category).map(([key,value])=><div className="category-bar" key={key}><span>{categoryText[language][key] || key}</span><b>{value}</b><i><em style={{width:`${Math.max(2,analytics.total ? value/analytics.total*100 : 0)}%`}}/></i></div>)}</div></div></section>}
            <div className="admin-toolbar"><label>{ui.queue} <select value={adminFilter} onChange={e => setAdminFilter(e.target.value as ComplaintStatus | "all")}><option value="submitted">{ui.statusSubmitted}</option><option value="under_review">{ui.statusReview}</option><option value="in_progress">{ui.statusProgress}</option><option value="resolved">{ui.statusResolved}</option><option value="closed">{ui.statusClosed}</option><option value="all">{ui.allReports}</option></select></label><span>{adminQueue.length} {ui.shownNewest}</span></div>
            <div className="admin-layout"><section className="admin-queue" aria-label={ui.staffReviewQueue}>{adminQueue.map(item => <button className={selectedAdmin?.id === item.id ? "admin-row selected" : "admin-row"} key={item.id} onClick={() => openAdminComplaint(item)}><span><b>{item.title}</b><small>{item.reference_code} · {item.location_text}</small></span><em>{statusText[language][item.status]}</em></button>)}{!adminQueue.length && <div className="admin-empty"><b>{ui.noReports}</b><small>{ui.tryFilter}</small></div>}</section>
              {selectedAdmin ? <article className="admin-detail"><div className="admin-detail-head"><div><small>{selectedAdmin.reference_code} · {categoryText[language][selectedAdmin.category]}</small><h2>{selectedAdmin.title}</h2><p>{selectedAdmin.location_text}</p></div><b className="admin-status">{statusText[language][selectedAdmin.status]}</b></div><p className="admin-description">{selectedAdmin.description}</p>{selectedAdmin.has_photo && <img className="report-photo" src={`${API_BASE}/api/v1/admin/complaints/${selectedAdmin.id}/photo`} alt={ui.photoAlt}/>}<div className="admin-contact"><small>{ui.staffOnlyContact}</small><b>{selectedAdmin.contact_value || ui.noneProvided}</b>{selectedAdmin.contact_type && <small>{selectedAdmin.contact_type}</small>}</div><div className="timeline"><h3>{ui.publicTimeline}</h3>{selectedAdmin.timeline.map((event,index)=><div className="timeline-item" key={`${event.to_status}-${event.created_at}-${index}`}><i/><span><b>{statusText[language][event.to_status]}</b><small>{new Date(event.created_at).toLocaleString()}</small><p>{event.public_message}</p></span></div>)}</div>{nextStatuses[selectedAdmin.status].length ? <form className="admin-update" onSubmit={saveAdminStatus}><h3>{ui.postStatus}</h3><label className="field-title" htmlFor="next-status">{ui.newStatus}</label><select id="next-status" value={adminNextStatus} onChange={e => setAdminNextStatus(e.target.value as ComplaintStatus)}>{nextStatuses[selectedAdmin.status].map(value=><option key={value} value={value}>{statusText[language][value]}</option>)}</select><label className="field-title" htmlFor="public-update">{ui.residentMessage}</label><textarea id="public-update" value={adminMessage} onChange={e => setAdminMessage(e.target.value)} maxLength={500} minLength={5} rows={3} required placeholder={ui.statusPlaceholder}/><button className="primary submit" type="submit" disabled={adminBusy}>{adminBusy ? ui.saving : ui.saveUpdate} <span>→</span></button></form> : <p className="disclaimer">{ui.reportClosed}</p>}</article> : <aside className="admin-detail admin-empty"><b>{ui.selectReport}</b><small>{ui.contactTimeline}</small></aside>}</div>
          </>}
        </section>}      </main>
      <div className="assistant-wrap"><button className="assistant-launch" onClick={() => setAssistantOpen(!assistantOpen)} aria-expanded={assistantOpen}>✳ <span>{language === "hi" ? "सहायक" : language === "gu" ? "સહાયક" : "City guide"}</span></button>{assistantOpen && <section className="assistant-card"><div><b>CivicLens Guide</b><button onClick={() => setAssistantOpen(false)} aria-label="Close guide">×</button></div><p>{language === "hi" ? "रिपोर्ट, स्थिति या सेवाओं के बारे में पूछें।" : language === "gu" ? "રિપોર્ટ, સ્થિતિ અથવા સેવાઓ વિશે પૂછો." : "Ask about reporting, tracking, or city services."}</p>{assistantAnswer && <blockquote>{assistantAnswer}</blockquote>}<form onSubmit={answerAssistant}><input value={assistantQuestion} onChange={e=>setAssistantQuestion(e.target.value)} maxLength={500} placeholder={ui.typeQuestion} required/><button className="primary" type="submit" disabled={assistantBusy}>{assistantBusy ? "…" : "→"}</button></form><label className="consent-row assistant-consent"><input type="checkbox" checked={assistantUseAi} onChange={e=>setAssistantUseAi(e.target.checked)}/><span>{ui.openaiConsent}</span></label>{assistantMode && <small className="assistant-mode">{assistantMode === "ai" ? ui.aiResponse : ui.localFaq}</small>}<small>English · ગુજરાતી · हिन्दी</small></section>}</div>

      <footer className="footer"><b>CivicLens</b><span>{ui.footer}</span><small>EN　 ગુજરાતી　 हिन्दी　 ·　 Portfolio prototype</small></footer>
    </div>
  );
}
export default App;

