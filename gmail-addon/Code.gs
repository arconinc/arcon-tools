/**
 * Code.gs — Arc Gmail Add-On
 *
 * Entry points:
 *   buildAddOn(e)      — contextual trigger: called when a Gmail message is open
 *   buildHomePage(e)   — homepage trigger: called when no message is open
 *
 * Action handlers (registered as callback functions):
 *   showCreateTaskForm(e)  — renders the task form (or the opportunity form when mode = 'opp')
 *   handleCreateTask(e)    — submits the form to create a task
 *   handleCreateOpportunity(e) — submits the form to create an opportunity
 *   showNewCustomerForm(e) / handleCreateCustomer(e) — create a customer + contact from the email
 *   handleBack(e)          — returns to the home card
 *
 * To add a new Gmail action in the future:
 *   1. Add a button to buildHomeCard()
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

  if (accessToken && messageId) {
    GmailApp.setCurrentMessageAccessToken(accessToken);
    try {
      var message = GmailApp.getMessageById(messageId);
      subject     = message.getSubject()  || '';
      bodySnippet = message.getPlainBody().substring(0, 300).trim();
      var rawFrom = message.getFrom(); // "Name <email>" or just "email"
      var match   = rawFrom.match(/^(.*?)\s*<(.+?)>\s*$/);
      if (match) {
        senderName  = match[1].trim().replace(/^"|"$/g, '');
        senderEmail = match[2].trim();
      } else {
        senderEmail = rawFrom.trim();
      }
      threadUrl = 'https://mail.google.com/mail/u/0/#inbox/' + message.getThread().getId();
    } catch (err) {
      // Graceful fallback if message read fails
    }
  }

  return [buildHomeCard(subject, senderName, senderEmail, bodySnippet, threadUrl)];
}

/**
 * Called when the add-on is opened from the Gmail sidebar without a message selected.
 */
function buildHomePage(e) {
  return buildHomeCard('', '', '', '', '');
}

// ─── Home Card ───────────────────────────────────────────────────────────────

/**
 * Builds the home card shown when the add-on icon is clicked.
 * This is the extension point — add new action buttons here for future features.
 *
 * @param {string} subject     Email subject (pre-fill for task title)
 * @param {string} senderName  Sender display name
 * @param {string} senderEmail Sender email address
 * @param {string} bodySnippet First 300 chars of email body
 * @param {string} threadUrl   Direct link to this Gmail thread
 */
