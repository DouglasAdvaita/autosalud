/* Audio de AutoSalud en la web: usa la voz del navegador (Web Speech API).
   - Barra fija: play/pausa, barra para saltar de oración y botón de velocidad.
   - Doble clic o doble toque en una oración: va a esa frase y reproduce desde ahí.
   - Se activa cuando hay un artículo o capítulo visible y se oculta al volver. */
(function () {
  "use strict";
  if (!("speechSynthesis" in window) || typeof SpeechSynthesisUtterance === "undefined") return;
  if (window.AutoSaludVoz) return;

  var estilo = document.createElement("style");
  estilo.textContent =
    "#vozBar{position:fixed;left:50%;transform:translateX(-50%);bottom:18px;z-index:70;display:none;align-items:center;gap:8px;width:min(94vw,560px);padding:6px 12px;border-radius:999px;background:rgba(10,20,36,.95);border:1px solid #2a3d5e;box-shadow:0 6px 18px rgba(0,0,0,.45);box-sizing:border-box}" +
    "#vozBar.on{display:flex}" +
    "#vozPlay{flex:0 0 auto;width:32px;height:32px;border-radius:50%;border:1px solid #2a7f77;background:#0f2f2c;color:#b9fff4;font:inherit;font-size:13px;line-height:1;cursor:pointer}" +
    "#vozSlider{flex:1 1 auto;min-width:60px;accent-color:#39e0c8}" +
    "#vozVel{flex:0 0 auto;min-width:34px;padding:3px 7px;border-radius:999px;border:1px solid #2a3d5e;background:transparent;color:#8ea3c7;font:inherit;font-size:10px;line-height:1.4;cursor:pointer;font-variant-numeric:tabular-nums}" +
    "#vozVel:active{color:#a9c6ff;border-color:#46608c}" +
    "#vozConta{flex:0 0 auto;font-size:10.5px;color:#8ea3c7;font-variant-numeric:tabular-nums;white-space:nowrap}" +
    "#panelDic,.lector{touch-action:manipulation}" +
    ".vz-frase{border-radius:3px}" +
    ".vz-frase.on{background:rgba(57,224,200,.30);color:#fff;box-shadow:inset 0 0 0 1px rgba(57,224,200,.35)}" +
    "body.voz-activo #panelDic,body.voz-activo .lector{padding-bottom:92px}";
  document.head.appendChild(estilo);

  var bar = document.createElement("div");
  bar.id = "vozBar";
  bar.innerHTML =
    '<button type="button" id="vozPlay" title="Escuchar" aria-label="Escuchar o pausar">▶</button>' +
    '<input type="range" id="vozSlider" min="0" max="0" step="1" value="0" title="Ir a una frase">' +
    '<button type="button" id="vozVel" title="Velocidad de la voz">1×</button>' +
    '<span id="vozConta"></span>';
  document.body.appendChild(bar);

  var play = bar.querySelector("#vozPlay");
  var slider = bar.querySelector("#vozSlider");
  var vel = bar.querySelector("#vozVel");
  var conta = bar.querySelector("#vozConta");
  var VELOCIDADES = [0.8, 1, 1.25, 1.5];
  var velIdx = 1;

  function velocidad() { return VELOCIDADES[velIdx]; }
  function pintarVel() {
    var v = velocidad();
    vel.textContent = String(v).replace(".", ",") + "×";
  }
  pintarVel();

  function partir(texto) {
    var limpio = (texto || "").replace(/\s+/g, " ").trim();
    if (!limpio) return [];
    var partes = limpio.match(/[^.!?…]+(?:[.!?…]+["»”’)]*)?\s*/g) || [limpio];
    return partes.map(function (s) { return s.trim(); }).filter(Boolean);
  }

  var voces = [];
  function cargarVoces() {
    try { voces = window.speechSynthesis.getVoices() || []; } catch (e) { voces = []; }
  }
  function vozEspanol() {
    if (!voces.length) cargarVoces();
    var i;
    for (i = 0; i < voces.length; i++) {
      if (/^es/i.test(voces[i].lang) && voces[i].localService) return voces[i];
    }
    for (i = 0; i < voces.length; i++) {
      if (/^es/i.test(voces[i].lang)) return voces[i];
    }
    return null;
  }
  cargarVoces();
  if (window.speechSynthesis.onvoiceschanged !== undefined) {
    window.speechSynthesis.onvoiceschanged = cargarVoces;
  }

  var frases = [], spans = [], actual = -1, sonando = false, contenedor = null, turno = 0;

  function resaltar(i, desplazar) {
    spans.forEach(function (sp, k) { sp.classList.toggle("on", k === i); });
    if (i >= 0 && frases.length) {
      slider.value = String(i);
      conta.textContent = (i + 1) + "/" + frases.length;
    }
    if (desplazar && i >= 0 && spans[i] && contenedor) {
      var r = spans[i].getBoundingClientRect();
      var pr = contenedor.getBoundingClientRect();
      if (r.top < pr.top + 30 || r.bottom > pr.bottom - 30) {
        spans[i].scrollIntoView({ block: "nearest" });
      }
    }
  }

  function callar() {
    turno++;
    try { window.speechSynthesis.cancel(); } catch (e) {}
  }

  function detener() {
    callar();
    sonando = false;
    play.textContent = "▶";
    play.title = "Escuchar";
  }

  function decir(i) {
    if (!sonando || i >= frases.length) return;
    var u = new SpeechSynthesisUtterance(frases[i]);
    var v = vozEspanol();
    u.lang = v ? v.lang : "es-ES";
    if (v) u.voice = v;
    u.rate = velocidad();
    var miTurno = turno;
    u.onstart = function () {
      if (miTurno !== turno || !sonando) return;
      actual = i;
      resaltar(i, true);
    };
    u.onend = function () {
      if (miTurno !== turno || !sonando) return;
      if (i + 1 < frases.length) decir(i + 1);
      else {
        sonando = false;
        play.textContent = "▶";
        play.title = "Escuchar";
      }
    };
    u.onerror = function (ev) {
      if (miTurno !== turno) return;
      var err = ev && ev.error;
      if (err === "interrupted" || err === "canceled") return;
      sonando = false;
      play.textContent = "▶";
      play.title = "Escuchar";
      conta.textContent = "Sin voz";
    };
    try { window.speechSynthesis.speak(u); }
    catch (e) { detener(); conta.textContent = "Sin voz"; }
  }

  function hablarDesde(i) {
    if (!frases.length || i < 0 || i >= frases.length) return;
    callar();
    sonando = true;
    actual = i;
    play.textContent = "❚❚";
    play.title = "Pausar";
    resaltar(i, false);
    var miTurno = turno;
    setTimeout(function () {
      if (sonando && miTurno === turno) decir(i);
    }, 40);
  }

  function preparar(cont) {
    detener();
    frases = []; spans = []; actual = -1; contenedor = null;
    slider.max = "0"; slider.value = "0"; conta.textContent = "";
    bar.classList.remove("on");
    document.body.classList.remove("voz-activo");
    if (!cont) return;
    contenedor = cont;
    var els = cont.querySelectorAll("h2, .sub, .meta, .bloque p, p");
    els.forEach(function (el) {
      if (el.closest(".aviso") || el.closest("button")) return;
      var partes = partir(el.innerText || el.textContent || "");
      if (!partes.length) return;
      var frag = document.createDocumentFragment();
      partes.forEach(function (frase, idx) {
        if (idx > 0) frag.appendChild(document.createTextNode(" "));
        var sp = document.createElement("span");
        sp.className = "vz-frase";
        sp.textContent = frase;
        frag.appendChild(sp);
        spans.push(sp);
        frases.push(frase);
      });
      el.replaceChildren(frag);
    });
    if (!frases.length) { contenedor = null; return; }
    slider.max = String(Math.max(0, frases.length - 1));
    slider.value = "0";
    conta.textContent = "1/" + frases.length;
    bar.classList.add("on");
    document.body.classList.add("voz-activo");
  }

  function esMovil() { return window.matchMedia("(max-width: 820px)").matches; }

  function contenedorActivo() {
    var vista = document.querySelector(".vista.on");
    if (!vista) return null;
    if (vista.id === "vDic") {
      var p = document.getElementById("panelDic");
      if (!p) return null;
      if (esMovil() && !p.classList.contains("abierto")) return null;
      if (!p.querySelector(".bloque")) return null;
      return p;
    }
    var lector = vista.querySelector(".lector");
    if (!lector || !lector.innerHTML.trim()) return null;
    if (esMovil() && !lector.classList.contains("abierto")) return null;
    return lector;
  }

  function refrescar() {
    var cont = contenedorActivo();
    if (!cont) { if (contenedor) preparar(null); return; }
    if (cont === contenedor && !cont.__vozCambio) return;
    cont.__vozCambio = false;
    preparar(cont);
  }

  play.addEventListener("click", function () {
    if (!frases.length) return;
    if (sonando) detener();
    else hablarDesde(actual >= 0 ? actual : 0);
  });

  slider.addEventListener("input", function () {
    var i = parseInt(slider.value, 10) || 0;
    var estaba = sonando;
    actual = i;
    resaltar(i, false);
    if (estaba) hablarDesde(i);
  });

  vel.addEventListener("click", function () {
    velIdx = (velIdx + 1) % VELOCIDADES.length;
    pintarVel();
    if (sonando) hablarDesde(actual >= 0 ? actual : 0);
  });

  var ultimoToque = 0, ultimoSpan = null, ultimoInicio = 0;
  function fraseDe(e) {
    var el = e.target;
    if (!el || !el.closest) return null;
    var sp = el.closest(".vz-frase");
    return sp && contenedor && contenedor.contains(sp) ? sp : null;
  }
  function iniciarEn(sp) {
    var i = spans.indexOf(sp);
    if (i < 0 || !frases.length) return;
    var ahora = Date.now();
    if (ahora - ultimoInicio < 450 && spans[actual] === sp) return;
    ultimoInicio = ahora;
    hablarDesde(i);
  }
  document.addEventListener("dblclick", function (e) {
    var sp = fraseDe(e);
    if (!sp) return;
    e.preventDefault();
    if (window.getSelection) {
      var sel = window.getSelection();
      if (sel && sel.removeAllRanges) sel.removeAllRanges();
    }
    iniciarEn(sp);
  });
  document.addEventListener("pointerup", function (e) {
    if (e.pointerType !== "touch") return;
    var sp = fraseDe(e);
    if (!sp) { ultimoSpan = null; return; }
    var ahora = Date.now();
    if (ultimoSpan === sp && ahora - ultimoToque < 350) {
      ultimoSpan = null;
      e.preventDefault();
      iniciarEn(sp);
    } else {
      ultimoSpan = sp;
      ultimoToque = ahora;
    }
  });

  document.addEventListener("click", function (e) {
    if (e.target.closest && e.target.closest(".volver")) detener();
  });

  document.querySelectorAll("nav button").forEach(function (b) {
    b.addEventListener("click", function () { setTimeout(refrescar, 0); });
  });
  window.addEventListener("resize", function () { setTimeout(refrescar, 0); });

  if (window.MutationObserver) {
    var mo = new MutationObserver(function (cambios) {
      cambios.forEach(function (c) {
        if (c.target && c.target.id) c.target.__vozCambio = true;
      });
      refrescar();
    });
    ["panelDic", "lectorCamino", "lectorCreencia"].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) mo.observe(el, { childList: true, attributes: true, attributeFilter: ["class"] });
    });
  }

  window.AutoSaludVoz = { preparar: preparar, detener: detener, refrescar: refrescar };
  refrescar();
  setTimeout(refrescar, 0);
})();
