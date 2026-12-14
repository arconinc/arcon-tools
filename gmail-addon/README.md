# Arc Gmail Add-On

A Gmail Add-On that lets Arcon team members create CRM tasks in The Arc directly from their inbox.

## Features

- **Quick Save as Task** — one tap on an open email creates a task with the form's defaults (yours, medium priority, due in 3 business days, linked to the matched customer and contact). Use *Create Task (edit first)* to change anything.
- **Create CRM Task from Email** — opens a form pre-filled with the email subject, sender, body snippet, and a link back to the Gmail thread. Defaults to assigning the task to yourself with "To Do General" category, medium priority, and a due date 3 business days out.
- **People in this thread** — lists everyone on the email (From, To, Cc) except you and colleagues on your own company domain. Each person shows as a CRM contact (with their customer), a customer match by domain, or "Not in The Arc" with an **Add New** button. Add New takes first and last name, email and a company: an exact customer match gets the contact, similar names are offered as choices, and a new name creates the company.
- **Sender lookup** — the sender is matched to a CRM contact (exact email) or customer (email domain) and linked automatically. You can also search for a customer by name, or unlink.
- **Create Opportunity from Email** — standalone form (name and customer required, same as The Arc): User Responsible (defaults to you), category, value, description. A task can also create an opportunity for the linked customer.
- **New customer from Email** — when no customer matches, "New customer" creates the company (name required) and, if first and last name are filled in, a contact. The sender's business domain is saved to the customer so future emails match. The new customer is linked to the form for you.
- **New contact from Email** — when a customer is linked but the sender isn't one of its contacts, "New contact" adds them (first and last name required).
- **Duplicate guards** — a customer with the same name is refused unless you confirm it's a different company (the add-on offers "Use existing" or "create a separate company"). A contact whose email already exists is not duplicated. Saving the same task or opportunity twice within 2 minutes returns the first one ("Already saved a moment ago"); a different email with the same subject still creates a new task.

## Architecture

```
Gmail (Apps Script add-on)
       │  HTTPS + Google ID token
       ▼
The Arc API (/api/addon/*)
       │  createAdminClient()
       ▼
Supabase (crm_tasks, crm_customers, crm_contacts, crm_opportunities, users)
```

**Auth:** The add-on sends the signed-in user's Google ID token (`ScriptApp.getIdentityToken()`) in an `X-Identity-Token` header. The Arc API verifies it with Google (signature, expiry, audience = `ADDON_OAUTH_CLIENT_ID`) and looks up the active user by the verified email. There is no shared secret.

---

## One-Time Setup

### 1. Set ADDON_OAUTH_CLIENT_ID in Vercel

This is the OAuth client ID Google puts in the `aud` claim of the add-on's ID token. You get it in step 4 (run `logAudience`), so come back and set it in Vercel → Project → Settings → Environment Variables as `ADDON_OAUTH_CLIENT_ID`, then redeploy. Until it's set, every add-on request is rejected.

### 2. Create the Apps Script Project