function buildHomeCard(subject, senderName, senderEmail, bodySnippet, threadUrl) {
  var hasEmail = subject !== '';

  var card = CardService.newCardBuilder();

  // ── Header ────────────────────────────────────────────────────────────────
  card.setHeader(
    CardService.newCardHeader()
      .setTitle('The Arc')
      .setSubtitle('Arcon Tools — Email CRM Integration')
      .setImageUrl('https://thearc.arconinc.com/the-arc-addon-icon.png')
      .setImageStyle(CardService.ImageStyle.SQUARE)
  );

  // ── Email Context Section ─────────────────────────────────────────────────
  if (hasEmail) {
    var emailSection = CardService.newCardSection()
      .setHeader('Email Context');

    emailSection.addWidget(
      CardService.newDecoratedText()
        .setTopLabel('Subject')
        .setText(subject || '(no subject)')
        .setWrapText(true)
    );

    if (senderName || senderEmail) {
      emailSection.addWidget(
        CardService.newDecoratedText()
          .setTopLabel('From')
          .setText((senderName ? senderName + ' — ' : '') + senderEmail)
          .setWrapText(true)
      );
    }

    card.addSection(emailSection);
  }

  // ── Actions Section ──────────────────────────────────────────────────────
  var actionSection = CardService.newCardSection()
    .setHeader(hasEmail ? 'Create from This Email' : 'Quick Actions');

  var createTaskAction = CardService.newAction()
    .setFunctionName('showCreateTaskForm')
    .setParameters({
      subject:     subject,
      senderName:  senderName,
      senderEmail: senderEmail,
      bodySnippet: bodySnippet,
      threadUrl:   threadUrl
    });

  // Create Task button (styled primary action)
  actionSection.addWidget(
    CardService.newTextButton()
      .setText('📋  Create Task')
      .setTextButtonStyle(CardService.TextButtonStyle.OUTLINED)
      .setOnClickAction(createTaskAction)
  );

  actionSection.addWidget(
    CardService.newTextButton()
      .setText('💼  Create Opportunity')
      .setTextButtonStyle(CardService.TextButtonStyle.OUTLINED)
      .setOnClickAction(
        CardService.newAction()
          .setFunctionName('showCreateTaskForm')
          .setParameters({
            mode:        'opp',
            subject:     subject,
            senderName:  senderName,
            senderEmail: senderEmail,
            bodySnippet: bodySnippet,
            threadUrl:   threadUrl
          })
      )
  );

  if (!hasEmail) {
    actionSection.addWidget(
      CardService.newTextParagraph()
        .setText('<font color="#666"><i>Open an email to start from it, or use the buttons above to start from scratch.</i></font>')
    );
  }

  card.addSection(actionSection);

  // ── Help Section ──────────────────────────────────────────────────────────
  var helpSection = CardService.newCardSection()
    .setHeader('About The Arc');

  helpSection.addWidget(
    CardService.newTextParagraph()
      .setText(
        '<b>The Arc</b> connects your email to Arcon\'s CRM. Create tasks, link them to opportunities, ' +
        'and organize your work — all from Gmail.<br><br>' +
        '<b>Features:</b><br>' +
        '• Create Tasks with email context (subject, sender, body snippet)<br>' +
        '• Auto-assigned to you with 3-day due date<br>' +
        '• Create Opportunities, and new customers and contacts, from an email<br>' +
        '• Link tasks to opportunities and customers<br>' +
        '• View and manage from The Arc dashboard<br><br>' +
        'Questions? Visit <b>The Arc</b> dashboard at thearc.arconinc.com'
      )
  );

  card.addSection(helpSection);

  return card.build();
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
  if (fi.customer_search) {
    // The task/opportunity form is on screen: read what was typed.
    ['title', 'description', 'assigned_to', 'priority', 'due_date', 'opp_name', 'opp_owner',
     'opp_category', 'opp_responsible', 'opp_value', 'opp_description', 'customer_search'].forEach(function(k) {
      values[k] = getFormValue(fi, k);
    });
    values.create_opp = getFormValue(fi, 'create_opp') === 'yes';
  } else {
    // Another card is on screen (e.g. new customer form): restore what was carried in params.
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

/** Params every in-form button carries so state survives re-renders. */
function formParams(state, extra) {
  var p = {
    mode:         state.mode || 'task',
    values:       JSON.stringify(state.values || {}),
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
      CardService.newTextButton()
        .setText('Unlink customer')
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
    CardService.newTextButton()
      .setText('🔍 Search')
      .setOnClickAction(CardService.newAction().setFunctionName('handleCustomerSearch').setParameters(formParams(state)))
  );

  if (!state.customerId) {
    linkSection.addWidget(
      CardService.newTextButton()
        .setText('➕ New customer')
        .setOnClickAction(CardService.newAction().setFunctionName('showNewCustomerForm').setParameters(formParams(state)))
    );
  }

  if (state.searchResults) {
    if (state.searchResults.length === 0) {
      linkSection.addWidget(CardService.newTextParagraph().setText('<i>No customers found.</i>'));
    }
    state.searchResults.forEach(function(c) {
      linkSection.addWidget(
        CardService.newTextButton()
          .setText(c.name)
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
      CardService.newTextButton()
        .setText(isOpp ? '✓ Create Opportunity' : '✓ Create Task')
        .setTextButtonStyle(CardService.TextButtonStyle.OUTLINED)
        .setOnClickAction(submitAction)
    )
    .addButton(
      CardService.newTextButton()
        .setText('Cancel')
        .setOnClickAction(CardService.newAction().setFunctionName('handleBack'))
    );
  var actionSection = CardService.newCardSection();
  actionSection.addWidget(buttonSet);

  var card = CardService.newCardBuilder()
    .setHeader(
      CardService.newCardHeader()
        .setTitle(isOpp ? 'Create Opportunity' : 'Create Task')
        .setSubtitle('The Arc — Arcon Tools')
        .setImageUrl('https://thearc.arconinc.com/the-arc-addon-icon.png')
        .setImageStyle(CardService.ImageStyle.SQUARE)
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
  var parts = (state.senderName || '').trim().split(/\s+/);
  var first = parts[0] || '';
  var last  = parts.slice(1).join(' ');

  var section = CardService.newCardSection().setHeader('New Customer')
    .addWidget(CardService.newTextInput().setTitle('Company Name').setFieldName('cust_name').setHint('Required'))
    .addWidget(CardService.newTextInput().setTitle('Contact First Name').setFieldName('c_first').setValue(first))
    .addWidget(CardService.newTextInput().setTitle('Contact Last Name').setFieldName('c_last').setValue(last))
    .addWidget(CardService.newTextInput().setTitle('Contact Email').setFieldName('c_email').setValue(state.senderEmail))
    .addWidget(CardService.newTextParagraph().setText(
      '<font color="#666"><i>The contact is added only when both first and last name are filled in.</i></font>'));

  var buttons = CardService.newButtonSet()
    .addButton(
      CardService.newTextButton()
        .setText('✓ Create Customer')
        .setTextButtonStyle(CardService.TextButtonStyle.OUTLINED)
        .setOnClickAction(CardService.newAction().setFunctionName('handleCreateCustomer').setParameters(formParams(state)))
    )
    .addButton(
      CardService.newTextButton()
        .setText('Cancel')
        .setOnClickAction(CardService.newAction().setFunctionName('handleCancelNewCustomer').setParameters(formParams(state)))
    );

  var card = CardService.newCardBuilder()
    .setHeader(CardService.newCardHeader().setTitle('New Customer').setSubtitle('The Arc — Arcon Tools')
      .setImageUrl('https://thearc.arconinc.com/the-arc-addon-icon.png').setImageStyle(CardService.ImageStyle.SQUARE))
    .addSection(section)
    .addSection(CardService.newCardSection().addWidget(buttons))
    .build();

  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().updateCard(card))
    .build();
}

/** Back to the task/opportunity form with nothing linked. */
function handleCancelNewCustomer(e) {
  return CardService.newActionResponseBuilder()
    .setNavigation(CardService.newNavigation().updateCard(buildTaskForm(stateFromEvent(e))))
    .build();
}

/** Creates the customer (and contact), then returns to the form with them linked. */
function handleCreateCustomer(e) {
  var fi    = e.commonEventObject.formInputs || {};
  var state = stateFromEvent(e);
  var name  = getFormValue(fi, 'cust_name').trim();
  if (!name) return notify('Company name is required.');

  try {
    var result = arcApiPost('/api/addon/customers', {
      name: name,
      contact: {
        first_name: getFormValue(fi, 'c_first'),
        last_name:  getFormValue(fi, 'c_last'),
        email:      getFormValue(fi, 'c_email')
      }
    });
    state.customerId   = result.customer.id;
    state.customerName = result.customer.name;
    if (result.contact) { state.contactId = result.contact.id; state.contactName = result.contact.name; }
    var msg = result.contact_error ? 'Customer created, but the contact failed: ' + result.contact_error : 'Customer created.';
    return CardService.newActionResponseBuilder()
      .setNotification(CardService.newNotification().setText(msg))
      .setNavigation(CardService.newNavigation().updateCard(buildTaskForm(state)))
      .build();
  } catch (err) {
    return notify('Error: ' + err.message);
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
      .setHeader(CardService.newCardHeader().setTitle('Opportunity Created!').setSubtitle('The Arc — Arcon Tools')
        .setImageUrl('https://thearc.arconinc.com/the-arc-addon-icon.png').setImageStyle(CardService.ImageStyle.SQUARE))
      .addSection(CardService.newCardSection().addWidget(
        CardService.newDecoratedText().setTopLabel('✓ Opportunity Created').setText(result.opportunity.name).setWrapText(true)))
      .addSection(CardService.newCardSection().addWidget(
        CardService.newButtonSet()
          .addButton(
            CardService.newTextButton()
              .setText('📂 View Opportunity')
              .setTextButtonStyle(CardService.TextButtonStyle.OUTLINED)
              .setOpenLink(CardService.newOpenLink()
                .setUrl(ARC_BASE_URL + '/sales/opportunities?open=' + result.opportunity.id)
                .setOpenAs(CardService.OpenAs.FULL_SIZE)))
          .addButton(
            CardService.newTextButton().setText('✕ Done').setOnClickAction(CardService.newAction().setFunctionName('handleBack')))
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

    // Build success card
    var successSection = CardService.newCardSection()
      .addWidget(
        CardService.newDecoratedText()
          .setTopLabel(createOpp ? '✓ Task and Opportunity Created' : '✓ Task Created Successfully')
          .setText(task.title)
          .setWrapText(true)
          .setStartIcon(CardService.newIconImage().setIcon(CardService.Icon.CONFIRMATION_NUMBER_ICON))
      );

    var actionSection = CardService.newCardSection();
    actionSection.addWidget(
      CardService.newTextParagraph()
        .setText('<font color="#666"><i>Your task is now in The Arc. You can view it, link it to opportunities, and manage it with your team.</i></font>')
    );

    var nextStepsSection = CardService.newCardSection()
      .setHeader('What\'s Next?');

    var buttonSet = CardService.newButtonSet()
      .addButton(
        CardService.newTextButton()
          .setText('📂 View Task')
          .setTextButtonStyle(CardService.TextButtonStyle.OUTLINED)
          .setOpenLink(
            CardService.newOpenLink()
              .setUrl(ARC_BASE_URL + '/tasks/' + task.id)
              .setOpenAs(CardService.OpenAs.FULL_SIZE)
          )
      )
      .addButton(
        CardService.newTextButton()
          .setText('➕ Create Another')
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
        CardService.newTextButton()
          .setText('✕ Done')
          .setOnClickAction(CardService.newAction().setFunctionName('handleBack'))
      );

    nextStepsSection.addWidget(buttonSet);

    var successCard = CardService.newCardBuilder()
      .setHeader(
        CardService.newCardHeader()
          .setTitle('Task Created!')
          .setSubtitle('The Arc — Arcon Tools')
          .setImageUrl('https://thearc.arconinc.com/the-arc-addon-icon.png')
          .setImageStyle(CardService.ImageStyle.SQUARE)
      )
      .addSection(successSection)
      .addSection(actionSection)
      .addSection(nextStepsSection)
      .build();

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

  var code = response.getResponseCode();
  if (code < 200 || code >= 300) {
    throw new Error('Arc API error (' + code + '): ' + response.getContentText());
  }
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

  var code = response.getResponseCode();
  if (code < 200 || code >= 300) {
    throw new Error('Arc API error (' + code + '): ' + response.getContentText());
  }
  return JSON.parse(response.getContentText());
}


// ─── Utility Helpers ──────────────────────────────────────────────────────────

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
