{
const $ = id => document.getElementById(id);
const ALL = "*";
let products = [], settings = {}, cat = ALL, brand = ALL, query = "", loaded = false;
let cart = (() => { try { return JSON.parse(localStorage.getItem("vs_cart")) || {}; } catch { return {}; } })();
let info = (() => { try { return JSON.parse(localStorage.getItem("vs_info")) || {}; } catch { return {}; } })();
const saveCart = () => { try { localStorage.setItem("vs_cart", JSON.stringify(cart)); } catch {} };

// ---- Age gate
const gateOk = (() => { try { return localStorage.getItem("vs_18") === "1"; } catch { return false; } })();
if (!gateOk) $("gate").classList.remove("hide");
$("gateYes").onclick = () => { try { localStorage.setItem("vs_18", "1"); } catch {} $("gate").classList.add("hide"); };
$("gateNo").onclick = () => { $("gateP").dataset.i18n = "gateDenied"; $("gateP").textContent = t("gateDenied"); $("gateYes").remove(); $("gateNo").remove(); };

const toast = s => { const el = $("toast"); el.textContent = s; el.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("on"), 1600); };
const PLUS = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>`;
const canOrder = () => validMsgr(messengerId(settings.messenger));
const byId = id => products.find(p => p.id === id);

// ---- Render products
function renderChips() {
  const cats = [ALL, ...new Set(products.map(p => p.category))];
  $("chips").innerHTML = `<span class="blbl">${t("typeLbl")}</span>` + cats.map(c => `<button class="chip" aria-pressed="${c === cat}" data-c="${esc(c)}">${c === ALL ? t("all") : esc(c)}</button>`).join("");
}
// Mga tatak (brand). Lalabas lang ang hilera kapag may tatak ang mga item.
function renderBrands() {
  // Mga tatak lang na nasa napiling uri (hal. Battery → mga tatak ng battery)
  const list = [...new Set(products.filter(p => cat === ALL || p.category === cat).map(p => p.brand).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  if (brand !== ALL && !list.includes(brand)) brand = ALL;
  const show = list.length > 1;
  $("brands").classList.toggle("hide", !show);
  $("brands").innerHTML = show ? `<span class="blbl">${t("brand")}</span>` + [ALL, ...list].map(c => `<button class="chip sm" aria-pressed="${c === brand}" data-b="${esc(c)}">${c === ALL ? t("all") : esc(c)}</button>`).join("") : "";
}
// Tatak ang pangunahing pangalan; maliit sa ilalim ang modelo kung mayroon
const titleHtml = (p, tag = "h3") => p.brand ? `<${tag}>${esc(p.brand)}</${tag}>${p.name ? `<span class="model">${esc(p.name)}</span>` : ""}` : `<${tag}>${esc(p.name)}</${tag}>`;
// Retail (r) o box (b), at flavor kung mayroon. Ang cart key ay "id|r", "id|b" o "id|r|Mango Ice".
const keyOf = (id, mode, flv) => id + "|" + mode + (mode === "r" && flv ? "|" + flv : "");
const parseKey = k => { const [id, mode, ...f] = k.split("|"); return { id, mode: mode === "b" ? "b" : "r", flv: f.join("|") || "" }; };
function stockText(p, mode, flv) {
  if (!canBuy(p)) return `<span class="stock low">${t("out")}</span>`;
  const m = mode || (availOf(p, "r") > 0 ? "r" : "b");
  const n = availOf(p, m, m === "r" ? flv : "");
  if (n <= 0) return `<span class="stock low">${t("out")}</span>`;
  if (m === "r" && n <= 5) return `<span class="stock low">${t("left", { n })}</span>`;
  if (m === "b" && n <= 2) return `<span class="stock low">${t("boxesLeft", { n })}</span>`;
  return `<span class="stock">${t("inStock")}</span>`;
}
// Sa card: babala lang kapag kaunti o ubos na (hindi na "May stock" palagi)
const stockWarn = p => { const s = stockText(p); return s.includes("low") ? s : ""; };
const dot = name => { const c = swatchOf(name); return c ? `<i class="sw" style="background:${c}"></i>` : ""; };
// Bilang ng flavor o kulay, na may maliliit na bilog kung kulay
function varPill(p) {
  const fl = flavorsOf(p); if (!fl.length) return "";
  if (!isColor(p)) return `<span class="vpill">${t("nFlavors", { n: fl.length })}</span>`;
  const dots = fl.map(v => swatchOf(v.name)).filter(Boolean).slice(0, 6);
  return `<span class="vpill">${dots.length ? `<span class="dots">${dots.map(c => `<i class="sw" style="background:${c}"></i>`).join("")}</span>` : ""}${t("nColors", { n: fl.length })}</span>`;
}
function priceHtml(p) {
  if (!hasRetail(p)) return `<span class="price">${peso(p.box_price)}<small> ${t("perBox")}</small></span>`;
  return `<span class="price">${peso(p.price)}</span>`;
}
function renderGrid() {
  const q = query.toLowerCase();
  const list = products.filter(p => (cat === ALL || p.category === cat) && (brand === ALL || p.brand === brand) && (!q || (p.name + " " + (p.brand || "") + " " + p.category + " " + p.description + " " + p.box_flavors.join(" ") + " " + flavorsOf(p).map(v => v.name).join(" ")).toLowerCase().includes(q)));
  $("grid").innerHTML = list.length ? list.map(p => {
    const ok = canBuy(p), both = (hasRetail(p) && hasBox(p)) || hasFlv(p);
    // Kapag pareho (retail at box), bubuksan ang detalye para pumili
    const only = !both ? (hasBox(p) && !hasRetail(p) ? "b" : "r") : null;
    return `
    <article class="card ${ok ? "" : "out"}">
      <button class="pic" data-view="${esc(p.id)}" aria-label="${esc(t("view", { x: fullName(p) }))}">${thumb(p)}${hasBox(p) ? `<span class="boxbadge">${t("boxTag")}</span>` : ""}</button>
      <div class="body">
        <span class="cat">${esc(p.category)}</span>
        ${titleHtml(p)}
        ${varPill(p)}
        ${stockWarn(p)}
        ${hasRetail(p) && hasBox(p) ? `<span class="boxp">${t("alsoBox", { x: peso(p.box_price) })}</span>` : ""}
        <div class="row">${priceHtml(p)}
          ${!ok ? `<button class="add" disabled>${t("out")}</button>`
            : both ? `<button class="add" data-view="${esc(p.id)}" aria-label="${esc(t("addAria", { x: fullName(p) }))}">${PLUS}</button>`
            : `<button class="add" data-add="${esc(p.id)}" data-mode="${only}" aria-label="${esc(t("addAria", { x: fullName(p) }))}">${PLUS}</button>`}</div>
      </div>
    </article>`; }).join("") : `<p class="empty">${products.length ? t("noMatch") : t("noProducts")}</p>`;
}

// ---- Cart
function cartLines() {
  return Object.entries(cart).map(([k, qty]) => { const { id, mode, flv } = parseKey(k); return { k, p: byId(id), mode, flv, qty }; })
    .filter(l => l.p && l.p.active && (l.mode === "b" ? hasBox(l.p) : hasRetail(l.p) && (hasFlv(l.p) ? flavorsOf(l.p).some(v => v.name === l.flv) : !l.flv)));
}
function cleanCart() {
  const next = {};
  for (const k in cart) {
    const { id, mode, flv } = parseKey(k), p = byId(id); if (!p) continue;
    if (mode === "r" && (hasFlv(p) ? !flavorsOf(p).some(v => v.name === flv) : flv)) continue;
    const n = Math.min(cart[k], availOf(p, mode, flv)); if (n > 0) next[keyOf(id, mode, flv)] = n;
  }
  cart = next; saveCart();
}
const lineTotal = l => l.qty * priceOf(l.p, l.mode);
function updateBar() {
  const lines = cartLines(), n = lines.reduce((a, l) => a + l.qty, 0), tot = lines.reduce((a, l) => a + lineTotal(l), 0);
  $("cartCount").textContent = n;
  $("barCount").textContent = n + " " + (n === 1 ? t("item") : t("items"));
  $("barTotal").textContent = peso(tot);
  $("bar").classList.toggle("hide", n === 0);
  return tot;
}
function add(id, mode = "r", n = 1, flv = "") {
  const p = byId(id); if (!p) return;
  if (mode === "r" && hasFlv(p) && !flv) { pick = "r"; pickF = ""; openSheet("detail", id); return false; }
  const k = keyOf(id, mode, flv), now = cart[k] || 0, max = availOf(p, mode, flv);
  if (now + n > max) { toast(mode === "b" ? t("boxesLeft", { n: max }) : t("onlyStock", { n: max })); return; }
  cart[k] = now + n; if (cart[k] <= 0) delete cart[k];
  saveCart(); updateBar();
  if (n > 0) { const c = $("openCart"); c.classList.remove("bump"); void c.offsetWidth; c.classList.add("bump"); }
  if (n > 0 && !$("sheet").classList.contains("on")) toast(t("added"));
}

// ---- Sheet
let view = "", viewArg = null, lastOrder = null, pick = "r", pickF = "", policyBack = false;
function openSheet(v, arg) { view = v; draw(arg); $("sheet").classList.add("on"); $("scrim").classList.add("on"); }
function closeSheet() { $("sheet").classList.remove("on"); $("scrim").classList.remove("on"); }
function radio(name, value, label, checked) {
  return `<label><input type="radio" name="${name}" value="${value}" ${checked ? "checked" : ""}><span>${label}</span></label>`;
}
function draw(arg) {
  if (arg !== undefined) viewArg = arg;
  const body = $("sheetBody"), T = $("sheetT");
  if (view === "detail") {
    const p = byId(viewArg); T.textContent = p.brand || p.name;
    const both = hasRetail(p) && hasBox(p);
    if (!both) pick = hasBox(p) ? "b" : "r";
    else if (availOf(p, pick) <= 0 && availOf(p, pick === "r" ? "b" : "r") > 0) pick = pick === "r" ? "b" : "r";
    // Flavor: piliin ang unang may stock kung wala pang napili o ubos na ang napili
    const fl = pick === "r" ? flavorsOf(p) : [];
    if (fl.length && (!fl.some(v => v.name === pickF) || flvStock(p, pickF) <= 0)) pickF = (fl.find(v => v.stock > 0) || fl[0]).name;
    const useF = fl.length ? pickF : "";
    const n = availOf(p, pick, useF);
    // Mga nasa cart na mula sa produktong ito (bawat flavor / box)
    const mine = cartLines().filter(l => l.p.id === p.id), inCart = f => (mine.find(l => l.mode === "r" && l.flv === f) || {}).qty || 0;
    const mineQty = mine.reduce((a, l) => a + l.qty, 0);
    body.innerHTML = `<div class="detail"><div class="big">${thumb(p)}</div>
      <span class="cat">${esc(p.category)}</span>${p.brand && p.name ? `<span class="model">${esc(p.name)}</span>` : ""}
      ${both ? `<b class="lbl">${t("chooseHow")}</b><div class="seg pickm">
        <button type="button" data-mode-pick="r" aria-pressed="${pick === "r"}"><span>${t("buyRetail")}</span><b>${peso(p.price)}</b></button>
        <button type="button" data-mode-pick="b" aria-pressed="${pick === "b"}"><span>${t("buyBox")}</span><b>${peso(p.box_price)}</b></button></div>` : ""}
      ${fl.length ? `<b class="lbl">${t(isColor(p) ? "chooseColor" : "chooseFlv")}</b><div class="flvpick">${fl.map(v => `<button type="button" data-flv-pick="${esc(v.name)}" aria-pressed="${v.name === useF}" ${v.stock > 0 ? "" : "disabled"}>${isColor(p) ? dot(v.name) : ""}${esc(v.name)}${inCart(v.name) ? `<em class="incart">${inCart(v.name)}</em>` : ""}${v.stock > 0 ? "" : `<small>${t("out")}</small>`}</button>`).join("")}</div>` : ""}
      <p class="dp">${peso(priceOf(p, pick))}${pick === "b" ? `<small> ${t("perBox")}</small>` : ""}</p>${stockText(p, pick, useF)}
      ${pick === "b" && p.box_flavors.length ? `<div class="boxin"><b>${t("boxContents")}</b><ul>${boxSplit(p.box_flavors).map(([f, c]) => `<li><span>${esc(f)}</span><b>×${c}</b></li>`).join("")}</ul></div>` : ""}
      <p>${esc(p.description || "")}</p>
      ${mine.length ? `<div class="mine"><b>${t("inYourCart", { n: mineQty })}</b>${mine.map(l => `<div class="mrow"><span>${esc(l.mode === "b" ? t("boxTag") : l.flv || fullName(p))}</span><div class="qty"><button data-inc="${esc(l.k)}" data-n="-1" aria-label="${t("less")}">−</button><span>${l.qty}</span><button data-inc="${esc(l.k)}" data-n="1" aria-label="${t("more")}">+</button></div></div>`).join("")}
        <button type="button" class="linkbtn" data-gocart>${t("viewCart")}</button></div>` : ""}
      <button class="btn wide" data-add="${esc(p.id)}" data-mode="${pick}" data-flv="${esc(useF)}" ${n <= 0 ? "disabled" : ""}>${n <= 0 ? t("out") : t("addToCart")}</button></div>`;
  } else if (view === "cart") {
    T.textContent = t("cart");
    const lines = cartLines(), tot = updateBar();
    body.innerHTML = lines.length ? lines.map(({ k, p, mode, flv, qty }) => `
      <div class="line"><div class="t">${thumb(p)}</div>
        <div><b>${esc(fullName(p))}</b>${mode === "b" ? `<span class="tagbox">${t("boxTag")}</span>` : ""}${flv ? `<span class="fl flvline">${esc(flv)}</span>` : ""}
          <span class="mute">${peso(priceOf(p, mode))} × ${qty}</span>
          ${mode === "b" && p.box_flavors.length ? `<span class="fl">${esc(splitText(p.box_flavors))}</span>` : ""}</div>
        <div class="qty"><button data-inc="${esc(k)}" data-n="-1" aria-label="${t("less")}">−</button><span>${qty}</span><button data-inc="${esc(k)}" data-n="1" aria-label="${t("more")}">+</button></div>
      </div>`).join("") + `<div class="total"><span>${t("total")}</span><span>${peso(tot)}</span></div>
      ${canOrder() ? `<button class="btn wide" id="toCheckout">${t("checkout")}</button>` : `<p class="err">${t("notAccepting")}</p>`}`
      : `<p class="empty">${t("emptyCart")}</p><button class="btn wide" id="shopMore">${t("shop")}</button>`;
  } else if (view === "checkout") {
    T.textContent = t("orderDetails");
    // Itabi ang na-type na bago i-redraw (hal. pagpalit ng wika)
    const old = $("coForm"); if (old) info = { ...info, ...Object.fromEntries(new FormData(old)) };
    body.innerHTML = `<form class="stack" id="coForm" novalidate>
      <label><span>${t("name")}</span><input name="name" autocomplete="name" required value="${esc(info.name || "")}"></label>
      <label><span>${t("mobile")}</span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="09xx xxx xxxx" required value="${esc(info.phone || "")}"></label>
      <div><b class="lbl">${t("howGet")}</b><div class="seg">
        ${radio("mode", "Delivery", t("delivery"), info.mode !== "Pick-up")}${radio("mode", "Pick-up", t("pickup"), info.mode === "Pick-up")}</div></div>
      <label id="addrWrap"><span>${t("address")}</span><textarea name="address" autocomplete="street-address" placeholder="${t("addressPh")}">${esc(info.address || "")}</textarea></label>
      <div><b class="lbl">${t("payment")}</b><div class="seg">
        ${radio("pay", "Cash", t("cash"), info.pay !== "GCash")}${radio("pay", "GCash", "GCash", info.pay === "GCash")}</div></div>
      <label><span>${t("notes")} <small>${t("optional")}</small></span><input name="notes" placeholder="${t("notesPh")}" value="${esc(info.notes || "")}"></label>
      <p class="err" id="coErr"></p>
      ${settings.show_terms && settings.terms ? `<p class="mute agree">${t("agree")} <button type="button" class="linkbtn" data-policy="terms">${t("termsLabel")}</button>${settings.show_refund && settings.refund ? ` ${t("and")} <button type="button" class="linkbtn" data-policy="refund">${t("refundLabel")}</button>` : ""}.</p>` : ""}
      <button class="btn wide" type="submit">${t("sendMsgr")}</button>
      <button class="btn wide ghost" type="button" id="backCart">${t("backCart")}</button></form>`;
    const f = $("coForm"), sync = () => $("addrWrap").classList.toggle("hide", f.mode.value === "Pick-up");
    f.addEventListener("change", sync); sync();
  } else if (view === "policy") {
    const terms = viewArg === "terms";
    T.textContent = terms ? t("termsLabel") : t("refundLabel");
    body.innerHTML = `<div class="policy"></div>`;
    body.firstChild.textContent = terms ? settings.terms : settings.refund;
  } else if (view === "send") {
    T.textContent = t("oneStep");
    const mid = messengerId(settings.messenger);
    body.innerHTML = `<ol class="steps"><li>${t("step1")}</li><li>${t("step2")}</li><li>${t("step3")}</li></ol>
      <pre class="msg" id="msgText"></pre>
      ${mid ? `<a class="btn wide" id="goMsgr" target="_blank" rel="noopener" href="${msgrLink(mid, viewArg)}">${t("openMsgr")}</a>`
            : `<p class="err">${t("noMsgr")}</p>`}
      <button class="btn wide ghost" id="copyAgain" style="margin-top:10px">${t("copyOrder")}</button>`;
    $("msgText").textContent = viewArg;
  }
}

function buildMessage(f, lines = cartLines(), code = "") {
  const tot = lines.reduce((a, l) => a + lineTotal(l), 0);
  return [t("mHi", { shop: settings.shop_name }), ...(code ? [`Order #${code}`] : []), "",
    ...lines.flatMap(l => l.mode === "b"
      ? [`• ${l.qty} × ${fullName(l.p)} — ${t("mBox")} — ${peso(lineTotal(l))}`, ...(l.p.box_flavors.length ? [`   ${t("mFlavors")}: ${splitText(l.p.box_flavors)}`] : [])]
      : [`• ${l.qty} × ${fullName(l.p)}${l.flv ? ` (${l.flv})` : ""} — ${peso(lineTotal(l))}`]), "",
    `TOTAL: ${peso(tot)}`, "",
    `${t("mName")}: ${f.name}`, `Mobile: ${f.phone}`, `${t("mGet")}: ${f.mode === "Pick-up" ? t("pickup") : t("delivery")}`,
    ...(f.mode === "Delivery" ? [`${t("address")}: ${f.address}`] : []),
    `${t("mPay")}: ${f.pay === "GCash" ? "GCash" : t("cash")}`, ...(f.notes ? [`${t("notes")}: ${f.notes}`] : [])].join("\n");
}
const msgrLink = (mid, text) => `https://m.me/${encodeURIComponent(mid)}?text=${encodeURIComponent(text)}`;
async function copy(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}

