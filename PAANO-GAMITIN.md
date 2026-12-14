# Paano gamitin ang Vape Shop website

Mga file sa folder na ito:

| File | Para saan |
|---|---|
| `index.html` | Ang shop na makikita ng customers |
| `admin.html` | Inventory mo: dagdag, edit, burahin ng items, at settings |
| `config.js` | Dito ilalagay ang Supabase keys |
| `setup.sql` | Ipa-paste sa Supabase para gawin ang database |
| `style.css`, `store.js`, `shop.js`, `admin.js` | Code ng site, hindi mo na kailangang galawin |

---

## Hakbang 1: Gumawa ng Supabase project (libre)

1. Pumunta sa **supabase.com** → Sign up → **New project**. Pumili ng region na **Southeast Asia (Singapore)**.
2. Sa kaliwa, buksan ang **SQL Editor** → **New query**.
3. Buksan ang `setup.sql`, kopyahin lahat, i-paste doon, at pindutin ang **Run**. Dapat "Success".

## Hakbang 2: Gumawa ng admin account

1. **Authentication → Users → Add user → Create new user**.
2. Ilagay ang email at password mo. I-check ang **Auto Confirm User**.
3. **Gawin ang sarili mong admin.** Sa **SQL Editor**, i-run ito (palitan ang email ng ginamit mo sa step 2):

   ```sql
   insert into admins (user_id) select id from auth.users where email = 'IKAW@email.com' on conflict do nothing;
   ```

   Ang mga account lang na nasa `admins` ang makakapasok sa admin at makakapagbago ng items at settings.
   Kapag nag-login ang ibang account, lalabas ang "Walang admin access ang account na ito" at ila-log out sila.
4. Para sigurado, pumunta sa **Authentication → Sign In / Providers** at **i-off ang "Allow new users to sign up"**.

**Para sa buyers:** walang Admin link sa shop. Ikaw lang ang nakakaalam ng `admin.html`. Kahit mabuksan ito ng iba, login form lang ang makikita nila, at hindi sila makakapasok nang walang admin account.

## Hakbang 3: Ikonekta ang site sa Supabase

1. Sa Supabase: **Project Settings → API** (o ang **Connect** button sa itaas).
2. Kopyahin ang **Project URL** at ang **anon public** key.
3. Buksan ang `config.js` at ilagay:

```js
window.SHOP_CONFIG = {
  supabaseUrl: "https://xxxxx.supabase.co",
  supabaseKey: "eyJhbGciOi..."
};
```

Ligtas ilagay ang anon key sa site. Ang database rules (sa `setup.sql`) ang nagsisiguro na naka-login na admin lang ang puwedeng magbago ng items. **Huwag kailanman** ilagay ang `service_role` key.

## Hakbang 4: I-online ang site (libre)

1. Pumunta sa **app.netlify.com/drop** (gumawa ng libreng account).
2. I-drag ang buong folder na ito (`vapeshop`) papunta sa page.
3. Bibigyan ka ng link, hal. `https://usok-vape.netlify.app`. Iyan ang ibibigay mo sa customers.
   Puwede mong palitan ang pangalan sa **Site configuration → Change site name**.

Kapag may binago ka sa files (hal. `config.js`), i-drag ulit ang folder sa **Deploys** tab ng site mo.

## Hakbang 5: I-set up ang shop

