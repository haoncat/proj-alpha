const cardsIndex = require('../utils/cardsIndex');

console.log('Groups (id -> name):');
for (const g of cardsIndex.groups) {
  console.log(`${g.id} -> ${g.name}`);
}

console.log('\nFirst 10,000 Cards (id -> [group] era - name):');
for (const c of cardsIndex.cards.slice(0, 10000)) {
  console.log(`${c.id} -> [${c.group}] ${c.era} - ${c.name} (rarity ${c.rarity})`);
}

// Example lookups:
console.log('\nExample lookup functions:');
console.log('findCardIdByDetails("GroupName","EraName","CardName") =>', cardsIndex.findCardIdByDetails('GroupName','EraName','CardName'));
console.log('findGroupIdByName("GroupName") =>', cardsIndex.findGroupIdByName('GroupName'));