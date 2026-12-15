{
const $ = id => document.getElementById(id);
let items = [], editing = null, image = "", filter = "all", aq = "", flavors = [];
const toast = m => { const el = $("toast"); el.textContent = m; el.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove("on"), 1800); };
const byId = id => items.find(p => p.id === id);

// ---- List
// Kaunti: ≤5 piraso o ≤2 box. Ubos: wala nang mabibili sa lahat ng paraan.
const isLow = p => (hasRetail(p) && p.stock > 0 && p.stock <= 5) || (hasBox(p) && p.box_stock > 0 && p.box_stock <= 2);
const isOut = p => !canBuy(p);
function stepper(p, field, label) {
  return `<span class="mute sl">${label}</span>
    <div class="qty"><button data-st="-1" data-f="${field}" aria-label="${esc(t("lessStock", { x: p.name }))}">−</button><input class="stin" type="number" inputmode="numeric" min="0" step="1" enterkeyhint="done" data-f="${field}" value="${p[field]}" aria-label="${esc(t("typeStock", { x: p.name }))}"><button data-st="1" data-f="${field}" aria-label="${esc(t("moreStock", { x: p.name }))}">+</button></div>`;
}
function render() {
  $("sTotal").textContent = items.length;
  $("sLow").textContent = items.filter(p => !isOut(p) && isLow(p)).length;
  $("sOut").textContent = items.filter(isOut).length;
  $("cats").innerHTML = [...new Set(items.map(p => p.category))].map(c => `<option value="${esc(c)}">`).join("");
  $("brands").innerHTML = [...new Set(items.map(p => p.brand).filter(Boolean))].map(c => `<option value="${esc(c)}">`).join("");
  const q = aq.toLowerCase();
  const list = items.filter(p => (filter === "all" || (filter === "low" ? !isOut(p) && isLow(p) : isOut(p))) && (!q || (p.name + " " + (p.brand || "") + " " + p.category + " " + p.box_flavors.join(" ") + " " + flavorsOf(p).map(v => v.name).join(" ")).toLowerCase().includes(q)));
  $("list").innerHTML = list.length ? list.map(p => `
    <div class="item" data-id="${esc(p.id)}">
      <div class="t">${thumb(p)}</div>
      <div><h3>${esc(fullName(p))}</h3>
        <div class="meta">${p.brand ? `<b class="brandtag">${esc(p.brand)}</b> · ` : ""}${esc(p.category)}${hasRetail(p) ? ` · ${peso(p.price)}` : ""}${hasBox(p) ? ` · ${t("boxes")} ${peso(p.box_price)}` : ""}</div>
        ${hasFlv(p) ? `<div class="vchips">${flavorsOf(p).map(v => `<span class="${v.stock > 0 ? "" : "out"}">${esc(v.name)} <b>${v.stock}</b></span>`).join("")}</div>` : ""}
        ${hasBox(p) && p.box_flavors.length ? `<div class="meta">${esc(splitText(p.box_flavors))}</div>` : ""}
        ${isOut(p) ? `<span class="tag red">${t("sOut")}</span>` : isLow(p) ? `<span class="tag red">${t("tagLow")}</span>` : ""}
        ${p.active ? "" : `<span class="tag off">${t("tagHidden")}</span>`}</div>
      <div class="acts">
        <div class="steps2">
          ${hasRetail(p) ? (hasFlv(p) ? `<div class="st"><span class="mute sl">${t("pcs")}</span><span class="vsum"><b>${availOf(p, "r")}</b> ${t(isColor(p) ? "nClr" : "nFlv", { n: flavorsOf(p).length })}</span></div>`
            : `<div class="st">${stepper(p, "stock", t("pcs"))}</div>`) : ""}
          ${hasBox(p) ? `<div class="st">${stepper(p, "box_stock", t("boxes"))}</div>` : ""}
        </div>
        <button class="btn ghost edit" data-edit>${t("edit")}</button>
      </div>
    </div>`).join("") : `<p class="empty">${items.length ? t("noMatchShort") : t("noItems")}</p>`;
}
// ---- Sidebar
const TAB_KEY = { items: "tabItems", orders: "tabOrders", sales: "tabSales", settings: "tabSettings" };
function setTitle() { if (!$("app").classList.contains("hide")) $("secTitle").textContent = t(TAB_KEY[tab]); }
function openSide(on) {
  document.body.classList.toggle("side-on", on);
  $("menuBtn").setAttribute("aria-expanded", on);
  if (on) $("side").querySelector("[aria-pressed=true]")?.focus();
}
$("sideScrim").onclick = () => openSide(false);
document.addEventListener("keydown", e => { if (e.key === "Escape" && document.body.classList.contains("side-on")) openSide(false); });

