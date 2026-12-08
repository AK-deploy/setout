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

/** The plan to press, the sheet rows and what stands today. {grid}, {n} and {total} are filled by the screen. */
export const PLAN_WORDS = {
  where: ['Where the QR sheets go', 'QR शीट कहाँ लगेंगी'],
  planAria: ['Plan of the bays. Press a column to put a QR sheet on it.', 'बे का प्लान। QR शीट लगाने के लिए कॉलम दबाएँ।'],
  press: ['Press a column to put a QR sheet on it.', 'QR शीट लगाने के लिए कॉलम दबाएँ।'],
  column: ['Column {grid}', 'कॉलम {grid}'],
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
  of: ['{n} of {total}', '{total} में से {n}'],
  columnsAbove: ['Columns of the next storey are cast', 'अगली मंज़िल के कॉलम ढल चुके हैं'],
} as const satisfies Record<string, Two>;

/** The new project page: the values step, the sheets step and the save. {n}, {total}, {model}, {s} and {inr} are filled by the screen. */
export const NEW_WORDS = {
  title: ['New project', 'नया प्रोजेक्ट'],
  need: ['{n} of {total} values need you', '{total} में से {n} वैल्यू आपको देखनी हैं'],
  needOne: ['1 of {total} values needs you', '{total} में से 1 वैल्यू आपको देखनी है'],
  read: ['{n} of {total} read.', '{total} में से {n} पढ़े गए।'],
  chains: ['Both bay chains add up.', 'दोनों बे चेन का जोड़ सही है।'],
  compare: ['Still compare it with the sheet.', 'फिर भी शीट से मिलाएँ।'],
  next: ['Where the QR sheets go', 'QR शीट कहाँ लगेंगी'],
  stillNeed: ['{n} values still need you', '{n} वैल्यू अभी आपको देखनी हैं'],
  stillNeedOne: ['1 value still needs you', '1 वैल्यू अभी आपको देखनी है'],
  run: ['Read by {model} in {s} s for {inr}.', '{model} ने {s} s में {inr} में पढ़ा।'],
  unsaved: ['Nothing is saved until you save.', 'आपके सेव करने तक कुछ सेव नहीं होता।'],
  name: ['Project name', 'प्रोजेक्ट का नाम'],
  place: ['Place', 'जगह'],
  link: ['Anyone with a sheet’s link can open the model.', 'जिसके पास शीट का लिंक है, वह मॉडल खोल सकता है।'],
  save: ['Save and get the QR sheets', 'सेव करें और QR शीट लें'],
  saving: ['Saving…', 'सहेज रहे हैं…'],
  back: ['Back', 'वापस'],
  notBuilding: ['The numbers do not make a building', 'ये आँकड़े इमारत नहीं बनाते'],
  sheets: ['QR sheets', 'QR शीट'],
  noConnection: ['No connection.', 'कनेक्शन नहीं है।'],
} as const satisfies Record<string, Two>;
