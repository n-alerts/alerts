// Sign-up flow: register the service worker, subscribe to push with the
// alert server's public key, then show the subscription as a code to send.
// Nothing is sent anywhere from this page.
(function () {
  const $ = (id) => document.getElementById(id);
  const show = (id) => {
    for (const s of document.querySelectorAll("main > section.card")) s.hidden = s.id !== id;
  };

  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = window.navigator.standalone === true ||
    window.matchMedia("(display-mode: standalone)").matches;

  function b64url(buf) {
    const bytes = new Uint8Array(buf);
    let s = "";
    for (const b of bytes) s += String.fromCharCode(b);
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function unb64url(text) {
    const pad = "=".repeat((4 - (text.length % 4)) % 4);
    const raw = atob((text + pad).replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
  }
  function codeFor(sub) {
    const j = sub.toJSON();
    const json = JSON.stringify({ endpoint: j.endpoint, keys: { p256dh: j.keys.p256dh, auth: j.keys.auth } });
    return b64url(new TextEncoder().encode(json));
  }
  function readHistory() {
    return new Promise((resolve) => {
      const req = indexedDB.open("alerts", 1);
      req.onupgradeneeded = () => req.result.createObjectStore("history", { keyPath: "id", autoIncrement: true });
      req.onerror = () => resolve([]);
      req.onsuccess = () => {
        const all = req.result.transaction("history").objectStore("history").getAll();
        all.onsuccess = () => resolve(all.result.reverse());
        all.onerror = () => resolve([]);
      };
    });
  }
  async function showHistory() {
    const items = await readHistory();
    const list = $("history-list");
    list.textContent = "";
    $("history-empty").hidden = items.length > 0;
    for (const it of items) {
      const el = document.createElement("div");
      el.className = "alert";
      const t = document.createElement("div"); t.className = "t"; t.textContent = it.title;
      const w = document.createElement("div"); w.className = "w";
      w.textContent = new Date(it.at).toLocaleString([], { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
      const b = document.createElement("div"); b.className = "b"; b.textContent = it.body;
      el.append(t, w, b);
      list.append(el);
    }
    $("history").hidden = false;
  }
  function done(sub, fresh) {
    if (fresh) $("code-box").open = true;
    $("code").value = codeFor(sub);
    show("done");
    showHistory();
  }
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && !$("history").hidden) showHistory();
  });

  async function start() {
    const key = (window.ALERTS_CONFIG || {}).publicKey || "";
    if (!key) return show("notready");
    if (isIOS && !standalone) return show("install");
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      return show(isIOS ? "install" : "unsupported");
    }
    const reg = await navigator.serviceWorker.register("sw.js", { updateViaCache: "none" });
    reg.update().catch(() => {});
    await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub && Notification.permission === "granted") return done(sub);
    show("enable");

    $("enable-btn").onclick = async () => {
      $("enable-err").hidden = true;
      try {
        const perm = await Notification.requestPermission();
        if (perm !== "granted") throw new Error("Notifications weren't allowed. Allow them in Settings > Notifications > Alerts, then try again.");
        const s = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64url(key) });
        done(s, true);
      } catch (e) {
        $("enable-err").textContent = e.message || String(e);
        $("enable-err").hidden = false;
      }
    };
  }

  $("copy-btn").onclick = async () => {
    const t = $("code");
    try { await navigator.clipboard.writeText(t.value); }
    catch (e) { t.select(); document.execCommand("copy"); }
    $("copy-btn").textContent = "Copied";
    setTimeout(() => { $("copy-btn").textContent = "Copy code"; }, 2000);
  };
  $("off-btn").onclick = async () => {
    const reg = await navigator.serviceWorker.getRegistration();
    const sub = reg && (await reg.pushManager.getSubscription());
    if (sub) await sub.unsubscribe();
    location.reload();
  };

  start().catch((e) => {
    show("unsupported");
    console.error(e);
  });
})();
