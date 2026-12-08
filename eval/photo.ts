/**
 * Make a synthetic site photograph for one of the demo's sheets, to try the photo check by
 * hand: the as-built demo site (with its planted defects) drawn by the software rasteriser
 * from the sheet's standing position, with the sheet's QR code drawn in at its true place.
 *
 *   npx tsx eval/photo.ts <P1|P2|P3|P4> <out.jpg> [options]
 *
 *   --width <px> --height <px>   size of the photo (default 4000 × 3000, a phone's 12 megapixels)
 *   --focal35 <mm>               lens, as a 35 mm equivalent; written to the file's EXIF (default 26)
 *   --no-exif                    leave the focal length out of the file
 *   --aside <m>                  stand this far to the right of the standing position (default 0)
 *   --back <m>                   stand this far farther from the sheet (default 0)
 *   --look <site|design>         concrete and sky, or the design's own colours (default site)
 *   --noise <levels>             sensor noise, standard deviation in grey levels (default 2)
 *   --blur <px>                  Gaussian blur, for a soft photo (default 0)
 *   --as-designed                draw the building without the planted defects
 *   --check                      also run the pipeline on the file, without a model, and print
 *                                what it finds next to the truth
 *
 * This is not a real photograph: no lens distortion, a flat sheet, nothing in front of it.
 * It shows that the pipeline works, not how accurate it is on a site.
 */
import { writeFile } from 'node:fs/promises';
import { DEMO_DEFECTS, applyDefects, demoProject } from '../shared/demo.js';
import { rotationAngle } from '../shared/pose/linalg.js';
import { prepareSitePhoto } from '../server/photo/check.js';
import { focalPixelsFrom35 } from '../server/photo/exif.js';
import { cameraPosition, lookAt, scaleCamera } from '../server/render/raster.js';
import { sheetAxes, syntheticPhoto } from '../server/render/synthetic.js';
import { MemoryStore } from '../server/store.js';

const args = process.argv.slice(2);
const flag = (name: string): boolean => {
  const at = args.indexOf(`--${name}`);
  if (at < 0) return false;
  args.splice(at, 1);
  return true;
};
const option = (name: string, fallback: string): string => {
  const at = args.indexOf(`--${name}`);
  if (at < 0) return fallback;
  const [, value] = args.splice(at, 2);
  if (value === undefined) throw new Error(`--${name} needs a value`);
  return value;
};
const number = (name: string, fallback: number): number => {
  const value = Number(option(name, String(fallback)));
  if (!Number.isFinite(value)) throw new Error(`--${name} must be a number`);
  return value;
};

const width = number('width', 4000);
const height = number('height', 3000);
const focal35 = number('focal35', 26);
const aside = number('aside', 0);
const back = number('back', 0);
const noise = number('noise', 2);
const blur = number('blur', 0);
const look = option('look', 'site');
const noExif = flag('no-exif');
const asDesigned = flag('as-designed');
const check = flag('check');
const [anchorId, out] = args;

const project = demoProject();
const anchor = project.anchors.find((a) => a.id === anchorId && a.kind === 'upright');
if (!anchor?.stand || !out || (look !== 'site' && look !== 'design')) {
  console.error('Usage: npx tsx eval/photo.ts <P1|P2|P3|P4> <out.jpg> [--width px] [--height px] [--focal35 mm] [--no-exif] [--aside m] [--back m] [--look site|design] [--noise n] [--blur px] [--as-designed] [--check]');
  process.exit(2);
}

const { right, out: outward } = sheetAxes(anchor);
const eye = anchor.stand.eye;
const from: [number, number, number] = [eye[0] + right[0] * aside + outward[0] * back, eye[1], eye[2] + right[2] * aside + outward[2] * back];
const camera = lookAt(from, anchor.stand.target, focalPixelsFrom35(focal35, width, height), width, height);
const built = asDesigned ? project.elements : applyDefects(project.elements, DEMO_DEFECTS);
const photo = await syntheticPhoto({
  project,
  built,
  camera,
  look,
  noise,
  ...(blur > 0 ? { blur } : {}),
  ...(noExif ? {} : { focalLength35: focal35 }),
  // A frame this large is not drawn at twice its size as well.
  supersample: width * height > 4_000_000 ? 1 : 2,
});
await writeFile(out, photo.jpeg);

const metres = (v: number[]) => v.map((n) => n.toFixed(2)).join(', ');
console.log(`Wrote ${out}: ${width} × ${height} px, ${(photo.jpeg.length / 1e6).toFixed(1)} MB, sheet ${anchor.id} of project ${project.id}.`);
console.log(`Camera at (${metres(from)}) m, looking at (${metres(anchor.stand.target)}) m, ${Math.hypot(from[0] - anchor.position[0], from[1] - anchor.position[1], from[2] - anchor.position[2]).toFixed(2)} m from the sheet.`);
console.log(`Lens ${focal35} mm (35 mm equivalent), ${noExif ? 'not in the file' : 'in the file’s EXIF'}; without it, send "horizontalFovDeg": ${((2 * Math.atan(width / 2 / camera.f) * 180) / Math.PI).toFixed(1)} in meta.`);
console.log('\nTry it against a running server (any 16 or more letters will do as a session):\n');
console.log(`  curl -H 'x-session: photo-check-by-hand' -F photo=@${out} --form-string 'meta={"projectId":"${project.id}"}' http://localhost:8080/api/photo-checks\n`);

if (check) {
  const started = Date.now();
  const result = await prepareSitePhoto({ store: new MemoryStore() }, { projectId: project.id, photo: photo.jpeg });
  console.log(`The pipeline, without a model (${Date.now() - started} ms):`);
  if (!result.ok) {
    console.log(`  refused: ${result.reason}${result.detail ? ` (${result.detail})` : ''}\n  ${result.message}`);
  } else {
    const { prepared } = result;
    const truth = scaleCamera(camera, prepared.camera.width / width);
    const found = cameraPosition(prepared.camera);
    const position = Math.hypot(found[0] - from[0], found[1] - from[1], found[2] - from[2]);
    const angle = (rotationAngle(truth.r, prepared.camera.r) * 180) / Math.PI;
    console.log(`  ${prepared.meta.marks.length} elements to judge in a ${prepared.meta.width} × ${prepared.meta.height} px picture${prepared.leftOut ? `, ${prepared.leftOut} left out` : ''}.`);
    console.log(`  Camera recovered to ${(position * 1000).toFixed(1)} mm and ${angle.toFixed(3)}° of the truth (${(Math.tan((angle * Math.PI) / 180) * 1500).toFixed(1)} cm at 15 m).`);
    console.log(`  ${JSON.stringify({ ...prepared.pose, note: undefined })}`);
    console.log(`  ${prepared.pose.note}`);
  }
}
