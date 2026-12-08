import type { FieldKey } from '../../../../shared/reading';
import type { Two } from './two';

/** The label of each value of the reader, as the form and the reader say it before the grid is known. */
export const FIELD_LONG: Record<FieldKey, Two> = {
  baysX: ['Bay widths along the numbered grid', 'अंकों वाले ग्रिड की बे की चौड़ाई'],
  baysZ: ['Bay widths along the lettered grid', 'अक्षरों वाले ग्रिड की बे की चौड़ाई'],
  storeys: ['Number of storeys', 'मंज़िलों की संख्या'],
  storeyHeight: ['Floor to floor height', 'फ़्लोर से फ़्लोर ऊँचाई'],
  plinth: ['Plinth height', 'प्लिंथ की ऊँचाई'],
  columnX: ['Column size along the numbered grid', 'अंकों वाले ग्रिड की दिशा में कॉलम का नाप'],
  columnZ: ['Column size along the lettered grid', 'अक्षरों वाले ग्रिड की दिशा में कॉलम का नाप'],
  beamWidth: ['Beam width', 'बीम की चौड़ाई'],
  beamDepth: ['Beam depth', 'बीम की गहराई'],
  slab: ['Slab thickness', 'स्लैब की मोटाई'],
  concreteGrade: ['Concrete grade', 'कंक्रीट ग्रेड'],
  steelGrade: ['Steel grade', 'स्टील ग्रेड'],
  columnBars: ['Column main bars', 'कॉलम के मुख्य बार'],
};

/**
 * The label of a value, with the project's own grid when it is known: the bays along the numbers run from 1 to the last
 * number, the bays along the letters from A to the last letter. Without the end, and for every other key, the long label.
 */
export function fieldLabel(key: FieldKey, ends: { lastNumber?: number; lastLetter?: string }): Two {
  const { lastNumber, lastLetter } = ends;
  if (key === 'baysX' && lastNumber !== undefined) return [`Bay widths, 1 to ${lastNumber}`, `बे की चौड़ाई, 1 से ${lastNumber}`];
  if (key === 'baysZ' && lastLetter !== undefined) return [`Bay widths, A to ${lastLetter}`, `बे की चौड़ाई, A से ${lastLetter}`];
  if (key === 'columnX' && lastNumber !== undefined) return [`Column size, 1 to ${lastNumber}`, `कॉलम का नाप, 1 से ${lastNumber}`];
  if (key === 'columnZ' && lastLetter !== undefined) return [`Column size, A to ${lastLetter}`, `कॉलम का नाप, A से ${lastLetter}`];
  return FIELD_LONG[key];
}
