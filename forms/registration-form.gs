/**
 * Builds the registration form for Johanna's French classes and private lessons, with its responses sheet.
 *
 * General on purpose: nothing in it is tied to one school. The school is one drop-down list, and a
 * new school is just a new choice added in the Forms editor — no code, no new form. The app finds
 * the child's group by school + module; the group's day, hours and price live in the app.
 *
 *   1. The child and the parent      -> a student (classes) or a client (private lessons)
 *   2. "Registration for": a class at school / private lessons
 *   3. Class: school, module, payment method.   Private: preferred days and hours, payment, level
 *   4. Notes and the conditions to accept
 *
 * How to run: see forms/README.md. createForm makes a NEW form; updateForm rebuilds the questions of
 * the form you already have, so its link, its answers and the app's connection stay the same.
 */

const CONFIG = {
  // The app's sheet (Settings → "Open it in Google Sheets" — copy that address). The script remembers
  // it after one run. "form" is only for a form the script doesn't know: its edit address.
  appSheet: "",
  form: "",
  title: "Inscription — Cours de français",
  // The school list starts with one example choice (Forms needs at least one): replace it with the
  // real schools in the Forms editor, spelled exactly as in the app.
  schools: ["École 1 (à modifier)"],
  // The modules, named as in the app, and what each one is: parents read it next to the choice. (Forms
  // can't show a text that changes with the choice on the same page.) The app gets only the name.
  modules: [
    { name: "Module 1", about: "Mon enfant ne sait pas encore lire et écrire en français. Il va apprendre l’alphabet et les sons simples." },
    { name: "Module 2", about: "Mon enfant connaît l’alphabet et les sons simples. Il va apprendre les sons complexes et perfectionner sa lecture et son écriture." },
    { name: "Module 3", about: "Mon enfant sait déjà lire et écrire en français. Il va commencer à travailler sérieusement l’orthographe, la grammaire et la conjugaison." },
    { name: "Module 4", about: "Mon enfant connaît déjà les bases de la grammaire et de la conjugaison. Il va les consolider et travailler des notions plus complexes." },
    { name: "Module 5", about: "Mon enfant possède un bon niveau de français écrit. Il va approfondir la grammaire, l’orthographe, la conjugaison et la compréhension de textes." },
    { name: "Module 6", about: "Mon enfant possède un niveau avancé. Il va développer sa maîtrise de la langue, sa compréhension et surtout sa production écrite." },
  ],
  payments: ["Chèques", "Espèces", "Virement bancaire", "PayBox"],
  // Private lessons, as in her contract. The hours are the whole day, on the hour; a parent can give up
  // to "slots" wishes of one day + one hour.
  privatePayments: ["PayBox", "Virement bancaire", "TWINT", "Espèces"],
  slots: 5,
  days: ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi"],
  hours: Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, "0") + ":00"),
  conditions: [
    "Inscription annuelle (septembre à juin) ; les horaires et le tarif du groupe sont communiqués à l'inscription.",
    "Ouverture d'un groupe à partir de 8 élèves ; sinon le paiement est annulé.",
    "Le premier cours est un cours d'essai : si l'enfant ne poursuit pas, seul ce cours est dû.",
    "Aucun remboursement en cas d'absence ou d'arrêt en cours d'année.",
    "En cas de situation exceptionnelle (maladie, guerre…), les cours ont lieu sur Zoom, avec un(e) remplaçant(e) ou sont reportés.",
    "Respect de l'enseignante, des autres élèves, du matériel et des locaux ; téléphone portable interdit pendant les cours.",
  ],
  privateConditions: [
    "Annulation ou report : au moins 48 h à l'avance ; sinon le cours est facturé.",
    "Le paiement valide la réservation ; aucun remboursement pour les cours non utilisés.",
  ],
};

// The exact texts the app reads — keep them as they are once the form is in use.
const TEXT = {
  child: "Nom et prénom de l'enfant",
  birth: "Date de naissance",
  parent: "Nom et prénom du parent",
  phone: "Téléphone du parent",
  address: "Adresse",
  kind: "Inscription pour",
  kindClass: "Hug (cours à l'école)",
  kindPrivate: "Cours particuliers",
  school: "École",
  module: "Quel module correspond au niveau de votre enfant ?",
  payment: "Mode de paiement",
  day: "Jour souhaité",
  hour: "Heure souhaitée",
  another: "Ajouter un autre jour et une autre heure ?",
  anotherYes: "➕ Oui, ajouter",
  anotherNo: "Non, continuer",
  privateLevel: "Niveau / classe",
  notes: "Remarques",
  consent: "Conditions",
  consentChoice: "J'ai lu et j'accepte les conditions, et je m'engage à régler le montant total du cours.",
};

function bullets(lines) {
  return lines.map((line) => "• " + line).join("\n");
}

const ABOUT = " — "; // between a module's name and its explanation

