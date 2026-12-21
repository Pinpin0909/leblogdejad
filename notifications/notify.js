(function () {
  var supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  var ios = /iphone|ipad|ipod/i.test(navigator.userAgent);
  var standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;

  var css = document.createElement("style");
  css.textContent =
    ".nbtn{position:fixed;right:66px;bottom:14px;z-index:900;height:44px;padding:0 14px;border-radius:22px;border:2px solid var(--heading,#0fc);background:rgba(0,0,0,.65);color:#fff;font:700 13px/1 var(--font,sans-serif);cursor:pointer;text-shadow:none}" +
    ".nbtn:hover{background:rgba(0,0,0,.85)}.nbtn[disabled]{opacity:.6;cursor:wait}" +
    ".news:not([hidden])[data-pos=bottom]~.nbtn{bottom:84px}" +
    ".ntip{position:fixed;right:14px;bottom:66px;z-index:901;max-width:280px;padding:10px 12px;background:#c0c0c0;color:#000;border:3px outset #e8e8e8;box-shadow:3px 3px 0 #000;font:13px/1.4 var(--font,sans-serif)}";
  document.head.appendChild(css);

  var btn = document.createElement("button");
  btn.type = "button";
  btn.className = "nbtn";
  btn.id = "nbtn";
  document.body.appendChild(btn);

  var tipTimer;
  function tip(msg) {
    var t = document.getElementById("ntip");
    if (!t) { t = document.createElement("div"); t.id = "ntip"; t.className = "ntip"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    t.textContent = msg;
    clearTimeout(tipTimer);
    tipTimer = setTimeout(function () { t.remove(); }, 6000);
  }

  function label(on) {
    btn.textContent = on ? "🔔 Abonné·e" : "🔕 Me prévenir des nouveaux articles";
    btn.title = on ? "Cliquer pour ne plus recevoir de notifications" : "Recevoir une notification à chaque nouvel article";
    btn.setAttribute("aria-pressed", String(!!on));
  }

  function b64ToUint8(b64) {
    var pad = "=".repeat((4 - (b64.length % 4)) % 4);
    var raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
    var arr = new Uint8Array(raw.length);
    for (var i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
    return arr;
  }

  function post(path, sub) {
    return fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(sub) })
      .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); });
  }

  if (!supported) {
    label(false);
    btn.addEventListener("click", function () {
      tip(ios && !standalone
        ? "Sur iPhone/iPad : touche « Partager » puis « Sur l'écran d'accueil », ouvre le blog depuis l'icône et reviens cliquer ici."
        : "Ton navigateur ne gère pas les notifications 😢");
    });
    return;
  }

  var regP = navigator.serviceWorker.register("/sw.js", { scope: "/" });

  regP.then(function (reg) { return reg.pushManager.getSubscription(); })
    .then(function (sub) { label(!!sub && Notification.permission === "granted"); })
    .catch(function () { label(false); });

  btn.addEventListener("click", function () {
    btn.disabled = true;
    regP.then(function () { return navigator.serviceWorker.ready; })
      .then(function (reg) {
        return reg.pushManager.getSubscription().then(function (sub) {
          if (sub && Notification.permission === "granted") {
            return post("/api/push/unsubscribe", sub.toJSON())
              .catch(function () {})
              .then(function () { return sub.unsubscribe(); })
              .then(function () { label(false); tip("C'est noté, plus de notifications."); });
          }
          return Notification.requestPermission().then(function (perm) {
            if (perm !== "granted") {
              tip("Notifications refusées. Tu peux les autoriser dans les réglages du navigateur.");
              return;
            }
            return fetch("/api/push/key")
              .then(function (r) { return r.json(); })
              .then(function (k) {
                return (sub ? sub.unsubscribe() : Promise.resolve()).then(function () {
                  return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(k.publicKey) });
                });
              })
              .then(function (s) { return post("/api/push/subscribe", s.toJSON()); })
              .then(function () { label(true); tip("Super ! Tu recevras une notification à chaque nouvel article ✨"); });
          });
        });
      })
      .catch(function (e) { console.error(e); tip("Oups, ça n'a pas marché. Réessaie plus tard."); })
      .then(function () { btn.disabled = false; });
  });
})();