// ---- Orders
let tab = "items", orders = [], ofilter = "new";
const when = d => new Date(d).toLocaleString(getLang() === "en" ? "en-PH" : "fil-PH", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
function renderOrders() {
  const n = orders.filter(o => o.status === "new").length;
  $("newCount").textContent = n; $("newCount").classList.toggle("hide", !n); $("menuDot").classList.toggle("hide", !n);
  document.querySelectorAll("#ofilt [data-cnt]").forEach(el => { el.textContent = orders.filter(o => o.status === el.dataset.cnt).length; });
  const list = orders.filter(o => o.status === ofilter);
  $("olist").innerHTML = list.length ? list.map(o => {
    const c = o.customer || {};
    return `<article class="order ${o.status}" data-oid="${esc(o.id)}">
      <header><b>#${esc(o.code)}</b><span class="mute">${when(o.created_at)}</span></header>
      <div class="who"><b>${esc(c.name)}</b> · <a href="tel:${esc(c.phone)}">${esc(c.phone)}</a><br>
        <span class="mute">${c.mode === "Pick-up" ? t("pickup") : t("delivery")}${c.address ? ` · ${esc(c.address)}` : ""} · ${c.pay === "GCash" ? "GCash" : t("cash")}</span>
        ${c.notes ? `<br><span class="mute">${t("notes")}: ${esc(c.notes)}</span>` : ""}</div>
      <ul>${(o.items || []).map(i => `<li><span>${i.qty} × ${esc(i.name)}${i.mode === "b" ? ` <span class="tagbox">${t("boxTag")}</span>` : ""}
        ${i.mode === "b" && i.flavors?.length ? `<small class="mute">${esc(splitText(i.flavors))}</small>` : ""}</span><b>${peso(i.price * i.qty)}</b></li>`).join("")}</ul>
      <div class="ot"><span>${t("total")}</span><b>${peso(o.total)}</b></div>
      <div class="oacts">${o.status === "new"
        ? `<button class="btn" data-os="confirmed">${t("oConfirm")}</button><button class="btn ghost" data-os="cancelled">${t("oCancel")}</button>`
        : o.status === "confirmed"
        ? `<span class="mute">${t("oStockOut")}</span><button class="btn ghost" data-os="cancelled" data-sure="0">${t("oCancelRestore")}</button>`
        : `<button class="btn ghost" data-os="new">${t("oReopen")}</button>`}</div>
    </article>`; }).join("") : `<p class="empty">${t(ofilter === "new" ? "oEmptyNew" : "oEmpty")}</p>`;
}
// ---- Benta at kita (galing sa mga Kumpirmadong order)
let period = 30;
function renderSales() {
  const box = $("salesBox"); if (!box) return;
  const since = period ? (() => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (period - 1)); return d.getTime(); })() : 0;
  const list = orders.filter(o => o.status === "confirmed" && new Date(o.updated_at || o.created_at).getTime() >= since);
  let rev = 0, cost = 0, revWithCost = 0, noCost = 0, pcs = 0, bxs = 0;
  const top = new Map();
  for (const o of list) for (const i of o.items || []) {
    const r = i.price * i.qty, has = +i.cost > 0, c = has ? i.cost * i.qty : 0;
    rev += r; if (has) { cost += c; revWithCost += r; } else noCost += i.qty;
    if (i.mode === "b") bxs += i.qty; else pcs += i.qty;
    const k = i.name + "|" + i.mode, row = top.get(k) || { name: i.name, mode: i.mode, qty: 0, rev: 0, profit: 0, noCost: 0 };
    row.qty += i.qty; row.rev += r; if (has) row.profit += r - c; else row.noCost += i.qty; top.set(k, row);
  }
  const profit = revWithCost - cost, pct = revWithCost > 0 ? Math.round(profit / revWithCost * 100) : 0;
  // Halaga ng natitirang stock ayon sa puhunan
  let stockVal = 0, stockNoCost = 0;
  for (const p of items) {
    if (hasRetail(p) && p.stock > 0) { if (p.cost > 0) stockVal += p.stock * p.cost; else stockNoCost++; }
    if (hasBox(p) && p.box_stock > 0) { if (p.box_cost > 0) stockVal += p.box_stock * p.box_cost; else stockNoCost++; }
  }
  const rows = [...top.values()].sort((a, b) => b.rev - a.rev).slice(0, 10);
  box.innerHTML = `
    <div class="kpis">
      <div class="kpi big"><span>${t("sRevenue")}</span><b>${peso(rev)}</b><small>${t("sOrders", { n: list.length })} · ${t("sSold", { p: pcs, b: bxs })}</small></div>
      <div class="kpi"><span>${t("sCost")}</span><b>${peso(cost)}</b></div>
      <div class="kpi ${profit < 0 ? "neg" : "pos"}"><span>${t("sProfit")}</span><b>${peso(profit)}</b><small>${revWithCost > 0 ? t("sMargin", { n: pct }) : "—"}</small></div>
    </div>
    ${noCost ? `<p class="warnline">${t("sNoCost", { n: noCost })}</p>` : ""}
    <h3 class="shead">${t("sTop")}</h3>
    ${rows.length ? `<ul class="toplist">${rows.map(r => `<li><div><b>${esc(r.name)}</b>${r.mode === "b" ? ` <span class="tagbox">${t("boxTag")}</span>` : ""}
        <small class="mute">${t("sQty", { n: r.qty })}</small></div>
        <div class="num"><b>${peso(r.rev)}</b><small class="${r.noCost === r.qty ? "mute" : r.profit < 0 ? "neg" : "pos"}">${r.noCost === r.qty ? t("sNoCostShort") : t("sProfitShort", { x: peso(r.profit) })}</small></div></li>`).join("")}</ul>`
      : `<p class="empty">${t("sEmpty")}</p>`}
    <div class="kpi wide"><span>${t("sStockVal")}</span><b>${peso(stockVal)}</b>${stockNoCost ? `<small>${t("sStockNoCost", { n: stockNoCost })}</small>` : ""}</div>
    <p class="mute shint">${t("sHint")}</p>`;
}
$("pfilt").addEventListener("change", e => { period = +e.target.value; renderSales(); });

