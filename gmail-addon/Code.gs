/**
 * Code.gs — Arc Gmail Add-On
 *
 * Entry points:
 *   buildAddOn(e)      — contextual trigger: called when a Gmail message is open
 *   buildHomePage(e)   — homepage trigger: welcome card, called when no message is open
 *
 * Action handlers (registered as callback functions):
 *   showCreateTaskForm(e)  — renders the task form (or the opportunity form when mode = 'opp')
 *   handleCreateTask(e)    — submits the form to create a task
 *   handleCreateOpportunity(e) — submits the form to create an opportunity
 *   showNewCustomerForm(e) / handleCreateCustomer(e) — create a customer + contact from the email
 *   showNewContactForm(e) / handleCreateContact(e)   — add a contact to the linked customer
 *   showAddPersonForm(e) / handleAddPerson(e)        — "Add New" on a person in the thread list
 *   handleQuickSave(e)     — one-tap task from the email with default values
 *   handleBack(e)          — returns to the home card
 *
 * To add a new Gmail action in the future:
 *   1. Add a button to buildEmailCard() / buildWelcomeCard()
 *   2. Write a new handler function
 *   3. Optionally add a new API route under /api/addon/ in the Arc app
 */


// ─── Entry Points ────────────────────────────────────────────────────────────

/**
 * Called when the user opens the add-on while viewing a Gmail message.
 */
function buildAddOn(e) {
  var accessToken = e.messageMetadata ? e.messageMetadata.accessToken : null;
  var messageId   = e.messageMetadata ? e.messageMetadata.messageId   : null;

  var subject     = '';
  var senderName  = '';
  var senderEmail = '';
  var bodySnippet = '';
  var threadUrl   = '';
  var people      = [];

  if (accessToken && messageId) {
    GmailApp.setCurrentMessageAccessToken(accessToken);
    try {
      var message = GmailApp.getMessageById(messageId);
      subject     = message.getSubject()  || '';
      bodySnippet = message.getPlainBody().substring(0, 300).trim();
      var from = parseAddress(message.getFrom()); // "Name <email>" or just "email"
      senderName  = from.name;
      senderEmail = from.email;
      threadUrl = 'https://mail.google.com/mail/u/0/#inbox/' + message.getThread().getId();

      var self = (Session.getActiveUser().getEmail() || '').toLowerCase();
      people = threadPeople(message, self);
      // Viewing a sent email: the useful "sender" is the first other person, not yourself.
      if (self && senderEmail.toLowerCase() === self && people.length) {
        senderName  = people[0].name;
        senderEmail = people[0].email;
      }
    } catch (err) {
      // Graceful fallback if message read fails
    }
  }

  if (!subject && !senderEmail) return [buildWelcomeCard()];
  return [buildEmailCard(subject, senderName, senderEmail, bodySnippet, threadUrl, people)];
}

/**
 * Called when the add-on is opened from the Gmail sidebar without a message selected.
 */
function buildHomePage(e) {
  return buildWelcomeCard();
}


// ─── Branding / card-building helpers (shared by every view) ──────────────────

/** Header for sub-cards (forms, confirmations): The Arc icon + title. */
function arcHeader(title) {
  return CardService.newCardHeader()
    .setTitle(title)
    .setImageUrl(ARC_ICON_URL)
    .setImageStyle(CardService.ImageStyle.SQUARE)
    .setImageAltText('The Arc');
}

/** Compact wordmark banner section for the home and email views. */
function arcBannerSection() {
  return CardService.newCardSection().addWidget(
    CardService.newImage().setImageUrl(ARC_BANNER_URL).setAltText('The Arc. Arcon Solutions')
  );
}

/** Muted small text (secondary info). */
function arcMuted(text) {
  return '<font color="' + ARC_MUTED + '">' + escapeHtml(text) + '</font>';
}

/** Row with a leading icon, bold text and optional label lines; `url` makes the whole row a link to The Arc. */
function arcRow(icon, topLabel, text, bottomLabel, url) {
  var row = CardService.newDecoratedText()
    .setStartIcon(CardService.newIconImage().setIcon(icon))
    .setText('<b>' + escapeHtml(text) + '</b>')
    .setWrapText(true);
  if (topLabel)    row.setTopLabel(topLabel);
  if (bottomLabel) row.setBottomLabel(bottomLabel);
  if (url)         row.setOpenLink(CardService.newOpenLink().setUrl(url));
  return row;
}

/** Tall tappable row for secondary actions (buttons can't be made taller): icon, purple label, muted caption. */
function arcActionRow(icon, label, caption, action) {
  return CardService.newDecoratedText()
    .setStartIcon(CardService.newIconImage().setIcon(icon))
    .setText('<font color="' + ARC_PURPLE + '"><b>' + escapeHtml(label) + '</b></font>')
    .setBottomLabel(caption)
    .setWrapText(true)
    .setOnClickAction(action);
}

/** "Open The Arc" link button, optionally deep-linked. */
function arcOpenButton(path) {
  return arcButton('Open The Arc ↗', 'text')
    .setOpenLink(CardService.newOpenLink().setUrl(ARC_BASE_URL + (path || '/dashboard')).setOpenAs(CardService.OpenAs.FULL_SIZE));
}

/** Action that opens the task / opportunity form, carrying the email context (empty on the home card). */
function formAction(mode, ctx) {
  ctx = ctx || {};
  return CardService.newAction().setFunctionName('showCreateTaskForm').setParameters({
    mode:        mode,
    subject:     ctx.subject     || '',
    senderName:  ctx.senderName  || '',
    senderEmail: ctx.senderEmail || '',
    bodySnippet: ctx.bodySnippet || '',
    threadUrl:   ctx.threadUrl   || ''
  });
}


// ─── Welcome (home) card ─────────────────────────────────────────────────────

/**
 * Home card: personalized welcome, counts linking to My Tasks / My Opportunities / CRM Contacts,
 * and quick create actions. Counts come from GET /api/addon/summary; if it fails the rows still link.
 */
function buildWelcomeCard() {
  var s = null;
  try { s = arcApiGet('/api/addon/summary'); } catch (err) { /* rows render without counts */ }
  var first = s && s.name ? String(s.name).split(/\s+/)[0] : '';
  var count = function(n, one, many) { return s ? '<b>' + n + '</b> ' + (n === 1 ? one : many) : 'Open'; };

  var nav = CardService.newCardSection()
    .addWidget(CardService.newTextParagraph().setText('<b>' + (first ? 'Welcome, ' + escapeHtml(first) : 'Welcome') + '</b>'))
    .addWidget(CardService.newDecoratedText().setStartIcon(CardService.newIconImage().setIcon(CardService.Icon.CONFIRMATION_NUMBER_ICON))
      .setTopLabel('My Tasks').setText(s ? count(s.tasks, 'open task', 'open tasks') : 'Open My Tasks')
      .setOpenLink(CardService.newOpenLink().setUrl(ARC_BASE_URL + '/my-tasks')))
    .addWidget(CardService.newDecoratedText().setStartIcon(CardService.newIconImage().setIcon(CardService.Icon.DOLLAR))
      .setTopLabel('My Opportunities').setText(s ? count(s.opportunities, 'open opportunity', 'open opportunities') : 'Open My Opportunities')
      .setOpenLink(CardService.newOpenLink().setUrl(ARC_BASE_URL + '/sales/opportunities')))
    .addWidget(CardService.newDecoratedText().setStartIcon(CardService.newIconImage().setIcon(CardService.Icon.PERSON))
      .setTopLabel('CRM Contacts').setText(s ? count(s.contacts, 'contact', 'contacts') : 'Open CRM Contacts')
      .setOpenLink(CardService.newOpenLink().setUrl(ARC_BASE_URL + '/sales/contacts')));

  var quick = CardService.newCardSection().setHeader('Quick actions')
    .addWidget(CardService.newButtonSet()
      .addButton(arcButton('Create Task', 'primary').setOnClickAction(formAction('task')))
      .addButton(arcButton('Create Opportunity', 'outline').setOnClickAction(formAction('opp'))))
    .addWidget(arcOpenButton());

  return CardService.newCardBuilder()
    .addSection(arcBannerSection())
    .addSection(nav)
    .addSection(quick)
    .build();
}


