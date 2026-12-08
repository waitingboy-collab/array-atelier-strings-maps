const wordInput = document.querySelector("#word-input");
const wordOutput = document.querySelector("#word-output");
const wordTotal = document.querySelector("#word-total");

function countWordOccurrences(text) {
  const words = text.toLocaleLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const counts = new Map();
  for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
  return [...counts].sort(([wordA, countA], [wordB, countB]) => countB - countA || wordA.localeCompare(wordB));
}

function renderWordCounts() {
  const entries = countWordOccurrences(wordInput.value);
  const total = entries.reduce((sum, [, count]) => sum + count, 0);
  wordTotal.textContent = `${total} ${total === 1 ? "word" : "words"} · ${entries.length} unique`;
  wordOutput.replaceChildren();
  if (!entries.length) {
    wordOutput.innerHTML = '<p class="empty-output">Add some text to see the frequency map.</p>';
    return;
  }
  const maxCount = entries[0][1];
  for (const [word, count] of entries) {
    const row = document.createElement("div");
    row.className = "word-row";
    const name = document.createElement("span");
    name.className = "word-name";
    name.textContent = word;
    const track = document.createElement("span");
    track.className = "word-track";
    const fill = document.createElement("i");
    fill.style.width = `${count / maxCount * 100}%`;
    track.append(fill);
    const amount = document.createElement("span");
    amount.className = "word-count";
    amount.textContent = count;
    row.append(name, track, amount);
    wordOutput.append(row);
  }
}
document.querySelector("#count-words").addEventListener("click", renderWordCounts);
renderWordCounts();

function sortProducts(products, formatAsHTML = false) {
  const sorted = [...products].map((item) => item.trim()).filter(Boolean).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  if (formatAsHTML) return `<ol>\n${sorted.map((item) => `  <li>${escapeHTML(item)}</li>`).join("\n")}\n</ol>`;
  return sorted.map((item, index) => `${index + 1}.${item}`).join("\n");
}
function escapeHTML(value) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}
const productInput = document.querySelector("#product-input");
const productOutput = document.querySelector("#product-output");
function renderSortedProducts() {
  const products = productInput.value.split(/[,\n]+/u);
  const html = document.querySelector("#html-format").checked;
  const result = sortProducts(products, html);
  productOutput.replaceChildren();
  if (html && result) {
    const list = document.createElement("ol");
    for (const item of products.map((name) => name.trim()).filter(Boolean).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))) {
      const li = document.createElement("li");
      li.textContent = item;
      list.append(li);
    }
    productOutput.append(list);
  } else productOutput.textContent = result || "Enter some products to sort.";
  document.querySelector("#product-result-label").textContent = html ? "HTML preview" : "Sorted output";
}
document.querySelector("#sort-products").addEventListener("click", renderSortedProducts);
document.querySelector("#html-format").addEventListener("change", renderSortedProducts);
document.querySelector("#copy-products").addEventListener("click", async () => {
  const result = sortProducts(productInput.value.split(/[,\n]+/u), document.querySelector("#html-format").checked);
  try {
    await navigator.clipboard.writeText(result);
    document.querySelector("#copy-products").textContent = "Copied";
    setTimeout(() => { document.querySelector("#copy-products").textContent = "Copy"; }, 1200);
  } catch {
    document.querySelector("#copy-products").textContent = "Copy unavailable";
    setTimeout(() => { document.querySelector("#copy-products").textContent = "Copy"; }, 1600);
  }
});
renderSortedProducts();

function processArrayCommands(input) {
  if (!input.length) throw new Error("Provide an initial array.");
  const values = input[0].trim().split(/\s+/u).filter(Boolean).map(Number);
  if (values.some((value) => !Number.isFinite(value))) throw new Error("The initial array must contain numbers.");
  for (const line of input.slice(1).filter((command) => command.trim())) {
    const [operation, ...args] = line.trim().split(/\s+/u);
    const numbers = args.map(Number);
    if (numbers.some((value) => !Number.isFinite(value))) throw new Error(`Invalid numeric argument in "${line}".`);
    switch (operation) {
      case "Add":
        if (numbers.length !== 1) throw new Error("Add requires one number.");
        values.push(numbers[0]);
        break;
      case "Remove":
        if (numbers.length !== 1) throw new Error("Remove requires one number.");
        for (let index = values.length - 1; index >= 0; index--) if (values[index] === numbers[0]) values.splice(index, 1);
        break;
      case "RemoveAt":
        if (numbers.length !== 1 || !Number.isInteger(numbers[0]) || numbers[0] < 0 || numbers[0] >= values.length) throw new Error("RemoveAt requires a valid array index.");
        values.splice(numbers[0], 1);
        break;
      case "Insert":
        if (numbers.length !== 2 || !Number.isInteger(numbers[1]) || numbers[1] < 0 || numbers[1] > values.length) throw new Error("Insert requires a number and a valid array index.");
        values.splice(numbers[1], 0, numbers[0]);
        break;
      default:
        throw new Error(`Unknown command "${operation}".`);
    }
  }
  return values;
}
const commandsInput = document.querySelector("#commands-input");
const arrayOutput = document.querySelector("#array-output");
document.querySelector("#run-commands").addEventListener("click", () => {
  const log = document.querySelector("#command-log");
  try {
    const lines = commandsInput.value.split(/\r?\n/u);
    const result = processArrayCommands(lines);
    arrayOutput.replaceChildren(...result.map((number) => {
      const item = document.createElement("li");
      item.textContent = number;
      return item;
    }));
    const applied = Math.max(0, lines.filter((line) => line.trim()).length - 1);
    log.textContent = `${applied} ${applied === 1 ? "operation" : "operations"} applied`;
    log.classList.remove("is-error");
    document.querySelector("#array-length").textContent = `${result.length} ${result.length === 1 ? "item" : "items"}`;
  } catch (error) {
    log.textContent = error.message;
    log.classList.add("is-error");
  }
});

