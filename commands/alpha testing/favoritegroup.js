const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const economy = require('../../utils/economy');
const cardsIndex = require('../../utils/cardsIndex');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('favoritegroup')
        .setDescription('Set your favorite group (choose from groups).')
        .addStringOption(option =>
            option.setName('group')
                .setDescription('The group you want to set as favorite (select)')
                .setRequired(true)
                .setAutocomplete(true)
        ),
    async autocomplete(interaction) {
        const focused = interaction.options.getFocused();
        const choices = cardsIndex.listGroupChoices()
            .filter(g => g.name.toLowerCase().includes(focused.toLowerCase()))
            .map(g => ({ name: `${g.id} — ${g.name}`, value: g.id }));
        await interaction.respond(choices.slice(0, 25));
    },
    async execute(interaction) {
        const userId = interaction.user.id;
        const groupId = interaction.options.getString('group');
        const group = cardsIndex.getGroupById(groupId);
        if (!group) {
            return interaction.reply({ content: 'That group does not exist. Please choose a valid group.', ephemeral: true });
        }
        await economy.setFavoriteGroup(userId, group.id);
        const embed = new EmbedBuilder()
            .setTitle('⭐ Favorite Group Set')
            .setDescription(`Your favorite group is now **${group.name}**!`)
            .setColor(0xFFFACD);
        await interaction.reply({ embeds: [embed], ephemeral: false });
    }
};