// ─── Email (contextual) card ─────────────────────────────────────────────────

/**
 * Card shown when a message is open: sender over subject, the CRM matches for the people on the thread,
 * then actions (Quick Save primary, the rest secondary).
 *
 * @param {string} subject     Email subject (pre-fill for task title)
 * @param {string} senderName  Sender display name
 * @param {string} senderEmail Sender email address
 * @param {string} bodySnippet First 300 chars of email body
 * @param {string} threadUrl   Direct link to this Gmail thread
 * @param {Array}  people      [{name, email}] everyone on the thread except you and your colleagues
 */
function buildEmailCard(subject, senderName, senderEmail, bodySnippet, threadUrl, people) {
  var ctx = { subject: subject, senderName: senderName, senderEmail: senderEmail, bodySnippet: bodySnippet, threadUrl: threadUrl };

  var card = CardService.newCardBuilder().addSection(arcBannerSection());

  // What this email is: sender (bold) over the subject.
  card.addSection(
    CardService.newCardSection().addWidget(
      CardService.newDecoratedText()
        .setStartIcon(CardService.newIconImage().setIcon(CardService.Icon.EMAIL))
        .setText('<b>Email from ' + escapeHtml(senderName || senderEmail) + '</b>')
        .setBottomLabel(subject || '(no subject)')
        .setWrapText(true)
    )
  );

  // CRM: matched contacts and companies (with links) plus "Add New" for the rest.
  if (people && people.length) card.addSection(buildPeopleSection(people, { subject: subject, senderName: senderName, senderEmail: senderEmail, bodySnippet: bodySnippet, threadUrl: threadUrl }));

  // Actions: Quick Save is the one primary; the others are outlined.
  card.addSection(
    CardService.newCardSection().setHeader('Create from email')
      .addWidget(arcButton('Quick Save as Task', 'primary')
        .setOnClickAction(CardService.newAction().setFunctionName('handleQuickSave').setParameters(ctx)))
      .addWidget(CardService.newTextParagraph().setText(arcMuted('Save this email directly to My Tasks.')))
      .addWidget(arcActionRow(CardService.Icon.CONFIRMATION_NUMBER_ICON, 'Create Task', 'Edit details before saving.', formAction('task', ctx)))
      .addWidget(arcActionRow(CardService.Icon.DOLLAR, 'Create Opportunity', 'Add a new CRM opportunity.', formAction('opp', ctx)))
  );

  card.addSection(
    CardService.newCardSection()
      .addWidget(CardService.newButtonSet().addButton(arcOpenButton()))
      .addWidget(CardService.newTextParagraph().setText(arcMuted('Arcon Solutions · Internal Workspace')))
  );
  return card.build();
}


// ─── People in this thread ────────────────────────────────────────────────────

/** "Name <email>" or bare "email" → {name, email}. */
function parseAddress(raw) {
  raw = (raw || '').trim();
  var m = raw.match(/^(.*?)\s*<(.+?)>\s*$/);
  if (m) return { name: m[1].trim().replace(/^"|"$/g, ''), email: m[2].trim() };
  return { name: '', email: raw };
}

/** Splits a header like 'A <a@x.com>, "Lee, Bob" <b@y.com>' on commas that are outside quotes and <>. */
function splitAddresses(s) {
  var out = [], cur = '', inQuote = false, inAngle = false;
  for (var i = 0; i < s.length; i++) {
    var ch = s.charAt(i);
    if (ch === '"') inQuote = !inQuote;
    else if (!inQuote && ch === '<') inAngle = true;
    else if (!inQuote && ch === '>') inAngle = false;
    else if (!inQuote && !inAngle && ch === ',') { out.push(cur); cur = ''; continue; }
    cur += ch;
  }
  out.push(cur);
  return out.map(function(x) { return x.trim(); }).filter(Boolean);
}

/**
 * From, To and Cc of a message, de-duplicated, without you and without colleagues on your own
 * company domain (skipped when you're on a consumer domain like gmail.com). Max 10.
 */
function threadPeople(message, self) {
  var selfDomain = self.split('@')[1] || '';
  var internal = FREE_MAIL_DOMAINS.indexOf(selfDomain) === -1 ? selfDomain : '';
  var seen = {}, people = [];
  splitAddresses([message.getFrom(), message.getTo(), message.getCc()].join(',')).forEach(function(raw) {
    var a = parseAddress(raw);
    var email = a.email.toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
    if (email === self || seen[email] || (internal && email.split('@')[1] === internal)) return;
    seen[email] = true;
    people.push({ name: a.name, email: email });
  });
  return people.slice(0, 10);
}

/** Params that carry the email context through the Add New flow, so we can redraw the home card. */
function ctxParams(ctx, extra) {
  var p = {
    subject: ctx.subject || '', senderName: ctx.senderName || '', senderEmail: ctx.senderEmail || '',
    bodySnippet: ctx.bodySnippet || '', threadUrl: ctx.threadUrl || '',
    people: JSON.stringify(ctx.people || [])
  };
  for (var k in (extra || {})) p[k] = extra[k];
  return p;
}

function ctxFromParams(p) {
  var people = [];
  try { people = JSON.parse(p.people || '[]'); } catch (err) { people = []; }
  return {
    subject: p.subject || '', senderName: p.senderName || '', senderEmail: p.senderEmail || '',
    bodySnippet: p.bodySnippet || '', threadUrl: p.threadUrl || '', people: people
  };
}

/**
 * CRM section for the people on the thread: matched contacts (with their company, each linked to its Arc
 * record) first, then people not in The Arc with an "Add New" button.
 */
