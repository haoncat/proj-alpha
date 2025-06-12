const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const economy = require('../../utils/economy');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('give')
        .setDescription('Give tokens to another user.')
        .addUserOption(option =>
            option.setName('user')
                .setDescription('User to give tokens to')
                .setRequired(true))
        .addIntegerOption(option =>
            option.setName('amount')
                .setDescription('Amount of tokens to give')
                .setRequired(true)
                .setMinValue(1)),
    async execute(interaction) {
        const sender = interaction.user;
        const receiver = interaction.options.getUser('user');
        const amount = interaction.options.getInteger('amount');

        if (receiver.id === sender.id) {
            const embed = new EmbedBuilder()
                .setTitle('⚠️ Invalid Operation')
                .setDescription('You cannot give tokens to yourself.')
                .setColor(0xFFFACD)
                .setThumbnail(sender.displayAvatarURL());
            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        const senderTokens = await economy.getTokens(sender.id);
        if (senderTokens < amount) {
            const embed = new EmbedBuilder()
                .setTitle('❌ Insufficient Tokens')
                .setDescription('You do not have enough tokens.')
                .setColor(0xFFFACD)
                .setThumbnail(sender.displayAvatarURL());
            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        await economy.addTokens(sender.id, -amount);
        await economy.addTokens(receiver.id, amount);

        const embed = new EmbedBuilder()
            .setTitle('💸 Tokens Transferred!')
            .setDescription(`**${sender.username}** gave **🪙 ${amount} tokens** to **${receiver.username}**!`)
            .setColor(0xFFFACD)
            .setThumbnail(receiver.displayAvatarURL());

        await interaction.reply({ embeds: [embed] });
    }
};