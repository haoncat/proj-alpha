const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const economy = require('../../utils/economy');
const cardsIndex = require('../../utils/cardsIndex');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('profile')
        .setDescription('View your profile or another user\'s profile.')
        .addUserOption(option =>
            option.setName('user')
                .setDescription('User to check')
                .setRequired(false)),
    async execute(interaction) {
        const user = interaction.options.getUser('user') || interaction.user;
        const stats = await economy.getUserStats(user.id);
        const favoriteGroup = await economy.getFavoriteGroup(user.id);
        const favoriteCard = await dbGetFavoriteCardReadable(user.id);

        const embed = new EmbedBuilder()
            .setTitle(`🌟 Profile: ${user.username}`)
            .setColor(0xFFFACD)
            .setThumbnail(user.displayAvatarURL())
            .addFields(
                { name: 'Tokens', value: `🪙 ${stats.tokens}`, inline: true },
                { name: 'Total Cards Collected', value: `${stats.totalCards}`, inline: true },
                { name: 'Total Groups Collected', value: `${stats.uniqueGroups.length}`, inline: true },
                { name: 'Total Eras Collected', value: `${stats.uniqueEras.length}`, inline: true },
                { name: 'Favorite Group', value: favoriteGroup ? favoriteGroup : 'None', inline: false },
                { name: 'Favorite Card', value: favoriteCard ? favoriteCard : 'None', inline: true }
            );

        await interaction.reply({ embeds: [embed] });
    }
};

async function dbGetFavoriteCardReadable(userId) {
    // economy.getFavoriteCard already returns human-readable string per the economy helper
    return await economy.getFavoriteCard(userId);
}