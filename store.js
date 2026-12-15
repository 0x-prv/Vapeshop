// Data layer: Supabase kapag may config, kung wala ay demo (localStorage)
(() => {
  const C = window.SHOP_CONFIG || {};
  const BOX_QTY = 10; // laman ng isang box
  window.BOX_QTY = BOX_QTY;
  const live = !!(C.supabaseUrl && C.supabaseKey && window.supabase);
  const sb = live ? window.supabase.createClient(C.supabaseUrl, C.supabaseKey) : null;

  const SEED = [
    ["Mango Ice 30ml", "E-liquid", 350, 12, "Matamis na mangga na may lamig. 30ml, 50mg salt nic."],
    ["Grape Frost 30ml", "E-liquid", 350, 3, "Ubas na may menthol. 30ml, 35mg salt nic."],
    ["Lychee 6000 Puffs", "Disposable", 450, 20, "Disposable, rechargeable, 6000 puffs.", { sell: "both", box_price: 4200, box_stock: 4, box_flavors: ["Lychee", "Mango Ice", "Grape", "Strawberry"] }],
    ["Disposable 6000 Assorted", "Disposable", 0, 0, "Box ng 10 disposable, halo-halong flavor.", { sell: "box", box_price: 3900, box_stock: 2, box_flavors: ["Blue Razz", "Watermelon", "Mint"] }],
    ["Strawberry Milk 6000", "Disposable", 450, 0, "Creamy na strawberry. 6000 puffs."],
    ["Mini Pod Kit", "Device", 990, 5, "Magaan na pod kit, 800mAh, type-C charging."],
    ["Replacement Pod 2pcs", "Pods", 220, 15, "Pang-Mini Pod Kit, 0.8Ω, 2 piraso bawat pack."],
    ["Tobacco Classic 30ml", "E-liquid", 320, 8, "Klasikong tobacco na lasa. 30ml."],
    ["Lanyard at Case", "Accessories", 150, 25, "Pang-sabit at protective case para sa pod."]
  ];
  const DEF_SET = { shop_name: "Usok Vape Shop", messenger: "", tagline: "", note: "", terms: "", refund: "", facebook: "", show_terms: false, show_refund: false, show_facebook: false, announcement: "", show_announcement: false };

  const ls = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };
  const demoProducts = () => {
    let p = ls.get("vs_products", null);
    if (!p) {
      p = SEED.map((s, i) => ({ id: "d" + i, name: s[0], brand: "", category: s[1], price: s[2], stock: s[3], description: s[4], image: "", active: true, sell: "retail", box_price: 0, box_stock: 0, box_flavors: [], variants: [], ...(s[5] || {}), created_at: new Date(Date.now() - i * 1000).toISOString() }));
      ls.set("vs_products", p);
    }
    return p;
  };
  const err = e => { if (e) throw new Error(e.message || String(e)); };
  // Para sa lumang rows na wala pang box fields
  const norm = p => ({ ...p, sell: p.sell || "retail", box_price: +p.box_price || 0, box_stock: p.box_stock | 0, box_flavors: Array.isArray(p.box_flavors) ? p.box_flavors : [] });

  window.Store = {
    live,
    async products(includeHidden) {
      if (!live) return demoProducts().filter(p => includeHidden || p.active).map(norm);
      let q = sb.from("products").select("*").order("created_at", { ascending: false });
      if (!includeHidden) q = q.eq("active", true);
      const { data, error } = await q; err(error);
      const list = (data || []).map(norm);
      // Admin: isama ang puhunan (hiwalay na table, admin lang ang nakakabasa)
      if (includeHidden) {
        const { data: costs } = await sb.from("product_costs").select("*");
        const m = new Map((costs || []).map(c => [c.product_id, c]));
        for (const p of list) { const c = m.get(p.id); p.cost = c ? +c.cost : 0; p.box_cost = c ? +c.box_cost : 0; }
      }
      return list;
    },
    async saveProduct(p) {
      const sell = ["retail", "box", "both"].includes(p.sell) ? p.sell : "retail";
      const row = { name: p.name, brand: (p.brand || "").trim().slice(0, 40), category: p.category, price: +p.price || 0, stock: Math.max(0, parseInt(p.stock) || 0), description: p.description || "", image: p.image || "", active: !!p.active,
        sell, box_price: +p.box_price || 0, box_stock: Math.max(0, parseInt(p.box_stock) || 0), box_flavors: (p.box_flavors || []).map(String).filter(Boolean).slice(0, BOX_QTY),
        variants: sell === "box" ? [] : cleanVariants(p.variants) };
      // May mga flavor: ang stock ay kabuuan ng lahat ng flavor
      if (row.variants.length) row.stock = row.variants.reduce((a, v) => a + v.stock, 0);
      const cost = Math.max(0, +p.cost || 0), box_cost = Math.max(0, +p.box_cost || 0);
      if (!live) {
        const all = demoProducts();
        const nid = p.id || "d" + Date.now();
        if (p.id) Object.assign(all.find(x => x.id === p.id), row, { cost, box_cost });
        else all.unshift({ ...row, cost, box_cost, id: nid, created_at: new Date().toISOString() });
        ls.set("vs_products", all); return nid;
      }
      let id = p.id;
      if (id) { const { error } = await sb.from("products").update(row).eq("id", id); err(error); }
      else { const { data, error } = await sb.from("products").insert(row).select("id").single(); err(error); id = data.id; }
      const { error: ce } = await sb.from("product_costs").upsert({ product_id: id, cost, box_cost, updated_at: new Date().toISOString() });
      err(ce);
      return id;
    },
    // field: "stock" (piraso) o "box_stock" (box)
    async setStock(id, field, value) {
      if (!["stock", "box_stock"].includes(field)) throw new Error("bad field");
      value = Math.max(0, value);
      if (!live) { const all = demoProducts(); all.find(x => x.id === id)[field] = value; ls.set("vs_products", all); return; }
      const { error } = await sb.from("products").update({ [field]: value }).eq("id", id); err(error);
    },
    async deleteProduct(id) {
      if (!live) { ls.set("vs_products", demoProducts().filter(x => x.id !== id)); return; }
      const { error } = await sb.from("products").delete().eq("id", id); err(error);
    },
    async settings() {
      if (!live) return { ...DEF_SET, ...ls.get("vs_settings", {}) };
      const { data, error } = await sb.from("settings").select("*").eq("id", 1).maybeSingle(); err(error);
      return { ...DEF_SET, ...(data || {}) };
    },
    async saveSettings(s) {
      const row = { shop_name: s.shop_name, messenger: s.messenger, tagline: s.tagline, note: s.note,
        terms: String(s.terms || "").slice(0, 20000), refund: String(s.refund || "").slice(0, 20000), facebook: s.facebook || "",
        show_terms: !!s.show_terms, show_refund: !!s.show_refund, show_facebook: !!s.show_facebook,
        announcement: String(s.announcement || "").replace(/\s+/g, " ").trim().slice(0, 200), show_announcement: !!s.show_announcement };
      if (!live) { ls.set("vs_settings", row); return; }
      const { error } = await sb.from("settings").upsert({ id: 1, ...row }); err(error);
    },
    // ---- Orders
    // items: [{id, mode: "r"|"b", qty}]. Sa Supabase, ang presyo ay kinukuha ng database.
    async placeOrder(code, customer, items) {
      if (!live) {
        const prods = demoProducts(), out = [];
        for (const it of items) {
          const p = prods.find(x => x.id === it.id); if (!p) continue;
          const m = it.mode === "b" ? "b" : "r";
          let flavor = null;
          if (m === "r" && hasFlv(p)) { flavor = String(it.flavor || ""); if (!flavorsOf(p).some(v => v.name === flavor)) continue; }
          const nm = fullName(p) + (flavor ? " - " + flavor : "");
          out.push({ id: p.id, name: nm, mode: m, qty: it.qty, price: m === "b" ? p.box_price : p.price, flavor, flavors: m === "b" ? (p.box_flavors || []) : [] });
        }
        const all = ls.get("vs_orders", []);
        all.unshift({ id: "o" + Date.now() + Math.random().toString(36).slice(2, 6), code, status: "new", customer, items: out, total: out.reduce((a, i) => a + i.price * i.qty, 0), created_at: new Date().toISOString() });
        ls.set("vs_orders", all.slice(0, 2000)); return code;
      }
      const { data, error } = await sb.rpc("place_order", { p_code: code, p_customer: customer, p_items: items }); err(error); return data;
    },
    async orders() {
      if (!live) return ls.get("vs_orders", []);
      const { data, error } = await sb.from("orders").select("*").order("created_at", { ascending: false }).limit(2000); err(error); return data || [];
    },
    // new → confirmed: bawas stock. confirmed → cancelled/new: ibalik ang stock.
    async setOrderStatus(id, status) {
      if (!live) {
        const all = ls.get("vs_orders", []), o = all.find(x => x.id === id); if (!o || o.status === status) return;
        const sign = status === "confirmed" ? -1 : o.status === "confirmed" ? 1 : 0;
        if (sign) {
          const prods = demoProducts();
          for (const it of o.items) { const p = prods.find(x => x.id === it.id); if (!p) continue; const f = it.mode === "b" ? "box_stock" : "stock"; p[f] = Math.max(0, (p[f] | 0) + sign * it.qty);
            if (it.mode !== "b" && it.flavor) { const v = (p.variants || []).find(x => x.name === it.flavor); if (v) v.stock = Math.max(0, (v.stock | 0) + sign * it.qty); } }
          ls.set("vs_products", prods);
        }
        if (status === "confirmed") {
          const prods = demoProducts();
          o.items = o.items.map(it => { const p = prods.find(x => x.id === it.id); return { ...it, cost: p ? (it.mode === "b" ? p.box_cost : p.cost) ?? null : null }; });
        }
        o.status = status; o.updated_at = new Date().toISOString(); ls.set("vs_orders", all); return;
      }
      const { error } = await sb.rpc("set_order_status", { p_id: id, p_status: status }); err(error);
    },
    async deleteOrder(id) {
      if (!live) { ls.set("vs_orders", ls.get("vs_orders", []).filter(x => x.id !== id)); return; }
      const { error } = await sb.from("orders").delete().eq("id", id); err(error);
    },
    async session() {
      if (!live) return { demo: true };
      const { data } = await sb.auth.getSession(); return data.session;
    },
    // Demo mode (walang Supabase): bukas lang ang admin sa sariling computer (localhost o file),
    // para hindi ito magamit ng buyer kapag na-upload na ang site.
    demoAdminAllowed() {
      return !live && (location.protocol === "file:" || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname));
    },
    // Totoong admin lang: kailangang nasa "admins" table ng Supabase ang account
    async isAdmin() {
      if (!live) return this.demoAdminAllowed();
      const { data: u } = await sb.auth.getUser(); if (!u?.user) return false;
      const { data, error } = await sb.from("admins").select("user_id").eq("user_id", u.user.id).maybeSingle();
      return !error && !!data;
    },
    async login(email, password) {
      const { error } = await sb.auth.signInWithPassword({ email, password }); err(error);
    },
    async logout() { if (live) await sb.auth.signOut(); }
  };

  // Retail / per box helpers
  window.hasRetail = p => p.sell !== "box";
  window.hasBox = p => p.sell === "box" || p.sell === "both";
  // Mga flavor ng retail (bawat isa may sariling stock): [{ name, stock }]
  window.flavorsOf = p => hasRetail(p) && Array.isArray(p.variants) ? p.variants : [];
  window.hasFlv = p => flavorsOf(p).length > 0;
  window.flvStock = (p, name) => { const v = flavorsOf(p).find(x => x.name === name); return v ? Math.max(0, v.stock | 0) : 0; };
  // availOf(p, "r", "Mango Ice") = stock ng flavor na iyon; kung walang flavor na binigay, kabuuan
  window.availOf = (p, mode, flv) => mode === "b" ? (hasBox(p) ? p.box_stock : 0)
    : !hasRetail(p) ? 0 : hasFlv(p) ? (flv ? flvStock(p, flv) : flavorsOf(p).reduce((a, v) => a + Math.max(0, v.stock | 0), 0)) : p.stock;
  // Linisin ang listahan ng flavor bago i-save
  window.cleanVariants = list => { const seen = new Set(), out = [];
    for (const v of list || []) { const name = String(v.name || "").replace(/[|]/g, "").replace(/\s+/g, " ").trim().slice(0, 60);
      if (!name || seen.has(name.toLowerCase())) continue; seen.add(name.toLowerCase()); out.push({ name, stock: Math.max(0, parseInt(v.stock, 10) || 0) }); }
    return out.slice(0, 60); };
  window.priceOf = (p, mode) => mode === "b" ? p.box_price : p.price;
  window.canBuy = p => availOf(p, "r") > 0 || availOf(p, "b") > 0;
  // Laging balance: hinahati nang pantay ang 10 pcs sa mga flavor (hal. 3 flavors → 4, 3, 3)
  window.boxSplit = flavors => {
    const n = flavors.length; if (!n) return [];
    return flavors.map((f, i) => [f, Math.floor(BOX_QTY / n) + (i < BOX_QTY % n ? 1 : 0)]).filter(([, c]) => c > 0);
  };
  // Maikling order code na madaling basahin (walang 0/O, 1/I)
  window.orderCode = () => { const A = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; let c = ""; const r = crypto.getRandomValues(new Uint8Array(5)); for (const x of r) c += A[x % A.length]; return c; };
  window.splitText = flavors => boxSplit(flavors).map(([f, c]) => `${f} ×${c}`).join(", ");

  // Shared helpers
  window.esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  window.peso = n => "₱" + Number(n || 0).toLocaleString("en-PH", { maximumFractionDigits: 2 });
  window.messengerId = v => {
    v = String(v || "").trim();
    const pid = v.match(/profile\.php\?id=(\d+)/i); if (pid) return pid[1];
    return v.replace(/^https?:\/\//i, "").replace(/^(www\.|m\.)?(m\.me|facebook\.com|fb\.com|messenger\.com\/t)\//i, "").replace(/[/?#].*$/, "").replace(/^@/, "");
  };
  // Facebook link: tinatanggap ang facebook.com/..., fb.com/..., o username lang. Ibinabalik ang buong https link.
  window.fbLink = v => {
    v = String(v || "").trim(); if (!v) return "";
    if (/^[A-Za-z0-9.]{3,80}$/.test(v)) return "https://www.facebook.com/" + v;
    const m = v.replace(/^https?:\/\//i, "").match(/^(?:www\.|m\.|web\.)?(?:facebook\.com|fb\.com|fb\.me)\/([^\s]+)$/i);
    return m ? "https://www.facebook.com/" + m[1].replace(/^\/+/, "") : null;
  };
  // Username ng Page/account: letra, numero, tuldok (hal. usokvape, usok.vape.ph, 1000123456789)
  // Battery/device: "kulay" ang pagpipilian sa halip na "flavor"
  window.isColorCat = c => /batt|device|mod\b|kit|charger/i.test(c || "");
  window.isColor = p => isColorCat(p.category);
  // Kulay na makikilala para lagyan ng bilog na kulay (Tagalog at English)
  const SWATCH = { black: "#111", itim: "#111", white: "#f4f4f4", puti: "#f4f4f4", red: "#e5484d", pula: "#e5484d", blue: "#3e7bfa", asul: "#3e7bfa", navy: "#23356b",
    green: "#30a46c", berde: "#30a46c", yellow: "#f5d90a", dilaw: "#f5d90a", orange: "#f76b15", kahel: "#f76b15", pink: "#f06aa6", rosas: "#f06aa6",
    purple: "#8e4ec6", violet: "#8e4ec6", lila: "#8e4ec6", ube: "#8e4ec6", gray: "#8b8d98", grey: "#8b8d98", silver: "#c0c3cc", pilak: "#c0c3cc",
    gold: "#d4a72c", ginto: "#d4a72c", brown: "#8d5a3b", tsokolate: "#8d5a3b", rose: "#e8a0a8", mint: "#7ee0c3", teal: "#12a594", cyan: "#00c2d7", maroon: "#7a1f2b", beige: "#d8c3a5", cream: "#efe3c8" };
  window.swatchOf = name => { const w = (name || "").toLowerCase().split(/[^a-z]+/); for (const x of w) if (SWATCH[x]) return SWATCH[x]; return ""; };
  // Buong pangalan: Tatak + modelo (opsyonal)
  window.fullName = p => [p.brand, p.name].map(s => (s || "").trim()).filter(Boolean).join(" ") || "?";
  window.validMsgr = m => /^[A-Za-z0-9.]{3,50}$/.test(m || "");
  // Kapag walang sariling litrato: default na larawan ayon sa kategorya o pangalan
  const DEF_IMG = [
    [/disposable|puff/i, "disposable"], [/pod kit|device|mod|kit|batt/i, "device"],
    [/pod|cart|coil/i, "pods"], [/liquid|juice|salt|\dml\b|\d ml\b/i, "eliquid"]
  ];
  const pick = s => (DEF_IMG.find(([re]) => re.test(s || "")) || [])[1];
  window.thumb = p => {
    if (p.image && p.image.startsWith("data:image/")) return `<img src="${esc(p.image)}" alt="" loading="lazy">`;
    const key = pick(p.category) || pick(p.name) || "accessories";
    return `<img src="img/${key}.jpg" alt="" loading="lazy">`;
  };
})();