let contacts = [
  { id: 1, name: "Peter Ivanov", phone: "0888 999-111", email: "pp@yahoo.com", comments: "Friend" },
  { id: 2, name: "Maria Petrova", phone: "0805 777-8888", email: "m@abv.bg", comments: "Design team" },
  { id: 3, name: "Nikolay Georgiev", phone: "+359 888 124 560", email: "nikolay@example.com", comments: "Neighbor" }
];
let nextContactId = 4;
let contactsSorted = false;
const contactForm = document.querySelector("#contact-form");
function renderContacts() {
  const query = document.querySelector("#contact-search").value.trim().toLocaleLowerCase();
  const visible = contacts.filter((contact) => Object.values(contact).some((value) => String(value).toLocaleLowerCase().includes(query)));
  if (contactsSorted) visible.sort((a, b) => a.name.localeCompare(b.name));
  const rows = document.querySelector("#contact-rows");
  rows.replaceChildren();
  for (const contact of visible) {
    const tr = document.createElement("tr");
    const name = document.createElement("td");
    const nameWrap = document.createElement("div");
    nameWrap.className = "contact-name-cell";
    name.append(nameWrap);
    const avatar = document.createElement("span");
    avatar.className = "contact-avatar";
    avatar.textContent = contact.name.trim().split(/\s+/u).map((part) => part[0]).join("").slice(0, 2).toUpperCase();
    nameWrap.append(avatar, document.createTextNode(contact.name));
    tr.append(name, cell(contact.phone), cell(contact.email), cell(contact.comments));
    const actions = document.createElement("td");
    const actionWrap = document.createElement("div");
    actionWrap.className = "row-actions";
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "button button-ghost";
    edit.textContent = "Edit";
    edit.setAttribute("aria-label", `Edit ${contact.name}`);
    edit.addEventListener("click", () => editContact(contact.id));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "button button-ghost is-danger";
    remove.textContent = "Delete";
    remove.setAttribute("aria-label", `Delete ${contact.name}`);
    remove.addEventListener("click", () => {
      contacts = contacts.filter((entry) => entry.id !== contact.id);
      renderContacts();
    });
    actionWrap.append(edit, remove);
    actions.append(actionWrap);
    tr.append(actions);
    rows.append(tr);
  }
  document.querySelector("#contacts-empty").classList.toggle("hidden", visible.length > 0);
  document.querySelector("#contact-count").textContent = `${contacts.length} ${contacts.length === 1 ? "contact" : "contacts"}`;
}
function cell(value) {
  const td = document.createElement("td");
  td.textContent = value || "—";
  return td;
}
function editContact(id) {
  const contact = contacts.find((entry) => entry.id === id);
  if (!contact) return;
  document.querySelector("#contact-id").value = contact.id;
  document.querySelector("#contact-name").value = contact.name;
  document.querySelector("#contact-phone").value = contact.phone;
  document.querySelector("#contact-email").value = contact.email;
  document.querySelector("#contact-comments").value = contact.comments;
  document.querySelector("#contact-submit").textContent = "Save changes";
  document.querySelector("#cancel-contact-edit").classList.remove("hidden");
  document.querySelector("#contact-name").focus();
}
function resetContactForm() {
  contactForm.reset();
  document.querySelector("#contact-id").value = "";
  document.querySelector("#contact-submit").textContent = "Add contact";
  document.querySelector("#cancel-contact-edit").classList.add("hidden");
}
contactForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const contact = {
    name: document.querySelector("#contact-name").value.trim(),
    phone: document.querySelector("#contact-phone").value.trim(),
    email: document.querySelector("#contact-email").value.trim(),
    comments: document.querySelector("#contact-comments").value.trim()
  };
  const id = Number(document.querySelector("#contact-id").value);
  if (id) contacts = contacts.map((entry) => entry.id === id ? { ...contact, id } : entry);
  else contacts.push({ ...contact, id: nextContactId++ });
  resetContactForm();
  renderContacts();
});
document.querySelector("#contact-search").addEventListener("input", renderContacts);
document.querySelector("#sort-contacts").addEventListener("click", (event) => {
  contactsSorted = !contactsSorted;
  event.currentTarget.setAttribute("aria-pressed", String(contactsSorted));
  event.currentTarget.textContent = contactsSorted ? "Sorted A–Z ✓" : "Sort A–Z";
  renderContacts();
});
document.querySelector("#cancel-contact-edit").addEventListener("click", resetContactForm);
renderContacts();

// Native switch where supported (Safari); styled, role="switch" checkbox elsewhere
if (!("switch" in HTMLInputElement.prototype)) {
  for (const input of document.querySelectorAll("input[type=checkbox][switch]")) {
    input.classList.add("switch-fallback");
    input.setAttribute("role", "switch");
  }
}
