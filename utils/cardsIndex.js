const cardsData = require('./cardsData.js');

// Simple numeric IDs:
// - Group IDs start at 1 (string)
// - Card IDs start at 1000 (string)
let nextGroupId = 1;
let nextCardId = 1000;

const groupMap = new Map(); // nameLower -> { id, name }
const groups = [];

// build groups
for (const c of cardsData) {
    const name = String(c.group || '');
    const key = name.toLowerCase();
    if (!groupMap.has(key)) {
        const id = String(nextGroupId++);
        const entry = { id, name };
        groupMap.set(key, entry);
        groups.push(entry);
    }
}

// build cards with stable numeric ids
const cards = cardsData.map((c, idx) => {
    const id = String(nextCardId + idx);
    const groupEntry = groupMap.get(String(c.group || '').toLowerCase());
    const groupId = groupEntry ? groupEntry.id : null;
    return {
        id,
        groupId,
        group: c.group,
        era: c.era,
        name: c.name,
        rarity: c.rarity
    };
});

const cardMapById = new Map(cards.map(c => [c.id, c]));
const groupMapById = new Map(groups.map(g => [g.id, g]));

// Helpers
function getCardById(id) {
    return cardMapById.get(String(id)) || null;
}
function getGroupById(id) {
    return groupMapById.get(String(id)) || null;
}
function findCardIdByDetails(group, era, name) {
    const gl = String(group || '').toLowerCase();
    const el = String(era || '').toLowerCase();
    const nl = String(name || '').toLowerCase();
    const found = cards.find(c =>
        String(c.group || '').toLowerCase() === gl &&
        String(c.era || '').toLowerCase() === el &&
        String(c.name || '').toLowerCase() === nl
    );
    return found ? found.id : null;
}
function findGroupIdByName(name) {
    return groupMap.get(String(name || '').toLowerCase())?.id || null;
}
function listGroupChoices() {
    return groups.map(g => ({ id: g.id, name: g.name }));
}
function listCardChoices(limit = 200) {
    return cards.slice(0, limit).map(c => ({
        id: c.id,
        label: `[${c.group}] ${c.era} - ${c.name} (${c.rarity}★)`
    }));
}

module.exports = {
    groups,
    cards,
    getCardById,
    getGroupById,
    findCardIdByDetails,
    findGroupIdByName,
    listGroupChoices,
    listCardChoices,
};