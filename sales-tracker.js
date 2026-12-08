const initialShop = {
  products: ["bread", "butter", "eggs", "yogurt"],
  prices: { butter: 5.3, eggs: 0.4, bread: 3.5, yogurt: 1.65 },
  locations: [
    { name: "Sofia", lat: 42.657, lng: 23.316, sales: [["bread", 2], ["eggs", 5], ["butter", 1], ["bread", 2], ["yogurt", 2]] },
    { name: "Plovdiv", lat: 42.145, lng: 24.779, sales: [["eggs", 3], ["butter", 2], ["bread", 1], ["yogurt", 4], ["bread", 3]] },
    { name: "Varna", lat: 43.214, lng: 27.914, sales: [["bread", 3], ["eggs", 7], ["butter", 1], ["yogurt", 2]] }
  ]
};
const storageKey = "array-atelier-shop-v1";
// Product names are user text and may be "__proto__": a plain `obj[name] = value` would change
// the object's prototype instead of storing a price, so always define an own property.
function setOwn(target, key, value) {
  Object.defineProperty(target, key, { value, enumerable: true, writable: true, configurable: true });
}
/* Saved data may come from older sessions or be hand-edited: coerce it into a valid shape
   instead of trusting it, so one bad entry can't break every action on the page. */
function normalizeShop(raw) {
  const text = (value) => typeof value === "string" ? value.trim() : typeof value === "number" && Number.isFinite(value) ? String(value) : "";
  const sameName = (a, b) => a.toLocaleLowerCase() === b.toLocaleLowerCase();
  const products = [];
  for (const entry of Array.isArray(raw?.products) ? raw.products : []) {
    const name = text(entry);
    if (name && !products.some((existing) => sameName(existing, name))) products.push(name);
  }
  const prices = {};
  for (const [key, value] of Object.entries(raw?.prices && typeof raw.prices === "object" ? raw.prices : {})) {
    const name = key.trim();
    const price = Number(value);
    if (products.includes(name) && value !== null && value !== "" && Number.isFinite(price) && price >= 0) setOwn(prices, name, price);
  }
  const locations = [];
  for (const entry of Array.isArray(raw?.locations) ? raw.locations : []) {
    const name = text(entry?.name);
    if (!name || locations.some((existing) => sameName(existing.name, name))) continue;
    const lat = Number(entry.lat);
    const lng = Number(entry.lng);
    const sales = (Array.isArray(entry.sales) ? entry.sales : [])
      .map((sale) => [text(Array.isArray(sale) ? sale[0] : ""), Number(Array.isArray(sale) ? sale[1] : NaN)])
      .filter(([product, quantity]) => products.includes(product) && Number.isInteger(quantity) && quantity > 0);
    locations.push({ name, lat: Number.isFinite(lat) && Math.abs(lat) <= 90 ? lat : 0, lng: Number.isFinite(lng) && Math.abs(lng) <= 180 ? lng : 0, sales });
  }
  return { products, prices, locations };
}
function loadShop() {
  let saved = null;
  try {
    saved = localStorage.getItem(storageKey);
  } catch {
    return structuredClone(initialShop);
  }
  if (!saved) return structuredClone(initialShop);
  let parsed;
  try {
    parsed = JSON.parse(saved);
  } catch {
    parsed = null;
  }
  if (!parsed || typeof parsed !== "object") return structuredClone(initialShop);
  const shop = normalizeShop(parsed);
  const cleaned = JSON.stringify(shop);
  if (cleaned !== saved) {
    try { localStorage.setItem(storageKey, cleaned); } catch { /* keep working in memory */ }
  }
  return shop;
}

const $ = (selector, root = document) => root.querySelector(selector);
// Never fail silently: surface unexpected errors in the status banner.
addEventListener("error", (event) => notify(`Something went wrong: ${event.message}. Reload the page, or use “Reset data” at the bottom if it keeps happening.`));
addEventListener("unhandledrejection", (event) => notify(`Something went wrong: ${event.reason?.message ?? event.reason}.`));
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
let shop = loadShop();
let selectedLocation = shop.locations[0]?.name ?? null;
// The sale being edited, tracked by identity (not position) so it can never point at
// another location's list or at a different sale after the list changes.
let saleEdit = null; // { location, sale } | null
let sortKey = "location";
let sortDirection = 1;
const money = (value) => Number(value || 0).toFixed(2);
const safe = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const noPrice = '<span class="status unset"><span aria-hidden="true">⚠</span> No price</span>';

