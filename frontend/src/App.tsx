import { useEffect, useState, type FormEvent } from "react";
import "./App.css";

type Page = "home" | "report" | "track" | "admin";
type Category = "roads" | "water_drainage" | "waste_cleanliness" | "streetlights" | "other";
type ComplaintStatus = "submitted" | "under_review" | "in_progress" | "resolved" | "closed";
type CreateResponse = { reference_code: string; tracking_code: string; status: ComplaintStatus; message: string };
type TimelineEvent = { from_status: ComplaintStatus | null; to_status: ComplaintStatus; public_message: string; created_at: string };
type TrackedComplaint = {
  reference_code: string; category: Category; title: string; description: string;
  location_text: string; status: ComplaintStatus; created_at: string; updated_at: string;
  timeline: TimelineEvent[];
};
type Submission = CreateResponse & { title: string; place: string; categoryLabel: string };
type ApiProblem = { detail?: string | { msg?: string }[] };
type AdminSummary = { id: string; reference_code: string; category: Category; title: string; location_text: string; status: ComplaintStatus; created_at: string };
type AdminDetail = AdminSummary & { description: string; updated_at: string; contact_type: "email" | "phone" | null; contact_value: string | null; timeline: TimelineEvent[] };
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
const categoryLabels: Record<Category, string> = {
  roads: "Roads & sidewalks", water_drainage: "Water & drainage",
  waste_cleanliness: "Waste & cleanliness", streetlights: "Streetlights", other: "Other",
};
const statusLabels: Record<ComplaintStatus, string> = {
  submitted: "Submitted", under_review: "Under review", in_progress: "In progress",
  resolved: "Resolved", closed: "Closed",
};
const API_BASE = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(/\/$/, "");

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
  const [category, setCategory] = useState(categories[0]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [place, setPlace] = useState("");
  const [contact, setContact] = useState("");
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
    const contactValue = contact.trim();
    const payload = {
      category: categoryValues[category], title, description, location_text: place,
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
    setLookup(false);
    try {
      const response = await fetch(`${API_BASE}/api/v1/complaints/track`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference_code: reference, tracking_code: privateCode }),
      });
      if (!response.ok) throw new Error(await apiError(response));
      setTrackedReport((await response.json()) as TrackedComplaint);
      setLookup(true);
    } catch (error) {
      setTrackingError(error instanceof Error ? error.message : "Could not reach CivicLens. Check that the API is running.");
    } finally {
      setIsTracking(false);
    }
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
          <button className={page === "home" ? "nav active" : "nav"} onClick={() => navigate("home")}>Explore</button>
          <button className={page === "report" ? "nav active" : "nav"} onClick={() => navigate("report")}>City services</button>
          <button className={page === "track" ? "nav active" : "nav"} onClick={() => navigate("track")}>Track a report</button>
          <button className={page === "admin" ? "nav active" : "nav"} onClick={() => navigate("admin")}>Staff</button>
        </nav>
        <div className="languages">EN <i /> ગુજરાતી <i /> हिन्दी</div>
        <button className="staff-shortcut" onClick={() => navigate("admin")}>Staff</button>
        <button className="my-reports" onClick={() => navigate("track")}>My reports <span>↗</span></button>
      </header>

      <main id="main">
        {page === "home" && <>
          <section className="hero">
            <div className="hero-text">
              <div className="eyebrow"><span /> A simpler way to care for your city</div>
              <h1>Your voice can<br />shape <em>a better city.</em></h1>
              <p>Report a local issue, follow its progress, and help your community move forward—one thoughtful action at a time.</p>
              <div className="hero-buttons">
                <button className="primary" onClick={() => navigate("report")}>Report an issue <span>→</span></button>
                <button className="secondary" onClick={() => navigate("track")}><b>⌕</b> Track your report</button>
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
            <div><small>A CITY THAT LISTENS</small><strong>Better together.</strong><label>Sample dashboard preview</label></div>
            <div className="stat"><b className="round green">▤</b><span><strong>42</strong><small>Reports received</small></span><i>+8 this week</i></div>
            <div className="stat"><b className="round sand">◷</b><span><strong>12</strong><small>In progress</small></span><i>Sample areas</i></div>
            <div className="stat"><b className="round blue">✓</b><span><strong>86%</strong><small>Resolved</small></span><i>Demo data</i></div>
          </section>

          <section className="services">
            <div className="section-head"><div><small>HERE FOR YOUR NEIGHBORHOOD</small><h2>Make your next step a little easier.</h2></div><button onClick={() => navigate("report")}>Explore services <span>→</span></button></div>
            <div className="service-grid">{categories.slice(0, 4).map((item, index) =>
              <button className="service" key={item} onClick={() => { setCategory(item); navigate("report"); }}>
                <b className={"service-icon s" + index}>{["⌁", "◌", "♧", "☼"][index]}</b><strong>{item}</strong>
                <small>{["Potholes, footpaths, and street repairs.", "Leaks, blocked drains, and supply concerns.", "Missed collection and public-space litter.", "Repairs for lights and safer streets."][index]}</small><span>›</span>
              </button>)}</div>
          </section>
          <section className="cta"><span className="cta-mark">✳</span><div><small>YOUR CITY, YOUR VOICE</small><h2>Have something to report?</h2><p>It takes just a few minutes to let the right people know.</p></div><button onClick={() => navigate("report")}>Start a report <span>→</span></button></section>
        </>}

        {page === "report" && <section className="page">
          <button className="back" onClick={() => navigate("home")}>← &nbsp; Back to explore</button>
          <div className="page-title"><small>CITIZEN SERVICES　/　NEW REPORT</small><h1>Let’s make this<br /><em>better, together.</em></h1><p>Tell us what needs attention. A few clear details help the right city team understand what to do next.</p></div>
          <form className="form-card" onSubmit={submit}>
            <div className="form-heading"><b>01</b><span><strong>What needs attention?</strong><small>Choose the closest match. Describe the issue in your own words.</small></span></div>
            <label className="field-title">Issue category <i>*</i></label>
            <div className="category-grid">{categories.map((item, index) => <button type="button" key={item} className={category === item ? "category selected" : "category"} onClick={() => setCategory(item)} aria-pressed={category === item}><b className={"service-icon s" + index}>{["⌁", "◌", "♧", "☼", "· · ·"][index]}</b>{item}{category === item && <span>✓</span>}</button>)}</div>
            <label className="field-title" htmlFor="title">Short title <i>*</i><small>Keep it clear and specific</small></label>
            <input id="title" value={title} onChange={e => setTitle(e.target.value)} maxLength={90} placeholder="e.g. Pothole near the community library" required />
            <small className="count">{title.length}/90</small>
            <label className="field-title" htmlFor="description">What happened? <i>*</i><small>Share details that will help staff locate and understand the issue.</small></label>
            <textarea id="description" value={description} onChange={e => setDescription(e.target.value)} maxLength={1000} rows={5} placeholder="Describe what you noticed, when it started, or who may be affected..." required />
            <small className="count">{description.length}/1000</small>
            <div className="form-heading location-heading"><b>02</b><span><strong>Where is it happening?</strong><small>A street, area, or nearby landmark is enough to get started.</small></span></div>
            <label className="field-title" htmlFor="place">Area or nearby landmark <i>*</i></label>
            <input id="place" value={place} onChange={e => setPlace(e.target.value)} maxLength={180} placeholder="Street, neighborhood, or a nearby place" required />
            <label className="field-title" htmlFor="contact">Email or phone for follow-up <small>Optional. Stored separately and kept out of public tracking details.</small></label>
            <input id="contact" value={contact} onChange={e => setContact(e.target.value)} maxLength={180} placeholder="Only if you would like a direct reply" />
            <aside className="demo-note"><b>✳</b><span><strong>Local portfolio prototype:</strong> Your report is saved in the local CivicLens database. This is not an official city service and is not for emergencies.</span></aside>
            {submitError && <p className="form-error" role="alert">{submitError}</p>}<button className="primary submit" type="submit" disabled={isSubmitting || !!submission}>{isSubmitting ? "Submitting…" : submission ? "Report submitted" : "Submit report"} <span>→</span></button>
            <small className="disclaimer">♧ &nbsp; Please do not use this service for emergencies.</small>
          </form>
          {submission && <article className="result submission-success" role="status" aria-live="polite"><small>REPORT RECEIVED · SAVE THIS PRIVATE CODE</small><h2>Thank you for helping your city.</h2><p>{submission.message}</p><div className="submission-details"><span><small>REFERENCE NUMBER</small><b>{submission.reference_code}</b></span><span><small>ISSUE</small><b>{submission.title}</b></span><span><small>AREA</small><b>{submission.place}</b></span></div><div className="private-code"><span><small>PRIVATE TRACKING CODE · SAVE IT NOW</small><b>{submission.tracking_code}</b></span><button onClick={copyTrackingCode} type="button">Copy code</button></div><p className="copy-feedback" aria-live="polite">{copyFeedback || "This code is shown only once. Save it somewhere private before leaving this page."}</p><button className="primary" onClick={() => navigate("track")} type="button">Continue to tracking <span>→</span></button></article>}
        </section>}

        {page === "track" && <section className="page track-page">
          <button className="back" onClick={() => navigate("home")}>← &nbsp; Back to explore</button>
          <div className="page-title"><small>CITIZEN SERVICES　/　REPORT STATUS</small><h1>Good things take<br /><em>follow-through.</em></h1><p>Enter the reference number and private tracking code you received after submitting a report.</p></div>
          <div className="track-layout">
            <form className="form-card track-form" onSubmit={findReport}>
              <div className="form-heading"><b>⌕</b><span><strong>Find your report</strong><small>Both details are needed to protect your report.</small></span></div>
              <label className="field-title" htmlFor="reference">Reference number</label>
              <input id="reference" value={reference} onChange={e => { setReference(e.target.value); setLookup(false); setTrackedReport(null); setTrackingError(""); }} placeholder="e.g. CL-2026-123456" required />
              <label className="field-title" htmlFor="code">Private tracking code</label>
              <input id="code" value={privateCode} onChange={e => { setPrivateCode(e.target.value); setLookup(false); setTrackedReport(null); setTrackingError(""); }} placeholder="Private code shown after submission" autoComplete="off" required />
              <button className="primary submit" type="submit" disabled={isTracking}>{isTracking ? "Checking…" : "View report status"} <span>→</span></button>{trackingError && <p className="form-error" role="alert">{trackingError}</p>}
              <small className="disclaimer">♧ &nbsp; Your report details remain private.</small>
            </form>
            <aside className="track-help"><b>♧</b><small>PRIVATE BY DESIGN</small><h2>Your report is yours to follow.</h2><p>Both the reference number and private code are needed so your report cannot be opened with the number alone.</p></aside>
          </div>
          {lookup && trackedReport && <article className="result tracking-result" role="status"><div><small>PRIVATE REPORT · {statusLabels[trackedReport.status].toUpperCase()}</small><h2>{trackedReport.title}</h2><p>{trackedReport.location_text} · {categoryLabels[trackedReport.category]}</p></div><strong className="status">● {statusLabels[trackedReport.status]}</strong><hr/><small>REFERENCE NUMBER</small><b>{trackedReport.reference_code}</b><p>{trackedReport.description}</p><div className="timeline"><h3>Status timeline</h3>{trackedReport.timeline.map((event,index)=><div className="timeline-item" key={`${event.to_status}-${event.created_at}-${index}`}><i/><span><b>{statusLabels[event.to_status]}</b><small>{new Date(event.created_at).toLocaleString()}</small><p>{event.public_message}</p></span></div>)}</div></article>}</section>}
        {page === "admin" && <section className="page admin-page">
          <div className="admin-heading"><div><small>STAFF WORKSPACE · PROTECTED</small><h1>Review city reports.</h1><p>Help residents follow progress with clear, public updates.</p></div>{adminUser && <div className="admin-account"><span>Signed in as <b>{adminUser}</b></span><button className="secondary" onClick={adminLogout}>Sign out</button></div>}</div>
          {adminError && <p className="form-error" role="alert">{adminError}</p>}
          {!adminUser ? <form className="form-card admin-login" onSubmit={adminLogin}><div className="form-heading"><b>↗</b><span><strong>Staff sign in</strong><small>Staff accounts are created locally by the project administrator.</small></span></div><label className="field-title" htmlFor="admin-email">Work email</label><input id="admin-email" type="email" value={adminEmail} onChange={e => setAdminEmail(e.target.value)} autoComplete="username" required/><label className="field-title" htmlFor="admin-password">Password</label><input id="admin-password" type="password" value={adminPassword} onChange={e => setAdminPassword(e.target.value)} autoComplete="current-password" required/><button className="primary submit" type="submit" disabled={adminBusy}>{adminBusy ? "Signing in…" : "Sign in"} <span>→</span></button><small className="disclaimer">Protected local portfolio workspace. No public staff registration.</small></form> : <>
            <div className="admin-toolbar"><label>Review queue <select value={adminFilter} onChange={e => setAdminFilter(e.target.value as ComplaintStatus | "all")}><option value="submitted">Submitted</option><option value="under_review">Under review</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option><option value="closed">Closed</option><option value="all">All reports</option></select></label><span>{adminQueue.length} shown · newest first</span></div>
            <div className="admin-layout"><section className="admin-queue" aria-label="Complaint review queue">{adminQueue.map(item => <button className={selectedAdmin?.id === item.id ? "admin-row selected" : "admin-row"} key={item.id} onClick={() => openAdminComplaint(item)}><span><b>{item.title}</b><small>{item.reference_code} · {item.location_text}</small></span><em>{statusLabels[item.status]}</em></button>)}{!adminQueue.length && <div className="admin-empty"><b>No reports in this view.</b><small>Try another status filter.</small></div>}</section>
              {selectedAdmin ? <article className="admin-detail"><div className="admin-detail-head"><div><small>{selectedAdmin.reference_code} · {categoryLabels[selectedAdmin.category]}</small><h2>{selectedAdmin.title}</h2><p>{selectedAdmin.location_text}</p></div><b className="admin-status">{statusLabels[selectedAdmin.status]}</b></div><p className="admin-description">{selectedAdmin.description}</p><div className="admin-contact"><small>FOLLOW-UP CONTACT · STAFF ONLY</small><b>{selectedAdmin.contact_value || "None provided"}</b>{selectedAdmin.contact_type && <small>{selectedAdmin.contact_type}</small>}</div><div className="timeline"><h3>Public timeline</h3>{selectedAdmin.timeline.map((event,index)=><div className="timeline-item" key={`${event.to_status}-${event.created_at}-${index}`}><i/><span><b>{statusLabels[event.to_status]}</b><small>{new Date(event.created_at).toLocaleString()}</small><p>{event.public_message}</p></span></div>)}</div>{nextStatuses[selectedAdmin.status].length ? <form className="admin-update" onSubmit={saveAdminStatus}><h3>Post a status update</h3><label className="field-title" htmlFor="next-status">New status</label><select id="next-status" value={adminNextStatus} onChange={e => setAdminNextStatus(e.target.value as ComplaintStatus)}>{nextStatuses[selectedAdmin.status].map(value=><option key={value} value={value}>{statusLabels[value]}</option>)}</select><label className="field-title" htmlFor="public-update">Message for the resident</label><textarea id="public-update" value={adminMessage} onChange={e => setAdminMessage(e.target.value)} maxLength={500} minLength={5} rows={3} required placeholder="Explain what the resident can expect next."/><button className="primary submit" type="submit" disabled={adminBusy}>{adminBusy ? "Saving…" : "Save public update"} <span>→</span></button></form> : <p className="disclaimer">This report is closed; no further status change is available.</p>}</article> : <aside className="admin-detail admin-empty"><b>Select a report to review.</b><small>Its contact details and public timeline will appear here.</small></aside>}</div>
          </>}
        </section>}      </main>

      <footer className="footer"><b>CivicLens</b><span>A clearer path between citizens and city services.</span><small>EN　 ગુજરાતી　 हिन्दी　 ·　 Portfolio prototype</small></footer>
    </div>
  );
}
export default App;

