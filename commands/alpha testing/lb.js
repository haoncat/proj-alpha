const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const economy = require('../../utils/economy');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('leaderboard')
        .setDescription('Show the richest users!'),
    async execute(interaction) {
        const top = await economy.getLeaderboard(10);
        if (!top.length) {
            const embed = new EmbedBuilder()
                .setTitle('🏆 Leaderboard')
                .setDescription('No one is on the leaderboard yet!')
                .setColor(0xFFFACD);
            return interaction.reply({ embeds: [embed] });
        }
        let desc = top.map((u, i) => `**${i + 1}.** <@${u.userId}> — 💰 ${u.balance}`).join('\n');
        const embed = new EmbedBuilder()
            .setTitle('🏆 Leaderboard')
            .setDescription(desc)
            .setColor(0xFFFACD);
        await interaction.reply({ embeds: [embed] });
    }
};