function saveShop() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(shop));
  } catch (error) {
    notify(`Unable to save changes in this browser: ${error.message}`);
    throw error;
  }
  renderAll();
}
function notify(message) {
  const notice = $("#tracker-notice");
  if (!notice) return;
  notice.textContent = message;
  clearTimeout(notify.timeout);
  notify.timeout = setTimeout(() => { notice.textContent = ""; }, 6000);
}
// Show a validation message on the field itself (stays until the user edits it).
function fieldError(input, message) {
  input.setCustomValidity(message);
  input.reportValidity();
}
for (const id of ["#product-name", "#location-name"]) $(id).addEventListener("input", (event) => event.target.setCustomValidity(""));
function productPrice(product) {
  return Object.prototype.hasOwnProperty.call(shop.prices, product) ? Number(shop.prices[product]) : null;
}
function allSales() {
  return shop.locations.flatMap((location) => location.sales.map(([product, quantity], index) => ({
    product, location: location.name, quantity: Number(quantity), price: productPrice(product),
    revenue: (productPrice(product) ?? 0) * Number(quantity), saleIndex: index
  })));
}
function locationRevenue(location) {
  return location.sales.reduce((sum, [product, quantity]) => sum + (productPrice(product) ?? 0) * Number(quantity), 0);
}
/* Colour follows the entity (its catalog position), never its rank. Slots 1–7, then "Other". */
const SERIES_SLOTS = 7;
function productColor(product) {
  const index = shop.products.indexOf(product);
  return index >= 0 && index < SERIES_SLOTS ? `var(--series-${index + 1})` : "var(--series-other)";
}

/* ---------- Native modal dialog (replaces prompt / confirm) ---------- */
const dialog = $("#app-dialog");
const dialogForm = $("#dialog-form");
function askDialog({ title, message = "", fields = [], confirmLabel = "Save", danger = false }) {
  $("#dialog-title").textContent = title;
  $("#dialog-message").textContent = message;
  $("#dialog-message").hidden = !message;
  const fieldWrap = $("#dialog-fields");
  fieldWrap.replaceChildren(...fields.map((field) => {
    const label = document.createElement("label");
    label.className = "field";
    const span = document.createElement("span");
    span.textContent = field.label;
    const input = document.createElement("input");
    input.name = field.name;
    input.type = field.type ?? "text";
    input.value = field.value ?? "";
    input.autocomplete = "off";
    for (const attr of ["min", "max", "step", "maxLength", "inputMode"]) if (field[attr] !== undefined) input[attr] = field[attr];
    input.required = field.required ?? true;
    label.append(span, input);
    return label;
  }));
  const confirm = $("#dialog-confirm");
  const cancel = $("#dialog-cancel");
  confirm.textContent = confirmLabel;
  confirm.className = `button ${danger ? "button-danger" : "button-primary"}`;
  for (const el of [confirm, cancel, ...fieldWrap.querySelectorAll("input")]) el.removeAttribute("autofocus");
  // Destructive confirmations focus the safe action; forms focus their first field.
  (danger ? cancel : fieldWrap.querySelector("input") ?? confirm).setAttribute("autofocus", "");
  dialog.returnValue = "";
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener("close", () => {
      const confirmed = dialog.returnValue === "confirm";
      dialog.returnValue = "";
      resolve(confirmed ? Object.fromEntries(new FormData(dialogForm)) : null);
    }, { once: true });
  });
}
// Cancel is a plain button so that Enter in a field submits with Save (the form's only
// submit button) instead of the first submit button in tree order.
$("#dialog-cancel").addEventListener("click", () => dialog.close("cancel"));
// Light-dismiss fallback where <dialog closedby> is unsupported (Safari).
if (!("closedBy" in HTMLDialogElement.prototype)) {
  const outside = (event) => {
    const rect = dialog.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  };
  let pressedOutside = false;
  dialog.addEventListener("pointerdown", (event) => { pressedOutside = outside(event); });
  dialog.addEventListener("pointerup", (event) => { if (pressedOutside && outside(event)) dialog.close(); });
}

