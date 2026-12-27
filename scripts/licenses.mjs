/** Writes public/third-party-licenses.txt from the production dependency tree. Run after changing dependencies. */
import { execSync } from 'node:child_process';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = process.cwd();
// These packages declare a licence but do not ship its text.
const UPSTREAM = {
  '@react-three/fiber': 'MIT. Full text: https://github.com/pmndrs/react-three-fiber/blob/master/LICENSE',
  gsap: 'GreenSock standard "no charge" licence. Full text: https://gsap.com/standard-license',
};
const paths = execSync('npm ls --omit=dev --all --parseable', { encoding: 'utf8' }).split(/\r?\n/).filter((p) => p && p !== root);
const entries = [];
for (const path of [...new Set(paths)].sort()) {
  const manifest = JSON.parse(await readFile(join(path, 'package.json'), 'utf8'));
  if (manifest.name.startsWith('@types/')) continue;
  const file = (await readdir(path)).find((name) => /^(licen[cs]e|ofl)/i.test(name));
  const text = file ? (await readFile(join(path, file), 'utf8')).trim() : UPSTREAM[manifest.name];
  if (!text) throw new Error(`${manifest.name} ships no licence text; add its upstream source to UPSTREAM`);
  entries.push({ title: `${manifest.name} ${manifest.version}`, license: String(manifest.license ?? 'see text'), text });
}
const line = '='.repeat(78);
await writeFile(
  join(root, 'public/third-party-licenses.txt'),
  `Third-party software and fonts distributed with https://novandi18.github.io/\n\n${entries
    .map((e) => `${line}\n${e.title}\nLicence: ${e.license}\n${line}\n\n${e.text}\n`)
    .join('\n')}`,
);
for (const e of entries) console.log(`${e.title}  ${e.license}`);
