const fs = require('fs');
const path = require('path');
const { SlashCommandBuilder } = require('discord.js');

const cardsDataPath = path.join(__dirname, '../../utils/cardsData.js');

module.exports = {
    data: new SlashCommandBuilder()
        .setName('addcard')
        .setDescription('Add a new card to cardsData.js')
        .addStringOption(option => option.setName('group').setDescription('Group name').setRequired(true))
        .addStringOption(option => option.setName('era').setDescription('Era name').setRequired(true))
        .addStringOption(option => option.setName('name').setDescription('Member name').setRequired(true))
        .addIntegerOption(option => option.setName('rarity').setDescription('Rarity (1-5)').setRequired(true)),
    async execute(interaction) {
        const group = interaction.options.getString('group');
        const era = interaction.options.getString('era');
        const name = interaction.options.getString('name');
        const rarity = interaction.options.getInteger('rarity');

        if (rarity < 1 || rarity > 5) {
            return interaction.reply({ content: 'Rarity must be between 1 and 5.', ephemeral: true });
        }

        // Prepare the new card string
        const newCard = `    { group: '${group}', era: '${era}', name: '${name}', rarity: ${rarity} },\n`;

        // Read and update the file
        let file = fs.readFileSync(cardsDataPath, 'utf8');
        const insertPos = file.lastIndexOf(']');
        if (insertPos === -1) {
            return interaction.reply({ content: 'cardsData.js format error.', ephemeral: true });
        }
        file = file.slice(0, insertPos) + newCard + file.slice(insertPos);

        fs.writeFileSync(cardsDataPath, file, 'utf8');

        await interaction.reply({ content: `Added card: ${group} - ${era} - ${name} (${rarity}⭐)`, ephemeral: false });
    }
};