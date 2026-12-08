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
function loadShop() {
  try {
    const saved = localStorage.getItem(storageKey);
    if (!saved) return structuredClone(initialShop);
    const shop = JSON.parse(saved);
    if (!Array.isArray(shop.products) || !shop.prices || !Array.isArray(shop.locations)) throw new Error("Saved sales data has an invalid shape.");
    return shop;
  } catch (error) {
    if (error instanceof SyntaxError) {
      localStorage.removeItem(storageKey);
      return structuredClone(initialShop);
    }
    throw error;
  }
}
let shop = loadShop();
let selectedLocation = shop.locations[0]?.name ?? null;
let saleEditIndex = null;
let sortKey = "location";
let sortDirection = 1;
const money = (value) => Number(value || 0).toFixed(2);
const safe = (value) => String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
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
  const notice = document.querySelector("#tracker-notice");
  notice.textContent = message;
  notice.classList.remove("hidden");
  clearTimeout(notify.timeout);
  notify.timeout = setTimeout(() => notice.classList.add("hidden"), 3500);
}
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
function setTab(tab) {
  document.querySelectorAll(".tab").forEach((button) => {
    const active = button.dataset.tab === tab;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  });
  document.querySelectorAll(".tab-panel").forEach((panel) => {
    const active = panel.dataset.panel === tab;
    panel.classList.toggle("active", active);
    panel.hidden = !active;
  });
}
document.querySelectorAll(".tab").forEach((button) => button.addEventListener("click", () => setTab(button.dataset.tab)));

