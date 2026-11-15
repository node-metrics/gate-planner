/* reminders.js — notification permission, service worker, push subscription, and the Settings screen. */
const Reminders = (() => {
  let reg = null;
  const supported = "Notification" in window && "serviceWorker" in navigator;

  async function register() {
    if (!("serviceWorker" in navigator)) return null;
    try { reg = await navigator.serviceWorker.register("/sw.js"); await navigator.serviceWorker.ready; }
    catch (e) { console.warn("Service worker failed:", e); }
    return reg;
  }

  async function show(title, body, key) {
    if (!("Notification" in window) || Notification.permission !== "granted") return false;
    const r = reg || await register();
    if (r) r.showNotification(title, { body, tag: key });
    else new Notification(title, { body });
    return true;
  }

  /* While the site is open: ask the server what is due and show it. */
  async function poll() {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    try { (await Api.get("/api/notifications/due?channel=page")).forEach(i => show(i.title, i.body, i.key)); }
    catch (e) { /* server briefly unreachable */ }
  }

  function start() { register(); poll(); setInterval(poll, 60000); }

  const b64ToBytes = s => { const p = "=".repeat((4 - s.length % 4) % 4); const raw = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(raw, c => c.charCodeAt(0)); };

  async function subscribePush() {
    if (!supported) throw new Error("This browser does not support push.");
    if (Notification.permission !== "granted") throw new Error("Enable browser notifications first.");
    const { available, key } = await Api.get("/api/push/key");
    if (!available) throw new Error("The server needs the pywebpush package (pip install -r requirements.txt).");
    const r = reg || await register();
    const sub = (await r.pushManager.getSubscription()) || await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
    await Api.post("/api/push/subscribe", sub.toJSON());
  }

  return { start, show, supported, subscribePush };
})();

Views.settings = function () {
  const s = Store.settings();
  const perm = "Notification" in window ? Notification.permission : "unsupported";
  view.innerHTML = `
    <h1>Settings</h1>
    <div class="card"><h2>Notifications</h2>
      <p>Browser notifications: <strong>${perm}</strong></p>
      <div class="actions">
        <button type="button" id="st-enable">Enable notifications</button>
        <button type="button" id="st-test">Send test notification</button>
      </div>
      <p class="muted" style="margin-top:10px">With only this, reminders appear while the site is open in a browser tab.</p>
    </div>

    <div class="card" style="margin-top:14px"><h2>Reminders when the site is closed (push)</h2>
      <p class="muted">Needs: the server running, <code>pywebpush</code> installed, and the site opened on <code>http://localhost</code> or HTTPS. The server sends the reminder, so your computer must be on with the server running.</p>
      <div class="actions">
        <button type="button" id="st-push">Enable background push</button>
        <button type="button" id="st-push-test">Send test push</button>
      </div>
    </div>

    <div class="card" style="margin-top:14px"><h2>Reminder settings</h2>
      <form id="set-form" class="form">
        <label class="check"><input type="checkbox" id="s-daily" ${s.dailyEnabled ? "checked" : ""}> Daily reminders (study, revision, deadlines)</label>
        <label>Daily reminder time<input type="time" id="s-time" value="${s.dailyTime}" required></label>
        <label>Test reminder: minutes before<input type="number" id="s-lead" min="1" value="${s.testLeadMinutes}" required></label>
        <label>Deadline reminder: days before<input type="number" id="s-dl" min="0" value="${s.deadlineLeadDays}" required></label>
        <div class="wide"><button type="submit">Save settings</button></div>
      </form></div>

    <div class="card" style="margin-top:14px"><h2>Password</h2>
      <form id="pw-form" class="form">
        <label>Current password<input type="password" id="pw-old" autocomplete="current-password" required></label>
        <label>New password (6+ characters)<input type="password" id="pw-new" autocomplete="new-password" minlength="6" required></label>
        <label>Repeat new password<input type="password" id="pw-new2" autocomplete="new-password" required></label>
        <div class="wide"><button type="submit">Change password</button></div>
      </form>
      <div class="actions" style="margin-top:14px"><button type="button" id="st-logout">Log out</button></div></div>`;

  const $ = id => document.getElementById(id);
  $("pw-form").onsubmit = async e => {
    e.preventDefault();
    if ($("pw-new").value !== $("pw-new2").value) return toast("The new passwords do not match.");
    try { await Api.post("/api/change-password", { current: $("pw-old").value, new: $("pw-new").value }); toast("Password changed."); e.target.reset(); }
    catch (err) { toast(String(err.message).includes("401") ? "Current password is wrong." : "Could not change the password."); }
  };
  $("st-logout").onclick = async () => { await guard(() => Api.post("/api/logout", {})); location.reload(); };
  $("st-enable").onclick = async () => {
    if (!("Notification" in window)) return toast("This browser does not support notifications.");
    const p = await Notification.requestPermission(); toast("Notifications: " + p); Views.settings();
  };
  $("st-test").onclick = async () => { (await Reminders.show("GATE Planner", "Notifications are working.", "local-test")) || toast("Enable notifications first."); };
  $("st-push").onclick = async () => { try { await Reminders.subscribePush(); toast("Background push enabled."); } catch (e) { toast(e.message); } };
  $("st-push-test").onclick = async () => {
    const r = await guard(() => Api.post("/api/push/test", {}));
    if (r) toast(!r.available ? "Server is missing pywebpush." : r.sent ? "Test push sent." : "No push subscription yet. Enable background push first.");
  };
  $("set-form").onsubmit = async e => {
    e.preventDefault();
    const ok = await guard(() => Store.setSettings({ dailyEnabled: $("s-daily").checked, dailyTime: $("s-time").value,
      testLeadMinutes: Number($("s-lead").value), deadlineLeadDays: Number($("s-dl").value) }));
    if (ok !== null) toast("Settings saved.");
  };
};