// ---- Events
document.addEventListener("click", async e => {
  const b = e.target.closest("button,a"); if (!b) return;
  if (b.dataset.policy) { if (view === "checkout") { const old = $("coForm"); if (old) info = { ...info, ...Object.fromEntries(new FormData(old)) }; policyBack = true; } else policyBack = false; openSheet("policy", b.dataset.policy); return; }
  if (b.id === "closeSheet" && view === "policy" && policyBack) { policyBack = false; view = "checkout"; draw(); return; }
  if (b.dataset.modePick) { pick = b.dataset.modePick; draw(); }
  else if (b.dataset.flvPick !== undefined) { pickF = b.dataset.flvPick; draw(); }
  else if (b.dataset.add) {
    const flv = b.dataset.flv || "", ok = add(b.dataset.add, b.dataset.mode || "r", 1, flv) !== false;
    // May flavor: manatili sa detalye para makapili pa ng ibang flavor
    if (ok && view === "detail" && $("sheet").classList.contains("on")) { if (flv) draw(); else closeSheet(); }
  }
  else if (b.dataset.gocart !== undefined) openSheet("cart");
  else if (b.dataset.view) { pick = "r"; pickF = ""; openSheet("detail", b.dataset.view); }
  else if (b.dataset.inc) { const { id, mode, flv } = parseKey(b.dataset.inc); add(id, mode, +b.dataset.n, flv); draw(); }
  else if (b.dataset.c) { cat = b.dataset.c; renderChips(); renderBrands(); renderGrid(); }
  else if (b.dataset.b) { brand = b.dataset.b; renderBrands(); renderGrid(); }
  else if (b.id === "openCart" || b.id === "barBtn") openSheet("cart");
  else if (b.id === "closeSheet" || b.id === "shopMore") closeSheet();
  else if (b.id === "toCheckout" && canOrder()) { view = "checkout"; draw(); }
  else if (b.id === "backCart") { view = "cart"; draw(); }
  else if (b.id === "copyAgain") { toast(await copy($("msgText").textContent) ? t("copied") : t("holdCopy")); }
  else if (b.id === "goMsgr") { cart = {}; saveCart(); updateBar(); }
});
$("scrim").onclick = closeSheet;
document.addEventListener("keydown", e => { if (e.key === "Escape") closeSheet(); });
$("q").addEventListener("input", e => { query = e.target.value.trim(); renderGrid(); });
document.addEventListener("submit", async e => {
  if (e.target.id !== "coForm") return;
  e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target)); for (const k in f) f[k] = String(f[k]).trim();
  const err = !f.name ? t("errName") : !/^(\+?63|0)9\d{2}[\s-]?\d{3}[\s-]?\d{4}$/.test(f.phone) ? t("errPhone") : f.mode === "Delivery" && !f.address ? t("errAddr") : "";
  $("coErr").textContent = err; if (err) return;
  if (!canOrder()) { $("coErr").textContent = t("notAccepting"); return; }
  const lines = cartLines(), code = orderCode();
  info = f; lastOrder = { f, lines, code }; try { localStorage.setItem("vs_info", JSON.stringify({ ...f, notes: "" })); } catch {}
  const msg = buildMessage(f, lines, code);
  copy(msg); // reserba: kung hindi lumabas ang text sa Messenger, paste na lang
  const btn = e.target.querySelector("[type=submit]"); btn.disabled = true;
  // I-save ang order sa admin (Orders tab). Hindi nito pinipigilan ang Messenger kahit pumalya.
  const customer = { name: f.name, phone: f.phone, mode: f.mode, address: f.mode === "Delivery" ? f.address : "", pay: f.pay, notes: f.notes || "" };
  await Promise.race([
    Store.placeOrder(code, customer, lines.map(l => ({ id: l.p.id, mode: l.mode, qty: l.qty, ...(l.flv ? { flavor: l.flv } : {}) }))).catch(() => null),
    new Promise(r => setTimeout(r, 5000))
  ]);
  view = "send"; draw(msg);
  const mid = messengerId(settings.messenger);
  // Diretso sa Messenger ng shop, naka-type na ang order. Send na lang ang pipindutin ng buyer.
  cart = {}; saveCart(); updateBar();
  location.href = msgrLink(mid, msg);
});

