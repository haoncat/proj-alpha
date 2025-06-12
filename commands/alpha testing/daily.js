const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const economy = require('../../utils/economy');

const DAILY_AMOUNT = 500;
const DAILY_COOLDOWN = 24 * 60 * 60 * 1000; // 24 hours

module.exports = {
    data: new SlashCommandBuilder()
        .setName('daily')
        .setDescription('Claim your daily reward!'),
    async execute(interaction) {
        const userId = interaction.user.id;
        const lastClaim = await economy.getDaily(userId);
        const now = Date.now();

        if (lastClaim && now - lastClaim < DAILY_COOLDOWN) {
            const timeLeft = DAILY_COOLDOWN - (now - lastClaim);
            const hours = Math.floor(timeLeft / (60 * 60 * 1000));
            const minutes = Math.floor((timeLeft % (60 * 60 * 1000)) / (60 * 1000));
            const embed = new EmbedBuilder()
                .setTitle('⏰ Daily Reward')
                .setDescription(`You already claimed your daily!\nTry again in **${hours}h ${minutes}m**.`)
                .setColor(0xFFFACD)
                .setThumbnail(interaction.user.displayAvatarURL());
            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        await economy.addTokens(userId, DAILY_AMOUNT);
        await economy.setDaily(userId, now);

        const embed = new EmbedBuilder()
            .setTitle('🎉 Daily Reward')
            .setDescription(`You claimed your daily reward of **🪙 ${DAILY_AMOUNT} tokens**!`)
            .setColor(0xFFFACD)
            .setThumbnail(interaction.user.displayAvatarURL());

        await interaction.reply({ embeds: [embed] });
    }
};