1. Go to [script.google.com](https://script.google.com) and click **New project**
2. Name it `Arc Gmail Add-On`
3. Delete the default `Code.gs` content

### 3. Add the source files

Copy the contents of each file below into the Apps Script editor:

| Local file | Apps Script file |
|---|---|
| `gmail-addon/appsscript.json` | Click **Project Settings** → paste into the manifest (enable "Show appsscript.json manifest file in editor" first) |
| `gmail-addon/Config.gs` | Create a new script file named `Config` |
| `gmail-addon/Code.gs` | Paste into the default `Code.gs` |

### 4. Find the audience (ID token client ID)

In the Apps Script editor, select the `logAudience` function, click **Run**, authorize, then open **Execution log** and copy the `ADDON_OAUTH_CLIENT_ID` value into Vercel (step 1). No script properties or secrets are needed.

### 5. Deploy as a Gmail Add-On

1. Click **Deploy** → **New deployment**
2. Type: **Gmail Add-on**
3. Click **Deploy**
4. Copy the **Deployment ID**

### 6. Install for your Google Workspace

**Option A — Install for yourself only (testing):**
1. In Apps Script, click **Deploy** → **Test deployments**
2. Click **Install** next to "Gmail Add-on"
3. Open Gmail — the Arc icon appears in the right sidebar

**Option B — Install for the whole organization (Workspace-wide):**

This allows all users in your Google Workspace to use the add-on without individual installation.

1. **Deploy the add-on** (if not already deployed):
   - In Apps Script, click **Deploy** → **New deployment**
   - Type: **Gmail Add-on**
   - Click **Deploy**
   - Copy the **Deployment ID**

2. **Open Google Workspace Admin Console**:
   - Go to [admin.google.com](https://admin.google.com)
   - Sign in as a Workspace admin

3. **Navigate to Google Workspace Marketplace**:
   - Left sidebar: **Apps** → **Google Workspace Marketplace apps**
   - Click **Create/Manage custom apps**

4. **Create the custom app listing**:
   - Click **Create app**
   - Select **Web app**
   - Fill in:
     - **App name:** `The Arc`
     - **Description:** `Create CRM tasks in The Arc directly from Gmail. Includes email context (subject, sender, body, thread link) and smart defaults for category, priority, and due date.`
     - **Icon URL:** `https://thearc.arconinc.com/the-arc-addon-icon.png`
     - **Organization:** `Arcon Solutions`
     - **Support URL:** `https://thearc.arconinc.com/help`
   - Click **Continue**

5. **Paste the Deployment ID**:
   - Scroll to **Deployment ID** field
   - Paste the ID from step 1
   - Click **Create app listing**

6. **Configure app scope** (who can use it):
   - Select your newly created app
   - Go to **Installation settings**
   - Choose:
     - **Organization units** → select all departments or specific org units
     - **Installation:** **Automatic** (recommended) or **Manual**
       - **Automatic:** All users get it without asking; can be hidden from launcher
       - **Manual:** Users install from Marketplace; takes opt-in adoption

7. **Verify installation**:
   - Wait 5–10 minutes for propagation
   - Users will see "The Arc" in their Gmail sidebar (top right)
   - Open any email → click The Arc icon → should see the home card

8. **Monitor adoption** (optional):
   - In Admin Console: **Apps** → check "The Arc" usage metrics

---

## Workspace Installation Notes

- **Propagation time:** Changes take 5–10 minutes to sync across the Workspace
- **User experience:** Users can hide/show the sidebar icon via Gmail settings
- **Offline access:** The add-on requires internet (API calls to The Arc)
- **Permission changes:** If you modify OAuth scopes in `appsscript.json`, users must re-authorize the next time they use it
- **Support:** Users can contact your admin or check The Arc dashboard (thearc.arconinc.com) for questions

---

## Design Notes

The add-on uses The Arc's black / white / purple palette:
- **Toolbar:** `#141414` black (`primaryColor` in `appsscript.json`)
- **Primary actions:** `#6b1e98` purple (`ARC_PURPLE` in `Config.gs`, also `secondaryColor`)
- **Icon / banner:** `public/the-arc-addon-icon.png` and `public/the-arc-addon-banner.png`, rendered from `docs/add_on_icon.svg` and `docs/add_on_banner.svg`. CardService needs PNG/JPG URLs, not SVG. Bump `?v=` in `Config.gs` and `appsscript.json` when the art changes.
- **Shared builders:** `arcHeader`, `arcBannerSection`, `arcRow`, `arcOpenButton`, `arcButton` in `Code.gs`

The UI includes:
- **Email context display:** Subject, sender, body snippet (first 300 chars)
- **Smart defaults:** Auto-assigns to you, 3-day due date, "To Do General" category, medium priority
- **Task creation form:** Multi-section layout (Linked To → Details → Organization → Timeline)
- **Opportunity form:** Same Linked To section, then Opportunity fields
- **Success feedback:** Confirmation card with next-step buttons

---

## Updating the add-on after a code change

The add-on lives in Google Apps Script, not in the Vercel deploy. After changing `Code.gs`, `Config.gs` or `appsscript.json` here, paste the new contents into the Apps Script project, then **Deploy** → **Manage deployments** → edit the deployment → **New version**. Test deployments pick up pasted code right away; Workspace-wide users only get it after a new version is deployed.

---

## Testing the API

The endpoints require a real Google ID token, so test through the add-on itself (Deploy → Test deployments → open Gmail → The Arc). Check the Apps Script **Executions** page for errors.

---

## Customization & Branding

The add-on is fully branded with Arcon colors and logo. To update branding:

1. **Colors:** Edit `appsscript.json`:
   ```json
   "primaryColor": "#141414",      // toolbar black
   "secondaryColor": "#6b1e98"     // Arcon purple
   ```

2. **Logo:** Update in three places:
   - `appsscript.json`: `"logoUrl"`
   - `Config.gs`: `ARC_ICON_URL` / `ARC_BANNER_URL` (used by every card)

3. **App name & descriptions:** Edit in:
   - `appsscript.json`: `"name": "The Arc"`
   - Card headers throughout `Code.gs`
   - Google Workspace Marketplace listing (see workspace installation)

---

## Adding New Features

To add a new action to the add-on (e.g., "Link to Opportunity", "Email Task Report", etc.):

1. **Add a button** in `buildEmailCard()` / `buildWelcomeCard()`:
   ```javascript
   actionSection.addWidget(
     CardService.newTextButton()
       .setText('🔗 Link to Opportunity')
       .setTextButtonStyle(CardService.TextButtonStyle.FILLED)
       .setOnClickAction(CardService.newAction().setFunctionName('showLinkOpportunityForm'))
   );
   ```

2. **Write handler functions**:
   - `showLinkOpportunityForm(e)` — displays the form
   - `handleLinkOpportunity(e)` — submits the action

3. **Add backend support** (if needed):
   - Create an API route: `src/app/api/addon/opportunities/route.ts`
   - Use `requireAddonUser(req)` from `src/app/api/addon/auth.ts` for auth
   - Return JSON response

4. **Testing**:
   - Test in Apps Script editor: **Deploy** → **Test deployments** → **Install**
   - Open Gmail → click The Arc icon → test the new button
   - Check browser console for any errors (via Gmail → right-click → Inspect)

### Example: Add "Email Task Report" Button

In `Code.gs`:
```javascript
// In buildEmailCard(), in the actions section:
actionSection.addWidget(
  CardService.newTextButton()
    .setText('📊 Email Task Report')
    .setTextButtonStyle(CardService.TextButtonStyle.OUTLINED)
    .setOnClickAction(
      CardService.newAction()
        .setFunctionName('showEmailReportForm')
    )
);

// New handler function:
function showEmailReportForm(e) {
  var section = CardService.newCardSection()
    .setHeader('Email Task Report')
    .addWidget(
      CardService.newTextParagraph()
        .setText('Send a summary of your tasks via email.')
    );
  
  return CardService.newCardBuilder()
    .setHeader(CardService.newCardHeader().setTitle('Email Task Report'))
    .addSection(section)
    .build();
}
```

---

## Monitoring & Troubleshooting

### Check if add-on is working
1. In Gmail, click the extension icon (puzzle piece) in top right
2. Search for "The Arc"
3. If you see it listed, it's installed
4. Click it → should see the home card

### Users can't see the add-on
- **Individual install:** Ensure they installed it in their test deployment
- **Workspace-wide:** Check Google Workspace Admin Console → verify app is enabled for their org unit
- **Cache issue:** Reload Gmail or clear browser cache

### API errors in the add-on
1. Open Gmail → click The Arc icon
2. Right-click the sidebar → **Inspect**
3. Open **Console** tab
4. Try an action (e.g., "Create CRM Task")
5. Check for error messages
6. Common issues:
   - **"Not authorized as <email>"** (401) — the user's Google email isn't an active user in The Arc, or `ADDON_OAUTH_CLIENT_ID` is missing/wrong in Vercel (run `logAudience` and compare). The Apps Script execution log has the same hint.
   - **"Could not obtain identity token"** — add-on not authorized; check the `openid` and `userinfo.email` scopes

### Reset authorization
- Users: Gmail settings → Plugins → find "The Arc" → click options (⋮) → Remove
- Workspace: Admin Console → Apps → disable/re-enable the app

---

## File Reference

| File | Purpose |
|---|---|
| `gmail-addon/appsscript.json` | Add-on manifest (OAuth scopes, triggers) |
| `gmail-addon/Config.gs` | API base URL, priority and opportunity category constants |
| `gmail-addon/Code.gs` | All UI cards and action handlers |
| `src/app/api/addon/auth.ts` | Google ID token auth helper |
| `src/app/api/addon/google-id-token.ts` | ID token verification (tokeninfo + audience check) |
| `src/app/api/addon/users/route.ts` | `GET /api/addon/users` |
| `src/app/api/addon/tasks/route.ts` | `POST /api/addon/tasks` (optionally creates an opportunity) |
| `src/app/api/addon/lookup/route.ts` | `GET /api/addon/lookup?email=` sender → contact/customer; `POST` (`{ emails }`) does it for up to 10 people |
| `src/app/api/addon/customers/route.ts` | `GET /api/addon/customers?q=` customer name search; `POST` creates a customer (+ contact) |
| `src/app/api/addon/opportunities/route.ts` | `POST /api/addon/opportunities` standalone opportunity |
| `src/app/api/addon/contacts/route.ts` | `POST /api/addon/contacts` adds a contact to an existing customer |
| `src/app/api/addon/validate.ts` | Request-body validation for the create routes (tested) |
