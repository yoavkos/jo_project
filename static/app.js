// Pop-up forms.
// A link with data-dialog="/dialog/..." loads that form into a <dialog> and opens it.
// A form with data-ajax saves in the background: on success the page reloads; on error the
// message shows inside the pop-up and nothing typed is lost.
// data-ajax="pick" (the small "new client" / "new group" window) instead adds what it made to
// the drop-downs of the pop-up underneath and selects it. An answer with `redirect` opens that page.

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
    pickNew(result.pick);
    form.closest("dialog").close();
  } else if (result.redirect) {
    location = result.redirect;
  } else {
    location.reload();
  }
}

// pick: [{name: "client_id", value: 7, label: "Dana", data: {price: 150}}, ...] — in that order,
// so a new group is chosen before its new semester.
function pickNew(pick) {
  pick.forEach(item => document.querySelectorAll(`#modal select[name=${item.name}]`).forEach(select => {
    const all = select.allOptions || [...select.options];
    if (!all.some(o => o.value === String(item.value))) {  // new: add it (an existing one is just chosen)
      const option = new Option(item.label, item.value);
      Object.entries(item.data).forEach(([key, value]) => option.dataset[key] = value ?? "");
      if (select.allOptions) select.allOptions.push(option);  // a list filtered by another drop-down
      select.add(option);
    }
    select.value = item.value;
    select.dispatchEvent(new Event("change"));
  }));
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
    let url = link.dataset.dialog;
    // data-pass="school_id": hand the value chosen in the form to the small pop-up (?school_id=3)
    const passed = link.dataset.pass && link.closest("form")?.elements[link.dataset.pass]?.value;
    if (passed) url += `&${link.dataset.pass}=${encodeURIComponent(passed)}`;
    openDialog(url, document.getElementById(link.dataset.target || "modal"));
  }));

  // A drop-down with data-child-of="school_id" shows only the options of the chosen school.
  root.querySelectorAll("select[data-child-of]").forEach(select => {
    const parent = select.form.elements[select.dataset.childOf];
    select.allOptions = [...select.options];
    const show = () => {
      const keep = select.value;
      select.replaceChildren(...select.allOptions.filter(o => !o.dataset.parent || o.dataset.parent === parent.value));
      select.value = [...select.options].some(o => o.value === keep) ? keep : "";
    };
    parent.addEventListener("change", show);
    show();
  });

  // Group times: choosing the start suggests an end 45 minutes later.
  root.querySelectorAll('[data-time="start"]').forEach(start => start.addEventListener("change", () => {
    const [hour, minute] = start.querySelectorAll("select");
    if (!hour.value || !minute.value) return;
    const end = start.closest("form").querySelectorAll('[data-time="end"] select');
    const total = (Number(hour.value) * 60 + Number(minute.value) + 45) % (24 * 60);
    end[0].value = String(Math.floor(total / 60)).padStart(2, "0");
    end[1].value = String(total % 60).padStart(2, "0");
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

  // A checkbox with data-toggle shows (and enables) the fieldset with the same data-toggled.
  root.querySelectorAll("input[data-toggle]").forEach(box => box.addEventListener("change", () => {
    const part = box.form.querySelector(`[data-toggled="${box.dataset.toggle}"]`);
    part.hidden = part.disabled = !box.checked;
  }));

  root.querySelectorAll("form[data-enroll]").forEach(wireEnrollment);

  // "Class payment" from the + menu: choosing a student's unpaid semester opens its payment form.
  root.querySelectorAll("select[data-open-payment]").forEach(select => select.addEventListener("change", () => {
    if (select.value) openDialog(`/classes/dialog/enrollment?id=${select.value}&pay=1`, select.closest("dialog"));
  }));

  // Class management: schools and groups that were open stay open after saving.
  root.querySelectorAll("details[data-fold]").forEach(fold => {
    if (openFolds().includes(fold.dataset.fold)) fold.open = true;
    fold.addEventListener("toggle", () => {
      const open = openFolds().filter(id => id !== fold.dataset.fold);
      if (fold.open) open.push(fold.dataset.fold);
      try { sessionStorage.setItem("folds", JSON.stringify(open)); } catch { /* not kept: fine */ }
    });
  });
}

function openFolds() {
  try { return JSON.parse(sessionStorage.getItem("folds")) || []; } catch { return []; }
}

// One student in one semester: the start date stays inside the semester, and changing it sets the
// price to the group's price for the days left (SPEC 5.4). (With a group drop-down, it also shows
// only that group's semesters.)
function wireEnrollment(form) {
  const group = form.querySelector("select[data-group]");
  const semester = form.querySelector("select[data-semester]");
  const start = form.querySelector("[data-start-date]");
  const price = form.querySelector("[data-pro-rata]");
  const amount = form.querySelector("[data-amount]");
  const editing = Boolean(price.value);  // editing keeps the saved price until the date changes
  semester.allOptions = [...semester.options];

  const chosen = () => semester.selectedOptions[0];
  function showGroupSemesters() {
    const keep = semester.value;
    semester.replaceChildren(...semester.allOptions.filter(o => o.dataset.group === group.value));
    const ids = [...semester.options].map(o => o.value);
    semester.value = ids.includes(keep) ? keep : ids[ids.length - 1] ?? "";
    semester.dispatchEvent(new Event("change"));
  }
  function setPrice() {
    const option = chosen();
    const hint = form.querySelector("[data-pro-rata-hint]");
    if (!option || !start.value) return;
    const days = (from, to) => (Date.parse(to) - Date.parse(from)) / 86400000 + 1;
    const from = start.value < option.dataset.start ? option.dataset.start : start.value;
    const full = Number(option.dataset.price);
    const value = Math.max(0, Math.round(full * days(from, option.dataset.end) / days(option.dataset.start, option.dataset.end)));
    price.value = value;
    if (amount) amount.value = value;
    hint.hidden = value === full;
    hint.querySelector("[data-full-price]").textContent = `₪${full}`;
  }
  semester.addEventListener("change", () => {
    const option = chosen();
    if (!option) return;
    start._flatpickr.set({ minDate: option.dataset.start, maxDate: option.dataset.end });
    if (!editing) start._flatpickr.setDate(option.dataset.start, false);
    if (!editing) setPrice();
  });
  start.addEventListener("change", setPrice);
  price.addEventListener("input", () => { if (amount) amount.value = price.value; });
  if (group) {
    group.addEventListener("change", showGroupSemesters);
    showGroupSemesters();
  } else {
    semester.dispatchEvent(new Event("change"));
  }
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

// Close the "+" menu when clicking anywhere else, or on one of its choices.
document.addEventListener("click", event => {
  const menu = document.querySelector(".add-menu");
  if (menu?.open && (!menu.contains(event.target) || event.target.closest(".menu a"))) menu.open = false;
});

wire(document);