/* ---------- Tabs (selection follows focus) ---------- */
const tabs = $$(".tab");
const tablist = $(".tablist");
function setTab(name, { focus = false } = {}) {
  for (const tab of tabs) {
    const active = tab.dataset.tab === name;
    tab.setAttribute("aria-selected", String(active));
    tab.toggleAttribute("focusgroupstart", active);
    if (needsRovingFallback) tab.tabIndex = active ? 0 : -1;
    if (active) {
      if (focus) tab.focus();
      tab.scrollIntoView({ block: "nearest", inline: "nearest", container: "nearest" });
    }
  }
  for (const panel of $$(".tab-panel")) {
    if (panel.dataset.panel === name) panel.removeAttribute("hidden");
    else panel.hidden = "until-found";
  }
}
const needsRovingFallback = !Object.hasOwn(HTMLElement.prototype, "focusGroup");
tabs.forEach((tab) => tab.addEventListener("click", () => setTab(tab.dataset.tab)));
if (needsRovingFallback) {
  tablist.addEventListener("keydown", (event) => {
    const index = tabs.indexOf(document.activeElement);
    if (index < 0) return;
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setTab(tabs[(next + tabs.length) % tabs.length].dataset.tab, { focus: true });
  });
} else {
  tablist.addEventListener("focusin", (event) => { if (event.target.matches(".tab")) setTab(event.target.dataset.tab); });
}
// Find-in-page can reveal a hidden="until-found" panel: sync the tab selection.
$$(".tab-panel").forEach((panel) => panel.addEventListener("beforematch", () => setTab(panel.dataset.panel)));

