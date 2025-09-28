const economy = require('../utils/economy');

const userId = process.argv[2];
const target = process.argv[3]; // e.g. 1178B or "Display 1178B"
const expStr = process.argv[4] || '100';

if (!userId || !target) {
  console.log('Usage: node scripts/debugAddExp.js <USER_ID> <DISPLAY_OR_TYPE_ID> [exp]');
  process.exit(1);
}

(async () => {
  const cards = await economy.getCards(userId) || [];
  console.log('Owned cards:');
  cards.forEach((c, i) => {
    console.log(`#${i} displayId='${String(c.displayId||'').replace(/\n/g,'\\n')}'  typeId='${require('../utils/cardsIndex').findCardIdByDetails(c.group,c.era,c.name)||'N/A'}'  -> [${c.group}] ${c.era} - ${c.name} (⭐${c.rarity}) Lv${c.level||1} EXP${c.exp||0}`);
  });

  const inputRaw = String(target).trim();
  const norm = inputRaw.toLowerCase().replace(/^display\s*/i, '').replace(/^id\s*/i, '').trim();

  console.log('\nNormalized input:', { inputRaw, norm });

  const idxExact = cards.findIndex(c => String(c.displayId||'').trim().toLowerCase() === norm);
  const idxContains = cards.findIndex(c => String(c.displayId||'').toLowerCase().includes(norm));
  console.log('Match results -> exact index:', idxExact, 'contains index:', idxContains);

  const exp = Number(expStr);
  console.log('Attempting addExpToCardById(', userId, ',', target, ',', exp, ') ...');
  const res = await economy.addExpToCardById(userId, target, exp);
  console.log('Result:', res);
  process.exit(0);
})();