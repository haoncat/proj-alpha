const fs = require('fs');
const path = require('path');

const cardsDataPath = path.join(__dirname, 'cardsData.js');

// Helper: Parse the array from the JS file
function parseCardsData(fileContent) {
    const arrayStart = fileContent.indexOf('[');
    const arrayEnd = fileContent.lastIndexOf(']');
    if (arrayStart === -1 || arrayEnd === -1) return [];
    let arrayString = fileContent.slice(arrayStart, arrayEnd + 1);
    // Remove trailing commas before ]
    arrayString = arrayString.replace(/,(\s*])/g, '$1');
    try {
        // eslint-disable-next-line no-eval
        return eval(arrayString);
    } catch (e) {
        console.error('Failed to parse cardsData.js:', e);
        return [];
    }
}

// Helper: Stringify cards array back to JS file format
function stringifyCardsData(cards) {
    return (
        'module.exports = [\n' +
        cards
            .map(
                c =>
                    `    { group: '${c.group}', era: '${c.era}', name: '${c.name}', rarity: ${c.rarity} },`
            )
            .join('\n') +
        '\n];\n'
    );
}

// Normalize rarities for each group
function normalizeCards(cards) {
    // Group by group name
    const byGroup = {};
    for (const card of cards) {
        if (!byGroup[card.group]) byGroup[card.group] = [];
        byGroup[card.group].push(card);
    }

    // For each group, fix era rarities in file order
    for (const group in byGroup) {
        // Get unique era names in file order
        const eraNames = [];
        for (const card of byGroup[group]) {
            if (!eraNames.includes(card.era)) eraNames.push(card.era);
        }
        const totalEras = eraNames.length;

        // Assign correct rarity for each era
        eraNames.forEach((era, idx) => {
            let rarity;
            const eraIdx = idx + 1;
            if (totalEras === 1) {
                rarity = 1;
            } else if (totalEras === 2) {
                rarity = eraIdx === 1 ? 1 : 2;
            } else if (totalEras === 3) {
                rarity = eraIdx === 1 ? 1 : (eraIdx === 2 ? 2 : 3);
            } else if (totalEras === 4) {
                rarity = eraIdx === 1 ? 1 : (eraIdx === 2 ? 3 : (eraIdx === 2 ? 3 : 4));
            } else {
                if (eraIdx <= totalEras - 4) {
                    rarity = 1;
                } else if (eraIdx === totalEras - 3) {
                    rarity = 2;
                } else if (eraIdx === totalEras - 2) {
                    rarity = 3;
                } else if (eraIdx === totalEras - 1) {
                    rarity = 4;
                } else {
                    rarity = 5;
                }
            }
            // Update all cards for this era
            for (const card of byGroup[group].filter(c => c.era === era)) {
                card.rarity = rarity;
            }
        });
    }
    return cards;
}

// Main
const file = fs.readFileSync(cardsDataPath, 'utf8');
const cards = parseCardsData(file);
const normalized = normalizeCards(cards);
fs.writeFileSync(cardsDataPath, stringifyCardsData(normalized), 'utf8');
console.log('cardsData.js has been normalized!');