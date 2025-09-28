const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const economy = require('../../utils/economy');
const cardsIndex = require('../../utils/cardsIndex');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('sellcard')
        .setDescription('Sell a card from your collection for 50% of its value.')
        .addStringOption(option =>
            option.setName('cardid')
                .setDescription('Card display ID or type ID to sell (e.g. 1592 or 1592A)')
                .setRequired(true)
                .setAutocomplete(true)),
    async autocomplete(interaction) {
        const focused = String(interaction.options.getFocused() || '').toLowerCase();
        const userId = interaction.user.id;
        const owned = await economy.getCards(userId) || [];

        const choices = [];
        for (const c of owned) {
            const d = c.displayId || cardsIndex.findCardIdByDetails(c.group, c.era, c.name) || 'N/A';
            const typeId = cardsIndex.findCardIdByDetails(c.group, c.era, c.name) || 'N/A';
            const lvl = c.level ?? 1;
            const star = c.rarity ?? 1;
            const label = `${d} — [${c.group}] ${c.era} - ${c.name} (⭐${star}) Lv${lvl}`;
            const value = d;
            const matchTarget = `${label} ${typeId}`.toLowerCase();
            if (!focused || matchTarget.includes(focused)) {
                if (!choices.find(ch => ch.value === value)) {
                    choices.push({ name: label.slice(0, 100), value });
                }
                if (choices.length >= 25) break;
            }
        }

        if (choices.length === 0) {
            const global = cardsIndex.listCardChoices(25).map(c => ({ name: `${c.id} — ${c.label}`, value: c.id }));
            await interaction.respond(global.slice(0, 25));
        } else {
            await interaction.respond(choices);
        }
    },
    async execute(interaction) {
        const userId = interaction.user.id;
        const cardId = interaction.options.getString('cardid')?.trim();
        if (!cardId) return interaction.reply({ content: 'Provide a card display ID or type ID to sell.', ephemeral: true });

        const owned = await economy.getCards(userId);
        let target = owned.find(c => String(c.displayId) === cardId);
        if (!target) {
            const typeCard = cardsIndex.getCardById(String(cardId));
            if (typeCard) {
                target = owned.find(c =>
                    String(c.group || '').toLowerCase() === String(typeCard.group || '').toLowerCase() &&
                    String(c.name || '').toLowerCase() === String(typeCard.name || '').toLowerCase() &&
                    Number(c.rarity || typeCard.rarity) === Number(typeCard.rarity)
                );
            }
        }
        if (!target) return interaction.reply({ content: 'Card not found in your collection.', ephemeral: true });

        const sellPrice = await economy.sellCard(userId, { group: target.group, era: target.era, name: target.name, rarity: target.rarity });
        if (sellPrice === null) return interaction.reply({ content: 'Failed to sell card.', ephemeral: true });

        const embed = new EmbedBuilder()
            .setTitle('💰 Card Sold')
            .setDescription(`Sold **[${target.group}] ${target.era} - ${target.name}** (⭐${target.rarity}) for **${sellPrice} tokens**.`)
            .setColor(0xFFD700)
            .setThumbnail(interaction.user.displayAvatarURL());

        await interaction.reply({ embeds: [embed] });
    }
};