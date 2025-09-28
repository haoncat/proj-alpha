const economy = require('../utils/economy');
const cardsIndex = require('../utils/cardsIndex');

const userId = process.argv[2];
const targetRaw = process.argv[3];
const expArg = process.argv[4] || '100';

if (!userId || !targetRaw) {
  console.error('Usage: node scripts/debugAddExpVerbose.js <USER_ID> <DISPLAY_OR_TYPE_ID> [exp]');
  process.exit(1);
}

(async () => {
  const cards = await economy.getCards(userId) || [];
  console.log(`Owned ${cards.length} cards for ${userId}\n`);
  cards.forEach((c, i) => {
    const typeId = cardsIndex.findCardIdByDetails(c.group, c.era, c.name) || 'N/A';
    console.log(`#${i}  rawDisplay='${String(c.displayId||'').replace(/\n/g,'\\n')}'  displayLower='${String(c.displayId||'').toLowerCase()}'  typeId=${typeId}  -> ${c.group} / ${c.era} / ${c.name} (⭐${c.rarity}) Lv${c.level||1} EXP${c.exp||0}`);
  });

  const inputRaw = String(targetRaw).trim();
  const inputNorm = inputRaw.toLowerCase().replace(/^display\s*/i, '').replace(/^id\s*/i, '').trim();
  console.log('\nInput:', { inputRaw, inputNorm });

  // exact normalized match
  const exactIdx = cards.findIndex(c => {
    const d = String(c.displayId || '').trim().toLowerCase().replace(/^display\s*/i, '').replace(/^id\s*/i, '').trim();
    return d === inputNorm;
  });
  console.log('exact normalized match index =', exactIdx);

  // contains match
  const containsIdx = cards.findIndex(c => String(c.displayId || '').toLowerCase().includes(inputNorm));
  console.log('contains match index =', containsIdx);

  // type id match (first instance)
  const typeMeta = cardsIndex.getCardById(inputRaw);
  console.log('typeMeta found =', !!typeMeta, typeMeta ? { id: typeMeta.id || inputRaw, group: typeMeta.group, name: typeMeta.name, rarity: typeMeta.rarity } : null);
  const typeIdx = typeMeta ? cards.findIndex(c =>
    String(c.group || '').toLowerCase() === String(typeMeta.group || '').toLowerCase() &&
    String(c.name || '').toLowerCase() === String(typeMeta.name || '').toLowerCase() &&
    Number(c.rarity || typeMeta.rarity) === Number(typeMeta.rarity)
  ) : -1;
  console.log('type fallback match index =', typeIdx);

  // show all candidate matches for the normalized input
  const candidates = cards.map((c, i) => {
    const dnorm = String(c.displayId || '').trim().toLowerCase().replace(/^display\s*/i, '').replace(/^id\s*/i, '').trim();
    return { i, display: c.displayId || null, dnorm, matchesExact: dnorm === inputNorm, contains: dnorm.includes(inputNorm) };
  }).filter(x => x.matchesExact || x.contains);
  console.log('candidate matches:', candidates);

  console.log('\nCalling economy.addExpToCardById(...)');
  try {
    const res = await economy.addExpToCardById(userId, targetRaw, Number(expArg));
    console.log('addExpToCardById returned:', res);
    if (!res) {
      console.log('Returned null/undefined. Possible reasons: no match, exp invalid, or card already at cap.');
    }
  } catch (err) {
    console.error('addExpToCardById threw error:', err);
  }

  process.exit(0);
})();