function buildPeopleSection(people, ctx) {
  var section = CardService.newCardSection().setHeader('CRM · Contacts');
  ctx.people = people;

  var matches = {};
  try {
    arcApiPost('/api/addon/lookup', { emails: people.map(function(p) { return p.email; }) })
      .matches.forEach(function(m) { matches[m.email] = m; });
  } catch (err) {
    section.addWidget(CardService.newTextParagraph().setText('<font color="#b00020">' + escapeHtml(err.message) + '</font>'));
    return section;
  }

  var shownCompanies = {};
  var unmatched = [];
  people.forEach(function(p) {
    var m = matches[p.email] || {};
    if (!m.contact) { unmatched.push({ p: p, m: m }); return; }
    var contactUrl = ARC_BASE_URL + '/sales/contacts/' + m.contact.id;
    section.addWidget(
      CardService.newDecoratedText()
        .setStartIcon(CardService.newIconImage().setIcon(CardService.Icon.PERSON))
        .setText('<b>' + escapeHtml(m.contact.name || p.name || p.email) + '</b>')
        .setBottomLabel(p.email + '\n<font color="#188038">Existing CRM contact</font>')
        .setWrapText(true));
    var buttons = CardService.newButtonSet()
      .addButton(arcButton('View contact', 'outline').setOpenLink(CardService.newOpenLink().setUrl(contactUrl)));
    if (m.customer) {
      var companyUrl = ARC_BASE_URL + '/sales/customers/' + m.customer.id;
      if (!shownCompanies[m.customer.id]) {
        shownCompanies[m.customer.id] = true;
        section.addWidget(
          CardService.newDecoratedText()
            .setStartIcon(CardService.newIconImage().setIcon(CardService.Icon.STORE))
            .setText('<b>' + escapeHtml(m.customer.name) + '</b>')
            .setBottomLabel(m.customer.location || '')
            .setWrapText(true));
      }
      buttons.addButton(arcButton('View company', 'outline').setOpenLink(CardService.newOpenLink().setUrl(companyUrl)));
    }
    section.addWidget(buttons);
  });

  unmatched.forEach(function(u) {
    var p = u.p, m = u.m;
    var row = CardService.newDecoratedText()
      .setTopLabel(m.customer ? 'Not a contact yet · ' + m.customer.name : 'Not in The Arc')
      .setText(escapeHtml(p.name || p.email))
      .setWrapText(true)
      .setButton(
        arcButton('Add New', 'outline')
          .setOnClickAction(
            CardService.newAction().setFunctionName('showAddPersonForm')
              .setParameters(ctxParams(ctx, { pName: p.name, pEmail: p.email, pCompany: m.customer ? m.customer.name : '', pCustomerId: m.customer ? m.customer.id : '' }))
          )
      );
    if (p.name) row.setBottomLabel(p.email);
    section.addWidget(row);
  });
  return section;
}

/** "Add New" pressed: card to add this person as a contact, at an existing or new company. */
function showAddPersonForm(e) {
  var p = e.commonEventObject.parameters || {};
  var name = splitName(p.pName);
  return pushAddPerson(ctxFromParams(p), {
    first: name.first, last: name.last, email: p.pEmail || '', company: p.pCompany || '',
    customerId: p.pCustomerId || '', knownCompany: p.pCompany || ''
  }, null, false);
}

/**
 * Builds the add-person card. `results` (customer search hits) are shown as pick buttons when the typed
 * company wasn't an exact match. `replace` re-renders in place instead of pushing.
 */
function pushAddPerson(ctx, person, results, replace, sameName) {
  // customerId/knownCompany: the customer this person's domain already matched (valid while Company is unchanged)
  var extra = { pEmail: person.email, pCustomerId: person.customerId || '', pCompany: person.knownCompany || '' };
  var section = CardService.newCardSection().setHeader('Add to The Arc')
    .addWidget(CardService.newTextInput().setTitle('First Name').setFieldName('p_first').setValue(person.first).setHint('Required'))
    .addWidget(CardService.newTextInput().setTitle('Last Name').setFieldName('p_last').setValue(person.last).setHint('Required'))
    .addWidget(CardService.newTextInput().setTitle('Email').setFieldName('p_email').setValue(person.email))
    .addWidget(CardService.newTextInput().setTitle('Company').setFieldName('p_company').setValue(person.company)
      .setHint('Existing customer, or a new company name'));

  var buttons = CardService.newButtonSet()
    .addButton(
      arcButton('Add', 'primary')
        .setOnClickAction(CardService.newAction().setFunctionName('handleAddPerson').setParameters(ctxParams(ctx, extra)))
    )
    .addButton(
      arcButton('Cancel', 'text')
        .setOnClickAction(CardService.newAction().setFunctionName('handleBack'))
    );

  var card = CardService.newCardBuilder()
    .setHeader(arcHeader('Add Person'))
    .addSection(section);

  if (results) {
    var pick = CardService.newCardSection().setHeader(sameName ? 'Several customers have this name. Which one?' : 'No exact match. Add to one of these?');
    results.forEach(function(c) {
      pick.addWidget(
        arcButton('Add to ' + customerLabel(c), 'text')
          .setOnClickAction(CardService.newAction().setFunctionName('handleAddPersonTo').setParameters(ctxParams(ctx, { customerId: c.id })))
      );
    });
    if (!sameName) { // a same-name company already exists, so creating another here would be refused
      pick.addWidget(
        arcButton('Create "' + person.company + '" as a new company', 'text')
          .setOnClickAction(CardService.newAction().setFunctionName('handleAddPersonTo').setParameters(ctxParams(ctx, { newCompany: '1' })))
      );
    }
    card.addSection(pick);
  }
  card.addSection(CardService.newCardSection().addWidget(buttons));

  var nav = CardService.newNavigation();
  return CardService.newActionResponseBuilder()
    .setNavigation(replace ? nav.updateCard(card.build()) : nav.pushCard(card.build()))
    .build();
}

function personFromForm(e) {
  var fi = e.commonEventObject.formInputs || {};
  return {
    first:   getFormValue(fi, 'p_first').trim(),
    last:    getFormValue(fi, 'p_last').trim(),
    email:   getFormValue(fi, 'p_email').trim(),
    company: getFormValue(fi, 'p_company').trim()
  };
}

/** "Add" pressed: known/exact company → add there; similar names → ask; nothing → create the company. */
function handleAddPerson(e) {
  var p = e.commonEventObject.parameters || {};
  var ctx = ctxFromParams(p);
  var person = personFromForm(e);
  person.customerId = p.pCustomerId || '';
  person.knownCompany = p.pCompany || '';
  if (!person.first || !person.last) return notify('First and last name are required.');
  if (!person.company) return notify('Company is required.');

  try {
    // The row was already matched to a customer and the company wasn't changed: use that id directly.
    if (person.customerId && person.company.toLowerCase() === person.knownCompany.toLowerCase()) {
      return addPersonTo(ctx, person, person.customerId);
    }
    var exacts = arcApiGet('/api/addon/customers?exact=' + encodeURIComponent(person.company)).customers || [];
    if (exacts.length === 1) return addPersonTo(ctx, person, exacts[0].id);
    if (exacts.length > 1) return pushAddPerson(ctx, person, exacts, true, true); // same name: let the user pick
    var found = arcApiGet('/api/addon/customers?q=' + encodeURIComponent(person.company)).customers || [];
    if (found.length) return pushAddPerson(ctx, person, found, true);
    return addPersonTo(ctx, person, null);
  } catch (err) {
    return notify(err.message);
  }
}

/** A suggested company (or "create new") was picked. */
function handleAddPersonTo(e) {
  var p = e.commonEventObject.parameters || {};
  try {
    return addPersonTo(ctxFromParams(p), personFromForm(e), p.customerId || null);
  } catch (err) {
    return notify(err.message);
  }
}

