const fs = require('fs');
const path = require('path');

const IGNORE = ['node_modules', '.git', 'json.sqlite', 'dist'];

function walk(dir, cb) {
  for (const name of fs.readdirSync(dir)) {
    if (IGNORE.includes(name)) continue;
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) walk(full, cb);
    else cb(full);
  }
}

const matches = [];

walk(process.cwd(), (file) => {
  if (!file.endsWith('.js') && !file.endsWith('.ts') && !file.endsWith('.json')) return;
  const text = fs.readFileSync(file, 'utf8');
  if (text.includes('instanceId')) {
    const lines = text.split(/\r?\n/);
    lines.forEach((ln, idx) => {
      if (ln.includes('instanceId')) {
        matches.push({ file, line: idx + 1, text: ln.trim() });
      }
    });
  }
});

if (matches.length === 0) {
  console.log('No occurrences of "instanceId" found.');
  process.exit(0);
}

console.log(`Found ${matches.length} occurrences:\n`);
for (const m of matches) {
  console.log(`${m.file}:${m.line} -> ${m.text}`);
}
console.log('\nSuggested next steps:');
console.log('- Inspect each occurrence and replace logic that used .instanceId with displayId or by matching group/era/name/rarity.');
console.log('- For lookups that used instanceId to find an owned instance, change to find by displayId (exact) or by type id then pick suffixed instance.');
console.log('- After code changes, run the migration script to remove stored instanceId values.');
process.exit(0);