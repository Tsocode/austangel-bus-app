const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const dist = path.join(__dirname, '..', 'dist');
const landing = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const deletion = fs.readFileSync(path.join(dist, 'delete-account.html'), 'utf8');
const privacy = fs.readFileSync(path.join(dist, 'privacy.html'), 'utf8');

assert.match(landing, /href="\/delete-account"/, 'The public homepage must link to account deletion.');
assert.match(deletion, /Delete your Austangel account/, 'Deletion instructions must be rendered.');
assert.match(deletion, /never send your password/, 'Deletion guidance must warn against sharing passwords.');
assert.match(deletion, /request does not automatically delete your account/, 'The pending support process must be clear.');
assert.match(privacy, /href="\/delete-account"/, 'The privacy notice must link to deletion guidance.');

console.log('Public account-deletion guidance and links are present in the web export.');
