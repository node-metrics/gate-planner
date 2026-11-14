/*
 * app.js — routing + screens.
 * Routes (hash based, so no server config is needed):
 *   #/dashboard   #/subjects   #/subject/s1   #/chapter/s1-c1
 */
const view = document.getElementById("view");
const Views = {};   // other files (planner.js, calendar.js ...) register their screens here

/* ---------- small helpers ---------- */
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtDate = d => d ? new Date(d + "T00:00:00").toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";
const daysFromToday = d => Math.round((new Date(d + "T00:00:00") - new Date(todayStr() + "T00:00:00")) / 86400000);
const bar = (pct, key) => `<div class="bar" ${key ? `data-bar="${key}"` : ""} role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><i style="width:${pct}%"></i></div>`;

function dueBadge(date) {
  const n = daysFromToday(date);
  if (n < 0) return `<span class="badge overdue">Overdue ${fmtDate(date)}</span>`;
  if (n === 0) return `<span class="badge soon">Due today</span>`;
  if (n <= 3) return `<span class="badge soon">Due ${fmtDate(date)}</span>`;
  return `<span class="badge">Due ${fmtDate(date)}</span>`;
}

/* ---------- Dashboard ---------- */
function renderDashboard() {
  const all = Store.overallProgress();
  const doneSubjects = Syllabus.subjects.filter(s => {
    const p = Store.subjectProgress(s); return p.total && p.done === p.total;
  }).length;
  const today = todayStr();

  const targets = Syllabus.topics.filter(t => {
    const d = Store.getTopic(t.id);
    return d.plannedDate === today && d.status !== "Completed";
  });

  const deadlines = [];
  Syllabus.topics.forEach(t => {
    const d = Store.getTopic(t.id);
    if (d.deadline && d.status !== "Completed") deadlines.push({ date: d.deadline, label: t.name, kind: "Topic", href: `#/chapter/${t.chapterId}` });
  });
  Syllabus.chapters.forEach(c => {
    const d = Store.getChapter(c.id).deadline;
    if (d && Store.chapterProgress(c).pending > 0) deadlines.push({ date: d, label: c.name, kind: "Chapter", href: `#/chapter/${c.id}` });
  });
  deadlines.sort((a, b) => a.date.localeCompare(b.date));
  const overdueCount = deadlines.filter(d => d.date < today).length;

  const act = Store.activity().slice(0, 8);

  view.innerHTML = `
    <h1>Dashboard</h1>
    <p class="muted">GATE 2027 · Computer Science and Information Technology</p>

    <div class="card">
      <div class="row"><h2>Overall syllabus completion</h2><strong>${all.pct}%</strong></div>
      ${bar(all.pct)}
    </div>

    <div class="grid stats">
      <div class="card stat"><div class="num">${Syllabus.subjects.length}</div><div class="label">Total subjects</div></div>
      <div class="card stat"><div class="num">${doneSubjects}</div><div class="label">Completed subjects</div></div>
      <div class="card stat"><div class="num">${all.done}</div><div class="label">Topics completed</div></div>
      <div class="card stat"><div class="num">${all.pending}</div><div class="label">Topics pending</div></div>
    </div>

    <div class="grid two">
      <div class="card">
        <h2>Today's study targets</h2>
        ${targets.length ? `<ul class="list">${targets.map(t => `<li><a href="#/chapter/${t.chapterId}">${esc(t.name)}</a><div class="muted">${esc(Syllabus.chapter(t.chapterId).name)}</div></li>`).join("")}</ul>`
          : `<p class="empty">Nothing planned for today. Set a planned date on a topic to see it here.</p>`}
      </div>
      <div class="card">
        <div class="row"><h2>Upcoming target dates</h2>${overdueCount ? `<span class="badge overdue">${overdueCount} overdue</span>` : ""}</div>
        ${deadlines.length ? `<ul class="list">${deadlines.slice(0, 8).map(d => `<li class="row"><span><a href="${d.href}">${esc(d.label)}</a><span class="muted"> · ${d.kind}</span></span>${dueBadge(d.date)}</li>`).join("")}</ul>`
          : `<p class="empty">No target dates set yet.</p>`}
      </div>
    </div>

    <div class="grid two">
      <div class="card">
        <h2>Tests and revision</h2>
        ${(() => {
          const tests = Store.tests().filter(t => ["scheduled", "rescheduled"].includes(t.status) && t.scheduledAt.slice(0, 10) >= today).slice(0, 4);
          const needs = Syllabus.topics.filter(t => Store.getTopic(t.id).status === "Needs Revision").length;
          if (!tests.length && !needs) return `<p class="empty">No upcoming tests or topics marked for revision.</p>`;
          return `<ul class="list">${tests.map(t => `<li class="row"><a href="#/tests">${esc(t.name)}</a><span class="muted">Test · ${fmtDate(t.scheduledAt.slice(0, 10))} ${t.scheduledAt.slice(11)}</span></li>`).join("")}
            ${needs ? `<li class="row"><a href="#/revision">${needs} topic(s) marked Needs Revision</a></li>` : ""}</ul>`;
        })()}
      </div>
      <div class="card">
        <h2>Recent activity</h2>
        ${act.length ? `<ul class="list">${act.map(a => `<li>${esc(a.text)}<div class="muted">${new Date(a.ts).toLocaleString()}</div></li>`).join("")}</ul>`
          : `<p class="empty">No activity yet. Tick a topic to get started.</p>`}
      </div>
    </div>

    <div class="card">
      <div class="row"><h2>Subjects overview</h2><a class="muted" href="#/subjects">Open checklist →</a></div>
      <div class="mini-grid">
        ${Syllabus.subjects.map(s => { const p = Store.subjectProgress(s); return `
          <a class="mini" href="#/subject/${s.id}"><span class="mini-top"><span class="mini-name">${esc(s.name)}</span><span class="muted">${p.pct}%</span></span>${bar(p.pct)}</a>`; }).join("")}
      </div>
    </div>`;
}