/* ---------- Products ---------- */
function renderProducts() {
  $("#product-count").textContent = plural(shop.products.length, "product");
  const body = $("#products-body");
  body.replaceChildren();
  for (const product of shop.products) {
    const salesCount = shop.locations.reduce((total, location) => total + location.sales.filter(([name]) => name === product).length, 0);
    const price = productPrice(product);
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${safe(product)}</td><td class="num">${price === null ? noPrice : money(price)}</td><td class="num">${salesCount}</td><td><div class="row-actions"><button class="button button-ghost" type="button" data-edit-product="${safe(product)}" aria-label="Rename ${safe(product)}">Rename</button><button class="button button-ghost is-danger" type="button" data-delete-product="${safe(product)}" aria-label="Delete ${safe(product)}">Delete</button></div></td>`;
    body.append(tr);
  }
  if (!shop.products.length) body.innerHTML = '<tr><td colspan="4" class="empty-state">No products yet — add your first one above.</td></tr>';
  body.querySelectorAll("[data-edit-product]").forEach((button) => button.addEventListener("click", async () => {
    const oldName = button.dataset.editProduct;
    const result = await askDialog({ title: "Rename product", fields: [{ name: "name", label: "Product name", value: oldName, maxLength: 80 }] });
    const nextName = result?.name.trim();
    if (!nextName || nextName === oldName) return;
    if (shop.products.some((name) => name !== oldName && name.toLocaleLowerCase() === nextName.toLocaleLowerCase())) return notify("A product with that name already exists.");
    shop.products = shop.products.map((name) => name === oldName ? nextName : name);
    if (Object.prototype.hasOwnProperty.call(shop.prices, oldName)) {
      setOwn(shop.prices, nextName, shop.prices[oldName]);
      delete shop.prices[oldName];
    }
    shop.locations.forEach((location) => location.sales.forEach((sale) => { if (sale[0] === oldName) sale[0] = nextName; }));
    saveShop();
  }));
  body.querySelectorAll("[data-delete-product]").forEach((button) => button.addEventListener("click", async () => {
    const name = button.dataset.deleteProduct;
    const ok = await askDialog({ title: `Delete “${name}”?`, message: "Its price and every sale of it will be removed from all locations.", confirmLabel: "Delete product", danger: true });
    if (!ok) return;
    shop.products = shop.products.filter((product) => product !== name);
    delete shop.prices[name];
    shop.locations.forEach((location) => { location.sales = location.sales.filter(([product]) => product !== name); });
    saveShop();
  }));
}
$("#product-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = $("#product-name");
  const product = input.value.trim();
  if (!product) return fieldError(input, "Enter a product name.");
  const existing = shop.products.find((name) => name.toLocaleLowerCase() === product.toLocaleLowerCase());
  if (existing) return fieldError(input, `“${existing}” is already in your catalog.`);
  shop.products.push(product);
  input.value = "";
  saveShop();
});

/* ---------- Prices ---------- */
function renderPrices() {
  const select = $("#price-product");
  const previous = select.value;
  select.replaceChildren();
  shop.products.forEach((product) => select.add(new Option(product, product)));
  if (shop.products.includes(previous)) select.value = previous;
  $("#prices-body").replaceChildren(...shop.products.map((product) => {
    const tr = document.createElement("tr");
    const price = productPrice(product);
    tr.innerHTML = `<td>${safe(product)}</td><td class="num">${price === null ? '<span class="muted">—</span>' : money(price)}</td><td>${price === null ? noPrice : '<span class="status set"><span aria-hidden="true">✓</span> Active</span>'}</td><td><div class="row-actions"><button class="button button-ghost" type="button" data-price-product="${safe(product)}" aria-label="Set price for ${safe(product)}">Set price</button></div></td>`;
    return tr;
  }));
  $$("[data-price-product]").forEach((button) => button.addEventListener("click", () => {
    select.value = button.dataset.priceProduct;
    $("#price-value").value = productPrice(button.dataset.priceProduct) ?? "";
    $("#price-value").focus();
  }));
}
$("#price-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const product = $("#price-product").value;
  if (!product) return notify("Add a product before setting its price.");
  setOwn(shop.prices, product, Number($("#price-value").value));
  $("#price-value").value = "";
  saveShop();
});

/* ---------- Locations ---------- */
function renderLocations() {
  $("#location-count").textContent = plural(shop.locations.length, "location");
  if (!shop.locations.some((location) => location.name === selectedLocation)) selectedLocation = shop.locations[0]?.name ?? null;
  const list = $("#location-items");
  list.replaceChildren();
  shop.locations.forEach((location) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "location-option";
    if (selectedLocation === location.name) button.setAttribute("aria-current", "true");
    button.innerHTML = `<strong>${safe(location.name)}</strong><span>${location.lat.toFixed(3)}, ${location.lng.toFixed(3)}</span>`;
    button.addEventListener("click", () => { selectedLocation = location.name; saleEdit = null; renderLocations(); });
    list.append(button);
  });
  const location = shop.locations.find((entry) => entry.name === selectedLocation);
  if (saleEdit && (saleEdit.location !== location || !location.sales.includes(saleEdit.sale))) saleEdit = null;
  const head = $("#location-detail-head");
  const form = $("#sale-form");
  const salesBody = $("#location-sales-body");
  salesBody.replaceChildren();
  if (!location) {
    head.innerHTML = '<p class="empty-state">Add a location to start recording sales.</p>';
    form.classList.add("hidden");
    return;
  }
  head.innerHTML = `<div><h3>${safe(location.name)}</h3><p><span class="mono">${location.lat.toFixed(4)}°, ${location.lng.toFixed(4)}°</span> · ${money(locationRevenue(location))} revenue</p></div><div class="row-actions"><button class="button button-ghost" type="button" id="edit-location">Edit</button><button class="button button-ghost is-danger" type="button" id="delete-location">Delete</button></div>`;
  $("#edit-location").addEventListener("click", async () => {
    const result = await askDialog({
      title: "Edit location",
      fields: [
        { name: "name", label: "Location name", value: location.name, maxLength: 80 },
        { name: "lat", label: "Latitude", type: "number", value: location.lat, min: -90, max: 90, step: "any", inputMode: "decimal" },
        { name: "lng", label: "Longitude", type: "number", value: location.lng, min: -180, max: 180, step: "any", inputMode: "decimal" }
      ]
    });
    if (!result) return;
    const name = result.name.trim();
    const lat = Number(result.lat);
    const lng = Number(result.lng);
    if (!name) return;
    if (shop.locations.some((entry) => entry !== location && entry.name.toLocaleLowerCase() === name.toLocaleLowerCase())) return notify("A location with that name already exists.");
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) return notify("Enter valid coordinates (latitude −90 to 90, longitude −180 to 180).");
    Object.assign(location, { name, lat, lng });
    selectedLocation = name;
    saveShop();
  });
  $("#delete-location").addEventListener("click", async () => {
    const ok = await askDialog({ title: `Delete ${location.name}?`, message: `This removes the location and its ${plural(location.sales.length, "sale")}.`, confirmLabel: "Delete location", danger: true });
    if (!ok) return;
    shop.locations = shop.locations.filter((entry) => entry !== location);
    selectedLocation = shop.locations[0]?.name ?? null;
    saveShop();
  });
  const productSelect = $("#sale-product");
  const oldProduct = productSelect.value;
  productSelect.replaceChildren();
  shop.products.forEach((product) => productSelect.add(new Option(product, product)));
  if (shop.products.includes(oldProduct)) productSelect.value = oldProduct;
  form.classList.toggle("hidden", shop.products.length === 0);
  form.querySelector("button[type=submit]").textContent = saleEdit ? "Save sale" : "Add sale";
  location.sales.forEach(([product, quantity], index) => {
    const tr = document.createElement("tr");
    const price = productPrice(product);
    tr.innerHTML = `<td>${safe(product)}</td><td class="num">${quantity}</td><td class="num">${price === null ? noPrice : money(price)}</td><td class="num revenue">${money((price ?? 0) * quantity)}</td><td><div class="row-actions"><button class="button button-ghost" type="button" data-edit-sale="${index}">Edit</button><button class="button button-ghost is-danger" type="button" data-delete-sale="${index}">Delete</button></div></td>`;
    salesBody.append(tr);
  });
  if (!location.sales.length) salesBody.innerHTML = '<tr><td colspan="5" class="empty-state">No sales recorded here yet.</td></tr>';
  salesBody.querySelectorAll("[data-edit-sale]").forEach((button) => button.addEventListener("click", () => {
    const sale = location.sales[Number(button.dataset.editSale)];
    saleEdit = { location, sale };
    const [product, quantity] = sale;
    productSelect.value = product;
    $("#sale-quantity").value = quantity;
    form.querySelector("button[type=submit]").textContent = "Save sale";
    $("#sale-quantity").focus();
  }));
  salesBody.querySelectorAll("[data-delete-sale]").forEach((button) => button.addEventListener("click", () => {
    location.sales.splice(Number(button.dataset.deleteSale), 1);
    saleEdit = null;
    saveShop();
  }));
}
$("#location-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const nameInput = $("#location-name");
  const name = nameInput.value.trim();
  if (!name) return fieldError(nameInput, "Enter a location name.");
  const existing = shop.locations.find((location) => location.name.toLocaleLowerCase() === name.toLocaleLowerCase());
  if (existing) return fieldError(nameInput, `“${existing.name}” is already one of your locations.`);
  shop.locations.push({ name, lat: Number($("#location-lat").value), lng: Number($("#location-lng").value), sales: [] });
  selectedLocation = name;
  event.currentTarget.reset();
  saveShop();
});
$("#sale-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const location = shop.locations.find((entry) => entry.name === selectedLocation);
  const product = $("#sale-product").value;
  const quantity = Number($("#sale-quantity").value);
  if (!location || !product || !Number.isInteger(quantity) || quantity < 1) return notify("Choose a product and enter a whole-number quantity.");
  const editIndex = saleEdit?.location === location ? location.sales.indexOf(saleEdit.sale) : -1;
  if (editIndex === -1) location.sales.push([product, quantity]);
  else location.sales[editIndex] = [product, quantity];
  saleEdit = null;
  event.currentTarget.reset();
  saveShop();
});

/* ---------- All sales: filter + sortable table ---------- */
const salesTable = $("#sales-table");
const rowSale = new WeakMap();
function compareSales(a, b) {
  const left = a[sortKey] ?? 0;
  const right = b[sortKey] ?? 0;
  return (typeof left === "number" ? left - right : collator.compare(String(left), String(right))) * sortDirection;
}
function renderSales() {
  const filters = Object.fromEntries($$("[data-filter]").map((input) => [input.dataset.filter, input.value.trim().toLocaleLowerCase()]));
  const all = allSales();
  const filtered = all.filter((sale) =>
    sale.product.toLocaleLowerCase().includes(filters.product) &&
    sale.location.toLocaleLowerCase().includes(filters.location) &&
    (!filters.quantity || String(sale.quantity).includes(filters.quantity)) &&
    (!filters.price || (sale.price !== null && (money(sale.price).includes(filters.price) || String(sale.price).includes(filters.price))))
  ).sort(compareSales);
  const body = $("#sales-body");
  body.replaceChildren(...filtered.map((sale) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${safe(sale.product)}</td><td>${safe(sale.location)}</td><td class="num">${sale.quantity}</td><td class="num">${sale.price === null ? noPrice : money(sale.price)}</td><td class="num revenue">${sale.price === null ? '<span class="muted">—</span>' : money(sale.revenue)}</td>`;
    rowSale.set(tr, sale);
    return tr;
  }));
  if (!filtered.length) body.innerHTML = '<tr><td colspan="5" class="empty-state">No sales match these filters.</td></tr>';
  $("#sales-count").textContent = `${filtered.length} of ${plural(all.length, "entry", "entries")}`;
  const quantity = filtered.reduce((sum, sale) => sum + sale.quantity, 0);
  const revenue = filtered.reduce((sum, sale) => sum + sale.revenue, 0);
  $("#sales-foot").innerHTML = `<tr><td colspan="2">Filtered totals</td><td class="num">${quantity}</td><td></td><td class="num revenue">${money(revenue)}</td></tr>`;
}
function sortBy(button) {
  const key = button.dataset.sort;
  sortDirection = sortKey === key ? -sortDirection : 1;
  sortKey = key;
  for (const th of salesTable.tHead.rows[0].cells) th.removeAttribute("aria-sort");
  const direction = sortDirection === 1 ? "ascending" : "descending";
  button.closest("th").setAttribute("aria-sort", direction);
  // Move the existing rows rather than re-rendering, so focus and identity are kept.
  const body = salesTable.tBodies[0];
  const rows = [...body.rows].filter((row) => rowSale.has(row)).sort((a, b) => compareSales(rowSale.get(a), rowSale.get(b)));
  for (const row of rows) body.moveBefore ? body.moveBefore(row, null) : body.append(row);
  $("#sort-status").textContent = `Sorted by ${button.textContent.trim()}, ${direction}, ${plural(rows.length, "row")}`;
}
salesTable.addEventListener("command", (event) => { if (event.command === "--sort") sortBy(event.source); });
if (!("commandForElement" in HTMLButtonElement.prototype)) {
  $$('button[command="--sort"]', salesTable.tHead).forEach((button) => button.addEventListener("click", () => sortBy(button)));
}
$$("[data-filter]").forEach((input) => input.addEventListener("input", renderSales));
$("#clear-filters").addEventListener("click", () => {
  $$("[data-filter]").forEach((input) => { input.value = ""; });
  renderSales();
});