function renderProducts() {
  document.querySelector("#product-count").textContent = `${shop.products.length} PRODUCTS`;
  const body = document.querySelector("#products-body");
  body.replaceChildren();
  for (const product of shop.products) {
    const salesCount = shop.locations.reduce((total, location) => total + location.sales.filter(([name]) => name === product).length, 0);
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${safe(product)}</td><td>${productPrice(product) === null ? '<span class="status unset">NO PRICE</span>' : money(productPrice(product))}</td><td>${salesCount}</td><td><div class="table-action"><button type="button" data-edit-product="${safe(product)}">Rename</button><button type="button" data-delete-product="${safe(product)}">Delete</button></div></td>`;
    body.append(tr);
  }
  body.querySelectorAll("[data-edit-product]").forEach((button) => button.addEventListener("click", () => {
    const oldName = button.dataset.editProduct;
    const nextName = prompt("Rename product:", oldName)?.trim();
    if (!nextName || nextName === oldName) return;
    if (shop.products.some((name) => name.toLocaleLowerCase() === nextName.toLocaleLowerCase())) return notify("A product with that name already exists.");
    shop.products = shop.products.map((name) => name === oldName ? nextName : name);
    if (Object.prototype.hasOwnProperty.call(shop.prices, oldName)) {
      shop.prices[nextName] = shop.prices[oldName];
      delete shop.prices[oldName];
    }
    shop.locations.forEach((location) => location.sales.forEach((sale) => { if (sale[0] === oldName) sale[0] = nextName; }));
    saveShop();
  }));
  body.querySelectorAll("[data-delete-product]").forEach((button) => button.addEventListener("click", () => {
    const name = button.dataset.deleteProduct;
    if (!confirm(`Delete "${name}" and its prices and sales?`)) return;
    shop.products = shop.products.filter((product) => product !== name);
    delete shop.prices[name];
    shop.locations.forEach((location) => { location.sales = location.sales.filter(([product]) => product !== name); });
    saveShop();
  }));
}
document.querySelector("#product-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const input = document.querySelector("#product-name");
  const product = input.value.trim();
  if (shop.products.some((name) => name.toLocaleLowerCase() === product.toLocaleLowerCase())) return notify("That product already exists.");
  shop.products.push(product);
  input.value = "";
  saveShop();
});

function renderPrices() {
  const select = document.querySelector("#price-product");
  const previous = select.value;
  select.replaceChildren();
  shop.products.forEach((product) => select.add(new Option(product, product)));
  if (shop.products.includes(previous)) select.value = previous;
  document.querySelector("#prices-body").replaceChildren(...shop.products.map((product) => {
    const tr = document.createElement("tr");
    const price = productPrice(product);
    tr.innerHTML = `<td>${safe(product)}</td><td>${price === null ? "—" : money(price)}</td><td>${price === null ? '<span class="status unset">NOT SET</span>' : '<span class="status set">ACTIVE</span>'}</td><td><div class="table-action"><button type="button" data-price-product="${safe(product)}">Set price</button></div></td>`;
    return tr;
  }));
  document.querySelectorAll("[data-price-product]").forEach((button) => button.addEventListener("click", () => {
    select.value = button.dataset.priceProduct;
    document.querySelector("#price-value").value = productPrice(button.dataset.priceProduct) ?? "";
    document.querySelector("#price-value").focus();
  }));
}
document.querySelector("#price-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const product = document.querySelector("#price-product").value;
  if (!product) return notify("Add a product before setting its price.");
  shop.prices[product] = Number(document.querySelector("#price-value").value);
  document.querySelector("#price-value").value = "";
  saveShop();
});

function renderLocations() {
  document.querySelector("#location-count").textContent = `${shop.locations.length} LOCATIONS`;
  if (!shop.locations.some((location) => location.name === selectedLocation)) selectedLocation = shop.locations[0]?.name ?? null;
  const list = document.querySelector("#location-items");
  list.replaceChildren();
  shop.locations.forEach((location) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `location-option${selectedLocation === location.name ? " selected" : ""}`;
    button.innerHTML = `<strong>${safe(location.name)}</strong><span>${location.lat.toFixed(3)}, ${location.lng.toFixed(3)}</span>`;
    button.addEventListener("click", () => { selectedLocation = location.name; saleEditIndex = null; renderLocations(); });
    list.append(button);
  });
  const location = shop.locations.find((entry) => entry.name === selectedLocation);
  const head = document.querySelector("#location-detail-head");
  const form = document.querySelector("#sale-form");
  const salesBody = document.querySelector("#location-sales-body");
  salesBody.replaceChildren();
  if (!location) {
    head.innerHTML = '<div class="empty-state">Add or select a location to manage its sales.</div>';
    form.classList.add("hidden");
    return;
  }
  head.innerHTML = `<div><strong>${safe(location.name)}</strong><small>${location.lat.toFixed(4)}° LAT · ${location.lng.toFixed(4)}° LNG · ${money(locationRevenue(location))} revenue</small></div><div class="table-action"><button type="button" id="edit-location">Edit</button><button type="button" id="delete-location">Delete</button></div>`;
  document.querySelector("#edit-location").addEventListener("click", () => {
    const name = prompt("Location name:", location.name)?.trim();
    if (!name) return;
    if (shop.locations.some((entry) => entry !== location && entry.name.toLocaleLowerCase() === name.toLocaleLowerCase())) return notify("A location with that name already exists.");
    const latInput = prompt("Latitude:", location.lat);
    if (latInput === null) return;
    const lngInput = prompt("Longitude:", location.lng);
    if (lngInput === null) return;
    const lat = Number(latInput);
    const lng = Number(lngInput);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) return notify("Enter valid coordinates (latitude −90 to 90, longitude −180 to 180).");
    location.name = name;
    location.lat = lat;
    location.lng = lng;
    selectedLocation = name;
    saveShop();
  });
  document.querySelector("#delete-location").addEventListener("click", () => {
    if (!confirm(`Delete ${location.name} and its sales?`)) return;
    shop.locations = shop.locations.filter((entry) => entry !== location);
    selectedLocation = shop.locations[0]?.name ?? null;
    saveShop();
  });
  const productSelect = document.querySelector("#sale-product");
  const oldProduct = productSelect.value;
  productSelect.replaceChildren();
  shop.products.forEach((product) => productSelect.add(new Option(product, product)));
  if (shop.products.includes(oldProduct)) productSelect.value = oldProduct;
  form.classList.toggle("hidden", shop.products.length === 0);
  form.querySelector("button[type=submit]").innerHTML = saleEditIndex === null ? "Add sale <b>+</b>" : "Save sale <b>↗</b>";
  location.sales.forEach(([product, quantity], index) => {
    const tr = document.createElement("tr");
    const price = productPrice(product);
    tr.innerHTML = `<td>${safe(product)}</td><td>${quantity}</td><td>${price === null ? "—" : money(price)}</td><td class="revenue">${money((price ?? 0) * quantity)}</td><td><div class="table-action"><button type="button" data-edit-sale="${index}">Edit</button><button type="button" data-delete-sale="${index}">Delete</button></div></td>`;
    salesBody.append(tr);
  });
  salesBody.querySelectorAll("[data-edit-sale]").forEach((button) => button.addEventListener("click", () => {
    saleEditIndex = Number(button.dataset.editSale);
    const [product, quantity] = location.sales[saleEditIndex];
    productSelect.value = product;
    document.querySelector("#sale-quantity").value = quantity;
    form.querySelector("button[type=submit]").innerHTML = "Save sale <b>↗</b>";
  }));
  salesBody.querySelectorAll("[data-delete-sale]").forEach((button) => button.addEventListener("click", () => {
    location.sales.splice(Number(button.dataset.deleteSale), 1);
    saleEditIndex = null;
    saveShop();
  }));
}
document.querySelector("#location-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = document.querySelector("#location-name").value.trim();
  if (shop.locations.some((location) => location.name.toLocaleLowerCase() === name.toLocaleLowerCase())) return notify("That location already exists.");
  const location = { name, lat: Number(document.querySelector("#location-lat").value), lng: Number(document.querySelector("#location-lng").value), sales: [] };
  shop.locations.push(location);
  selectedLocation = name;
  event.currentTarget.reset();
  saveShop();
});
document.querySelector("#sale-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const location = shop.locations.find((entry) => entry.name === selectedLocation);
  const product = document.querySelector("#sale-product").value;
  const quantity = Number(document.querySelector("#sale-quantity").value);
  if (!location || !product || !Number.isInteger(quantity) || quantity < 1) return notify("Choose a product and enter a whole-number quantity.");
  if (saleEditIndex === null) location.sales.push([product, quantity]);
  else location.sales[saleEditIndex] = [product, quantity];
  saleEditIndex = null;
  event.currentTarget.reset();
  saveShop();
});

function renderSales() {
  const filters = Object.fromEntries([...document.querySelectorAll("[data-filter]")].map((input) => [input.dataset.filter, input.value.trim().toLocaleLowerCase()]));
  const all = allSales();
  const filtered = all.filter((sale) =>
    sale.product.toLocaleLowerCase().includes(filters.product) &&
    sale.location.toLocaleLowerCase().includes(filters.location) &&
    (!filters.quantity || String(sale.quantity).includes(filters.quantity)) &&
    (!filters.price || String(sale.price ?? "").includes(filters.price))
  ).sort((a, b) => {
    const left = a[sortKey] ?? 0;
    const right = b[sortKey] ?? 0;
    return (typeof left === "number" ? left - right : String(left).localeCompare(String(right))) * sortDirection;
  });
  const body = document.querySelector("#sales-body");
  body.replaceChildren();
  filtered.forEach((sale) => {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${safe(sale.product)}</td><td>${safe(sale.location)}</td><td>${sale.quantity}</td><td>${sale.price === null ? '<span class="status unset">NO PRICE</span>' : money(sale.price)}</td><td class="revenue">${sale.price === null ? "—" : money(sale.revenue)}</td>`;
    body.append(tr);
  });
  document.querySelector("#sales-count").textContent = `${filtered.length} / ${all.length} ENTRIES`;
  const quantity = filtered.reduce((sum, sale) => sum + sale.quantity, 0);
  const revenue = filtered.reduce((sum, sale) => sum + sale.revenue, 0);
  document.querySelector("#sales-foot").innerHTML = `<tr><td colspan="2">FILTERED TOTALS</td><td>${quantity}</td><td></td><td class="revenue">${money(revenue)}</td></tr>`;
}
document.querySelectorAll("[data-filter]").forEach((input) => input.addEventListener("input", renderSales));
document.querySelectorAll("[data-sort]").forEach((button) => button.addEventListener("click", () => {
  const key = button.dataset.sort;
  sortDirection = sortKey === key ? -sortDirection : 1;
  sortKey = key;
  renderSales();
}));
document.querySelector("#clear-filters").addEventListener("click", () => {
  document.querySelectorAll("[data-filter]").forEach((input) => { input.value = ""; });
  renderSales();
});

