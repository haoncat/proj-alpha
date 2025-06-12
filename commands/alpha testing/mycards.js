const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const economy = require('../../utils/economy');
const cardsData = require('../../utils/cardsData.js');

const CARDS_PER_PAGE = 10;

function sortCards(cards, sortBy) {
    switch (sortBy) {
        case 'rarity':
            return [...cards].sort((a, b) => b.rarity - a.rarity || a.name.localeCompare(b.name));
        case 'era':
            return [...cards].sort((a, b) => a.era.localeCompare(b.era) || a.name.localeCompare(b.name));
        case 'group':
            return [...cards].sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name));
        default:
            return cards;
    }
}

function makeEmbed(cards, page, totalPages, sortBy) {
    return new EmbedBuilder()
        .setTitle('Your Card Collection')
        .setDescription(
            cards.map((card, i) =>
                `**${i + 1 + page * CARDS_PER_PAGE}.** ${card.name} (${card.group}, ${card.era}, rarity ${card.rarity})${card.count > 1 ? ` x${card.count}` : ''}`
            ).join('\n') || 'No cards found.'
        )
        .setFooter({ text: `Page ${page + 1} of ${totalPages} | Sorted by: ${sortBy}` });
}

function makeRow(page, totalPages) {
    return new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('prev')
            .setLabel('Previous')
            .setStyle(ButtonStyle.Primary)
            .setDisabled(page === 0),
        new ButtonBuilder()
            .setCustomId('next')
            .setLabel('Next')
            .setStyle(ButtonStyle.Primary)
            .setDisabled(page === totalPages - 1)
    );
}

module.exports = {
    data: new SlashCommandBuilder()
        .setName('mycards')
        .setDescription('Show all your cards with sorting and pagination')
        .addStringOption(option =>
            option.setName('sort')
                .setDescription('Sort your cards by')
                .setRequired(false)
                .addChoices(
                    { name: 'Rarity', value: 'rarity' },
                    { name: 'Era', value: 'era' },
                    { name: 'Group', value: 'group' },
                    { name: 'Default', value: 'all' }
                )
        ),
    async execute(interaction) {
        const userId = interaction.user.id;
        const sortBy = interaction.options.getString('sort') || 'all';
        let cards = await economy.getCards(userId);
        if (!cards.length) return interaction.reply({ content: 'You have no cards.', ephemeral: true });

        // --- Reconcile with latest cardsData.js ---
        const latestCardsMap = new Map();
        for (const c of cardsData) {
            latestCardsMap.set(`${c.group}|${c.era}|${c.name}`, c);
        }
        cards = cards.map(card => {
            const latest = latestCardsMap.get(`${card.group}|${card.era}|${card.name}`);
            return latest ? { ...card, rarity: latest.rarity } : card;
        });
        // ------------------------------------------

        cards = sortCards(cards, sortBy);

        // --- Group and count cards BEFORE paginating ---
        const cardMap = new Map();
        for (const card of cards) {
            const key = `${card.name}|${card.group}|${card.era}|${card.rarity}`;
            if (!cardMap.has(key)) {
                cardMap.set(key, { ...card, count: 1 });
            } else {
                cardMap.get(key).count++;
            }
        }
        const groupedCards = Array.from(cardMap.values());
        // -----------------------------------------------

        let page = 0;
        const totalPages = Math.ceil(groupedCards.length / CARDS_PER_PAGE);
        const getPage = (p) => groupedCards.slice(p * CARDS_PER_PAGE, (p + 1) * CARDS_PER_PAGE);

        const embed = makeEmbed(getPage(page), page, totalPages, sortBy);
        const row = makeRow(page, totalPages);

        const reply = await interaction.reply({
            embeds: [embed],
            components: totalPages > 1 ? [row] : [],
            fetchReply: true
        });

        if (totalPages === 1) return;

        const collector = reply.createMessageComponentCollector({
            filter: i => i.user.id === userId,
            time: 60 * 1000
        });

        collector.on('collect', async i => {
            if (i.customId === 'prev' && page > 0) page--;
            if (i.customId === 'next' && page < totalPages - 1) page++;
            await i.update({
                embeds: [makeEmbed(getPage(page), page, totalPages, sortBy)],
                components: [makeRow(page, totalPages)]
            });
        });

        collector.on('end', async () => {
            try {
                await reply.edit({
                    components: [makeRow(page, totalPages).setComponents(
                        ...makeRow(page, totalPages).components.map(btn => btn.setDisabled(true))
                    )]
                });
            } catch (e) { /* ignore */ }
        });
    }
};