async function loadOrders() {
  try { orders = await Store.orders(); renderOrders(); renderSales(); }
  catch (err) { $("olist").innerHTML = `<p class="empty">${t("oLoadFail")}</p>`; }
}
$("ofilt").addEventListener("change", e => { ofilter = e.target.value; renderOrders(); });
// Tingnan kung may bagong order kada 30 segundo habang bukas ang admin
setInterval(() => { if (!document.hidden && !$("app").classList.contains("hide")) loadOrders(); }, 30000);

async function load() {
  try { items = await Store.products(true); render(); renderSales(); }
  catch (e) { $("list").innerHTML = `<p class="empty">${esc(t("cantLoad", { e: e.message }))}</p>`; }
}

// Stock +/- : agad sa screen, sine-save pagkatapos ng sandaling tigil
const pend = {};
function bump(id, field, n) {
  const p = byId(id); p[field] = Math.max(0, p[field] + n); render();
  const k = id + field; clearTimeout(pend[k]);
  pend[k] = setTimeout(async () => {
    try { await Store.setStock(id, field, p[field]); toast(t("stockSaved")); } catch (e) { toast(t("notSaved", { e: e.message })); load(); }
  }, 700);
}

// Puwede ring i-type ang stock: ise-save pag pinindot ang Enter/Done o umalis sa field
function setTyped(el) {
  const id = el.closest(".item")?.dataset.id, p = byId(id); if (!p) return;
  const f = el.dataset.f, n = Math.max(0, parseInt(el.value, 10));
  if (!Number.isFinite(n)) { el.value = p[f]; return; }
  if (n === p[f]) { el.value = n; return; }
  bump(id, f, n - p[f]);
}
$("list").addEventListener("change", e => { if (e.target.classList.contains("stin")) setTyped(e.target); });
$("list").addEventListener("keydown", e => { if (e.target.classList.contains("stin") && e.key === "Enter") { e.preventDefault(); e.target.blur(); } });
$("list").addEventListener("focusin", e => { if (e.target.classList.contains("stin")) e.target.select(); });