/* ---------- Reports: stat tiles, stacked bar chart, per-location tables ---------- */
function niceStep(value) {
  if (value <= 0) return 1;
  const exp = 10 ** Math.floor(Math.log10(value));
  const fraction = value / exp;
  return (fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 2.5 ? 2.5 : fraction <= 5 ? 5 : 10) * exp;
}
const formatTick = (value) => Number.isInteger(value) ? value.toLocaleString() : value.toFixed(1);

function locationBreakdown(location) {
  const totals = new Map(shop.products.map((product) => [product, { quantity: 0, revenue: 0 }]));
  location.sales.forEach(([product, quantity]) => {
    const entry = totals.get(product) ?? { quantity: 0, revenue: 0 };
    entry.quantity += Number(quantity);
    entry.revenue += (productPrice(product) ?? 0) * Number(quantity);
    totals.set(product, entry);
  });
  return totals;
}

function renderStats(breakdowns) {
  const units = shop.locations.reduce((sum, location) => sum + location.sales.reduce((s, [, q]) => s + Number(q), 0), 0);
  const byProduct = new Map();
  breakdowns.forEach((totals) => totals.forEach(({ revenue }, product) => byProduct.set(product, (byProduct.get(product) ?? 0) + revenue)));
  const topProduct = [...byProduct].sort((a, b) => b[1] - a[1])[0];
  const topLocation = shop.locations.map((location) => [location.name, locationRevenue(location)]).sort((a, b) => b[1] - a[1])[0];
  const unpriced = shop.products.filter((product) => productPrice(product) === null).length;
  const tiles = [
    ["Units sold", units.toLocaleString(), `${plural(allSales().length, "sale entry", "sale entries")}`],
    ["Top location", topLocation && topLocation[1] > 0 ? topLocation[0] : "—", topLocation && topLocation[1] > 0 ? `${money(topLocation[1])} revenue` : "No revenue yet"],
    ["Top product", topProduct && topProduct[1] > 0 ? topProduct[0] : "—", topProduct && topProduct[1] > 0 ? `${money(topProduct[1])} revenue` : "No revenue yet"],
    ["Unpriced products", String(unpriced), unpriced ? "Excluded from revenue" : "Every product has a price"]
  ];
  $("#report-stats").innerHTML = tiles.map(([label, value, sub]) => `<div class="stat card"><span class="stat-label">${label}</span><span class="stat-value">${safe(value)}</span><span class="stat-sub">${sub}</span></div>`).join("");
}

