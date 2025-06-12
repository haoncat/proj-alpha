const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const economy = require('../../utils/economy');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('give')
        .setDescription('Give coins to another user.')
        .addUserOption(option =>
            option.setName('user')
                .setDescription('User to give coins to')
                .setRequired(true))
        .addIntegerOption(option =>
            option.setName('amount')
                .setDescription('Amount of coins to give')
                .setRequired(true)
                .setMinValue(1)),
    async execute(interaction) {
        const sender = interaction.user;
        const receiver = interaction.options.getUser('user');
        const amount = interaction.options.getInteger('amount');

        if (receiver.id === sender.id) {
            const embed = new EmbedBuilder()
                .setTitle('⚠️ Invalid Operation')
                .setDescription('You cannot give coins to yourself.')
                .setColor(0xFFFACD)
                .setThumbnail(sender.displayAvatarURL());
            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        const senderBalance = await economy.getBalance(sender.id);
        if (senderBalance < amount) {
            const embed = new EmbedBuilder()
                .setTitle('❌ Insufficient Funds')
                .setDescription('You do not have enough coins.')
                .setColor(0xFFFACD)
                .setThumbnail(sender.displayAvatarURL());
            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        await economy.addBalance(sender.id, -amount);
        await economy.addBalance(receiver.id, amount);

        const embed = new EmbedBuilder()
            .setTitle('💸 Coins Transferred!')
            .setDescription(`**${sender.username}** gave **💰 ${amount} coins** to **${receiver.username}**!`)
            .setColor(0xFFFACD)
            .setThumbnail(receiver.displayAvatarURL());

        await interaction.reply({ embeds: [embed] });
    }
};