/**
 * Config.gs — Arc Gmail Add-On configuration
 *
 * No secrets live here. Requests are authenticated with the user's Google ID token.
 */

var ARC_BASE_URL = 'https://thearc.arconinc.com';

/** Brand purple (primary actions), same as secondaryColor in appsscript.json. The toolbar itself is black (primaryColor). */
var ARC_PURPLE = '#6b1e98';

/** Brand ink (toolbar black) and muted gray for secondary text. */
var ARC_INK   = '#141414';
var ARC_MUTED = '#5b5b66';

/**
 * Branding assets, served from the Arc's /public folder (CardService needs public PNG/JPG URLs, not SVG).
 * Sources: docs/add_on_icon.svg and docs/add_on_banner.svg. Bump ?v= when the art changes (Google caches images).
 */
var ARC_ICON_URL   = ARC_BASE_URL + '/the-arc-addon-icon.png?v=2';
var ARC_BANNER_URL = ARC_BASE_URL + '/the-arc-addon-banner.png?v=2';

/** Consumer mail domains: never treated as "your company" when hiding colleagues from the people list. */
var FREE_MAIL_DOMAINS = ['gmail.com', 'googlemail.com', 'yahoo.com', 'outlook.com', 'hotmail.com', 'live.com', 'icloud.com', 'aol.com', 'msn.com', 'me.com', 'proton.me', 'protonmail.com'];

/**
 * Priority options — must match CrmTaskPriority in src/types/index.ts
 */
var TASK_PRIORITIES = [
  { label: 'Low',    value: 'low'    },
  { label: 'Medium', value: 'medium' },
  { label: 'High',   value: 'high'   }
];

/**
 * Opportunity category options — must match CrmOpportunityCategory in src/types/index.ts
 */
var OPPORTUNITY_CATEGORIES = [
  'Apparel',
  'Packaging Product',
  'Print Product',
  'Promotional Product',
  'Signage',
  'Store/Ecommerce Build'
];