function renderReports() {
  const container = document.querySelector("#reports-content");
  container.replaceChildren();
  let total = 0;
  for (const location of shop.locations) {
    const totals = new Map(shop.products.map((product) => [product, 0]));
    location.sales.forEach(([product, quantity]) => totals.set(product, (totals.get(product) ?? 0) + (productPrice(product) ?? 0) * Number(quantity)));
    const revenue = [...totals.values()].reduce((sum, amount) => sum + amount, 0);
    total += revenue;
    const section = document.createElement("section");
    section.className = "report-location";
    const heading = document.createElement("div");
    heading.className = "report-location-header";
    heading.innerHTML = `<h3>${safe(location.name)}</h3><span>${money(revenue)}</span>`;
    const table = document.createElement("div");
    table.className = "table-wrap";
    const rows = shop.products.map((product) => `<tr><td>${safe(product)}</td><td>${productPrice(product) === null ? '<span class="status unset">NO PRICE</span>' : money(productPrice(product))}</td><td>${location.sales.filter(([name]) => name === product).reduce((sum, [, quantity]) => sum + Number(quantity), 0)}</td><td class="revenue">${money(totals.get(product) ?? 0)}</td></tr>`).join("");
    table.innerHTML = `<table class="tracker-table"><thead><tr><th>PRODUCT</th><th>UNIT PRICE</th><th>QUANTITY SOLD</th><th>REVENUE</th></tr></thead><tbody>${rows || '<tr><td colspan="4" class="empty-state">No products yet.</td></tr>'}</tbody><tfoot><tr><td colspan="3">LOCATION TOTAL</td><td class="revenue">${money(revenue)}</td></tr></tfoot></table>`;
    section.append(heading, table);
    container.append(section);
  }
  const grand = document.createElement("div");
  grand.className = "report-total";
  grand.innerHTML = `<span>COMBINED REVENUE · ${shop.locations.length} LOCATIONS</span><strong>${money(total)}</strong>`;
  container.append(grand);
}
function renderAll() {
  renderProducts();
  renderPrices();
  renderLocations();
  renderSales();
  renderReports();
  document.querySelector("#headline-revenue").textContent = money(shop.locations.reduce((sum, location) => sum + locationRevenue(location), 0));
}
renderAll();