// ---- Item sheet
function resizeImage(file) {
  return new Promise((ok, bad) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const max = 700, s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas"); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      ok(c.toDataURL("image/jpeg", .78));
    };
    img.onerror = () => bad(new Error(t("badPhoto")));
    img.src = url;
  });
}
function showPrev() { const f = $("itemForm"); $("prev").innerHTML = thumb({ name: f.elements.name.value, category: f.category.value, image }); }
function openItem(p) {
  editing = p || null; image = p?.image || "";
  const f = $("itemForm"); f.reset();
  f.elements.name.value = p?.name || ""; f.category.value = p?.category || ""; f.brand.value = p?.brand || ""; f.price.value = p?.price ?? ""; f.stock.value = p?.stock ?? "";
  f.description.value = p?.description || ""; f.active.checked = p ? p.active : true;
  f.sell.value = p?.sell || "retail"; f.box_price.value = p && hasBox(p) ? p.box_price : ""; f.box_stock.value = p && hasBox(p) ? p.box_stock : "";
  if (p && !hasRetail(p)) { f.price.value = ""; f.stock.value = ""; }
  f.cost.value = p?.cost > 0 ? p.cost : ""; f.box_cost.value = p?.box_cost > 0 ? p.box_cost : "";
  flavors = [...(p?.box_flavors || [])]; $("flvIn").value = ""; drawFlavors();
  $("varList").innerHTML = ""; for (const v of (p ? flavorsOf(p) : [])) addVarRow(v.name, v.stock);
  syncKind(); syncMode(); drawMargin();
  $("sheetT").textContent = p ? t("editItemT") : t("newItemT");
  $("delItem").classList.toggle("hide", !p); $("delItem").textContent = t("del"); delete $("delItem").dataset.sure;
  $("itemErr").textContent = ""; showPrev();
  $("sheet").classList.add("on"); $("scrim").classList.add("on");
}
// Ipakita lang ang fields ng napiling paraan ng pagbenta
function syncMode() {
  const m = $("itemForm").sell.value;
  $("retailF").classList.toggle("hide", m === "box");
  $("boxF").classList.toggle("hide", m === "retail");
  syncBoxAuto();
}
// Kapag Pareho at may mga flavor sa tingi: iyon na rin ang laman ng box (pantay ang hatian)
const boxAuto = () => $("itemForm").sell.value === "both" && readVars().length > 0;
const autoFlavors = () => readVars().map(v => v.name).slice(0, BOX_QTY);
function syncBoxAuto() {
  const on = boxAuto();
  $("flvMan").classList.toggle("hide", on); $("boxAuto").classList.toggle("hide", !on);
  if (on) { const a = autoFlavors(); $("boxAuto").textContent = t("boxAuto", { n: a.length }) + (readVars().length > BOX_QTY ? " " + t("boxAutoMax") : ""); $("flvSplit").textContent = t("splitPreview", { x: splitText(a) }); }
  else $("flvSplit").textContent = flavors.length ? t("splitPreview", { x: splitText(flavors) }) : "";
}
// May key na pinindot sa flavor field na hindi naging letra (Enter sa ilang phone keyboard)
let keyAt = 0;
const justEnter = () => Date.now() - keyAt < 400;
for (const el of [$("flvIn"), $("varList")]) {
  el.addEventListener("keydown", e => { keyAt = (e.key === "Enter" || e.keyCode === 13 || e.keyCode === 229) ? Date.now() : 0; });
  el.addEventListener("input", () => { keyAt = 0; });
}

