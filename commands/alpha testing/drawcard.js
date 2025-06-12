const { SlashCommandBuilder } = require('discord.js');
const cards = require('../../utils/cardsData.js');
const { getBalance, addBalance, addCard, rarityWeights } = require('../../utils/economy.js');

// Weighted random rarity function
function weightedRandomRarity(weights) {
    const total = Object.values(weights).reduce((a, b) => a + b, 0);
    let rand = Math.random() * total;
    for (const [rarity, weight] of Object.entries(weights)) {
        if (rand < weight) return Number(rarity);
        rand -= weight;
    }
    // fallback
    return 1;
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('drawcard')
        .setDescription('Draw a random card. Optionally specify a group.')
        .addStringOption(option =>
            option.setName('group')
                .setDescription('Group name (optional)')
                .setRequired(false)
        ),
    async execute(interaction) {
        await interaction.deferReply({ ephemeral: false });

        const userId = interaction.user.id;
        const balance = await getBalance(userId);
        if (balance < 1) {
            return interaction.editReply({ content: `You need at least 1 coin to draw a card. Your balance: ${balance}` });
        }

        const group = interaction.options.getString('group');
        let pool = cards;
        if (group) {
            pool = cards.filter(card => card.group.toLowerCase() === group.toLowerCase());
            if (pool.length === 0) {
                return interaction.editReply({ content: `No cards found for group "${group}".` });
            }
        }

        // Use rarityWeights from economy.js
        const rarity = weightedRandomRarity(rarityWeights);
        const rarityPool = pool.filter(card => card.rarity === rarity);
        if (rarityPool.length === 0) {
            return interaction.editReply({ content: `No cards found for rarity ${rarity} in this group.` });
        }

        // Deduct 1 coin
        await addBalance(userId, -1);

        // Draw card and add to user's collection
        const card = rarityPool[Math.floor(Math.random() * rarityPool.length)];
        await addCard(userId, card);

        await interaction.editReply({
            content: `🎴 You drew: **[${card.group}] ${card.era} - ${card.name}** (Rarity ${card.rarity} ⭐)\n-1 coin (remaining: ${balance - 1})`
        });
    }
};