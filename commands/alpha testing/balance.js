const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const economy = require('../../utils/economy');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('balance')
        .setDescription('Check your balance or another user\'s balance.')
        .addUserOption(option =>
            option.setName('user')
                .setDescription('User to check')
                .setRequired(false)),
    async execute(interaction) {
        const user = interaction.options.getUser('user') || interaction.user;
        const balance = await economy.getBalance(user.id);

        const embed = new EmbedBuilder()
            .setTitle('💰 Balance')
            .setDescription(`**${user.username}** has **${balance}** coins.`)
            .setColor(0xFFFACD) // Light yellow
            .setThumbnail(user.displayAvatarURL());

        await interaction.reply({ embeds: [embed] });
    }
};