/** Adds the contact to `customerId`, or creates `person.company` with the contact when null. Then redraws home. */
function addPersonTo(ctx, person, customerId) {
  var msg = 'Added.';
  if (customerId) {
    arcApiPost('/api/addon/contacts', { customer_id: customerId, first_name: person.first, last_name: person.last, email: person.email });
    msg = 'Contact added.';
  } else {
    var r = arcApiPost('/api/addon/customers', {
      name: person.company,
      contact: { first_name: person.first, last_name: person.last, email: person.email }
    });
    msg = r.contact_error ? 'Company created, but no contact was added: ' + r.contact_error : 'Company and contact added.';
  }
  var home = buildEmailCard(ctx.subject, ctx.senderName, ctx.senderEmail, ctx.bodySnippet, ctx.threadUrl, ctx.people);
  return CardService.newActionResponseBuilder()
    .setNotification(CardService.newNotification().setText(msg))
    .setNavigation(CardService.newNavigation().popToRoot().updateCard(home))
    .build();
}


// ─── Create Task Form ─────────────────────────────────────────────────────────

/**
 * Entry point from the home card / "Create Another". Looks up the sender in the CRM,
 * then renders the form.
 */
function showCreateTaskForm(e) {
  var params = e.commonEventObject.parameters || {};
  var state = {
    mode:        params.mode        || 'task',
    subject:     params.subject     || '',
    senderName:  params.senderName  || '',
    senderEmail: params.senderEmail || '',
    bodySnippet: params.bodySnippet || '',
    threadUrl:   params.threadUrl   || '',
    customerId: '', customerName: '', contactId: '', contactName: '',
    searchResults: null,
    values: {}
  };

  // Match the sender to a CRM contact / customer
  if (state.senderEmail) {
    try {
      var match = arcApiGet('/api/addon/lookup?email=' + encodeURIComponent(state.senderEmail));
      if (match.customer) { state.customerId = match.customer.id; state.customerName = match.customer.name; }
      if (match.contact)  { state.contactId  = match.contact.id;  state.contactName  = match.contact.name; }
    } catch (err) {
      // No match info; user can still search by hand
    }
  }

  return buildTaskForm(state);
}

/**
 * "Search" button: re-renders the form (keeping what was typed) with matching customers listed.
 */
function handleCustomerSearch(e) {
  var state = stateFromEvent(e);
  var q = getFormValue(e.commonEventObject.formInputs || {}, 'customer_search').trim();
  state.values.customer_search = q;
  state.searchResults = [];
  if (q.length >= 2) {
    try {
      state.searchResults = arcApiGet('/api/addon/customers?q=' + encodeURIComponent(q)).customers || [];
    } catch (err) {
      return notify('Search failed: ' + err.message);
    }
  } else {
    return notify('Type at least 2 characters.');
  }
  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().updateCard(buildTaskForm(state)))
    .build();
}

/**
 * A search result was picked: link the task (and optional opportunity) to that customer.
 */
function handlePickCustomer(e) {
  var params = e.commonEventObject.parameters || {};
  var state = stateFromEvent(e);
  state.customerId   = params.pickId   || '';
  state.customerName = params.pickName || '';
  state.contactId = '';
  state.contactName = '';
  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().updateCard(buildTaskForm(state)))
    .build();
}

/** "Unlink" button: clears the customer so the task is created unlinked. */
function handleClearCustomer(e) {
  var state = stateFromEvent(e);
  state.customerId = ''; state.customerName = ''; state.contactId = ''; state.contactName = '';
  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().updateCard(buildTaskForm(state)))
    .build();
}

/** Rebuilds form state from button params + whatever is currently typed in the form. */
function stateFromEvent(e) {
  var p  = e.commonEventObject.parameters || {};
  var fi = e.commonEventObject.formInputs || {};
  var values = {};
  if (p.src !== 'sub') {
    // The task/opportunity form is on screen: read what was typed.
    ['title', 'description', 'assigned_to', 'priority', 'due_date', 'opp_name', 'opp_owner',
     'opp_category', 'opp_responsible', 'opp_value', 'opp_description', 'customer_search'].forEach(function(k) {
      values[k] = getFormValue(fi, k);
    });
    values.create_opp = getFormValue(fi, 'create_opp') === 'yes';
  } else {
    // A sub-form (new customer / new contact) is on screen: restore what its buttons carried in params.
    try { values = JSON.parse(p.values || '{}'); } catch (err) { values = {}; }
  }
  return {
    mode:        p.mode        || 'task',
    subject:     p.subject     || '',
    senderName:  p.senderName  || '',
    senderEmail: p.senderEmail || '',
    bodySnippet: p.bodySnippet || '',
    threadUrl:   p.threadUrl   || '',
    customerId:   p.customerId   || '',
    customerName: p.customerName || '',
    contactId:    p.contactId    || '',
    contactName:  p.contactName  || '',
    searchResults: null,
    values: values
  };
}

function notify(text) {
  return CardService.newActionResponseBuilder()
    .setNotification(CardService.newNotification().setText(text).setType(CardService.NotificationType.ERROR))
    .build();
}

/** Params every in-form button carries so state survives re-renders. Typed values are read live from the form. */
/** Params for sub-form buttons (new customer / new contact): also carry the typed task/opportunity values. */
function subParams(state) {
  return formParams(state, { src: 'sub', values: JSON.stringify(state.values || {}) });
}

/** Customer name plus city/state when known, to tell same-named companies apart. */
function customerLabel(c) {
  var where = [c.billing_city, c.billing_state].filter(Boolean).join(', ');
  return c.name + (where ? ' — ' + where : '');
}

/** Splits "First Last Name" into first / last. */
function splitName(full) {
  var parts = (full || '').trim().split(/\s+/);
  return { first: parts[0] || '', last: parts.slice(1).join(' ') };
}

function formParams(state, extra) {
  var p = {
    mode:         state.mode || 'task',
    subject:      state.subject,
    senderName:   state.senderName,
    senderEmail:  state.senderEmail,
    bodySnippet:  state.bodySnippet,
    threadUrl:    state.threadUrl,
    customerId:   state.customerId,
    customerName: state.customerName,
    contactId:    state.contactId,
    contactName:  state.contactName
  };
  for (var k in (extra || {})) p[k] = extra[k];
  return p;
}

/**
 * Renders the task creation form from `state` (email context, linked customer, typed values).
 */
