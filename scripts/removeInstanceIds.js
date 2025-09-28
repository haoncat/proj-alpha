const { QuickDB } = require('quick.db');
const cardsIndex = require('../utils/cardsIndex');
const fs = require('fs');
const path = require('path');
const db = new QuickDB();

function numToLetters(n) {
  let s = '';
  while (n > 0) {
    n -= 1;
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26);
  }
  return s;
}

function assignDisplayIds(cards) {
  const groups = new Map();
  for (let i = 0; i < cards.length; i++) {
    const c = cards[i];
    if ('instanceId' in c) delete c.instanceId;
    const typeId = String(cardsIndex.findCardIdByDetails(c.group, c.era, c.name) || 'N/A');
    if (!groups.has(typeId)) groups.set(typeId, []);
    groups.get(typeId).push(i);
  }

  for (const [typeId, indices] of groups.entries()) {
    if (typeId === 'N/A') {
      indices.forEach((idx, j) => { cards[idx].displayId = cards[idx].displayId || `N/A${j + 1}`; });
      continue;
    }
    if (indices.length === 1) {
      cards[indices[0]].displayId = typeId;
    } else {
      for (let k = 0; k < indices.length; k++) {
        const suffix = numToLetters(k + 1);
        cards[indices[k]].displayId = `${typeId}${suffix}`;
      }
    }
  }
  return cards;
}

(async () => {
  console.log('Backing up DB first is HIGHLY recommended (copy json.sqlite -> json.sqlite.bak)');
  const all = await db.all();
  let usersUpdated = 0;
  for (const entry of all) {
    if (!entry.id.startsWith('cards_')) continue;
    const cards = entry.value || [];
    if (!Array.isArray(cards) || cards.length === 0) continue;
    const beforeHas = cards.some(c => 'instanceId' in c);
    if (!beforeHas && cards.every(c => c.displayId)) continue; // likely already migrated
    assignDisplayIds(cards);
    await db.set(entry.id, cards);
    usersUpdated++;
    console.log(`Updated ${entry.id} (removed instanceId, reassigned displayIds)`);
  }
  console.log(`Done. Users updated: ${usersUpdated}`);
  process.exit(0);
})();