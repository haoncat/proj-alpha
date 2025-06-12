const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const maintenanceState = require('../../maintenanceState');

// Replace with your Discord user ID
const OWNER_ID = '1035075837260738580';

module.exports = {
    data: new SlashCommandBuilder()
        .setName('maintenance')
        .setDescription('Toggle maintenance mode (owner only)')
        .addBooleanOption(option =>
            option.setName('enable')
                .setDescription('Enable or disable maintenance mode')
                .setRequired(true)),
    async execute(interaction) {
        if (interaction.user.id !== OWNER_ID) {
            const embed = new EmbedBuilder()
                .setTitle('❌ Access Denied')
                .setDescription('You do not have permission to use this command.')
                .setColor(0xFFFACD);
            return interaction.reply({ embeds: [embed], ephemeral: true });
        }

        maintenanceState.maintenance = interaction.options.getBoolean('enable');

        const embed = new EmbedBuilder()
            .setTitle('🚧 Maintenance Mode')
            .setDescription(`Maintenance mode is now **${maintenanceState.maintenance ? 'ENABLED' : 'DISABLED'}**.`)
            .setColor(0xFFFACD);

        await interaction.reply({ embeds: [embed], ephemeral: true });
    }
};