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
    <div class="qty"><button data-st="-1" data-f="${field}" aria-label="${esc(t("lessStock", { x: p.name }))}">−</button><span>${p[field]}</span><button data-st="1" data-f="${field}" aria-label="${esc(t("moreStock", { x: p.name }))}">+</button></div>`;
}
function render() {
  $("sTotal").textContent = items.length;
  $("sLow").textContent = items.filter(p => !isOut(p) && isLow(p)).length;
  $("sOut").textContent = items.filter(isOut).length;
  $("cats").innerHTML = [...new Set(items.map(p => p.category))].map(c => `<option value="${esc(c)}">`).join("");
  const q = aq.toLowerCase();
  const list = items.filter(p => (filter === "all" || (filter === "low" ? !isOut(p) && isLow(p) : isOut(p))) && (!q || (p.name + " " + p.category + " " + p.box_flavors.join(" ")).toLowerCase().includes(q)));
  $("list").innerHTML = list.length ? list.map(p => `
    <div class="item" data-id="${esc(p.id)}">
      <div class="t">${thumb(p)}</div>
      <div><h3>${esc(p.name)}</h3>
        <div class="meta">${esc(p.category)}${hasRetail(p) ? ` · ${peso(p.price)}` : ""}${hasBox(p) ? ` · ${t("boxes")} ${peso(p.box_price)}` : ""}</div>
        ${hasBox(p) && p.box_flavors.length ? `<div class="meta">${esc(splitText(p.box_flavors))}</div>` : ""}
        ${isOut(p) ? `<span class="tag red">${t("sOut")}</span>` : isLow(p) ? `<span class="tag red">${t("tagLow")}</span>` : ""}
        ${p.active ? "" : `<span class="tag off">${t("tagHidden")}</span>`}</div>
      <div class="acts">
        <div class="steps2">
          ${hasRetail(p) ? `<div class="st">${stepper(p, "stock", t("pcs"))}</div>` : ""}
          ${hasBox(p) ? `<div class="st">${stepper(p, "box_stock", t("boxes"))}</div>` : ""}
        </div>
        <button class="btn ghost edit" data-edit>${t("edit")}</button>
      </div>
    </div>`).join("") : `<p class="empty">${items.length ? t("noMatchShort") : t("noItems")}</p>`;
}
async function load() {
  try { items = await Store.products(true); render(); }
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
function showPrev() { $("prev").innerHTML = thumb({ name: $("itemForm").elements.name.value || "?", image }); }
function openItem(p) {
  editing = p || null; image = p?.image || "";
  const f = $("itemForm"); f.reset();
  f.elements.name.value = p?.name || ""; f.category.value = p?.category || ""; f.price.value = p?.price ?? ""; f.stock.value = p?.stock ?? "";
  f.description.value = p?.description || ""; f.active.checked = p ? p.active : true;
  f.sell.value = p?.sell || "retail"; f.box_price.value = p && hasBox(p) ? p.box_price : ""; f.box_stock.value = p && hasBox(p) ? p.box_stock : "";
  if (p && !hasRetail(p)) { f.price.value = ""; f.stock.value = ""; }
  flavors = [...(p?.box_flavors || [])]; $("flvIn").value = ""; drawFlavors(); syncMode();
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
  $("flvSplit").textContent = flavors.length ? t("splitPreview", { x: splitText(flavors) }) : "";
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
  else if (b.dataset.tab) {
    document.querySelectorAll("[data-tab]").forEach(t => t.setAttribute("aria-pressed", t === b));
    $("tab-items").classList.toggle("hide", b.dataset.tab !== "items");
    $("tab-settings").classList.toggle("hide", b.dataset.tab !== "settings");
    $("addBtn").classList.toggle("hide", b.dataset.tab !== "items");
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
$("aq").addEventListener("input", e => { aq = e.target.value.trim(); render(); });
$("filt").addEventListener("change", e => { filter = e.target.value; render(); });
$("itemForm").elements.name.addEventListener("input", () => { if (!image) showPrev(); });
$("itemForm").addEventListener("change", e => { if (e.target.name === "sell") syncMode(); });
$("flvIn").addEventListener("keydown", e => { if (e.key === "Enter" || e.key === ",") { e.preventDefault(); addFlavor(); } else if (e.key === "Backspace" && !e.target.value && flavors.length) { flavors.pop(); drawFlavors(); } });
$("flvIn").addEventListener("blur", addFlavor);
$("flv").addEventListener("click", e => { if (e.target === $("flv")) $("flvIn").focus(); });
$("itemForm").file.addEventListener("change", async e => {
  const file = e.target.files[0]; if (!file) return;
  try { image = await resizeImage(file); showPrev(); } catch (err) { $("itemErr").textContent = err.message; }
});

$("itemForm").addEventListener("submit", async e => {
  e.preventDefault();
  addFlavor();
  const f = e.target, sell = f.sell.value, r = sell !== "box", bx = sell !== "retail";
  const v = { name: f.elements.name.value.trim(), category: f.category.value.trim(), sell,
    price: r ? f.price.value : 0, stock: r ? f.stock.value : 0,
    box_price: bx ? f.box_price.value : 0, box_stock: bx ? f.box_stock.value : 0, box_flavors: bx ? flavors : [] };
  const bad = x => x === "" || +x < 0;
  const err = !v.name ? t("eName") : !v.category ? t("eCat")
    : r && bad(v.price) ? t("ePrice") : r && bad(v.stock) ? t("eStock")
    : bx && bad(v.box_price) ? t("eBoxPrice") : bx && bad(v.box_stock) ? t("eBoxStock")
    : bx && !flavors.length ? t("eFlavors") : "";
  $("itemErr").textContent = err; if (err) return;
  const btn = $("saveItem"); btn.disabled = true; btn.textContent = t("saving");
  try {
    await Store.saveProduct({ ...v, id: editing?.id, description: f.description.value.trim(), image, active: f.active.checked });
    closeSheet(); toast(editing ? t("updated") : t("addedItem")); load();
  } catch (x) { $("itemErr").textContent = t("notSaved", { e: x.message }); }
  btn.disabled = false; btn.textContent = t("save");
});

$("setForm").addEventListener("submit", async e => {
  e.preventDefault();
  const s = Object.fromEntries(new FormData(e.target)); for (const k in s) s[k] = String(s[k]).trim();
  s.messenger = messengerId(s.messenger);
  if (!s.shop_name) { toast(t("needShopName")); return; }
  if (!checkMsgr(s.messenger, $("setTest"), e.target.messenger)) return;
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
  if (!Store.live) $("demoNote").classList.remove("hide"); else $("logout").classList.remove("hide");
  load();
  try {
    const s = await Store.settings(), f = $("setForm");
    for (const k of ["shop_name", "messenger", "tagline", "note"]) f[k].value = s[k] || "";
    testLink(s.messenger);
  } catch {}
}
document.addEventListener("langchange", () => {
  render(); testLink(lastMsgr); drawFlavors(); if (lockKey) $("lockedText").textContent = t(lockKey);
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