// Pagpalit ng wika: i-render ulit ang lahat ng galing sa script
function applySettings() {
  $("shopName").textContent = settings.shop_name; document.title = settings.shop_name;
  if (settings.tagline) { delete $("tagline").dataset.i18n; $("tagline").textContent = settings.tagline; }
  $("note").textContent = settings.note || t("note18");
  // Footer links na pinili ng admin
  const fb = settings.show_facebook ? fbLink(settings.facebook) : "";
  const links = [
    ...(fb ? [`<a href="${esc(fb)}" target="_blank" rel="noopener" class="fb"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5H16.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 3.9v2.3H8v3h2.5V21h3z"/></svg>Facebook</a>`] : []),
    ...(settings.show_terms && settings.terms ? [`<button type="button" data-policy="terms">${t("termsLabel")}</button>`] : []),
    ...(settings.show_refund && settings.refund ? [`<button type="button" data-policy="refund">${t("refundLabel")}</button>`] : [])
  ];
  $("flinks").innerHTML = links.join(""); $("flinks").classList.toggle("hide", !links.length);
  renderAnnounce();
}
// Announcement: tumatakbong text (marquee). Dalawang kopya para tuloy-tuloy ang ikot.
function renderAnnounce() {
  const txt = settings.show_announcement ? String(settings.announcement || "").trim() : "";
  const bar = $("announce"), tr = $("annTrack");
  bar.classList.toggle("hide", !txt);
  if (!txt) { tr.innerHTML = ""; return; }
  tr.innerHTML = `<span>${esc(txt)}</span><span aria-hidden="true">${esc(txt)}</span>`;
  // Parehong bilis kahit mahaba o maikli ang text (~45px bawat segundo)
  requestAnimationFrame(() => { const w = tr.firstElementChild.offsetWidth; tr.style.animationDuration = Math.max(8, w / 45) + "s"; });
}
document.addEventListener("langchange", () => {
  if (!loaded) return;
  applySettings(); renderChips(); renderBrands(); renderGrid(); updateBar();
  if (!$("sheet").classList.contains("on")) return;
  if (view === "send" && lastOrder) viewArg = buildMessage(lastOrder.f, lastOrder.lines, lastOrder.code);
  draw();
});

// ---- Load
(async () => {
  if (!Store.live) $("demoNote").classList.remove("hide");
  try {
    [products, settings] = await Promise.all([Store.products(false), Store.settings()]);
  } catch (err) {
    $("grid").innerHTML = `<p class="empty">${t("loadFail")}</p>`; return;
  }
  loaded = true;
  applySettings(); cleanCart(); renderChips(); renderBrands(); renderGrid(); updateBar();
  // Admin lang: button papuntang admin sa header. Walang session ang buyer, kaya hindi ito lalabas sa kanila.
  try {
    const s = await Store.session();
    if (s && await Store.isAdmin()) $("adminBtn").classList.remove("hide");
  } catch {}
})();
}