/** Write all the questions into an empty form. */
function fillForm(form, schools) {
  form.setDescription(
    "Cours de français pour enfants francophones.\n" +
    "Lecture et écriture selon la méthode syllabique, avec des activités et des jeux.\n" +
    "Une inscription par enfant.");
  form.setCollectEmail(true);
  form.setProgressBar(true);

  // 1. The child and the parent
  form.addTextItem().setTitle(TEXT.child).setRequired(true);
  form.addDateItem().setTitle(TEXT.birth).setRequired(true);
  form.addTextItem().setTitle(TEXT.parent).setRequired(true);
  form.addTextItem().setTitle(TEXT.phone).setRequired(true)
    .setValidation(FormApp.createTextValidation()
      .requireTextMatchesPattern("^[+0-9 ()./-]{9,}$")
      .setHelpText("Un numéro de téléphone, par exemple 054-1234567").build());
  form.addTextItem().setTitle(TEXT.address);
  const kind = form.addMultipleChoiceItem().setTitle(TEXT.kind).setRequired(true);

  // 3a. Class at school
  const classPage = form.addPageBreakItem().setTitle(TEXT.kindClass);
  form.addListItem().setTitle(TEXT.school).setRequired(true).setChoiceValues(schools);
  form.addMultipleChoiceItem().setTitle(TEXT.module).setRequired(true)
    .setChoiceValues(CONFIG.modules.map((m) => m.name + (m.about ? ABOUT + m.about : "")));
  form.addMultipleChoiceItem().setTitle(TEXT.payment).setRequired(true).setChoiceValues(CONFIG.payments);

  // 3b. Private lessons
  // Forms has no "+" button: each page asks for one day and hour, then whether to add another, which
  // leads to the next page like it. "No" goes on to the payment.
  const slots = Array.from({ length: CONFIG.slots }, (_, i) => {
    const page = form.addPageBreakItem().setTitle(i ? `${TEXT.kindPrivate} — choix ${i + 1}` : TEXT.kindPrivate);
    if (!i) page.setHelpText(bullets(CONFIG.privateConditions));
    form.addMultipleChoiceItem().setTitle(TEXT.day).setRequired(true).setChoiceValues(CONFIG.days);
    form.addListItem().setTitle(TEXT.hour).setRequired(true).setChoiceValues(CONFIG.hours);
    const another = i < CONFIG.slots - 1 ? form.addMultipleChoiceItem().setTitle(TEXT.another).setRequired(true) : null;
    return { page, another };
  });
  const privatePage = slots[0].page;
  const paymentPage = form.addPageBreakItem().setTitle(TEXT.kindPrivate);
  form.addMultipleChoiceItem().setTitle(TEXT.payment).setRequired(true).setChoiceValues(CONFIG.privatePayments);
  form.addTextItem().setTitle(TEXT.privateLevel);

  // 4. Notes and conditions — everyone ends here
  const lastPage = form.addPageBreakItem().setTitle(TEXT.consent).setHelpText(bullets(CONFIG.conditions));
  form.addParagraphTextItem().setTitle(TEXT.notes);
  form.addCheckboxItem().setTitle(TEXT.consent).setRequired(true).setChoiceValues([TEXT.consentChoice]);

  // Where each answer leads. A page break's "go to" applies when the page before it is finished,
  // so this one makes the class page jump over the private page, straight to the end.
  kind.setChoices([kind.createChoice(TEXT.kindClass, classPage), kind.createChoice(TEXT.kindPrivate, privatePage)]);
  privatePage.setGoToPage(lastPage);
  slots.forEach(({ another }, i) => {
    if (another) another.setChoices([another.createChoice(TEXT.anotherYes, slots[i + 1].page),
                                     another.createChoice(TEXT.anotherNo, paymentPage)]);
  });
}

function createForm() {
  const form = FormApp.create(CONFIG.title);
  fillForm(form, CONFIG.schools);

  // The responses sheet, in the same Drive
  const sheet = SpreadsheetApp.create(`${CONFIG.title} (réponses)`);
  form.setDestination(FormApp.DestinationType.SPREADSHEET, sheet.getId());

  PropertiesService.getScriptProperties().setProperty("formId", form.getId()); // for connectToApp
  Logger.log("Form for parents:  " + form.getPublishedUrl());
  Logger.log("Edit the form:     " + form.getEditUrl());
  Logger.log("Responses sheet:   " + sheet.getUrl());
}

/** Rebuild the questions of the form you already have, after a change in this script. Same link, same
 *  connection to the app, and the school list as it is now in the form. Other changes made by hand in
 *  the Forms editor are replaced by what this script says. */