/* ---------- Subjects: expandable accordion with the full checklist ---------- */
const openSubjects = new Set((() => { try { return JSON.parse(localStorage.getItem("gate.open") || "[]"); } catch (e) { return []; } })());
const saveOpen = () => localStorage.setItem("gate.open", JSON.stringify([...openSubjects]));
const CHEVRON = `<svg class="chev" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M5 7.5l5 5 5-5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const countText = p => `${p.done}/${p.total} · ${p.pct}%`;

/* Update every progress number and bar on screen without re-rendering (keeps panels open). */
function refreshProgress() {
  const set = (key, p) => {
    document.querySelectorAll(`[data-count="${key}"]`).forEach(e => (e.textContent = countText(p)));
    document.querySelectorAll(`[data-bar="${key}"] > i`).forEach(e => (e.style.width = p.pct + "%"));
  };
  Syllabus.subjects.forEach(s => { set(s.id, Store.subjectProgress(s)); s.chapters.forEach(c => set(c.id, Store.chapterProgress(c))); });
}

function accordionHTML(s) {
  const p = Store.subjectProgress(s), open = openSubjects.has(s.id);
  return `
  <section class="acc-item ${open ? "open" : ""}" id="sub-${s.id}">
    <button type="button" class="acc-head" data-toggle="${s.id}" aria-expanded="${open}" aria-controls="panel-${s.id}">
      <span class="acc-num">${s.number}</span>
      <span class="acc-title"><strong>${esc(s.name)}</strong><span class="muted" data-count="${s.id}">${countText(p)}</span></span>
      <span class="acc-bar">${bar(p.pct, s.id)}</span>
      ${CHEVRON}
    </button>
    <div class="acc-panel" id="panel-${s.id}"><div class="acc-inner"><div class="acc-content">
      ${s.chapters.map(c => `
        <div class="chap" data-chapter="${c.id}">
          <div class="chap-head">
            <strong>${esc(c.name)}</strong><span class="muted" data-count="${c.id}">${countText(Store.chapterProgress(c))}</span>
            <label class="dl">Target date <input type="date" data-act="chapterDeadline" value="${Store.getChapter(c.id).deadline}"></label>
          </div>
          ${bar(Store.chapterProgress(c).pct, c.id)}
          <div class="chap-topics">${c.topics.map(topicRowHTML).join("")}</div>
        </div>`).join("")}
      <p class="muted official-note"><b>Official syllabus text:</b> ${esc(s.official)}</p>
    </div></div></div>
  </section>`;
}

function renderSubjects(focusId) {
  if (focusId && Syllabus.subject(focusId)) { openSubjects.add(focusId); saveOpen(); }
  view.innerHTML = `
    <div class="page-head">
      <div><h1>Subjects</h1><p class="muted">Expand a subject to tick topics, set dates and add notes. Chapter names are my grouping; topic wording is official.</p></div>
      <div class="actions"><button type="button" id="exp-all">Expand all</button><button type="button" id="col-all">Collapse all</button></div>
    </div>
    <div class="acc">${Syllabus.subjects.map(accordionHTML).join("")}</div>`;
  const setAll = open => {
    document.querySelectorAll(".acc-item").forEach(el => {
      el.classList.toggle("open", open); el.querySelector(".acc-head").setAttribute("aria-expanded", open);
      open ? openSubjects.add(el.id.slice(4)) : openSubjects.delete(el.id.slice(4));
    });
    saveOpen();
  };
  document.getElementById("exp-all").onclick = () => setAll(true);
  document.getElementById("col-all").onclick = () => setAll(false);
  if (focusId) setTimeout(() => document.getElementById("sub-" + focusId)?.scrollIntoView({ behavior: "smooth", block: "start" }), 50);
}

view.addEventListener("click", e => {          // open / close one subject
  const head = e.target.closest("[data-toggle]");
  if (!head) return;
  const item = head.closest(".acc-item"), open = item.classList.toggle("open");
  head.setAttribute("aria-expanded", open);
  open ? openSubjects.add(head.dataset.toggle) : openSubjects.delete(head.dataset.toggle);
  saveOpen();
});

/* ---------- One chapter → subtopic checklist ---------- */
function topicRowHTML(t) {
  const d = Store.getTopic(t.id);
  const done = d.status === "Completed";
  return `
  <div class="topic ${done ? "is-done" : ""}" data-id="${t.id}">
    <div class="topic-head">
      <input type="checkbox" data-act="check" aria-label="Mark completed: ${esc(t.name)}" ${done ? "checked" : ""}>
      <span class="topic-name">${esc(t.name)}</span>
      <select data-act="status" aria-label="Status">
        ${STATUSES.map(s => `<option ${s === d.status ? "selected" : ""}>${s}</option>`).join("")}
      </select>
    </div>
    <details class="more">
      <summary>Dates and notes${d.deadline && !done ? " · " + (daysFromToday(d.deadline) < 0 ? "overdue" : "due " + fmtDate(d.deadline)) : ""}</summary>
      <div class="fields">
        <label>Planned date<input type="date" data-act="plannedDate" value="${d.plannedDate}"></label>
        <label>Target completion date<input type="date" data-act="deadline" value="${d.deadline}"></label>
        <label>Last revised<input type="date" data-act="lastRevised" value="${d.lastRevised}"></label>
        <label>Completed on<input type="date" data-act="completedDate" value="${d.completedDate}"></label>
        <label class="check"><input type="checkbox" data-act="weak" ${d.weak ? "checked" : ""}> Weak topic</label>
        <label class="wide">Notes<textarea data-act="notes" placeholder="Your own notes">${esc(d.notes)}</textarea></label>
      </div>
    </details>
  </div>`;
}

function chapterHeaderHTML(c) {
  const p = Store.chapterProgress(c);
  return `<div class="row"><span class="muted">Progress</span><strong data-count="${c.id}">${countText(p)}</strong></div>${bar(p.pct, c.id)}`;
}

function renderChapter(id) {
  const c = Syllabus.chapter(id);
  if (!c) return renderNotFound();
  const s = Syllabus.subject(c.subjectId);
  view.innerHTML = `
    <div class="crumbs"><a href="#/subjects">Subjects</a> / <a href="#/subject/${s.id}">${esc(s.name)}</a> / ${esc(c.name)}</div>
    <h1>${esc(c.name)}</h1>
    <div class="card" id="chapter-progress" style="margin-top:12px">${chapterHeaderHTML(c)}</div>
    <div class="chapter-meta" data-chapter="${c.id}">
      <label>Chapter target date<input type="date" data-act="chapterDeadline" value="${Store.getChapter(c.id).deadline}"></label>
    </div>
    <div id="topics">${c.topics.map(topicRowHTML).join("")}</div>`;
}

/* Handle every edit on the chapter page in one place (event delegation). */
view.addEventListener("change", e => {
  const el = e.target, act = el.dataset.act;
  if (!act) return;

  if (act === "chapterDeadline") {
    const chId = el.closest("[data-chapter]").dataset.chapter;
    Store.updateChapter(chId, { deadline: el.value });
    return;
  }

  const row = el.closest(".topic");
  if (!row) return;
  const id = row.dataset.id;

  if (act === "check") Store.updateTopic(id, { status: el.checked ? "Completed" : "Not Started" });
  else if (act === "status") Store.updateTopic(id, { status: el.value });
  else if (act === "weak") Store.updateTopic(id, { weak: el.checked });
  else Store.updateTopic(id, { [act]: el.value });

  // Refresh just this row's controls + the chapter progress (keeps open sections open).
  const d = Store.getTopic(id), done = d.status === "Completed";
  row.classList.toggle("is-done", done);
  row.querySelector('[data-act="check"]').checked = done;
  row.querySelector('[data-act="status"]').value = d.status;
  row.querySelector('[data-act="completedDate"]').value = d.completedDate;
  refreshProgress();
});

function renderNotFound() {
  view.innerHTML = `<h1>Page not found</h1><p><a href="#/dashboard">Go to the dashboard</a></p>`;
}

/* ---------- Router ---------- */
function route() {
  const [, page = "dashboard", arg] = location.hash.split("/");
  document.body.classList.remove("nav-open");
  document.querySelectorAll(".nav-link").forEach(a =>
    a.classList.toggle("active", a.dataset.page === (page === "subject" || page === "chapter" ? "subjects" : page)));

  if (page === "dashboard") renderDashboard();
  else if (page === "subjects") renderSubjects();
  else if (page === "subject") renderSubjects(arg);
  else if (page === "chapter") renderChapter(arg);
  else if (Views[page]) Views[page](arg);
  else renderNotFound();
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);
document.getElementById("menu-btn").addEventListener("click", () => document.body.classList.toggle("nav-open"));
function renderLogin() {
  document.querySelector(".sidebar").style.display = "none";
  document.querySelector(".topbar").style.display = "none";
  document.querySelector("main").style.marginLeft = "0";
  view.innerHTML = `
    <div class="login card">
      <h1>GATE 2027 Planner</h1>
      <p class="muted">Enter your password to continue.</p>
      <form id="login-form" class="form">
        <label class="wide">Password<input type="password" id="pw" autocomplete="current-password" required autofocus></label>
        <div class="wide"><button type="submit">Log in</button></div>
      </form>
    </div>`;
  document.getElementById("login-form").onsubmit = async e => {
    e.preventDefault();
    try { await Api.post("/api/login", { password: document.getElementById("pw").value }); location.reload(); }
    catch (err) { toast("Wrong password."); }
  };
}

Store.init().then(() => { route(); Reminders.start(); }, err => {
  console.error(err);
  if (String(err.message).startsWith("401")) return renderLogin();
  view.innerHTML = `<h1>Cannot reach the server</h1><p class="muted">Check your connection and reload. If you run it locally, start the server first.</p>`;
});