function renderChart(breakdowns) {
  const plot = $("#chart-plot");
  const legend = $("#chart-legend");
  // Fold products past the seventh slot into "Other" — never generate an eighth+ hue.
  const keyOf = (product) => shop.products.indexOf(product) < SERIES_SLOTS ? product : "Other";
  const series = [...new Set(shop.products.map(keyOf))];
  const colorOf = (key) => key === "Other" ? "var(--series-other)" : productColor(key);
  const rows = shop.locations.map((location, i) => {
    const parts = new Map(series.map((key) => [key, 0]));
    breakdowns[i].forEach(({ revenue }, product) => parts.set(keyOf(product), (parts.get(keyOf(product)) ?? 0) + revenue));
    return { name: location.name, parts, total: [...parts.values()].reduce((a, b) => a + b, 0) };
  });
  const max = Math.max(0, ...rows.map((row) => row.total));
  const step = niceStep(max / 4);
  const axisMax = Math.max(step, Math.ceil(max / step) * step);
  const ticks = Array.from({ length: Math.round(axisMax / step) + 1 }, (_, i) => i * step);
  const pct = (value) => `${(value / axisMax) * 100}%`;

  legend.innerHTML = series.filter((key) => rows.some((row) => row.parts.get(key) > 0))
    .map((key) => `<li><i style="--c:${colorOf(key)}" aria-hidden="true"></i>${safe(key)}</li>`).join("");

  if (!rows.length) {
    plot.innerHTML = '<p class="empty-state" style="grid-column:1/-1">Add a location to see revenue here.</p>';
    return;
  }
  const grid = `<div class="chart-grid" aria-hidden="true">${ticks.slice(1).map((t) => `<span style="inset-inline-start:${pct(t)}"></span>`).join("")}</div>`;
  plot.innerHTML = rows.map((row) => {
    const segments = series.filter((key) => row.parts.get(key) > 0).map((key) => {
      const value = row.parts.get(key);
      const share = row.total ? Math.round((value / row.total) * 100) : 0;
      return `<span class="chart-seg" role="img" tabindex="0" style="--c:${colorOf(key)};flex:${value} 1 0" data-series="${safe(key)}" data-value="${money(value)}" data-share="${share}" data-location="${safe(row.name)}" aria-label="${safe(row.name)}, ${safe(key)}: ${money(value)} (${share}%)"></span>`;
    }).join("");
    return `<div class="chart-label" title="${safe(row.name)}">${safe(row.name)}</div><div class="chart-cell"><div class="chart-area">${grid}<div class="chart-bar" style="inline-size:${pct(row.total)}">${segments}</div><span class="chart-total" style="inset-inline-start:calc(${pct(row.total)} + .5rem)">${money(row.total)}</span></div></div>`;
  }).join("") + `<div class="chart-axis" aria-hidden="true"><div>${ticks.map((t) => `<span style="inset-inline-start:${pct(t)}">${formatTick(t)}</span>`).join("")}</div></div>`;
}

