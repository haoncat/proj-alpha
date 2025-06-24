const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const economy = require('../../utils/economy');
const cardsData = require('../../utils/cardsData.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('sellcard')
        .setDescription('Sell a card from your collection for 50% of its value.')
        .addStringOption(option =>
            option.setName('group')
                .setDescription('Card group')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('era')
                .setDescription('Card era')
                .setRequired(true))
        .addStringOption(option =>
            option.setName('name')
                .setDescription('Card name')
                .setRequired(true)),
    async execute(interaction) {
        const userId = interaction.user.id;
        const group = interaction.options.getString('group');
        const era = interaction.options.getString('era');
        const name = interaction.options.getString('name');

        // Find the card in cardsData
        const card = cardsData.find(
            c => c.group.toLowerCase() === group.toLowerCase() &&
                 c.era.toLowerCase() === era.toLowerCase() &&
                 c.name.toLowerCase() === name.toLowerCase()
        );

        if (!card) {
            return interaction.reply({ content: 'Card not found.', ephemeral: true });
        }

        const price = card.price || 100; // Default price if not set
        const sellPrice = await economy.sellCard(userId, card, price);

        if (!sellPrice) {
            return interaction.reply({ content: 'You do not own this card.', ephemeral: true });
        }

        const embed = new EmbedBuilder()
            .setTitle('🪙 Card Sold!')
            .setDescription(`You sold **[${card.group}] ${card.era} - ${card.name}** for **${sellPrice} tokens** (50% of value).`)
            .setColor(0xFFFACD);

        await interaction.reply({ embeds: [embed] });
    }
};