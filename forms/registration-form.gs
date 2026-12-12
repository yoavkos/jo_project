/**
 * Builds the registration form for Johanna's French classes and private lessons, with its responses sheet.
 *
 * General on purpose: nothing in it is tied to one school. The school is one drop-down list, and a
 * new school is just a new choice added in the Forms editor — no code, no new form. The app finds
 * the child's group by school + class (Kita); the group's day, hours and price live in the app.
 *
 *   1. The child and the parent      -> a student (classes) or a client (private lessons)
 *   2. "Registration for": a class at school / private lessons
 *   3. Class: school, class (Kita), payment method.   Private: preferred days and level
 *   4. Notes and the conditions to accept
 *
 * How to run: see forms/README.md. Each run makes a NEW form (it never edits an old one).
 */

const CONFIG = {
  // For connectToApp: the app's sheet (Settings → "Open it in Google Sheets" — copy that address)
  // and, if the form was made before this version of the script, the form's edit address.
  appSheet: "",
  form: "",
  title: "Inscription — Cours de français",
  // The school list starts with one example choice (Forms needs at least one): replace it with the
  // real schools in the Forms editor, spelled exactly as in the app.
  schools: ["École 1 (à modifier)"],
  // The classes parents choose from; the app's groups use the same names.
  classes: ["Kita א-ב", "Kita ג-ד", "Kita ה-ו"],
  // The payment methods, as the app knows them.
  payments: ["Chèques", "Espèces", "Virement bancaire", "Bit", "PayBox"],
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
  grade: "Classe",
  payment: "Mode de paiement",
  privateWhen: "Jours et horaires souhaités",
  privateLevel: "Niveau / classe",
  notes: "Remarques",
  consent: "Conditions",
  consentChoice: "J'ai lu et j'accepte les conditions, et je m'engage à régler le montant total du cours.",
};

function bullets(lines) {
  return lines.map((line) => "• " + line).join("\n");
}

function createForm() {
  const form = FormApp.create(CONFIG.title);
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
  form.addListItem().setTitle(TEXT.school).setRequired(true).setChoiceValues(CONFIG.schools);
  form.addListItem().setTitle(TEXT.grade).setRequired(true).setChoiceValues(CONFIG.classes);
  form.addMultipleChoiceItem().setTitle(TEXT.payment).setRequired(true).setChoiceValues(CONFIG.payments);

  // 3b. Private lessons
  const privatePage = form.addPageBreakItem().setTitle(TEXT.kindPrivate)
    .setHelpText(bullets(CONFIG.privateConditions));
  form.addParagraphTextItem().setTitle(TEXT.privateWhen);
  form.addTextItem().setTitle(TEXT.privateLevel);

  // 4. Notes and conditions — everyone ends here
  const lastPage = form.addPageBreakItem().setTitle(TEXT.consent).setHelpText(bullets(CONFIG.conditions));
  form.addParagraphTextItem().setTitle(TEXT.notes);
  form.addCheckboxItem().setTitle(TEXT.consent).setRequired(true).setChoiceValues([TEXT.consentChoice]);

  // Where each answer leads. A page break's "go to" applies when the page before it is finished,
  // so this one makes the class page jump over the private page, straight to the end.
  kind.setChoices([kind.createChoice(TEXT.kindClass, classPage), kind.createChoice(TEXT.kindPrivate, privatePage)]);
  privatePage.setGoToPage(lastPage);

  // The responses sheet, in the same Drive
  const sheet = SpreadsheetApp.create(`${CONFIG.title} (réponses)`);
  form.setDestination(FormApp.DestinationType.SPREADSHEET, sheet.getId());

  PropertiesService.getScriptProperties().setProperty("formId", form.getId()); // for connectToApp
  Logger.log("Form for parents:  " + form.getPublishedUrl());
  Logger.log("Edit the form:     " + form.getEditUrl());
  Logger.log("Responses sheet:   " + sheet.getUrl());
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
  [TEXT.kind]: "kind", [TEXT.school]: "school", [TEXT.grade]: "grade", [TEXT.payment]: "payment",
  [TEXT.privateWhen]: "private_when", [TEXT.privateLevel]: "private_level", [TEXT.notes]: "notes",
};

function theForm() {
  const id = PropertiesService.getScriptProperties().getProperty("formId");
  if (id) return FormApp.openById(id);
  if (CONFIG.form) return FormApp.openByUrl(CONFIG.form);
  throw new Error("Put the form's edit address in CONFIG.form (or run createForm first).");
}

function appTab() {
  if (!CONFIG.appSheet) throw new Error("Put the app's sheet address in CONFIG.appSheet.");
  const book = SpreadsheetApp.openByUrl(CONFIG.appSheet);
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
  response.getItemResponses().forEach((answer) => {
    const column = FROM_QUESTION[answer.getItem().getTitle()];
    if (column) row[column] = String(answer.getResponse()); // a date answer is already "yyyy-mm-dd"
  });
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