// ---- Flavors ng retail: bawat flavor may sariling stock
function addVarRow(name = "", stock = "", focus = false) {
  const r = document.createElement("div"); r.className = "vrow";
  r.innerHTML = `<input class="vn" placeholder="${esc(t(isColorCat($("itemForm").category.value) ? "varNamePhC" : "varNamePh"))}" aria-label="${esc(t("varName"))}" autocomplete="off" autocapitalize="words" enterkeyhint="next" maxlength="60">
    <input class="vs" type="number" inputmode="numeric" min="0" step="1" placeholder="${esc(t("stockShort"))}" aria-label="${esc(t("varStock"))}" enterkeyhint="next">
    <button type="button" class="vx" aria-label="${esc(t("removeVar"))}">×</button>`;
  r.querySelector(".vn").value = name; r.querySelector(".vs").value = stock === "" ? "" : stock;
  $("varList").append(r); if (focus) r.querySelector(".vn").focus();
  return r;
}
const readVars = () => cleanVariants([...$("varList").querySelectorAll(".vrow")].map(r => ({ name: r.querySelector(".vn").value, stock: r.querySelector(".vs").value })));
function syncVars() {
  const vs = readVars(), on = vs.length > 0;
  $("stockLbl").classList.toggle("hide", on);
  $("varTotal").textContent = on ? t(isColorCat($("itemForm").category.value) ? "varTotalC" : "varTotal", { n: vs.reduce((a, v) => a + v.stock, 0), k: vs.length }) : "";
  syncBoxAuto();
}
// Puwedeng mag-paste ng maraming linya: "Mango Ice 10" (pangalan at stock bawat linya)
function pasteVars(text, row) {
  const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean); if (lines.length < 2) return false;
  row.remove();
  for (const l of lines) { const m = l.match(/^(.*?)[\s,:=\-]+(\d+)$/); addVarRow(m ? m[1] : l, m ? m[2] : ""); }
  syncVars(); return true;
}
// Battery/device: "Mga kulay" ang tawag; iba pa: "Mga flavor"
function syncKind() {
  const c = isColorCat($("itemForm").category.value);
  for (const [sel, k] of [["#varsHeadT", "varsHead"], ["#varsHintT", "varsHint"], ["#addVar", "addVar"]]) { const el = document.querySelector(sel); el.dataset.i18n = k + (c ? "C" : ""); el.textContent = t(el.dataset.i18n); }
  $("varList").querySelectorAll(".vn").forEach(i => i.placeholder = t(c ? "varNamePhC" : "varNamePh"));
  syncVars();
}
$("itemForm").category.addEventListener("input", syncKind);
$("addVar").onclick = () => { addVarRow("", "", true); syncVars(); };
$("varList").addEventListener("click", e => { const x = e.target.closest(".vx"); if (x) { x.closest(".vrow").remove(); syncVars(); } });
$("varList").addEventListener("input", syncVars);
$("varList").addEventListener("paste", e => {
  if (!e.target.classList.contains("vn")) return;
  const text = e.clipboardData?.getData("text") || "";
  if (pasteVars(text, e.target.closest(".vrow"))) e.preventDefault();
});
$("varList").addEventListener("keydown", e => {
  if (e.key !== "Enter") return; e.preventDefault(); varNext(e.target);
});
// Enter sa pangalan → stock; Enter sa stock → bagong flavor
function varNext(el) {
  const row = el.closest(".vrow"); if (!row) return;
  if (el.classList.contains("vn")) row.querySelector(".vs").focus();
  else { const nx = row.nextElementSibling; nx ? nx.querySelector(".vn").focus() : (addVarRow("", "", true), syncVars()); }
}

// Flavor chips
function drawFlavors() {
  const wrap = $("flv"), input = $("flvIn");
  wrap.querySelectorAll(".chipf").forEach(c => c.remove());
  flavors.forEach((f, i) => {
    const c = document.createElement("span"); c.className = "chipf";
    c.textContent = f;
    const x = document.createElement("button"); x.type = "button"; x.dataset.rmf = i; x.textContent = "×"; x.setAttribute("aria-label", t("removeFlavor", { x: f }));
    c.append(x); wrap.insertBefore(c, input);
  });
  syncBoxAuto();
}
function addFlavor() {
  const parts = $("flvIn").value.split(",").map(s => s.trim()).filter(Boolean);
  for (const v of parts) {
    if (flavors.length >= BOX_QTY) { $("itemErr").textContent = t("eMaxFlavors"); break; }
    if (!flavors.some(f => f.toLowerCase() === v.toLowerCase())) flavors.push(v);
  }
  $("flvIn").value = ""; drawFlavors();
}
const closeSheet = () => { $("sheet").classList.remove("on"); $("scrim").classList.remove("on"); };

