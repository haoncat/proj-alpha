const economy = require('../utils/economy');
const userId = process.argv[2];
if (!userId) return console.error('Usage: node scripts/printUserCards.js <USER_ID>');
(async () => {
  const cards = await economy.getCards(userId) || [];
  cards.forEach((c, i) => {
    console.log(`#${i}  displayId=${c.displayId || 'N/A'}  typeId=${require('../utils/cardsIndex').findCardIdByDetails(c.group,c.era,c.name) || 'N/A'}  - ${c.group} / ${c.era} / ${c.name} (⭐${c.rarity}) Lv${c.level} EXP${c.exp}`);
  });
  console.log('total', cards.length);
  process.exit(0);
})();