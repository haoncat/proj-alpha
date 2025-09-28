const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const economy = require('../../utils/economy');
const cardsIndex = require('../../utils/cardsIndex');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('forge')
        .setDescription('Forge two fully-leveled identical cards into a higher-star card.')
        .addStringOption(opt =>
            opt.setName('carda')
               .setDescription('First card display ID or type ID')
               .setRequired(true)
               .setAutocomplete(true))
        .addStringOption(opt =>
            opt.setName('cardb')
               .setDescription('Second card display ID or type ID')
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
        const cardA = interaction.options.getString('carda')?.trim();
        const cardB = interaction.options.getString('cardb')?.trim();
        if (!cardA || !cardB) return interaction.reply({ content: 'Provide two card IDs (display ID or type ID).', ephemeral: true });

        const result = await economy.forgeCards(userId, cardA, cardB);
        if (!result) {
            return interaction.reply({ content: 'Forge failed. Ensure you own two identical instances and both are fully leveled/exp-capped.', ephemeral: true });
        }

        const newCard = result.card;
        const newCardId = result.cardId || 'N/A';
        const embed = new EmbedBuilder()
            .setTitle('🔧 Forge Successful')
            .setDescription(`You forged two cards into a higher-star card!\n\nResult: **[${newCard.group}] ${newCard.era} - ${newCard.name}** (⭐ ${newCard.rarity})\nCard ID: ${newCardId}`)
            .setColor(0xFFFACD)
            .setThumbnail(interaction.user.displayAvatarURL());

        return interaction.reply({ embeds: [embed] });
    }
};