// ---- Events
document.addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return;
  const row = b.closest(".item");
  if (row && b.dataset.st) bump(row.dataset.id, b.dataset.f, +b.dataset.st);
  else if (b.dataset.rmf !== undefined) { flavors.splice(+b.dataset.rmf, 1); drawFlavors(); }
  else if (row && "edit" in b.dataset) openItem(byId(row.dataset.id));
  else if (b.id === "menuBtn") openSide(!document.body.classList.contains("side-on"));
  else if (b.dataset.tab) {
    tab = b.dataset.tab;
    document.querySelectorAll("[data-tab]").forEach(t => { t.setAttribute("aria-pressed", t === b); t.toggleAttribute("aria-current", t === b); });
    setTitle(); openSide(false); window.scrollTo(0, 0);
    for (const k of ["items", "orders", "sales", "settings"]) $("tab-" + k).classList.toggle("hide", tab !== k);
    $("addBtn").classList.toggle("hide", tab !== "items");
    if (tab === "orders") loadOrders(); else if (tab === "items") load(); else if (tab === "sales") { loadOrders(); load(); }
  }
  else if (b.dataset.os) {
    const card = b.closest(".order"), id = card.dataset.oid, st = b.dataset.os;
    // Tap ulit para sigurado sa pag-cancel ng kumpirmadong order (ibabalik ang stock)
    if (b.dataset.sure === "0") { b.dataset.sure = "1"; b.textContent = t("oSure"); return; }
    card.querySelectorAll("button").forEach(x => x.disabled = true);
    try {
      await Store.setOrderStatus(id, st);
      toast(st === "confirmed" ? t("oDoneConfirm") : st === "cancelled" ? t("oDoneCancel") : t("oDoneReopen"));
      await Promise.all([loadOrders(), load()]);
    } catch (err) { toast(err.message); card.querySelectorAll("button").forEach(x => x.disabled = false); }
  }
  else if (b.id === "addBtn") openItem(null);
  else if (b.id === "closeSheet") closeSheet();
  else if (b.id === "delItem") {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = t("delSure"); return; }
    try { await Store.deleteProduct(editing.id); closeSheet(); toast(t("deleted")); load(); }
    catch (err) { $("itemErr").textContent = err.message; }
  }
  else if (b.id === "logout") { await Store.logout(); location.reload(); }
});
$("scrim").onclick = closeSheet;
document.addEventListener("keydown", e => { if (e.key === "Escape") closeSheet(); });
// Pagkatapos mag-save: dalhin sa item na idinagdag o binago, at i-highlight para makita ang resulta.
function showItem(id) {
  if (!id) return;
  const find = () => $("list").querySelector(`[data-id="${CSS.escape(id)}"]`);
  // Kung natatago dahil sa search o filter, ibalik sa "Lahat" para makita
  if (!find()) { aq = ""; $("aq").value = ""; filter = "all"; document.querySelector('#filt input[value="all"]').checked = true; render(); }
  const el = find(); if (!el) return;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  setTimeout(() => {
    el.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
    el.classList.remove("justsaved"); void el.offsetWidth; el.classList.add("justsaved");
    setTimeout(() => el.classList.remove("justsaved"), 2600);
  }, 320); // hintayin munang magsara ang form
}
$("aq").addEventListener("input", e => { aq = e.target.value.trim(); render(); });
$("filt").addEventListener("change", e => { filter = e.target.value; render(); });
$("itemForm").elements.name.addEventListener("input", () => { if (!image) showPrev(); });
$("itemForm").addEventListener("change", e => { if (e.target.name === "sell") syncMode(); });
$("flvIn").addEventListener("keydown", e => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addFlavor(); } else if (e.key === "Backspace" && !e.target.value && flavors.length) { flavors.pop(); drawFlavors(); } });
$("flvIn").addEventListener("blur", addFlavor);
// Sa ilang phone keyboard, hindi napapadala ang Enter o comma bilang key, kaya binabantayan din ang mismong text
$("flvIn").addEventListener("input", e => { if (/[,\n]/.test(e.target.value)) addFlavor(); });
$("addFlv").addEventListener("click", () => { addFlavor(); $("flvIn").focus(); });
$("flv").addEventListener("click", e => { if (e.target === $("flv")) $("flvIn").focus(); });
$("itemForm").file.addEventListener("change", async e => {
  const file = e.target.files[0]; if (!file) return;
  try { image = await resizeImage(file); showPrev(); } catch (err) { $("itemErr").textContent = err.message; }
});

