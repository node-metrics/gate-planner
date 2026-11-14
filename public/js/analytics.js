/* analytics.js — a few simple charts from the same data as the rest of the site. */
const CH = { dark: "#4b5563", mid: "#9ca3af", light: "#e5e7eb", ok: "#2f7d4f" };

function weekStart(dateStr) {              // Monday of that week
  const d = new Date(dateStr + "T12:00:00"); const wd = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - wd); return isoLocal(d);
}

Views.analytics = function () {
  const today = todayStr(), all = Store.overallProgress();

  const weeks = []; let w = weekStart(today);               // last 8 weeks
  for (let i = 0; i < 8; i++) { weeks.unshift(w); w = addDays(w, -7); }
  const planned = weeks.map(() => 0), actual = weeks.map(() => 0);
  Syllabus.topics.forEach(t => {
    const d = Store.getTopic(t.id);
    if (d.plannedDate) { const i = weeks.indexOf(weekStart(d.plannedDate)); if (i >= 0) planned[i]++; }
    if (d.completedDate && d.status === "Completed") { const i = weeks.indexOf(weekStart(d.completedDate)); if (i >= 0) actual[i]++; }
  });

  const missed = [];                                        // pending past target date, or finished after it
  Syllabus.topics.forEach(t => {
    const d = Store.getTopic(t.id); if (!d.deadline) return;
    if (d.status !== "Completed" && d.deadline < today) missed.push({ t, note: `overdue since ${fmtDate(d.deadline)}` });
    else if (d.status === "Completed" && d.completedDate > d.deadline) missed.push({ t, note: `finished late (target ${fmtDate(d.deadline)})` });
  });

  view.innerHTML = `
    <h1>Analytics</h1>
    <div class="card"><div class="row"><h2>Overall syllabus completion</h2><strong>${all.pct}%</strong></div>${bar(all.pct)}
      <p class="muted" style="margin-top:8px">${all.done} completed · ${all.pending} pending</p></div>
    <div class="grid two" style="margin-top:14px">
      <div class="card"><h2>Subject-wise progress</h2><canvas id="c-subj"></canvas></div>
      <div class="card"><h2>Completed vs pending</h2><canvas id="c-pie"></canvas></div>
    </div>
    <div class="grid two">
      <div class="card"><h2>Planned vs actual (per week)</h2><canvas id="c-plan"></canvas></div>
      <div class="card"><h2>Missed target dates (${missed.length})</h2>
        ${missed.length ? `<ul class="list">${missed.slice(0, 12).map(m => `<li><a href="#/chapter/${m.t.chapterId}">${esc(m.t.name)}</a><div class="muted">${m.note}</div></li>`).join("")}</ul>` : `<p class="empty">No missed target dates.</p>`}</div>
    </div>`;

  if (typeof Chart === "undefined") { view.insertAdjacentHTML("afterbegin", `<p class="empty">Charts could not load. Check your internet connection and reload.</p>`); return; }
  Chart.defaults.font.family = "Inter, system-ui, sans-serif"; Chart.defaults.color = "#6b7280";
  const $ = id => document.getElementById(id);
  new Chart($("c-subj"), { type: "bar", data: { labels: Syllabus.subjects.map(s => s.name), datasets: [{ data: Syllabus.subjects.map(s => Store.subjectProgress(s).pct), backgroundColor: CH.dark }] },
    options: { indexAxis: "y", plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, max: 100, ticks: { callback: v => v + "%" } } } } });
  new Chart($("c-pie"), { type: "doughnut", data: { labels: ["Completed", "Pending"], datasets: [{ data: [all.done, all.pending], backgroundColor: [CH.ok, CH.light] }] } });
  new Chart($("c-plan"), { type: "bar", data: { labels: weeks.map(x => fmtDate(x).replace(/ \d{4}$/, "")), datasets: [
    { label: "Planned", data: planned, backgroundColor: CH.mid }, { label: "Completed", data: actual, backgroundColor: CH.ok }] },
    options: { scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } } });
};
