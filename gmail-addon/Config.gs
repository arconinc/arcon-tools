/**
 * Config.gs — Arc Gmail Add-On configuration
 *
 * No secrets live here. Requests are authenticated with the user's Google ID token.
 */

var ARC_BASE_URL = 'https://thearc.arconinc.com';

/**
 * Task category options — must match CrmTaskCategory in src/types/index.ts
 */
var TASK_CATEGORIES = [
  'To Do General',
  'Art Order',
  'Art Proactive Prospecting',
  'Art Rush - Drop Everything',
  'Art Rush - EOD',
  'Art Store Mocks',
  'Art Waiting on Approval',
  'CSR Order',
  'CSR Rush',
  'CSR To Do',
  'In Progress',
  'Need Changes',
  'Need Content',
  'Store/Ecommerce Adds',
  'Store/Ecommerce Refresh',
  'Store/Ecommerce QDesign',
  'Store/Ecommerce Update',
  'Waiting On Approval',
  'Waiting On Client Approval',
  'Warehouse Fulfillment',
  'Warehouse Knitting',
  'Warehouse Ship',
  'Warehouse To Do'
];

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
