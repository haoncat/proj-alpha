const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const economy = require('../../utils/economy');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('tokens')
        .setDescription('Check your tokens or another user\'s tokens.')
        .addUserOption(option =>
            option.setName('user')
                .setDescription('User to check')
                .setRequired(false)),
    async execute(interaction) {
        const user = interaction.options.getUser('user') || interaction.user;
        const tokens = await economy.getTokens(user.id);

        const embed = new EmbedBuilder()
            .setTitle('🪙 Tokens')
            .setDescription(`**${user.username}** has **${tokens}** tokens.`)
            .setColor(0xFFFACD) // Light yellow
            .setThumbnail(user.displayAvatarURL());

        await interaction.reply({ embeds: [embed] });
    }
};