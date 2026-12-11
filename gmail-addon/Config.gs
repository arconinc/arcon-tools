/**
 * Config.gs — Arc Gmail Add-On configuration
 *
 * No secrets live here. Requests are authenticated with the user's Google ID token.
 */

var ARC_BASE_URL = 'https://thearc.arconinc.com';

/** Brand purple, same as primaryColor in appsscript.json. */
var ARC_PURPLE = '#6b1e98';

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
