/**
 * Builds the registration form for Johanna's French classes, and its responses sheet.
 *
 * One form instead of one per school, laid out so the app can turn each answer into a record:
 *   1. The child and the parent      -> a student (classes) or a client (private lessons)
 *   2. "Registration for": a class at school / private lessons
 *   3. Class: the school, then a page per school with its groups (day, time, grades) and payment
 *      Private: preferred days and level
 *   4. Notes and the conditions to accept
 *
 * The group answers read like "Dimanche 14:00–14:45 · Kita ה-ו": the app finds the group by the
 * school and the start time. Change only CONFIG below; then run createForm once.
 * How to run: see forms/README.md. Re-running makes a NEW form (it never edits an old one).
 */

const CONFIG = {
  title: "Inscription — Cours de français 2026-2027",
  year: "2026-2027",
  // Each school: its groups and the ways parents may pay. A group's day, start and end must match
  // the group in the app (the app matches school + start time). "level" is optional.
  schools: [
    {
      name: "Meron",
      details: "Les dimanches de 14h à 16h15. 32 séances de 45 minutes, d'octobre à juin.",
      groups: [
        { day: "Dimanche", start: "14:00", end: "14:45", grades: "Kita ה-ו" },
        { day: "Dimanche", start: "14:45", end: "15:30", grades: "Kita ג-ד" },
        { day: "Dimanche", start: "15:30", end: "16:15", grades: "Kita א-ב" },
      ],
      payment: ["Chèques (2 × 1 100 ₪)", "Espèces (2 200 ₪ en une fois)"],
    },
    {
      name: "Arbel",
      details: "Le lundi de 16h à 16h45. 33 séances de 45 minutes, d'octobre à juin.",
      groups: [
        { day: "Lundi", start: "16:00", end: "16:45", grades: "Kita א-ב", level: "Module 1" },
      ],
      payment: ["Chèques (2 × 1 100 ₪)"],
    },
  ],
  price: "Tarif annuel : 2 200 ₪ — deux chèques de 1 100 ₪ remis au premier cours (encaissés en octobre et en février).",
  conditions: [
    "Inscription annuelle (septembre à juin).",
    "Ouverture du cours à partir de 8 élèves ; sinon les chèques sont annulés.",
    "Le premier cours est un cours d'essai : si l'enfant ne poursuit pas, seuls 65 ₪ sont dus.",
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
  group: "Groupe",
  payment: "Mode de paiement",
  privateWhen: "Jours et horaires souhaités",
  privateLevel: "Niveau / classe",
  notes: "Remarques",
  consent: "Conditions",
  consentChoice: "J'ai lu et j'accepte les conditions, et je m'engage à régler le montant total du cours.",
};

function groupLabel(group) {
  return `${group.day} ${group.start}–${group.end} · ${group.grades}${group.level ? " · " + group.level : ""}`;
}

function bullets(lines) {
  return lines.map((line) => "• " + line).join("\n");
}

function createForm() {
  const form = FormApp.create(CONFIG.title);
  form.setDescription(
    `Cours de français pour enfants francophones — ${CONFIG.year}.\n` +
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

  // 3a. Class: the school, then one page per school
  const schoolPage = form.addPageBreakItem().setTitle(TEXT.kindClass);
  const school = form.addListItem().setTitle(TEXT.school).setRequired(true);
  const schoolPages = CONFIG.schools.map((s) => {
    const page = form.addPageBreakItem().setTitle(`${TEXT.kindClass} — ${s.name}`)
      .setHelpText(`${s.details}\n${CONFIG.price}`);
    form.addMultipleChoiceItem().setTitle(TEXT.group).setRequired(true)
      .setChoiceValues(s.groups.map(groupLabel));
    form.addMultipleChoiceItem().setTitle(TEXT.payment).setRequired(true).setChoiceValues(s.payment);
    return page;
  });

  // 3b. Private lessons
  const privatePage = form.addPageBreakItem().setTitle(TEXT.kindPrivate)
    .setHelpText(bullets(CONFIG.privateConditions));
  form.addParagraphTextItem().setTitle(TEXT.privateWhen);
  form.addTextItem().setTitle(TEXT.privateLevel);

  // 4. Notes and conditions — everyone ends here
  const lastPage = form.addPageBreakItem().setTitle(TEXT.consent).setHelpText(bullets(CONFIG.conditions));
  form.addParagraphTextItem().setTitle(TEXT.notes);
  form.addCheckboxItem().setTitle(TEXT.consent).setRequired(true).setChoiceValues([TEXT.consentChoice]);

  // Where each answer leads
  kind.setChoices([kind.createChoice(TEXT.kindClass, schoolPage), kind.createChoice(TEXT.kindPrivate, privatePage)]);
  school.setChoices(CONFIG.schools.map((s, i) => school.createChoice(s.name, schoolPages[i])));
  schoolPages.forEach((page) => page.setGoToPage(lastPage)); // after a school's page, skip the others
  privatePage.setGoToPage(lastPage);

  // The responses sheet, in the same Drive
  const sheet = SpreadsheetApp.create(`${CONFIG.title} (réponses)`);
  form.setDestination(FormApp.DestinationType.SPREADSHEET, sheet.getId());

  Logger.log("Form for parents:  " + form.getPublishedUrl());
  Logger.log("Edit the form:     " + form.getEditUrl());
  Logger.log("Responses sheet:   " + sheet.getUrl());
}