const chart = $("#revenue-chart");
const tooltip = $("#chart-tooltip");
function showTooltip(segment) {
  const { series, value, share, location } = segment.dataset;
  tooltip.innerHTML = `<strong><i style="--c:${segment.style.getPropertyValue("--c")}" aria-hidden="true"></i>${safe(series)}</strong><span>${safe(location)} · ${value} · ${share}% of location</span>`;
  tooltip.hidden = false;
  const box = chart.getBoundingClientRect();
  const rect = segment.getBoundingClientRect();
  const left = Math.min(Math.max(rect.left + rect.width / 2 - box.left - tooltip.offsetWidth / 2, 8), box.width - tooltip.offsetWidth - 8);
  tooltip.style.left = `${left}px`;
  tooltip.style.top = `${rect.top - box.top - tooltip.offsetHeight - 8}px`;
}
const hideTooltip = () => { tooltip.hidden = true; };
chart.addEventListener("pointerover", (event) => { const seg = event.target.closest(".chart-seg"); if (seg) showTooltip(seg); });
chart.addEventListener("pointerout", (event) => { if (event.target.closest(".chart-seg")) hideTooltip(); });
chart.addEventListener("focusin", (event) => { if (event.target.matches(".chart-seg")) showTooltip(event.target); });
chart.addEventListener("focusout", hideTooltip);

