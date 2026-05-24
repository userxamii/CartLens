/**
 * Module-level store for the current shopping session.
 * Lives in memory for the duration of the app session.
 * Budget is set once on the budget screen and persists
 * across all navigation (history, camera, etc.)
 */

let _budget = '';
let _displayName = '';

export const sessionStore = {
  getBudget: () => _budget,
  setBudget: (v: string) => { _budget = v; },
  clearBudget: () => { _budget = ''; },

  getDisplayName: () => _displayName,
  setDisplayName: (v: string) => { _displayName = v; },
};