function buildTaskForm(state) {
  var v = state.values || {};
  var isOpp = state.mode === 'opp';

  // Build description from email context
  var descParts = [];
  if (state.senderName || state.senderEmail) {
    descParts.push('From: ' + (state.senderName ? state.senderName + ' <' + state.senderEmail + '>' : state.senderEmail));
  }
  if (state.bodySnippet) {
    descParts.push('\n' + state.bodySnippet + (state.bodySnippet.length >= 300 ? '…' : ''));
  }
  if (state.threadUrl) {
    descParts.push('\nGmail thread: ' + state.threadUrl);
  }
  var defaultDescription = descParts.join('\n');

  // Default due date: +3 business days
  var defaultDueDate = getNextBusinessDate(3);

  // Fetch user list for assignee dropdown
  var users = [];
  var owners = [];
  var currentUserId = '';
  try {
    var userData = arcApiGet('/api/addon/users');
    users         = userData.users         || [];
    owners        = userData.owners        || [];
    currentUserId = userData.currentUserId || '';
  } catch (err) {
    // If user fetch fails, fall back to an empty dropdown
  }

  var assigneeDropdown = CardService.newSelectionInput()
    .setType(CardService.SelectionInputType.DROPDOWN)
    .setTitle('Assigned To')
    .setFieldName('assigned_to');
  var assigneeSel = v.assigned_to || currentUserId;
  users.forEach(function(u) {
    assigneeDropdown.addItem(u.display_name, u.id, u.id === assigneeSel);
  });
  if (users.length === 0) assigneeDropdown.addItem('(me)', '', true);

  var priorityDropdown = CardService.newSelectionInput()
    .setType(CardService.SelectionInputType.DROPDOWN)
    .setTitle('Priority')
    .setFieldName('priority');
  var prioritySel = v.priority || 'medium';
  TASK_PRIORITIES.forEach(function(p) {
    priorityDropdown.addItem(p.label, p.value, p.value === prioritySel);
  });

  // ── Linked To (customer) ──
  var linkSection = CardService.newCardSection().setHeader('Linked To');

  if (state.customerId) {
    linkSection.addWidget(
      CardService.newDecoratedText().setTopLabel('Customer').setText(state.customerName).setWrapText(true)
    );
    if (state.contactName) {
      linkSection.addWidget(
        CardService.newDecoratedText().setTopLabel('Contact').setText(state.contactName).setWrapText(true)
      );
    }
    linkSection.addWidget(
      arcButton('Unlink customer', 'text')
        .setOnClickAction(CardService.newAction().setFunctionName('handleClearCustomer').setParameters(formParams(state)))
    );
  } else {
    linkSection.addWidget(
      CardService.newTextParagraph().setText(
        '<font color="#666"><i>' +
        (state.senderEmail ? 'No customer or contact matched ' + state.senderEmail + '. Search below to link one.' : 'Search below to link a customer.') +
        '</i></font>'
      )
    );
  }

  linkSection.addWidget(
    CardService.newTextInput()
      .setTitle(state.customerId ? 'Find a different customer' : 'Find customer')
      .setFieldName('customer_search')
      .setValue(v.customer_search || '')
      .setHint('Customer name')
  );
  linkSection.addWidget(
    arcButton('Search', 'text')
      .setOnClickAction(CardService.newAction().setFunctionName('handleCustomerSearch').setParameters(formParams(state)))
  );

  if (state.customerId && !state.contactId) {
    linkSection.addWidget(
      arcButton('New contact at ' + state.customerName, 'text')
        .setOnClickAction(CardService.newAction().setFunctionName('showNewContactForm').setParameters(formParams(state)))
    );
  }

  if (!state.customerId) {
    linkSection.addWidget(
      arcButton('New customer', 'text')
        .setOnClickAction(CardService.newAction().setFunctionName('showNewCustomerForm').setParameters(formParams(state)))
    );
  }

  if (state.searchResults) {
    if (state.searchResults.length === 0) {
      linkSection.addWidget(CardService.newTextParagraph().setText('<i>No customers found.</i>'));
    }
    state.searchResults.forEach(function(c) {
      linkSection.addWidget(
        arcButton(c.name, 'text')
          .setOnClickAction(
            CardService.newAction().setFunctionName('handlePickCustomer')
              .setParameters(formParams(state, { pickId: c.id, pickName: c.name }))
          )
      );
    });
  }

  // ── Task Details ──
  var detailsSection = CardService.newCardSection().setHeader('Task Details');
  detailsSection.addWidget(
    CardService.newTextInput()
      .setTitle('Title')
      .setFieldName('title')
      .setValue(v.title !== undefined && v.title !== '' ? v.title : state.subject)
      .setHint('Task title (required)')
  );
  detailsSection.addWidget(
    CardService.newTextInput()
      .setTitle('Description')
      .setFieldName('description')
      .setValue(v.description !== undefined && v.description !== '' ? v.description : defaultDescription)
      .setMultiline(true)
      .setHint('Add context, notes, or links')
  );

  var orgSection = CardService.newCardSection().setHeader('Organization');
  orgSection.addWidget(assigneeDropdown);
  orgSection.addWidget(priorityDropdown);

  var timeSection = CardService.newCardSection().setHeader('Timeline');
  timeSection.addWidget(
    CardService.newTextInput()
      .setTitle('Due Date')
      .setFieldName('due_date')
      .setValue(v.due_date || defaultDueDate)
      .setHint('YYYY-MM-DD format')
  );

  // ── Opportunity (needs a customer) ──
  var oppSection = null;
  if (isOpp || state.customerId) {
    oppSection = CardService.newCardSection().setHeader(isOpp ? 'Opportunity' : 'Opportunity (optional)');

    if (!isOpp) {
      oppSection.addWidget(
        CardService.newSelectionInput()
          .setType(CardService.SelectionInputType.CHECK_BOX)
          .setFieldName('create_opp')
          .addItem('Also create an opportunity for ' + state.customerName, 'yes', !!v.create_opp)
      );
    }
    oppSection.addWidget(
      CardService.newTextInput()
        .setTitle('Opportunity Name')
        .setFieldName('opp_name')
        .setValue(v.opp_name || state.subject)
        .setHint(isOpp ? 'Required. Defaults to the email subject' : 'Defaults to the email subject')
    );

    var ownerDropdown = CardService.newSelectionInput()
      .setType(CardService.SelectionInputType.DROPDOWN)
      .setTitle(isOpp ? 'User Responsible' : 'Opportunity Owner')
      .setFieldName(isOpp ? 'opp_responsible' : 'opp_owner');
    var ownerList = isOpp ? users : owners;
    var ownerSel = (isOpp ? v.opp_responsible : v.opp_owner) || currentUserId;
    ownerList.forEach(function(u) { ownerDropdown.addItem(u.display_name, u.id, u.id === ownerSel); });
    if (ownerList.length === 0) ownerDropdown.addItem('(me)', '', true);
    oppSection.addWidget(ownerDropdown);

    var oppCategoryDropdown = CardService.newSelectionInput()
      .setType(CardService.SelectionInputType.DROPDOWN)
      .setTitle('Opportunity Category')
      .setFieldName('opp_category');
    oppCategoryDropdown.addItem('(none)', '', !v.opp_category);
    OPPORTUNITY_CATEGORIES.forEach(function(c) { oppCategoryDropdown.addItem(c, c, c === v.opp_category); });
    oppSection.addWidget(oppCategoryDropdown);

    if (isOpp) {
      oppSection.addWidget(
        CardService.newTextInput()
          .setTitle('Value')
          .setFieldName('opp_value')
          .setValue(v.opp_value || '')
          .setHint('Optional, numbers only')
      );
      oppSection.addWidget(
        CardService.newTextInput()
          .setTitle('Description')
          .setFieldName('opp_description')
          .setValue(v.opp_description !== undefined && v.opp_description !== '' ? v.opp_description : defaultDescription)
          .setMultiline(true)
      );
    }
  }

  // ── Buttons ──
  var submitAction = CardService.newAction()
    .setFunctionName(isOpp ? 'handleCreateOpportunity' : 'handleCreateTask')
    .setParameters(formParams(state));

  var buttonSet = CardService.newButtonSet()
    .addButton(
      arcButton(isOpp ? 'Create Opportunity' : 'Create Task', 'primary')
        .setOnClickAction(submitAction)
    )
    .addButton(
      arcButton('Cancel', 'text')
        .setOnClickAction(CardService.newAction().setFunctionName('handleBack'))
    );
  var actionSection = CardService.newCardSection();
  actionSection.addWidget(buttonSet);

  var card = CardService.newCardBuilder()
    .setHeader(
      arcHeader(isOpp ? 'Create Opportunity' : 'Create Task')
    )
    .addSection(linkSection);

  if (!isOpp) card.addSection(detailsSection).addSection(orgSection).addSection(timeSection);
  if (oppSection) card.addSection(oppSection);

  return card.addSection(actionSection).build();
}


