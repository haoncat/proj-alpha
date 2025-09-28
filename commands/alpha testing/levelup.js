const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const economy = require('../../utils/economy');
const cardsIndex = require('../../utils/cardsIndex');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('levelup')
        .setDescription('Add EXP to one of your cards.')
        .addStringOption(opt =>
            opt.setName('cardid')
               .setDescription('Card display ID or type ID (e.g. 1592 or 1592A)')
               .setRequired(true)
               .setAutocomplete(true))
        .addIntegerOption(opt =>
            opt.setName('exp')
               .setDescription('EXP to add (default 100)')
               .setRequired(false)),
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
        const expAmount = Math.max(1, interaction.options.getInteger('exp') || 100);

        if (!cardId) return interaction.reply({ content: 'Provide a card display ID or type ID.', ephemeral: true });

        const owns = (await economy.getCards(userId)).some(c => String(c.displayId) === cardId)
            || await economy.userOwnsCard(userId, cardId);
        if (!owns) return interaction.reply({ content: 'You do not own that card (or instance).', ephemeral: true });

        const updated = await economy.addExpToCardById(userId, cardId, expAmount);
        if (!updated) return interaction.reply({ content: 'Failed to add EXP (card may be at cap or error).', ephemeral: true });

        const embed = new EmbedBuilder()
            .setTitle('✨ Card Trained')
            .setThumbnail(interaction.user.displayAvatarURL())
            .setColor(0xFFFACD)
            .addFields(
                { name: 'Card', value: `**[${updated.group}] ${updated.era} - ${updated.name}** (⭐ ${updated.rarity})`, inline: false },
                { name: 'Level', value: `${updated.level}`, inline: true },
                { name: 'EXP', value: `${updated.exp}`, inline: true },
                { name: 'Added EXP', value: `${expAmount}`, inline: true }
            );

        await interaction.reply({ embeds: [embed] });
    }
};