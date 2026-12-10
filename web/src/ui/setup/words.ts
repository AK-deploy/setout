import type { FieldKey } from '../../../../shared/reading';
import type { FaceWord } from './plan';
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

/** The four faces of a column, as the sheet rows and the scaffold choice say them. */
export const FACE_WORDS: Record<FaceWord, Two> = {
  front: ['Front face', 'सामने का फ़ेस'],
  left: ['Left face', 'बायाँ फ़ेस'],
  right: ['Right face', 'दायाँ फ़ेस'],
  rear: ['Rear face', 'पीछे का फ़ेस'],
};

/** The sheet rows and what stands today. */
export const PLAN_WORDS = {
  face: ['Face', 'फ़ेस'],
  height: ['Height', 'ऊँचाई'],
  eight: ['Eight sheets is the most a project can have.', 'एक प्रोजेक्ट में आठ से ज़्यादा शीट नहीं हो सकतीं।'],
  today: ['What stands today', 'आज क्या खड़ा है'],
  cast: ['Storeys cast', 'ढली हुई मंज़िलें'],
  brick: ['Storeys with brickwork', 'ईंट के काम वाली मंज़िलें'],
  edge: ['Edge protection', 'किनारे की रेलिंग'],
  scaffold: ['Scaffold', 'मचान'],
  up: ['Up', 'लगी है'],
  none: ['None', 'नहीं है'],
  columnsAbove: ['Columns of the next storey are cast', 'अगली मंज़िल के कॉलम ढल चुके हैं'],
} as const satisfies Record<string, Two>;

/** The new project page: the words the product already had and the drawing sheet keeps. The words of the redesign are in s8-words.ts. */
export const NEW_WORDS = {
  title: ['New project', 'नया प्रोजेक्ट'],
  name: ['Project name', 'प्रोजेक्ट का नाम'],
  place: ['Place', 'जगह'],
  notBuilding: ['The numbers do not make a building', 'ये आँकड़े इमारत नहीं बनाते'],
  sheets: ['QR sheets', 'QR शीट'],
  noConnection: ['No connection.', 'कनेक्शन नहीं है।'],
} as const satisfies Record<string, Two>;
