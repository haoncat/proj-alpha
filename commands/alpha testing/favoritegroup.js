const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const economy = require('../../utils/economy');
const cardsData = require('../../utils/cardsData.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('favoritegroup')
        .setDescription('Set your favorite group (must be a valid group from cardsData).')
        .addStringOption(option =>
            option.setName('group')
                .setDescription('The group you want to set as favorite')
                .setRequired(true)
                .setAutocomplete(true)
        ),
    async autocomplete(interaction) {
        const focused = interaction.options.getFocused();
        // Get unique group names from cardsData
        const groups = [...new Set(cardsData.map(card => card.group))];
        const filtered = groups.filter(g => g.toLowerCase().includes(focused.toLowerCase()));
        await interaction.respond(
            filtered.map(g => ({ name: g, value: g })).slice(0, 25)
        );
    },
    async execute(interaction) {
        const userId = interaction.user.id;
        const groupInput = interaction.options.getString('group');
        // Get unique group names (case-insensitive match)
        const groups = [...new Set(cardsData.map(card => card.group))];
        const matchedGroup = groups.find(g => g.toLowerCase() === groupInput.toLowerCase());

        if (!matchedGroup) {
            return interaction.reply({
                content: 'That group does not exist. Please choose a valid group.',
                ephemeral: false
            });
        }

        await economy.setFavoriteGroup(userId, matchedGroup);

        const embed = new EmbedBuilder()
            .setTitle('⭐ Favorite Group Set')
            .setDescription(`Your favorite group is now **${matchedGroup}**!`)
            .setColor(0xFFFACD);

        await interaction.reply({ embeds: [embed], ephemeral: false });
    }
};