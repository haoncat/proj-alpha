const fs = require('fs');
const path = require('path');
const { SlashCommandBuilder } = require('discord.js');

const cardsDataPath = path.join(__dirname, '../../utils/cardsData.js');

// Helper to parse cardsData.js into an array of card objects
function parseCardsData(fileContent) {
    const arrayStart = fileContent.indexOf('[');
    const arrayEnd = fileContent.lastIndexOf(']');
    if (arrayStart === -1 || arrayEnd === -1) return [];
    const arrayString = fileContent.slice(arrayStart, arrayEnd + 1);
    try {
        // eslint-disable-next-line no-eval
        return eval(arrayString.replace(/module\.exports\s*=\s*/, ''));
    } catch {
        return [];
    }
}

// Helper to validate names (no quotes or braces)
function isValidName(str) {
    return typeof str === 'string' && !/['"{}[\]]/.test(str) && str.length > 0;
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('addgroupcards')
        .setDescription('Add cards for a group by specifying comma-separated member and era names')
        .addStringOption(option => option.setName('group').setDescription('Group name').setRequired(true))
        .addStringOption(option => option.setName('members').setDescription('Comma-separated member names').setRequired(true))
        .addStringOption(option => option.setName('eras').setDescription('Comma-separated era names to add').setRequired(true)),
    async execute(interaction) {
        try {
            const group = interaction.options.getString('group').trim();
            const membersInput = interaction.options.getString('members');
            const erasInput = interaction.options.getString('eras');
            const memberNames = membersInput.split(',').map(e => e.trim()).filter(isValidName);
            const newEraNames = erasInput.split(',').map(e => e.trim()).filter(isValidName);

            if (!isValidName(group) || memberNames.length < 1 || newEraNames.length < 1) {
                return interaction.reply({ content: 'Invalid input: Please check group, member, and era names for invalid characters.', ephemeral: true });
            }

            // Read and parse existing cards
            let file;
            try {
                file = fs.readFileSync(cardsDataPath, 'utf8');
            } catch (err) {
                return interaction.reply({ content: 'Failed to read cardsData.js.', ephemeral: true });
            }
            const cards = parseCardsData(file);

            // Find all existing eras for this group (including custom names)
            const groupCards = cards.filter(card => card.group === group);
            const existingEraNames = [...new Set(groupCards.map(card => card.era))];

            // Build the full era list (old + new, in order)
            const allEraNames = [...existingEraNames, ...newEraNames];
            // Remove duplicates, keeping the first occurrence
            const uniqueEraNames = allEraNames.filter((era, idx) => allEraNames.indexOf(era) === idx);

            // Assign rarities based on the total number of eras
            const totalEras = uniqueEraNames.length;
            let eraToRarity = {};
            uniqueEraNames.forEach((era, idx) => {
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
                eraToRarity[era] = rarity;
            });

            // Build new cards for the new eras only, skipping duplicates
            let newCardsArr = [];
            let added = [];
            let skipped = [];
            // Use a Set for fast duplicate checking
            const cardSet = new Set(cards.map(card => `${card.group}|${card.era}|${card.name}`));
            for (const era of newEraNames) {
                const rarity = eraToRarity[era];
                for (const member of memberNames) {
                    const key = `${group}|${era}|${member}`;
                    if (cardSet.has(key)) {
                        skipped.push(`${member} (${era})`);
                        continue;
                    }
                    newCardsArr.push(`    { group: '${group}', era: '${era}', name: '${member}', rarity: ${rarity} },`);
                    added.push(`${member} (${era})`);
                    cardSet.add(key);
                }
            }

            if (newCardsArr.length === 0) {
                return interaction.reply({ content: 'No new cards were added (all already exist).', ephemeral: true });
            }

            // Insert new cards before the closing bracket, ensuring formatting
            const insertPos = file.lastIndexOf(']');
            if (insertPos === -1) {
                return interaction.reply({ content: 'cardsData.js format error.', ephemeral: true });
            }
            // Remove trailing comma if present before the closing bracket
            let before = file.slice(0, insertPos).replace(/,\s*$/, '');
            let after = file.slice(insertPos);
            const newCardsStr = '\n' + newCardsArr.join('\n') + '\n';
            file = before + ',' + newCardsStr + after;

            try {
                fs.writeFileSync(cardsDataPath, file, 'utf8');
            } catch (err) {
                return interaction.reply({ content: 'Failed to write to cardsData.js.', ephemeral: true });
            }

            // Format summary
            let reply = `✅ **Added ${added.length} cards** for group **${group}** (${newEraNames.join(', ')}).\n`;
            if (added.length > 0) {
                reply += `\n**Preview:**\n\`\`\`\n${newCardsArr.slice(0, 5).join('\n')}${added.length > 5 ? '\n...' : ''}\n\`\`\``;
            }
            if (skipped.length > 0) {
                reply += `\n⚠️ **Skipped (already exist):**\n${skipped.slice(0, 10).join(', ')}${skipped.length > 10 ? ', ...' : ''}`;
            }
            await interaction.reply({ content: reply, ephemeral: true });
        } catch (err) {
            await interaction.reply({ content: 'Unexpected error: ' + err.message, ephemeral: true });
        }
    }
};