import { useState, type FormEvent } from "react";
import "./App.css";

type Page = "home" | "report" | "track";
type Report = { id: string; code: string; title: string; place: string; category: string };

const categories = ["Roads & sidewalks", "Water & drainage", "Waste & cleanliness", "Streetlights", "Other"];

function App() {
  const [page, setPage] = useState<Page>("home");
  const [category, setCategory] = useState(categories[0]);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [place, setPlace] = useState("");
  const [report, setReport] = useState<Report | null>(null);
  const [reference, setReference] = useState("");
  const [privateCode, setPrivateCode] = useState("");
  const [lookup, setLookup] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = Array.from(crypto.getRandomValues(new Uint8Array(4)), n => n.toString(16).padStart(2, "0")).join("").toUpperCase();
    const created = { id: "CL-" + new Date().getFullYear() + "-" + String(Date.now()).slice(-6), code, title: title.trim(), place: place.trim(), category };
    setReport(created);
    setReference(created.id);
    setPrivateCode(created.code);
    setLookup(true);
    setPage("track");
  }

  function findReport(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLookup(true);
  }

  const found = lookup && report && reference.trim().toUpperCase() === report.id && privateCode.trim().toUpperCase() === report.code;

  return (
    <div className="app">
      <a className="skip" href="#main">Skip to content</a>
      <header className="header">
        <button className="brand" onClick={() => setPage("home")} aria-label="CivicLens home">
          <span className="brand-mark">✳</span><span>Civic<span className="brand-soft">Lens</span><small>SMART CITY ASSISTANT</small></span>
        </button>
        <nav aria-label="Main navigation">
          <button className={page === "home" ? "nav active" : "nav"} onClick={() => setPage("home")}>Explore</button>
          <button className={page === "report" ? "nav active" : "nav"} onClick={() => setPage("report")}>City services</button>
          <button className={page === "track" ? "nav active" : "nav"} onClick={() => setPage("track")}>Track a report</button>
        </nav>
        <div className="languages">EN <i /> ગુજરાતી <i /> हिन्दी</div>
        <button className="my-reports" onClick={() => setPage("track")}>My reports <span>↗</span></button>
      </header>

      <main id="main">
        {page === "home" && <>
          <section className="hero">
            <div className="hero-text">
              <div className="eyebrow"><span /> A simpler way to care for your city</div>
              <h1>Your voice can<br />shape <em>a better city.</em></h1>
              <p>Report a local issue, follow its progress, and help your community move forward—one thoughtful action at a time.</p>
              <div className="hero-buttons">
                <button className="primary" onClick={() => setPage("report")}>Report an issue <span>→</span></button>
                <button className="secondary" onClick={() => setPage("track")}><b>⌕</b> Track your report</button>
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
            <div className="section-head"><div><small>HERE FOR YOUR NEIGHBORHOOD</small><h2>Make your next step a little easier.</h2></div><button onClick={() => setPage("report")}>Explore services <span>→</span></button></div>
            <div className="service-grid">{categories.slice(0, 4).map((item, index) =>
              <button className="service" key={item} onClick={() => { setCategory(item); setPage("report"); }}>
                <b className={"service-icon s" + index}>{["⌁", "◌", "♧", "☼"][index]}</b><strong>{item}</strong>
                <small>{["Potholes, footpaths, and street repairs.", "Leaks, blocked drains, and supply concerns.", "Missed collection and public-space litter.", "Repairs for lights and safer streets."][index]}</small><span>›</span>
              </button>)}</div>
          </section>
          <section className="cta"><span className="cta-mark">✳</span><div><small>YOUR CITY, YOUR VOICE</small><h2>Have something to report?</h2><p>It takes just a few minutes to let the right people know.</p></div><button onClick={() => setPage("report")}>Start a report <span>→</span></button></section>
        </>}

        {page === "report" && <section className="page">
          <button className="back" onClick={() => setPage("home")}>← &nbsp; Back to explore</button>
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
            <label className="field-title" htmlFor="contact">Email or phone for follow-up <small>Optional. This prototype does not send or store it.</small></label>
            <input id="contact" maxLength={180} placeholder="Only if you would like a direct reply" />
            <aside className="demo-note"><b>✳</b><span><strong>Prototype preview:</strong> This creates a sample report in this browser session only. It is not connected to a city service.</span></aside>
            <button className="primary submit" type="submit">Continue to report <span>→</span></button>
            <small className="disclaimer">♧ &nbsp; Please do not use this service for emergencies.</small>
          </form>
        </section>}

        {page === "track" && <section className="page track-page">
          <button className="back" onClick={() => setPage("home")}>← &nbsp; Back to explore</button>
          <div className="page-title"><small>CITIZEN SERVICES　/　REPORT STATUS</small><h1>Good things take<br /><em>follow-through.</em></h1><p>Enter the reference number and private tracking code you received after submitting a report.</p></div>
          <div className="track-layout">
            <form className="form-card track-form" onSubmit={findReport}>
              <div className="form-heading"><b>⌕</b><span><strong>Find your report</strong><small>Both details are needed to protect your report.</small></span></div>
              <label className="field-title" htmlFor="reference">Reference number</label>
              <input id="reference" value={reference} onChange={e => { setReference(e.target.value); setLookup(false); }} placeholder="e.g. CL-2026-123456" required />
              <label className="field-title" htmlFor="code">Private tracking code</label>
              <input id="code" value={privateCode} onChange={e => { setPrivateCode(e.target.value); setLookup(false); }} placeholder="The 8-character code shown once" required />
              <button className="primary submit" type="submit">View report status <span>→</span></button>
              <small className="disclaimer">♧ &nbsp; Your report details remain private.</small>
            </form>
            <aside className="track-help"><b>♧</b><small>PRIVATE BY DESIGN</small><h2>Your report is yours to follow.</h2><p>Both the reference number and private code are needed so your report cannot be opened with the number alone.</p></aside>
          </div>
          {lookup && (found ? <article className="result" role="status"><div><small>SAMPLE REPORT · DEMO</small><h2>{report.title}</h2><p>{report.place} · {report.category}</p></div><strong className="status">● Submitted</strong><hr /><small>REFERENCE NUMBER</small><b>{report.id}</b><p>Your report is in the sample review queue.</p><div className="private-code"><span><small>PRIVATE TRACKING CODE · SAVE THIS CODE</small><b>{report.code}</b></span><button onClick={() => navigator.clipboard.writeText(report.code)} type="button">Copy code</button></div></article>
            : <div className="empty" role="status"><strong>No matching report in this demo session.</strong><small>Check both details. Sample reports are kept only while this page is open.</small></div>)}
        </section>}
      </main>

      <footer className="footer"><b>CivicLens</b><span>A clearer path between citizens and city services.</span><small>EN　 ગુજરાતી　 हिन्दी　 ·　 Portfolio prototype</small></footer>
    </div>
  );
}
export default App;

