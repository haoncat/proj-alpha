const { Events, MessageFlags, EmbedBuilder } = require('discord.js');
const maintenanceState = require('../maintenanceState');

// Replace with your Discord user ID
const OWNER_ID = '1035075837260738580';

module.exports = {
	name: Events.InteractionCreate,
	async execute(interaction) {
		if (!interaction.isChatInputCommand()) return;

		// Only allow owner to use commands during maintenance
		if (maintenanceState.maintenance && interaction.user.id !== OWNER_ID) {
			const embed = new EmbedBuilder()
				.setTitle('🚧 Maintenance')
				.setDescription('Maintenance in progress or bot is updating.\nCommands are temporarily unavailable.')
				.setColor(0xFFFACD);
			return interaction.reply({ embeds: [embed] });
		}

		const command = interaction.client.commands.get(interaction.commandName);

		if (!command) {
			console.error(`No command matching ${interaction.commandName} was found.`);
			return;
		}

		try {
			await command.execute(interaction);
		} catch (error) {
			console.error(error);
			if (interaction.replied || interaction.deferred) {
				await interaction.followUp({ content: 'There was an error while executing this command!', flags: MessageFlags.Ephemeral });
			} else {
				await interaction.reply({ content: 'There was an error while executing this command!', flags: MessageFlags.Ephemeral });
			}
			console.log(interaction);
		}
	},
};