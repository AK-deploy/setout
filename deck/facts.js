// The facts the deck states, in one place. Each number here is in the README's "What we measured"
// with the command that produced it. Change them there first.
const TOOLS = [
  ['read_drawing', 'a 2D column layout, as grid, sizes and grades, each with the text it was read from'],
  ['create_project', 'the frame, its elements and the QR sheets, from those numbers'],
  ['check_site_photo', 'one photo with a QR sheet in view, checked element by element'],
  ['site_status', 'what matches the drawings, what deviates, what nobody has reviewed'],
  ['get_check · list_checks', 'each finding with its sources, confidence and handoff'],
  ['find_elements · ask_element', 'what the drawings say, answered only from an element’s own fields'],
  ['draft_issue · daily_report', 'drafts in twelve languages, with a template fallback'],
];
document.getElementById('tools').innerHTML = TOOLS.map(([name, what]) => `<li><code>${name}</code><br>${what}</li>`).join('');

document.getElementById('example').textContent = `// read_drawing on the sample sheet (real output, cut short)
{
  "title": "Shanti Residency - Block A, Baner, Pune",
  "units": "mm",
  "fields": [
    { "key": "bays_along_numbers_mm",
      "value": "3600, 4200, 3600",
      "read_as": "3600 · 4200 · 3600",
      "trust": "checked",
      "note": "The bays add up to the overall 11400 mm
               printed on the drawing." },
    …
  ],
  "missing": [],
  "needs_review": false,
  "confidence": 0.9,
  "confidence_band": "high",
  "confidence_basis": "Both chains of bays add up to the
     overall dimensions printed on the sheet, and every
     other value matches the text it was read from.",
  "handoff": null,
  "sources": [ { "type": "drawing_file",
                 "sha256": "…", "kind": "picture" } ]
}`;

const MEASURED = [
  ['Drawing reader, sample column layout sheet, clean and as a soft, tilted, compressed phone photo', '13 of 13 fields right both times. Both chains of bays confirmed by arithmetic. 4 to 12 s.'],
  ['Live view: outlines against the exact ones, 1280 px frame', 'Median 1.8 px, worst 2.1 px. It was 16.9 px before the camera was posed from the code’s pattern centres.'],
  ['One photograph with the QR sheet in view, placed and drawn by the server alone', 'Outlines within 2.1 px of the exact ones over 74 elements. Distance to the sheet 1.64 m for a true 1.64 m.'],
  ['As-built check on the small model (gemini-3.5-flash-lite), one run from each of two viewpoints', '2 of 8 and 2 of 10 planted defects caught; 0 and 4 false alarms. Not good enough, and we say so.'],
  ['As-built check on gemini-3.5-flash, one finished run, 75 elements', '5 of 8 planted defects caught, 0 false alarms. All five missing elements found; the three it passed are a column 400 mm off grid, a column 450 mm off the one below, a beam cast half as deep.'],
  ['The design we dropped: whole frame, every outline on one picture', '0 of 9 caught. The reason for one strip per element.'],
  ['Tests', '275 unit tests and 48 browser tests, including the live view with a camera that plays the virtual site.'],
];
const NOT = [
  ['gemini-3.8-flash, and any model more than once', 'Not measured: the model was overloaded on the development key, which allows 20 requests a day.', true],
  ['Real site photographs', 'Not measured. Every picture so far is drawn by code.', true],
];
document.getElementById('measured').innerHTML = [...MEASURED, ...NOT].map(([what, result, not]) => `<tr><td>${what}</td><td class="${not ? 'not' : ''}">${result}</td></tr>`).join('');
document.getElementById('measured-note').textContent = 'One command replays a saved view against any model and prints caught, missed, not judged and false alarms: npx tsx eval/replay.ts';

document.getElementById('cost').textContent = 'About ₹4.6 for a full view of 89 elements (15 model calls, under a minute); about ₹1 for one floor’s structure; ₹0.24 to read a drawing. Estimated from reported tokens at list prices.';
document.getElementById('team').textContent = 'Asish Kumar · Akash Kumar';