// ─── New Customer + Opportunity ───────────────────────────────────────────────

/** "New customer" button: form for a company plus (optionally) its contact, prefilled from the email. */
function showNewCustomerForm(e) {
  var state = stateFromEvent(e);
  var name  = splitName(state.senderName);
  return buildNewCustomerResponse(state, { name: '', owner: '', first: name.first, last: name.last, email: state.senderEmail }, null);
}

/** Renders the new customer form with `f` in the fields; `dupe` ({id, name}) adds the "already exists" choices. */
function buildNewCustomerResponse(state, f, dupe) {
  var owners = [], currentUserId = '';
  try {
    var ud = arcApiGet('/api/addon/users');
    owners = ud.users || [];
    currentUserId = ud.currentUserId || '';
  } catch (err) { /* dropdown falls back to "me" */ }
  var ownerSel = f.owner || currentUserId;
  var ownerDropdown = CardService.newSelectionInput()
    .setType(CardService.SelectionInputType.DROPDOWN)
    .setTitle('Sales Consultant')
    .setFieldName('cust_owner');
  owners.forEach(function(u) { ownerDropdown.addItem(u.display_name, u.id, u.id === ownerSel); });
  if (owners.length === 0) ownerDropdown.addItem('(me)', '', true);

  var section = CardService.newCardSection().setHeader('New Customer')
    .addWidget(CardService.newTextInput().setTitle('Company Name').setFieldName('cust_name').setValue(f.name).setHint('Required'))
    .addWidget(ownerDropdown)
    .addWidget(CardService.newTextInput().setTitle('Contact First Name').setFieldName('c_first').setValue(f.first))
    .addWidget(CardService.newTextInput().setTitle('Contact Last Name').setFieldName('c_last').setValue(f.last))
    .addWidget(CardService.newTextInput().setTitle('Contact Email').setFieldName('c_email').setValue(f.email))
    .addWidget(CardService.newTextParagraph().setText(
      '<font color="#666"><i>The contact is added only when both first and last name are filled in.</i></font>'));

  var dupeSection = null;
  if (dupe) {
    var useParams = subParams(state); useParams.useId = dupe.id; useParams.useName = dupe.name;
    var forceParams = subParams(state); forceParams.force = '1';
    dupeSection = CardService.newCardSection().setHeader('Already in The Arc')
      .addWidget(CardService.newTextParagraph().setText('A customer named <b>' + escapeHtml(dupe.name) + '</b> already exists. Is it the same company?'))
      .addWidget(
        arcButton('Use existing "' + dupe.name + '"', 'text')
          .setOnClickAction(CardService.newAction().setFunctionName('handleUseExistingCustomer').setParameters(useParams)))
      .addWidget(
        arcButton('No, create a separate company', 'text')
          .setOnClickAction(CardService.newAction().setFunctionName('handleCreateCustomer').setParameters(forceParams)));
  }

  return subFormResponse('New Customer', section, 'handleCreateCustomer', 'Create Customer', state, dupeSection);
}

/** Links the already-existing customer instead of creating a duplicate, adding the typed contact to it. */
function handleUseExistingCustomer(e) {
  var p  = e.commonEventObject.parameters || {};
  var fi = e.commonEventObject.formInputs || {};
  var state = stateFromEvent(e);
  state.customerId   = p.useId   || '';
  state.customerName = p.useName || '';
  state.contactId = '';
  state.contactName = '';

  var msg = 'Linked to the existing customer.';
  var first = getFormValue(fi, 'c_first').trim();
  var last  = getFormValue(fi, 'c_last').trim();
  if (first && last) {
    try {
      var r = arcApiPost('/api/addon/contacts', {
        customer_id: state.customerId, first_name: first, last_name: last, email: getFormValue(fi, 'c_email')
      });
      state.contactId   = r.contact.id;
      state.contactName = r.contact.name;
      msg = 'Linked to the existing customer and added the contact.';
    } catch (err) {
      msg = 'Linked to the existing customer. Contact not added: ' + err.message;
    }
  }
  return CardService.newActionResponseBuilder()
    .setNotification(CardService.newNotification().setText(msg))
    .setNavigation(CardService.newNavigation().updateCard(buildTaskForm(state)))
    .build();
}

/** "New contact" button: adds a contact to the linked customer, prefilled from the sender. */
function showNewContactForm(e) {
  var state = stateFromEvent(e);
  var name  = splitName(state.senderName);

  var section = CardService.newCardSection().setHeader('New Contact at ' + state.customerName)
    .addWidget(CardService.newTextInput().setTitle('First Name').setFieldName('c_first').setValue(name.first).setHint('Required'))
    .addWidget(CardService.newTextInput().setTitle('Last Name').setFieldName('c_last').setValue(name.last).setHint('Required'))
    .addWidget(CardService.newTextInput().setTitle('Email').setFieldName('c_email').setValue(state.senderEmail));

  return subFormResponse('New Contact', section, 'handleCreateContact', 'Create Contact', state);
}

/** Shared card for the new customer / new contact forms (replaces the task form; Cancel restores it). */
function subFormResponse(title, section, submitFn, submitLabel, state, extraSection) {
  var buttons = CardService.newButtonSet()
    .addButton(
      arcButton(submitLabel, 'primary')
        .setOnClickAction(CardService.newAction().setFunctionName(submitFn).setParameters(subParams(state)))
    )
    .addButton(
      arcButton('Cancel', 'text')
        .setOnClickAction(CardService.newAction().setFunctionName('handleCancelSubForm').setParameters(subParams(state)))
    );

  var card = CardService.newCardBuilder()
    .setHeader(arcHeader(title))
    .addSection(section);
  if (extraSection) card.addSection(extraSection);
  card = card.addSection(CardService.newCardSection().addWidget(buttons)).build();

  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().updateCard(card))
    .build();
}

/** Back to the task/opportunity form, with what was typed restored. */
function handleCancelSubForm(e) {
  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().updateCard(buildTaskForm(stateFromEvent(e))))
    .build();
}

