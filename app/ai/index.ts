/* Gemeinsamer Einstieg: dieselbe KI für Testversion (als Skript ordo/ki-core.js) und echte App */
export { actions, actionList, CONTACT_FIELDS, OUTWARD } from './actions.js';
export { check, PRINCIPLES } from './principles.js';
export { OpenAICompatibleEngine, SYSTEM_PROMPT, toolSpecs } from './engine.js';
export { RuleEngine, ruleCalls } from './rules.js';
export { plan, validate, execute, undoTo } from './agent.js';
