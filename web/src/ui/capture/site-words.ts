/**
 * The words only the virtual site says (S2), English then Hindi, as the redesign writes them (SPEC section 3, S2). Two-string
 * arrays, so the copy lint reads them. The words the camera pages share stay in ./words.ts.
 */

import type { P } from './words';

export const SITE = {
  title: ['Virtual site', 'वर्चुअल साइट'],
  check: ['Check as-built', 'बने काम की जाँच'],
  stop: ['Stop', 'रोकें'],
  checking: ['Checking', 'जाँच चल रही है'],
  answerReady: ['Answer ready', 'जवाब आ गया'],
  floors: ['Floors to check', 'किन मंज़िलों की जाँच'],
  floorLevel: ['{floor}, level {level}', '{floor}, लेवल {level}'],
  allFloors: ['All floors', 'सभी मंज़िलें'],
  all: ['All', 'सब'],
  turnLeft: ['Turn left', 'बाएँ घुमाएँ'],
  turnRight: ['Turn right', 'दाएँ घुमाएँ'],
  scene: ['The virtual site, as built, seen from station {id}.', 'वर्चुअल साइट, जैसी बनी है, स्टेशन {id} से।'],
  station: ['Station {id}', 'स्टेशन {id}'],
  whereToStand: ['Where to stand', 'कहाँ खड़े हों'],
  no3d: ['This browser cannot show 3D graphics, so the virtual site cannot run here.', 'यह ब्राउज़र 3D नहीं दिखा सकता, इसलिए वर्चुअल साइट यहाँ नहीं चलेगी।'],
} as const satisfies Record<string, P>;
