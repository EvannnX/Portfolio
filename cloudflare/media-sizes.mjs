// Lists the size of every video and audio file in the built site, for worker.mjs.
// Usage: node cloudflare/media-sizes.mjs <site folder>
import { readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const MEDIA_FILE = /\.(mp4|webm|mov|m4v|mp3|m4a|wav|ogg)$/i;
const site = process.argv[2];
if (!site) throw new Error('Give the site folder: node cloudflare/media-sizes.mjs <site folder>');

const media = readdirSync(site, { recursive: true }).filter((path) => MEDIA_FILE.test(path)).sort();
const sizes = media.map((path) => [`/${path.split(sep).join('/')}`, statSync(join(site, path)).size]);
writeFileSync(fileURLToPath(new URL('./media-sizes.json', import.meta.url)), `${JSON.stringify(Object.fromEntries(sizes), null, 2)}\n`);
process.stdout.write(`${sizes.length} media files listed\n`);