// Kita bawat piraso/box habang nagta-type
function drawMargin() {
  const f = $("itemForm");
  for (const [pf, cf, el, per] of [["price", "cost", "mR", "perPc"], ["box_price", "box_cost", "mB", "perBox"]]) {
    const pr = +f[pf].value, c = +f[cf].value;
    $(el).textContent = f[cf].value !== "" && f[pf].value !== "" ? t("marginLine", { x: peso(pr - c), per: t(per), pct: pr > 0 ? Math.round((pr - c) / pr * 100) : 0 }) : "";
    $(el).classList.toggle("neg", pr - c < 0);
  }
}
$("itemForm").addEventListener("input", e => { if (["price", "cost", "box_price", "box_cost"].includes(e.target.name)) drawMargin(); });

$("itemForm").addEventListener("submit", async e => {
  e.preventDefault();
  // Pinindot ang Enter/Go habang nagta-type ng flavor: idagdag lang ang flavor, huwag munang i-save
  // Enter/Go sa keyboard habang nasa flavor field: lumipat lang, huwag munang i-save.
  // (Kapag pinindot ang I-save mismo, walang kakapindot na key, kaya tuloy ang pag-save.)
  if (justEnter()) {
    if (document.activeElement === $("flvIn")) { if ($("flvIn").value.trim()) { addFlavor(); return; } }
    else if ($("varList").contains(document.activeElement)) { varNext(document.activeElement); return; }
  }
  if (!boxAuto()) addFlavor();
  const f = e.target, sell = f.sell.value, r = sell !== "box", bx = sell !== "retail";
  const v = { name: f.elements.name.value.trim(), brand: f.brand.value.trim(), category: f.category.value.trim(), sell,
    price: r ? f.price.value : 0, stock: r ? f.stock.value : 0,
    box_price: bx ? f.box_price.value : 0, box_stock: bx ? f.box_stock.value : 0, box_flavors: !bx ? [] : boxAuto() ? autoFlavors() : flavors,
    cost: r ? f.cost.value : 0, box_cost: bx ? f.box_cost.value : 0, variants: r ? readVars() : [] };
  const hasV = v.variants.length > 0; if (hasV) v.stock = v.variants.reduce((a, x) => a + x.stock, 0);
  const bad = x => x === "" || +x < 0;
  const err = !v.brand && !v.name ? t("eName") : !v.category ? t("eCat")
    : r && bad(v.price) ? t("ePrice") : r && !hasV && bad(v.stock) ? t("eStock")
    : bx && bad(v.box_price) ? t("eBoxPrice") : bx && bad(v.box_stock) ? t("eBoxStock")
    : bx && !v.box_flavors.length ? t("eFlavors") : +v.cost < 0 || +v.box_cost < 0 ? t("eCost") : "";
  $("itemErr").textContent = err; if (err) return;
  const btn = $("saveItem"); btn.disabled = true; btn.textContent = t("saving");
  try {
    const savedId = await Store.saveProduct({ ...v, id: editing?.id, description: f.description.value.trim(), image, active: f.active.checked });
    const wasEdit = !!editing;
    closeSheet(); toast(wasEdit ? t("updated") : t("addedItem"));
    await load(); showItem(savedId);
  } catch (x) { $("itemErr").textContent = t("notSaved", { e: x.message }); }
  btn.disabled = false; btn.textContent = t("save");
});