1. Buksan ang `https://<site-mo>/admin.html` at mag-login.
2. **Settings**: ilagay ang pangalan ng shop at ang **Messenger username** ng page mo
   (makikita sa facebook.com/**username** ng page; puwede ring i-paste ang buong m.me link).
   Pindutin ang "subukan" na link para siguradong tama.
3. **Mga item → + Bagong item**: maglagay ng litrato, pangalan, kategorya, presyo, at stock.

---

## Paano umoorder ang customer

1. Kumpirmahin na 18+ siya.
2. Pumipili ng items → **Idagdag** → **Tingnan ang cart** → **Checkout**.
3. Nilalagay ang pangalan, number, delivery o pick-up, at bayad (Cash/COD o GCash).
4. Pinipindot ang **Ipadala ang order sa Messenger**: diretsong bubukas ang Messenger mo na may naka-type nang order.
   **Send** na lang ang pipindutin niya. (Naka-copy rin ang order, kung sakaling walang lumabas na text sa chat.)

Ang Messenger mo ay nakalagay sa itaas ng **Inventory** sa admin. Kapag pula ang kahon, wala pang Messenger at hindi pa makakapag-order ang customers.

Darating sa Messenger mo ang ganito:

```
Hi Usok Vape Shop! Order ko po:

• 1 × Mango Ice 30ml — ₱350
• 1 × Grape Frost 30ml — ₱350

TOTAL: ₱700

Pangalan: Juan Dela Cruz
Mobile: 0917 123 4567
Kukunin: Delivery
Address: 123 Rizal St, Brgy. 1, Quezon City
Bayad: Cash
```

## Retail at per box

Sa bawat item, pipiliin mo sa **Paano ibebenta?**:

| Piliin | Ibig sabihin | Ilalagay mo |
|---|---|---|
| **Retail** | Per piraso | Presyo bawat piraso, stock (ilang piraso) |
| **Per box** | 1 box = 10 pcs | Presyo bawat box, stock (ilang box), mga flavor sa box |
| **Pareho** | Puwedeng retail o box, ang buyer ang pipili | Lahat ng nasa itaas |

- **Flavors sa box:** i-type ang flavor at pindutin ang Enter (o lagyan ng kuwit: `Mango, Grape, Mint`). Hanggang 10 flavor.
- **Laging balance:** pantay na hinahati ang 10 pcs sa mga flavor na inilagay mo. Hal. 3 flavors → 4, 3, 3. Makikita mo ang hatian sa ilalim ng flavors, at iyon din ang makikita ng buyer at ang nasa order sa Messenger.
- Magkahiwalay ang stock ng piraso at ng box. May sariling **−/+** ang bawat isa sa listahan ng Inventory.
- Sa shop, may "Box · 10 pcs" na marka ang item na may box. Kapag "Pareho", pipili ang buyer ng **Retail · 1 pc** o **1 box · 10 pcs**.

Kung nauna mo nang na-run ang `setup.sql`, i-run mo ulit ang bagong `setup.sql`. Idadagdag lang nito ang box columns at hindi mabubura ang mga item mo.

## Orders at stock

Bawat checkout ay napupunta sa **Orders** tab ng admin. May pulang numero sa tab kapag may bagong order.

1. Darating ang order sa Messenger na may **Order #CODE** (hal. `Order #7CKTV`). Ito rin ang code na makikita mo sa Orders tab.
2. Kausapin ang buyer sa Messenger para kumpirmahin ang order.
3. Sa **Orders → Bago**, pindutin ang **Kumpirmado**. **Awtomatikong mababawas ang stock** (piraso o box).
4. Kapag hindi natuloy, pindutin ang **Kanselahin**. Walang mababawas.
5. Kapag nakumpirma na pero na-cancel pala, pumunta sa **Kumpirmado** at pindutin ang **Kanselahin at ibalik ang stock** (dalawang tap).

Hindi nababawasan ang stock sa checkout pa lang, para hindi maubos ang stock dahil sa mga order na hindi natuloy.
Ang presyo sa Orders ay galing sa database, kaya hindi ito mababago ng buyer.
Kung na-run mo na ang lumang `setup.sql`, i-run ang `orders.sql` sa SQL Editor para magkaroon ng Orders.

## Footer: Facebook, Terms at Refund Policy

Sa **Admin → Settings → Footer ng website**:
- **Facebook page:** ilagay ang link (hal. `facebook.com/usokvape`) at i-check ang **Ipakita ang Facebook sa footer**.
- **Terms & Conditions** at **Refund Policy:** isulat sa sarili mong salita, at i-check kung gusto mong ipakita.
- Pindutin ang **I-save ang settings**. Lalabas ang mga ito bilang buttons sa ibaba ng shop, at bubukas ang Terms o Refund kapag pinindot.
- Kapag naka-on ang Terms, may linya rin sa checkout: "Sa pag-order, sumasang-ayon ka sa aming Terms & Conditions."
- Hindi mo puwedeng i-on ang blangko. Para itago, alisin lang ang check; hindi mabubura ang naisulat mo.

Kung na-run mo na ang lumang `setup.sql`, i-run ang `footer.sql` sa SQL Editor.

## Mga flavor (isang produkto, maraming flavor)

- Sa **Bagong item / I-edit → Retail → Mga flavor**, pindutin ang **+ Magdagdag ng flavor**. I-type ang flavor, Enter, ang stock, Enter, at lalabas ang susunod.
- Puwede ring mag-paste ng listahan, isang flavor bawat linya, hal. `Mango Ice 10`.
- Isang beses lang ang presyo, puhunan, litrato, tatak at paliwanag. Kusang kinukuwenta ang kabuuang stock.
- Sa shop, isang card lang ang produkto. Pipili ang buyer ng flavor, at hindi mapipili ang mga ubos.
- Kapag **Kumpirmado** ang order, ang stock ng mismong flavor ang nababawasan. Kapag **Kanselahin**, ibinabalik ito.
- **Tatak** ang pangunahing pangalan sa shop (hal. BL+CK). Opsyonal ang **Modelo** (hal. 15K), para sa iisang tatak na may magkaibang presyo.
- Kapag **Pareho** (retail at box), awtomatikong ang mga flavor sa tingi ang laman ng box, pantay ang hatian sa 10 pcs. May sariling **Stock (box)** ang box, kaya ang order ng box ay hindi nagbabawas sa tingi.

Kung na-run mo na ang lumang `setup.sql`, i-run ang `variants.sql` sa SQL Editor.

## Announcement (tumatakbong text sa itaas)

- **Settings → Announcement**: isulat ang text (hanggang 200 letra), hal. sale o oras ng pickup, tapos i-check ang **Ipakita sa itaas ng shop** at **I-save**.
- Tatakbo ito pakaliwa sa pinakaitaas ng shop. Hihinto ito kapag pinindot o tinutukan ng mouse.
- Kapag naka-login ka bilang admin, may **Admin** button sa header ng shop para bumalik sa dashboard. Hindi ito nakikita ng buyers.

Kung na-run mo na ang lumang `setup.sql`, i-run ang `announce.sql` sa SQL Editor.

## Tatak (brand)

- Sa bawat item, may **Tatak** (opsyonal), hal. BL+CK.
- Sa shop, makikita ng buyer ang tatak sa itaas ng pangalan ng item, at may hilera ng **Tatak** para pumili ng isang brand lang.
- Kasama ang tatak sa order na papasok sa Messenger at sa Orders.

Kung na-run mo na ang lumang `setup.sql`, i-run ang `brand.sql` sa SQL Editor.

## Puhunan, benta at kita

- Sa bawat item, ilagay ang **Puhunan bawat piraso** at/o **Puhunan bawat box**. Opsyonal ito. Makikita mo agad ang kita bawat piraso o box.
- Admin lang ang nakakakita ng puhunan. Hindi ito nababasa ng buyers.
- Sa **Benta** tab (Ngayon / 7 araw / 30 araw / Lahat): kabuuang benta, puhunan, kita, pinakamabenta, at halaga ng natitirang stock.
- **Kumpirmadong orders lang** ang binibilang. Itinatala ang puhunan noong pinindot mo ang Kumpirmado, kaya hindi nagbabago ang lumang kita kahit palitan mo ang puhunan.
- Kapag walang puhunan ang item, kasama pa rin ito sa benta pero hindi sa kita.

Kung na-run mo na ang lumang `setup.sql`, i-run ang `costs.sql` sa SQL Editor.

## English at Tagalog

- May **EN / TL** button sa itaas ng shop, ng admin, at ng 18+ na tanong. Natatandaan ng phone ang napiling wika.
- Sa unang bukas, English kung English ang phone ng customer, kung hindi ay Tagalog.
- Ang order na mapupunta sa Messenger mo ay nasa wikang pinili ng customer.
- Lahat ng salita ng site ay nasa `i18n.js` (`tl` at `en`). Doon mo babaguhin kung may gusto kang palitan.
- Ang pangalan at paliwanag ng mga item ay lalabas kung paano mo isinulat. Para sa dalawang wika, puwede mong isulat pareho, hal. "Mango na may lamig / Mango with ice".
- Sa Settings, iwanang **blangko** ang "Maikling paliwanag" para gamitin ang default sa dalawang wika. Kapag nilagyan mo, iyon ang lalabas sa parehong wika.

## Paalala

- **Nababawas ang stock kapag pinindot mo ang Kumpirmado** sa Orders tab, hindi sa checkout. Puwede mo ring baguhin ang stock nang mano-mano gamit ang **−/+** sa Mga item.
- Kapag 0 ang stock, "Ubos na" ang lalabas at hindi ito mabibili. Kapag 5 pababa, may babala.
- Para itago ang item nang hindi binubura: I-edit → alisin ang check sa **Ipakita sa shop**.
- Habang blangko ang `config.js`, **demo mode** ang site: sample items, at naka-save lang sa browser mo.
