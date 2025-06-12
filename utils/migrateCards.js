const { QuickDB } = require('quick.db');
const cardsData = require('./cardsData.js');

const db = new QuickDB(); // Use the class, not the default export

// Build a lookup map for fast access
const cardMap = new Map();
for (const c of cardsData) {
    cardMap.set(`${c.group}|${c.era}|${c.name}`, c);
}

async function migrate() {
    const all = await db.all(); // This works with QuickDB class
    let updatedUsers = 0;
    for (const entry of all) {
        if (!entry.id.startsWith('cards_')) continue;
        const userId = entry.id.replace('cards_', '');
        let cards = entry.value;
        if (!Array.isArray(cards)) continue;
        let changed = false;
        cards = cards.map(card => {
            const latest = cardMap.get(`${card.group}|${card.era}|${card.name}`);
            if (latest) {
                if (card.rarity !== latest.rarity) changed = true;
                return { ...card, rarity: latest.rarity };
            }
            return card;
        });
        if (changed) {
            await db.set(`cards_${userId}`, cards);
            updatedUsers++;
        }
    }
    console.log(`Migration complete. Updated ${updatedUsers} users.`);
}

migrate();