function updateForm() {
  appSheetAddress(); // first, so a missing address stops here and the form isn't touched
  const form = theForm();
  const schoolItem = form.getItems(FormApp.ItemType.LIST).find((item) => item.getTitle() === TEXT.school);
  const schools = schoolItem ? schoolItem.asListItem().getChoices().map((choice) => choice.getValue()) : CONFIG.schools;
  while (form.getItems().length) form.deleteItem(0); // from the top: a page can't go while a choice still leads to it
  fillForm(form, schools);
  Logger.log("Updated. Schools kept: " + schools.join(", "));
  Logger.log("Form for parents:  " + form.getPublishedUrl());
}

// --- Sending the answers to the app ------------------------------------------------------------
// The app can only see its own sheet, so each answer is copied into that sheet's "Registrations"
// tab, with the columns the app expects. Run connectToApp once (it also copies earlier answers);
// from then on every new answer is copied by itself.

const APP_TAB = "Registrations";
const APP_COLUMNS = ["id", "received", "email", "child", "birth", "parent", "phone", "address", "kind", "school", "grade",
                     "payment", "private_when", "private_level", "notes", "status", "record_id"];
const FROM_QUESTION = {
  [TEXT.child]: "child", [TEXT.birth]: "birth", [TEXT.parent]: "parent", [TEXT.phone]: "phone", [TEXT.address]: "address",
  [TEXT.kind]: "kind", [TEXT.school]: "school", [TEXT.module]: "grade", [TEXT.payment]: "payment",
  [TEXT.privateLevel]: "private_level", [TEXT.notes]: "notes",
};

function theForm() {
  const id = PropertiesService.getScriptProperties().getProperty("formId");
  if (id) return FormApp.openById(id);
  if (CONFIG.form) return FormApp.openByUrl(CONFIG.form);
  const trigger = ScriptApp.getProjectTriggers().find((t) => t.getHandlerFunction() === "sendToApp"); // already connected
  if (trigger) return FormApp.openById(trigger.getTriggerSourceId());
  throw new Error("Put the form's edit address in CONFIG.form (or run createForm first).");
}

/** The app's sheet address: from CONFIG, or remembered from an earlier run. */
function appSheetAddress() {
  const saved = PropertiesService.getScriptProperties();
  if (CONFIG.appSheet) saved.setProperty("appSheet", CONFIG.appSheet);
  const address = CONFIG.appSheet || saved.getProperty("appSheet");
  if (!address) throw new Error("Put the app's sheet address in CONFIG.appSheet.");
  return address;
}

function appTab() {
  const book = SpreadsheetApp.openByUrl(appSheetAddress());
  const tab = book.getSheetByName(APP_TAB) || book.insertSheet(APP_TAB);
  if (tab.getLastRow() === 0) {
    tab.appendRow(APP_COLUMNS);
    tab.setFrozenRows(1);
  }
  // everything but the id stays text: Sheets would otherwise drop a phone's leading 0 and turn dates into date cells
  tab.getRange(1, 2, tab.getMaxRows(), APP_COLUMNS.length - 1).setNumberFormat("@");
  return tab;
}

/** One answer as a row of the app's Registrations tab. */
function rowOf(response) {
  const row = { id: response.getTimestamp().getTime(), email: response.getRespondentEmail() || "", status: "new", record_id: "",
                received: Utilities.formatDate(response.getTimestamp(), Session.getScriptTimeZone(), "yyyy-MM-dd'T'HH:mm:ss") };
  const wishes = []; // "Dimanche 16:00", one per page filled in
  response.getItemResponses().forEach((answer) => {
    const title = answer.getItem().getTitle();
    const value = [].concat(answer.getResponse()).join(", "); // ticked boxes come as a list; a date is already "yyyy-mm-dd"
    const column = FROM_QUESTION[title];
    if (title === TEXT.module) row[column] = value.split(ABOUT)[0]; // "Module 3", without the explanation
    else if (column) row[column] = value;
    else if (title === TEXT.day) wishes.push(value);
    else if (title === TEXT.hour) wishes[wishes.length - 1] += " " + value; // the hour follows its day
  });
  row.private_when = wishes.join(", ");
  return APP_COLUMNS.map((column) => (row[column] === undefined ? "" : row[column]));
}

/** Run once: copy the answers so far, and copy every new answer from now on. */
function connectToApp() {
  const form = theForm();
  const tab = appTab();
  const known = new Set(tab.getRange(1, 1, tab.getLastRow(), 1).getValues().map((cells) => String(cells[0])));
  const rows = form.getResponses().map(rowOf).filter((row) => !known.has(String(row[0])));
  if (rows.length) tab.getRange(tab.getLastRow() + 1, 1, rows.length, APP_COLUMNS.length).setValues(rows);
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === "sendToApp").forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger("sendToApp").forForm(form).onFormSubmit().create();
  Logger.log(`Connected. ${rows.length} earlier answer(s) copied; new answers will be copied by themselves.`);
}

/** Runs by itself on every new answer. */
function sendToApp(event) {
  appTab().appendRow(rowOf(event.response));
}
