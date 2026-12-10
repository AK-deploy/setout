import type { Two } from './two';

/** The words of the new project as the drawing sheet writes them (SPEC section 3, S8). {grid} is filled by the screen. A name marked sr is heard, never seen. */
export const S8_WORDS = {
  read: ['Read a drawing', 'ड्रॉइंग से भरें'],
  sample: ['Sample', 'सैंपल'],
  /** sr */
  sampleName: ['Get a sample drawing', 'सैंपल ड्रॉइंग लें'],
  /** sr */
  steps: ['Steps', 'चरण'],
  /** sr */
  stepDrawing: ['Drawing', 'ड्रॉइंग'],
  /** sr */
  stepSave: ['Save', 'सेव'],
  plan: ['Plan', 'प्लान'],
  section: ['Section', 'सेक्शन'],
  column: ['Column', 'कॉलम'],
  beam: ['Beam', 'बीम'],
  /** sr */
  bars: ['Column main bars', 'कॉलम के मुख्य सरिये'],
  /** sr */
  cornerN: ['Corner bars, number', 'कोने के सरिये, संख्या'],
  /** sr */
  cornerD: ['Corner bars, diameter', 'कोने के सरिये, व्यास'],
  /** sr */
  middleN: ['Middle bars, number', 'बीच के सरिये, संख्या'],
  /** sr */
  middleD: ['Middle bars, diameter', 'बीच के सरिये, व्यास'],
  /** sr */
  concrete: ['Concrete grade', 'कंक्रीट ग्रेड'],
  /** sr */
  steel: ['Steel grade', 'स्टील ग्रेड'],
  /** sr */
  check: ['Check this figure', 'यह आँकड़ा जाँचें'],
  /** sr */
  mm: ['All sizes in millimetres', 'सभी नाप मिलीमीटर में'],
  place: ['Place QR sheets', 'QR शीट लगाएँ'],
  save: ['Save', 'सेव करें'],
  /** sr */
  onColumn: ['on column {grid}', 'कॉलम {grid} पर'],
  /** sr */
  reading: ['Reading the drawing', 'ड्रॉइंग पढ़ी जा रही है'],
  /** sr */
  noModel: ['No AI model is connected: type the values in.', 'कोई AI मॉडल नहीं जुड़ा है: वैल्यू टाइप करें।'],
  sampleFailed: ['The sample could not be made.', 'नमूना नहीं बन सका।'],
} as const satisfies Record<string, Two>;
