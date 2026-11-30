// Pop-up forms.
// A link with data-dialog="/dialog/..." loads that form into a <dialog> and opens it.
// A form with data-ajax saves in the background: on success the page reloads; on error the
// message shows inside the pop-up and nothing typed is lost.
// data-ajax="pick" (the small "new client" window) instead adds the new client to the
// client list of the pop-up underneath and selects it.

async function openDialog(url, dialog) {
  const response = await fetch(url);
  dialog.innerHTML = await response.text();
  if (!dialog.open) dialog.showModal();
  wire(dialog);
}

async function submitForm(event) {
  event.preventDefault();
  const form = event.target;
  const response = await fetch(form.action, { method: "POST", body: new FormData(form) });
  const result = await response.json();
  if (!result.ok) {
    const error = form.querySelector(".form-error");
    error.textContent = result.error;
    error.hidden = false;
    return;
  }
  if (form.dataset.ajax === "pick") {
    pickNewClient(result);
    form.closest("dialog").close();
  } else {
    location.reload();
  }
}

function pickNewClient(client) {
  document.querySelectorAll("#modal select[data-client]").forEach(select => {
    select.add(new Option(client.name, client.id));
    select.lastElementChild.dataset.price = client.price ?? "";
    select.lastElementChild.dataset.left = client.left;
    select.value = client.id;
    select.dispatchEvent(new Event("change"));
  });
}

function wire(root) {
  // Dates: a calendar that shows day/month/year (31/12/2027) and sends 2027-12-31 to the server.
  root.querySelectorAll("input[data-date]").forEach(input => flatpickr(input, {
    dateFormat: "Y-m-d", altInput: true, altFormat: "d/m/Y", allowInput: true,
    static: Boolean(input.closest("dialog")),  // keep the calendar inside a pop-up, not behind it
    locale: document.documentElement.lang === "fr" ? "fr" : "default",
  }));

  root.querySelectorAll("[data-dialog]").forEach(link => link.addEventListener("click", event => {
    event.preventDefault();
    openDialog(link.dataset.dialog, document.getElementById(link.dataset.target || "modal"));
  }));
  root.querySelectorAll("form[data-ajax]").forEach(form => form.addEventListener("submit", submitForm));
  root.querySelectorAll("[data-close]").forEach(button =>
    button.addEventListener("click", () => button.closest("dialog").close()));

  // Tabs inside a pop-up: buttons with data-tab show the panel with the same data-panel.
  root.querySelectorAll("[data-tab]").forEach(button => button.addEventListener("click", () => {
    const box = button.closest("[data-tabs]");
    box.querySelectorAll("[data-tab]").forEach(b => b.classList.toggle("current", b === button));
    box.querySelectorAll("[data-panel]").forEach(p => p.hidden = p.dataset.panel !== button.dataset.tab);
  }));

  // Lesson form: "paid on the spot" shows the payment fields.
  root.querySelectorAll("input[name=kind]").forEach(radio => radio.addEventListener("change", () => {
    const form = radio.form;
    const spot = form.querySelector(".spot-fields");
    spot.hidden = spot.disabled = form.kind.value !== "spot";
    showLessonsLeft(form);
  }));

  // Picking a client fills in their usual price and shows how many lessons they have left.
  root.querySelectorAll("select[data-client]").forEach(select => select.addEventListener("change", () => {
    const price = select.selectedOptions[0]?.dataset.price;
    select.form.querySelectorAll("[data-client-price]").forEach(input => { if (price) input.value = price; });
    showLessonsLeft(select.form);
  }));
  root.querySelectorAll("input[name=count]").forEach(input =>
    input.addEventListener("input", () => showLessonsLeft(input.form)));
  root.querySelectorAll("form[action='/lessons/save']").forEach(showLessonsLeft);  // client already chosen
}

// Lesson form, "from a package": always show the client's lessons left; in orange, with a link
// to add a package, when there aren't enough for this lesson.
function showLessonsLeft(form) {
  const box = form.querySelector("[data-left-warning]");
  if (!box) return;
  const option = form.client_id.selectedOptions[0];
  const left = Number(option?.dataset.left ?? 0);
  const short = left < Number(form.count.value || 1);
  box.hidden = !(option?.value && form.kind.value === "package");
  box.classList.toggle("short", short);
  box.querySelector("[data-left-count]").textContent = left;
  box.querySelectorAll("[data-short-only]").forEach(el => el.hidden = !short);
}

// Close the "+" menu when clicking anywhere else.
document.addEventListener("click", event => {
  const menu = document.querySelector(".add-menu");
  if (menu?.open && !menu.contains(event.target)) menu.open = false;
});

wire(document);