function renderReportTables(breakdowns) {
  $("#reports-content").replaceChildren(...shop.locations.map((location, i) => {
    const totals = breakdowns[i];
    const revenue = [...totals.values()].reduce((sum, { revenue: r }) => sum + r, 0);
    const section = document.createElement("section");
    section.className = "report-location";
    const captionId = `report-${i}`;
    const rows = shop.products.map((product) => {
      const { quantity, revenue: r } = totals.get(product);
      const price = productPrice(product);
      return `<tr><td>${safe(product)}</td><td class="num">${price === null ? noPrice : money(price)}</td><td class="num">${quantity}</td><td class="num revenue">${money(r)}</td></tr>`;
    }).join("");
    section.innerHTML = `<div class="report-location-header"><h3 id="${captionId}">${safe(location.name)}</h3><span>${money(revenue)}</span></div><div class="table-region" role="region" aria-labelledby="${captionId}" tabindex="0"><table class="data-table"><thead><tr><th scope="col">Product</th><th scope="col" class="num">Unit price</th><th scope="col" class="num">Qty sold</th><th scope="col" class="num">Revenue</th></tr></thead><tbody>${rows || '<tr><td colspan="4" class="empty-state">No products yet.</td></tr>'}</tbody><tfoot><tr><td colspan="3">Location total</td><td class="num revenue">${money(revenue)}</td></tr></tfoot></table></div>`;
    return section;
  }));
}

function renderReports() {
  const breakdowns = shop.locations.map(locationBreakdown);
  renderStats(breakdowns);
  renderChart(breakdowns);
  renderReportTables(breakdowns);
}

function renderAll() {
  renderProducts();
  renderPrices();
  renderLocations();
  renderSales();
  renderReports();
  const total = shop.locations.reduce((sum, location) => sum + locationRevenue(location), 0);
  $("#headline-revenue").textContent = money(total);
  $("#headline-meta").textContent = `across ${plural(shop.locations.length, "location")}`;
}
$("#reset-data").addEventListener("click", async () => {
  const ok = await askDialog({ title: "Reset all data?", message: "This replaces your products, prices, locations and sales with the original demo data. It can't be undone.", confirmLabel: "Reset data", danger: true });
  if (!ok) return;
  shop = structuredClone(initialShop);
  selectedLocation = shop.locations[0]?.name ?? null;
  saleEdit = null;
  saveShop();
  notify("Data reset to the demo set.");
});
setTab("products");
renderAll();