/** Creates the customer (and contact), then returns to the form with them linked. */
function handleCreateCustomer(e) {
  var fi    = e.commonEventObject.formInputs || {};
  var p     = e.commonEventObject.parameters || {};
  var state = stateFromEvent(e);
  var f = {
    name:  getFormValue(fi, 'cust_name').trim(),
    owner: getFormValue(fi, 'cust_owner'),
    first: getFormValue(fi, 'c_first').trim(),
    last:  getFormValue(fi, 'c_last').trim(),
    email: getFormValue(fi, 'c_email').trim()
  };
  if (!f.name) return notify('Company name is required.');

  try {
    var result = arcApiPost('/api/addon/customers', {
      name: f.name,
      assigned_to: f.owner || null,
      force: p.force === '1',
      contact: { first_name: f.first, last_name: f.last, email: f.email }
    });
    state.customerId   = result.customer.id;
    state.customerName = result.customer.name;
    if (result.contact) { state.contactId = result.contact.id; state.contactName = result.contact.name; }
    var msg = result.contact_error ? 'Customer created, but no contact was added: ' + result.contact_error : 'Customer created.';
    return CardService.newActionResponseBuilder()
      .setNotification(CardService.newNotification().setText(msg))
      .setNavigation(CardService.newNavigation().updateCard(buildTaskForm(state)))
      .build();
  } catch (err) {
    // Same-name customer: let the user link the existing one or confirm it's a different company.
    if (err.status === 409 && err.body && err.body.customer) return buildNewCustomerResponse(state, f, err.body.customer);
    return notify(err.message);
  }
}

/** Creates the contact for the linked customer, then returns to the form with it linked. */
function handleCreateContact(e) {
  var fi    = e.commonEventObject.formInputs || {};
  var state = stateFromEvent(e);
  var first = getFormValue(fi, 'c_first').trim();
  var last  = getFormValue(fi, 'c_last').trim();
  if (!first || !last) return notify('First and last name are required.');

  try {
    var result = arcApiPost('/api/addon/contacts', {
      customer_id: state.customerId,
      first_name:  first,
      last_name:   last,
      email:       getFormValue(fi, 'c_email')
    });
    state.contactId   = result.contact.id;
    state.contactName = result.contact.name;
    return CardService.newActionResponseBuilder()
      .setNotification(CardService.newNotification().setText('Contact created.'))
      .setNavigation(CardService.newNavigation().updateCard(buildTaskForm(state)))
      .build();
  } catch (err) {
    return notify(err.message);
  }
}

/** Submits the opportunity form (mode = 'opp'). */
function handleCreateOpportunity(e) {
  var fi     = e.commonEventObject.formInputs || {};
  var params = e.commonEventObject.parameters || {};
  var name   = getFormValue(fi, 'opp_name').trim();

  if (!params.customerId) return notify('Link a customer first.');
  if (!name) return notify('Opportunity name is required.');

  try {
    var result = arcApiPost('/api/addon/opportunities', {
      name:                name,
      customer_id:         params.customerId,
      contact_id:          params.contactId || null,
      responsible_user_id: getFormValue(fi, 'opp_responsible') || null,
      category:            getFormValue(fi, 'opp_category') || null,
      value:               getFormValue(fi, 'opp_value').trim() || null,
      description:         getFormValue(fi, 'opp_description') || null
    });

    var card = CardService.newCardBuilder()
      .setHeader(arcHeader('Opportunity Created!'))
      .addSection(CardService.newCardSection().addWidget(
        CardService.newDecoratedText().setTopLabel(result.duplicate ? '✓ Already created a moment ago' : '✓ Opportunity Created').setText(result.opportunity.name).setWrapText(true)))
      .addSection(CardService.newCardSection().addWidget(
        CardService.newButtonSet()
          .addButton(
            arcButton('View Opportunity', 'outline')
              .setOpenLink(CardService.newOpenLink()
                .setUrl(ARC_BASE_URL + '/sales/opportunities?open=' + result.opportunity.id)
                .setOpenAs(CardService.OpenAs.FULL_SIZE)))
          .addButton(
            arcButton('Done', 'text').setOnClickAction(CardService.newAction().setFunctionName('handleBack')))
      ))
      .build();

    return CardService.newActionResponseBuilder()
      .setNavigation(CardService.newNavigation().pushCard(card))
      .build();
  } catch (err) {
    return notify('Error: ' + err.message);
  }
}


// ─── Submit Handler ───────────────────────────────────────────────────────────

/**
 * Handles the "Create Task" button submission.
 */
function handleCreateTask(e) {
  var formInputs  = e.commonEventObject.formInputs || {};
  var params      = e.commonEventObject.parameters || {};

  var title       = getFormValue(formInputs, 'title');
  var description = getFormValue(formInputs, 'description');
  var assignedTo  = getFormValue(formInputs, 'assigned_to');
  var priority    = getFormValue(formInputs, 'priority');
  var dueDate     = getFormValue(formInputs, 'due_date');
  var createOpp   = getFormValue(formInputs, 'create_opp') === 'yes';
  var oppName     = getFormValue(formInputs, 'opp_name');

  if (!title || !title.trim()) {
    return CardService.newActionResponseBuilder()
      .setNotification(
        CardService.newNotification()
          .setText('Title is required.')
          .setType(CardService.NotificationType.ERROR)
      )
      .build();
  }

  if (createOpp && (!oppName || !oppName.trim())) {
    return CardService.newActionResponseBuilder()
      .setNotification(
        CardService.newNotification()
          .setText('Opportunity name is required.')
          .setType(CardService.NotificationType.ERROR)
      )
      .build();
  }

  try {
    var payload = {
      title:       title.trim(),
      description: description || null,
      assigned_to: assignedTo  || null,
      category:    'To Do General',
      priority:    priority    || 'medium',
      due_date:    dueDate     || null,
      customer_id: params.customerId || null,
      contact_id:  params.contactId  || null
    };

    if (createOpp) {
      payload.opportunity = {
        name:        oppName.trim(),
        assigned_to: getFormValue(formInputs, 'opp_owner') || null,
        category:    getFormValue(formInputs, 'opp_category') || null
      };
    }

    var result = arcApiPost('/api/addon/tasks', payload);
    var task   = result.task;

    var successCard = buildTaskSuccessCard(task, result.duplicate ? '✓ Already saved a moment ago' : (createOpp ? '✓ Task and Opportunity Created' : '✓ Task Created Successfully'), params);

    return CardService.newActionResponseBuilder()
      .setNavigation(CardService.newNavigation().pushCard(successCard))
      .build();

  } catch (err) {
    return CardService.newActionResponseBuilder()
      .setNotification(
        CardService.newNotification()
          .setText('Error: ' + err.message)
          .setType(CardService.NotificationType.ERROR)
      )
      .build();
  }
}

/** Confirmation card after a task is created, with View Task / Create Another / Done. */
function buildTaskSuccessCard(task, label, params) {
  var successSection = CardService.newCardSection()
    .addWidget(
      CardService.newDecoratedText()
        .setTopLabel(label)
        .setText(task.title)
        .setWrapText(true)
        .setStartIcon(CardService.newIconImage().setIcon(CardService.Icon.CONFIRMATION_NUMBER_ICON))
    );

  var nextStepsSection = CardService.newCardSection();

  var buttonSet = CardService.newButtonSet()
    .addButton(
      arcButton('View Task', 'outline')
        .setOpenLink(
          CardService.newOpenLink()
            .setUrl(ARC_BASE_URL + '/tasks/' + task.id)
            .setOpenAs(CardService.OpenAs.FULL_SIZE)
        )
    )
    .addButton(
      arcButton('Create Another', 'text')
        .setOnClickAction(
          CardService.newAction()
            .setFunctionName('showCreateTaskForm')
            .setParameters({
              subject:     '',
              senderName:  params.senderName  || '',
              senderEmail: params.senderEmail || '',
              bodySnippet: params.bodySnippet || '',
              threadUrl:   params.threadUrl   || ''
            })
        )
    )
    .addButton(
      arcButton('Done', 'text')
        .setOnClickAction(CardService.newAction().setFunctionName('handleBack'))
    );

  nextStepsSection.addWidget(buttonSet);

  return CardService.newCardBuilder()
    .setHeader(
      arcHeader('Task Created!')
    )
    .addSection(successSection)
    .addSection(nextStepsSection)
    .build();
}