$("setForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target, s = Object.fromEntries(new FormData(f)); for (const k in s) s[k] = String(s[k]).trim();
  for (const k of ["show_terms", "show_refund", "show_facebook", "show_announcement"]) s[k] = f[k].checked;
  s.messenger = messengerId(s.messenger);
  if (!s.shop_name) { toast(t("needShopName")); return; }
  if (!checkMsgr(s.messenger, $("setTest"), f.messenger)) return;
  // Footer: hindi puwedeng i-on ang blangko, at dapat Facebook link talaga
  const fe = $("footErr"); fe.textContent = "";
  const fb = fbLink(s.facebook);
  if (s.show_announcement && !s.announcement) { toast(t("annEmpty")); f.announcement.focus(); return; }
  const ferr = fb === null ? t("fbInvalid") : s.show_facebook && !fb ? t("fbEmpty")
    : s.show_terms && !s.terms ? t("termsEmpty") : s.show_refund && !s.refund ? t("refundEmpty") : "";
  if (ferr) { fe.textContent = ferr; toast(ferr); return; }
  s.facebook = fb; f.facebook.value = fb;
  try { await Store.saveSettings(s); e.target.messenger.value = s.messenger; testLink(s.messenger); toast(t("settingsSaved")); }
  catch (x) { toast(t("notSaved", { e: x.message })); }
});
// Required ang Messenger: walang ma-save kung blangko o mali ang link
function checkMsgr(m, el, input) {
  const err = !m ? t("msgrRequired") : !validMsgr(m) ? t("msgrInvalid") : "";
  if (err) { el.textContent = err; el.classList.add("err"); input.focus(); toast(err); }
  return !err;
}
let lastMsgr = "";
function testLink(m) {
  lastMsgr = m;
  $("msgrIn").value = m; $("setForm").messenger.value = m;
  $("msgrForm").classList.toggle("missing", !m);
  for (const el of [$("setTest"), $("msgrInfo")]) linkInfo(el, m);
}
function linkInfo(el, m) {
  el.classList.remove("err");
  el.textContent = m ? t("ordersTo") : t("noMsgrAdmin");
  if (m) { const a = document.createElement("a"); a.href = "https://m.me/" + encodeURIComponent(m); a.target = "_blank"; a.rel = "noopener"; a.textContent = "m.me/" + m + " " + t("testLink"); el.append(a); }
}

// Messenger sa itaas ng Inventory: dito pupunta ang lahat ng order
$("msgrForm").addEventListener("submit", async e => {
  e.preventDefault();
  const m = messengerId($("msgrIn").value);
  if (!checkMsgr(m, $("msgrInfo"), $("msgrIn"))) return;
  try { const s = await Store.settings(); await Store.saveSettings({ ...s, messenger: m }); testLink(m); toast(t("settingsSaved")); }
  catch (x) { toast(t("notSaved", { e: x.message })); }
});

$("loginForm").addEventListener("submit", async e => {
  e.preventDefault();
  const f = e.target; $("loginErr").textContent = "";
  try { await Store.login(f.email.value.trim(), f.password.value); }
  catch (x) { $("loginErr").textContent = t("loginErr"); return; }
  // Naka-login na, pero admin ba talaga?
  if (await Store.isAdmin().catch(() => false)) start();
  else { await Store.logout(); f.reset(); $("loginErr").textContent = t("notAdmin"); }
});
let lockKey = "";
function lock(key) {
  lockKey = key;
  $("loginForm").classList.add("hide"); $("app").classList.add("hide"); $("addBtn").classList.add("hide");
  $("locked").classList.remove("hide"); $("lockedText").textContent = t(key);
}

async function start() {
  $("loginForm").classList.add("hide"); $("app").classList.remove("hide"); $("addBtn").classList.remove("hide");
  // Ipakita ang sidebar at menu kapag admin na
  document.body.classList.add("app-on"); $("side").classList.remove("hide"); $("menuBtn").classList.remove("hide");
  delete $("secTitle").dataset.i18n; setTitle();
  if (!Store.live) $("demoNote").classList.remove("hide"); else $("logout").classList.remove("hide");
  load(); loadOrders();
  try {
    const s = await Store.settings(), f = $("setForm");
    $("sideShop").textContent = s.shop_name || "Vape Shop";
    for (const k of ["shop_name", "messenger", "tagline", "note", "terms", "refund", "facebook", "announcement"]) f[k].value = s[k] || "";
    for (const k of ["show_terms", "show_refund", "show_facebook", "show_announcement"]) f[k].checked = !!s[k];
    testLink(s.messenger);
  } catch {}
}
document.addEventListener("langchange", () => {
  render(); renderOrders(); renderSales(); drawMargin(); setTitle(); testLink(lastMsgr); drawFlavors(); if (lockKey) $("lockedText").textContent = t(lockKey);
  if ($("sheet").classList.contains("on")) { $("sheetT").textContent = editing ? t("editItemT") : t("newItemT"); if (!$("delItem").dataset.sure) $("delItem").textContent = t("del"); }
});
// Walang makikita sa admin hangga't hindi napapatunayang admin
(async () => {
  if (!Store.live) { if (Store.demoAdminAllowed()) start(); else lock("demoLocked"); return; }
  const s = await Store.session().catch(() => null);
  if (s && await Store.isAdmin().catch(() => false)) start();
  else { if (s) await Store.logout(); $("loginForm").classList.remove("hide"); }
})();
}
