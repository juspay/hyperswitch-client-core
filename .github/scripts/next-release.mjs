// Works out the next version and its notes from the commits since the last release tag. It runs
// semantic-release in dry-run mode with only the analysing plugins, so nothing is tagged, committed or pushed:
// the Release workflow puts the result on a branch and opens a pull request.
//
// Writes `version=<x.y.z>` to $GITHUB_OUTPUT (empty when no commit calls for a release) and the notes to $NOTES_FILE.
import {appendFileSync, readFileSync, writeFileSync} from 'node:fs';
import semanticRelease from 'semantic-release';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const analysing = [
  '@semantic-release/commit-analyzer',
  '@semantic-release/release-notes-generator',
];
const plugins = pkg.release.plugins.filter(plugin =>
  analysing.includes(Array.isArray(plugin) ? plugin[0] : plugin),
);

const result = await semanticRelease({dryRun: true, plugins});
const version = result ? result.nextRelease.version : '';

if (result) {
  writeFileSync(process.env.NOTES_FILE, `${(result.nextRelease.notes || '').trim()}\n`);
}
appendFileSync(process.env.GITHUB_OUTPUT, `version=${version}\n`);