/**
 * "Quick Save as Task": creates the task straight from the email with the same defaults the form
 * pre-fills (your own task, medium priority, due in 3 business days, linked to the matched
 * customer/contact). No form; use "Create Task (edit first)" to change anything.
 */
function handleQuickSave(e) {
  var p = e.commonEventObject.parameters || {};
  var customerId = '', contactId = '';
  if (p.senderEmail) {
    try {
      var match = arcApiGet('/api/addon/lookup?email=' + encodeURIComponent(p.senderEmail));
      if (match.customer) customerId = match.customer.id;
      if (match.contact)  contactId  = match.contact.id;
    } catch (err) { /* save unlinked */ }
  }

  var lines = [];
  if (p.senderName || p.senderEmail) {
    lines.push('From: ' + (p.senderName ? p.senderName + ' <' + p.senderEmail + '>' : p.senderEmail));
  }
  if (p.bodySnippet) lines.push('\n' + p.bodySnippet + (p.bodySnippet.length >= 300 ? '…' : ''));
  if (p.threadUrl)   lines.push('\nGmail thread: ' + p.threadUrl);

  try {
    var result = arcApiPost('/api/addon/tasks', {
      title:       p.subject || '(no subject)',
      description: lines.join('\n') || null,
      category:    'To Do General',
      priority:    'medium',
      due_date:    getNextBusinessDate(3),
      customer_id: customerId || null,
      contact_id:  contactId  || null
    });
    var linked = customerId ? ' and linked to the customer' : '';
    return CardService.newActionResponseBuilder()
      .setNavigation(CardService.newNavigation().pushCard(
        buildTaskSuccessCard(result.task, result.duplicate ? '⚡ Already saved a moment ago' : '⚡ Saved as a task' + linked, p)))
      .build();
  } catch (err) {
    return notify(err.message);
  }
}

/**
 * Returns to the home card (used by Cancel / Done buttons).
 */
function handleBack(e) {
  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().popToRoot())
    .build();
}


// ─── API Helpers ──────────────────────────────────────────────────────────────

/**
 * Returns the signed-in user's Google ID token. The Arc API verifies it with Google,
 * so no shared secret lives in this script.
 * Requires 'openid' and 'userinfo.email' scopes in appsscript.json.
 */
function getIdToken() {
  var idToken = ScriptApp.getIdentityToken();
  if (!idToken) throw new Error('Could not obtain identity token. Ensure the add-on is authorized.');
  return idToken;
}

/**
 * ONE-TIME SETUP HELPER: run this from the Apps Script editor (Run > logAudience), then copy the
 * logged "aud" value into Vercel as ADDON_OAUTH_CLIENT_ID.
 */
function logAudience() {
  var payloadB64 = getIdToken().split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
  var payload = JSON.parse(Utilities.newBlob(Utilities.base64Decode(payloadB64)).getDataAsString());
  Logger.log('ADDON_OAUTH_CLIENT_ID = ' + payload.aud);
}

/**
 * Makes an authenticated GET request to the Arc API.
 * @param {string} path  API path, e.g. '/api/addon/users'
 * @returns {Object}     Parsed JSON response
 */
function arcApiGet(path) {
  var response  = UrlFetchApp.fetch(ARC_BASE_URL + path, {
    method:             'get',
    muteHttpExceptions: true,
    headers: { 'X-Identity-Token': getIdToken() }
  });

  throwIfError(response);
  return JSON.parse(response.getContentText());
}

/**
 * Makes an authenticated POST request to the Arc API.
 * @param {string} path     API path, e.g. '/api/addon/tasks'
 * @param {Object} payload  JSON body
 * @returns {Object}        Parsed JSON response
 */
function arcApiPost(path, payload) {
  var response  = UrlFetchApp.fetch(ARC_BASE_URL + path, {
    method:             'post',
    muteHttpExceptions: true,
    contentType:        'application/json',
    payload:            JSON.stringify(payload),
    headers: { 'X-Identity-Token': getIdToken() }
  });

  throwIfError(response);
  return JSON.parse(response.getContentText());
}

/** Throws on a non-2xx response, with `status` and parsed `body` attached and the API's own message when it sent one. */
function throwIfError(response) {
  var code = response.getResponseCode();
  if (code >= 200 && code < 300) return;
  var text = response.getContentText();
  var body = null;
  try { body = JSON.parse(text); } catch (err) { /* not JSON */ }
  var message;
  if (code === 401) {
    var who = Session.getActiveUser().getEmail() || 'this account';
    Logger.log('401 for ' + who + '. Check the user is active in The Arc and ADDON_OAUTH_CLIENT_ID in Vercel matches logAudience.');
    message = 'Not authorized as ' + who + '. Ask an admin to check your Arc account.';
  } else {
    message = (body && body.error) || ('Arc API error (' + code + '): ' + text);
  }
  var error = new Error(message);
  error.status = code;
  error.body = body;
  throw error;
}


// ─── Utility Helpers ──────────────────────────────────────────────────────────

/**
 * A button in The Arc's purple. kind: 'primary' (solid purple), 'outline' (purple text, outlined) or
 * 'text' (purple text only). Button text takes <font color>, the only way to color non-filled buttons.
 */
function arcButton(label, kind) {
  var b = CardService.newTextButton();
  if (kind === 'primary') {
    return b.setText(label).setTextButtonStyle(CardService.TextButtonStyle.FILLED).setBackgroundColor(ARC_PURPLE);
  }
  return b
    .setText('<font color="' + ARC_PURPLE + '">' + escapeHtml(label) + '</font>')
    .setTextButtonStyle(kind === 'outline' ? CardService.TextButtonStyle.OUTLINED : CardService.TextButtonStyle.TEXT);
}

/** Escapes text for CardService's HTML-ish widgets. */
function escapeHtml(t) {
  return String(t || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Extracts a string value from Apps Script formInputs.
 * formInputs[field] is an object like { stringInputs: { value: ['val'] } }
 */
function getFormValue(formInputs, field) {
  var input = formInputs[field];
  if (!input) return '';
  var vals = input.stringInputs && input.stringInputs.value;
  return (vals && vals[0]) ? vals[0] : '';
}

/**
 * Returns a date string (YYYY-MM-DD) that is `n` business days from today.
 * Skips Saturdays (6) and Sundays (0).
 */
function getNextBusinessDate(n) {
  var date  = new Date();
  var count = 0;
  while (count < n) {
    date.setDate(date.getDate() + 1);
    var day = date.getDay();
    if (day !== 0 && day !== 6) count++;
  }
  var yyyy = date.getFullYear();
  var mm   = String(date.getMonth() + 1).padStart(2, '0');
  var dd   = String(date.getDate()).padStart(2, '0');
  return yyyy + '-' + mm + '-' + dd;
}
