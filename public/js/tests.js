/* tests.js — (1) scheduled test reminders, (2) manual log of tests taken elsewhere. No questions here. */
const TestsState = { subject: "", chapter: "", lsubject: "", lchapter: "" };

const subjectOptions = (sel, blank) => (blank ? `<option value="">${blank}</option>` : "") +
  Syllabus.subjects.map(s => `<option value="${s.id}" ${s.id === sel ? "selected" : ""}>${esc(s.name)}</option>`).join("");
const chapterOptions = (sid, sel) => `<option value="">All chapters</option>` +
  (sid ? Syllabus.subject(sid).chapters.map(c => `<option value="${c.id}" ${c.id === sel ? "selected" : ""}>${esc(c.name)}</option>`).join("") : "");
const where = (sid, cid) => [sid && Syllabus.subject(sid).name, cid && Syllabus.chapter(cid).name].filter(Boolean).map(esc).join(" · ");

Views.tests = function () {
  const st = TestsState, now = new Date();
  const nowStr = isoLocal(now) + "T" + String(now.getHours()).padStart(2, "0") + ":" + String(now.getMinutes()).padStart(2, "0");
  const tests = Store.tests(), log = Store.testlog();
  const upcoming = tests.filter(t => ["scheduled", "rescheduled"].includes(t.status));
  const past = tests.filter(t => !["scheduled", "rescheduled"].includes(t.status)).reverse();

  const trow = t => `
    <li class="plan-row" data-test="${t.id}">
      <span class="grow"><strong>${esc(t.name)}</strong> <span class="badge ${t.status === "completed" ? "done" : t.status === "missed" ? "overdue" : ""}">${t.status}</span>
        <div class="muted">${esc(t.kind)} · ${fmtDate(t.scheduledAt.slice(0, 10))} ${t.scheduledAt.slice(11)}${where(t.subjectId, t.chapterId) ? " · " + where(t.subjectId, t.chapterId) : ""}</div></span>
      ${["scheduled", "rescheduled"].includes(t.status) ? `
        <button type="button" data-set="completed">Completed</button><button type="button" data-set="missed">Missed</button>
        <input type="datetime-local" data-resched value="${t.scheduledAt}" aria-label="New date and time"><button type="button" data-do-resched>Reschedule</button>` : ""}
      <button type="button" data-del-test>Delete</button></li>`;

  view.innerHTML = `
    <h1>Tests</h1>
    <p class="muted">Schedule reminders for tests you take outside this site, then log the results.</p>

    <div class="card"><h2>Schedule a test</h2>
      <form id="test-form" class="form">
        <label>Test name<input id="t-name" required placeholder="e.g. Algorithms chapter test"></label>
        <label>Type<select id="t-kind"><option>Chapter test</option><option>Weekly mock test</option></select></label>
        <label>Subject<select id="t-subject">${subjectOptions(st.subject, "Any")}</select></label>
        <label>Chapter<select id="t-chapter">${chapterOptions(st.subject, st.chapter)}</select></label>
        <label>Date and time<input type="datetime-local" id="t-at" required value="${addDays(todayStr(), 1)}T18:00"></label>
        <div class="wide"><button type="submit">Schedule test</button></div>
      </form></div>

    <div class="card" style="margin-top:14px"><h2>Upcoming tests</h2>
      ${upcoming.length ? `<ul class="list">${upcoming.map(trow).join("")}</ul>` : `<p class="empty">No tests scheduled.</p>`}</div>
    ${past.length ? `<div class="card" style="margin-top:14px"><h2>Past tests</h2><ul class="list">${past.map(trow).join("")}</ul></div>` : ""}

    <div class="card" style="margin-top:14px"><h2>Log a test taken outside</h2>
      <form id="log-form" class="form">
        <label>Test name<input id="l-name" required></label>
        <label>Test date<input type="date" id="l-date" required value="${todayStr()}"></label>
        <label>Subject<select id="l-subject">${subjectOptions(st.lsubject, "Any")}</select></label>
        <label>Chapter<select id="l-chapter">${chapterOptions(st.lsubject, st.lchapter)}</select></label>
        <label>Score (optional)<input type="number" step="any" id="l-score"></label>
        <label>Accuracy % (optional)<input type="number" step="any" min="0" max="100" id="l-acc"></label>
        <label class="wide">Weak topics (comma separated)<input id="l-weak" placeholder="e.g. Pumping lemma, Deadlock"></label>
        <label class="wide">Personal observations<textarea id="l-obs"></textarea></label>
        <div class="wide"><button type="submit">Save test record</button></div>
      </form></div>

    <div class="card" style="margin-top:14px"><h2>Test history</h2>
      ${log.length ? `<ul class="list">${log.map(l => `
        <li class="plan-row" data-log="${l.id}"><span class="grow"><strong>${esc(l.name)}</strong>
          <div class="muted">${fmtDate(l.testDate)}${where(l.subjectId, l.chapterId) ? " · " + where(l.subjectId, l.chapterId) : ""}
          ${l.score !== null ? " · Score " + l.score : ""}${l.accuracy !== null ? " · Accuracy " + l.accuracy + "%" : ""}</div>
          ${l.weakTopics ? `<div class="muted">Weak: ${esc(l.weakTopics)}</div>` : ""}${l.observations ? `<div>${esc(l.observations)}</div>` : ""}</span>
          <button type="button" data-del-log>Delete</button></li>`).join("")}</ul>` : `<p class="empty">No test records yet.</p>`}</div>`;

  const $ = id => document.getElementById(id);
  const num = v => (v === "" ? null : Number(v));
  $("t-subject").onchange = e => { st.subject = e.target.value; st.chapter = ""; Views.tests(); };
  $("t-chapter").onchange = e => { st.chapter = e.target.value; };
  $("l-subject").onchange = e => { st.lsubject = e.target.value; st.lchapter = ""; Views.tests(); };
  $("l-chapter").onchange = e => { st.lchapter = e.target.value; };

  $("test-form").onsubmit = async e => {
    e.preventDefault();
    await guard(() => Store.addTest({ name: $("t-name").value, kind: $("t-kind").value, subjectId: st.subject || null, chapterId: st.chapter || null, scheduledAt: $("t-at").value }));
    toast("Test scheduled."); Views.tests();
  };
  $("log-form").onsubmit = async e => {
    e.preventDefault();
    await guard(() => Store.addLog({ name: $("l-name").value, testDate: $("l-date").value, subjectId: st.lsubject || null, chapterId: st.lchapter || null,
      score: num($("l-score").value), accuracy: num($("l-acc").value), weakTopics: $("l-weak").value, observations: $("l-obs").value }));
    toast("Test record saved."); Views.tests();
  };
  view.querySelectorAll("[data-set]").forEach(b => (b.onclick = async () => { await guard(() => Store.updateTest(Number(b.closest("[data-test]").dataset.test), { status: b.dataset.set })); Views.tests(); }));
  view.querySelectorAll("[data-do-resched]").forEach(b => (b.onclick = async () => {
    const li = b.closest("[data-test]"), at = li.querySelector("[data-resched]").value;
    if (!at) return;
    await guard(() => Store.updateTest(Number(li.dataset.test), { scheduledAt: at, status: "rescheduled" })); Views.tests(); }));
  view.querySelectorAll("[data-del-test]").forEach(b => (b.onclick = async () => { await guard(() => Store.deleteTest(Number(b.closest("[data-test]").dataset.test))); Views.tests(); }));
  view.querySelectorAll("[data-del-log]").forEach(b => (b.onclick = async () => { await guard(() => Store.deleteLog(Number(b.closest("[data-log]").dataset.log))); Views.tests(); }));
};
