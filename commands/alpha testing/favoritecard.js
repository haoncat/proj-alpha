const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const economy = require('../../utils/economy');
const cardsIndex = require('../../utils/cardsIndex');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('favoritecard')
        .setDescription('Set your favorite card (use card ID, e.g. 1000)')
        .addStringOption(option =>
            option.setName('cardid')
                .setDescription('The numeric ID of the card to set as favorite')
                .setRequired(true)
                .setAutocomplete(true)
        ),
    async autocomplete(interaction) {
        const focused = interaction.options.getFocused();
        const choices = cardsIndex.listCardChoices(25)
            .filter(c => c.label.toLowerCase().includes(focused.toLowerCase()))
            .map(c => ({ name: `${c.id} — ${c.label}`, value: c.id }));
        await interaction.respond(choices.slice(0, 25));
    },
    async execute(interaction) {
        const userId = interaction.user.id;
        const cardId = interaction.options.getString('cardid').trim();
        const card = cardsIndex.getCardById(cardId);
        if (!card) return interaction.reply({ content: 'Card ID not found.', ephemeral: true });

        const owns = await economy.userOwnsCard(userId, cardId);
        if (!owns) return interaction.reply({ content: 'You do not own this card.', ephemeral: true });

        await economy.setFavoriteCard(userId, cardId);

        const embed = new EmbedBuilder()
            .setTitle('⭐ Favorite Card Set')
            .setDescription(`Your favorite card is now **[${card.group}] ${card.era} - ${card.name}** (ID: ${cardId})`)
            .setColor(0xFFFACD);

        await interaction.reply({ embeds: [embed], ephemeral: false });
    }
};