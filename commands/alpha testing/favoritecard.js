const { SlashCommandBuilder } = require('discord.js');
const economy = require('../../utils/economy');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('favoritecard')
        .setDescription('Set your favorite card')
        .addStringOption(option =>
            option.setName('cardid')
                .setDescription('The ID of the card to set as favorite')
                .setRequired(true)),
    async execute(interaction) {
        const userId = interaction.user.id;
        const cardId = interaction.options.getString('cardid');

        const ownsCard = await economy.userOwnsCard(userId, cardId);
        if (!ownsCard) {
            return interaction.reply({ content: 'You do not own this card.', ephemeral: true });
        }

        await economy.setFavoriteCard(userId, cardId);
        return interaction.reply({ content: `Your favorite card is now set to **${cardId}**!`, ephemeral: true });
    }
};