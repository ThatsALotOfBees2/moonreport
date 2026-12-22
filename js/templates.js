// Starter checklists. Copied into the store when someone adds them, then theirs to edit.
import { uid } from './logic.js';

const q = (text, o = {}) => ({ text, type: 'check', weight: 1, critical: false, photo: 'none', min: '', max: '', unit: '', ...o });
const bad = { photo: 'fail' }, crit = { photo: 'fail', critical: true, weight: 3 };

const STARTERS = [
  { name: 'Store visit', about: 'The area manager’s walk-through, front door to back room.', passMark: 80, sections: [
    ['Outside and entrance', [
      q('Sign, windows and door are clean', bad), q('Opening hours are correct and easy to read'), q('Entrance is clear and safe to walk through', { ...bad, weight: 2 })]],
    ['Shop floor', [
      q('Displays are full and faced forward', { ...bad, weight: 2 }), q('Every product has a correct price label', { ...bad, weight: 2 }),
      q('Current promotion is set up as planned', bad), q('Floor and shelves are clean', bad), q('Overall look of the floor', { type: 'rating', weight: 2 })]],
    ['Team and service', [
      q('Team is in full uniform'), q('Customers are greeted within 30 seconds', { weight: 2 }), q('Speed and friendliness of service', { type: 'rating', weight: 2 })]],
    ['Back room', [
      q('Emergency exit is clear and unlocked', crit), q('Stock is stored off the floor and labelled', bad), q('What should this store work on next?', { type: 'text' })]]
  ] },
  { name: 'Food safety', about: 'Temperatures, dates and hygiene for anywhere that serves food.', passMark: 90, sections: [
    ['Temperatures', [
      q('Fridge temperature', { type: 'number', min: 0, max: 5, unit: '°C', ...crit }), q('Freezer temperature', { type: 'number', min: '', max: -18, unit: '°C', ...crit }),
      q('Hot holding temperature', { type: 'number', min: 63, max: '', unit: '°C', ...bad, weight: 2 })]],
    ['Storage', [
      q('Nothing is past its use-by date', crit), q('Raw and ready-to-eat food are kept apart', crit), q('Opened products carry a date label', { ...bad, weight: 2 })]],
    ['Hygiene', [
      q('Hand-wash sink has soap, hot water and towels', { ...bad, weight: 2 }), q('Work surfaces are clean and sanitised', { ...bad, weight: 2 }),
      q('Cleaning log is filled in for today'), q('No signs of pests', crit)]]
  ] },
  { name: 'Opening check', about: 'Two minutes before the doors open, every day.', passMark: 90, sections: [
    ['Before opening', [
      q('Lights, music and heating are on'), q('Tills are on and have change', { weight: 2 }), q('Card machine works', { weight: 2 }),
      q('Display is stocked and ready', bad), q('Toilets are clean and stocked', bad), q('Photo of the shop ready to open', { type: 'photo' })]]
  ] }
];

export const blankQuestion = () => ({ id: uid(), ...q('') });
export const blankSection = () => ({ id: uid(), title: '', questions: [blankQuestion()] });
export const blankTemplate = () => ({ id: uid(), name: '', about: '', passMark: 80, sections: [blankSection()] });
export const starters = () => STARTERS.map(t => ({
  ...t, id: uid(), createdAt: Date.now(),
  sections: t.sections.map(([title, qs]) => ({ id: uid(), title, questions: qs.map(x => ({ ...x, id: uid() })) }))
}));
