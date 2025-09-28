const { SlashCommandBuilder, EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const economy = require('../../utils/economy');
const cardsIndex = require('../../utils/cardsIndex');

const PAGE_SIZE = 10;
const NAV_TIMEOUT = 120000; // 2 minutes

module.exports = {
    data: new SlashCommandBuilder()
        .setName('mycards')
        .setDescription('Show your card collection')
        .addStringOption(opt =>
            opt.setName('sort')
               .setDescription('Sort by')
               .addChoices(
                   { name: 'default', value: 'default' },
                   { name: 'group', value: 'group' },
                   { name: 'era', value: 'era' },
                   { name: 'member', value: 'member' }
               )
               .setRequired(false))
        .addIntegerOption(opt =>
            opt.setName('page')
               .setDescription('Page number (starts at 1)')
               .setRequired(false)),
    async execute(interaction) {
        const userId = interaction.user.id;
        let cards = await economy.getCards(userId) || [];

        if (!cards.length) {
            return interaction.reply({ content: 'You have no cards yet.', ephemeral: true });
        }

        const sort = interaction.options.getString('sort') || 'default';
        let page = Math.max(1, interaction.options.getInteger('page') || 1);

        // Sorting
        if (sort === 'group') {
            cards.sort((a, b) => {
                const ga = String(a.group || '').toLowerCase();
                const gb = String(b.group || '').toLowerCase();
                if (ga !== gb) return ga.localeCompare(gb);
                const ea = String(a.era || '').toLowerCase();
                const eb = String(b.era || '').toLowerCase();
                if (ea !== eb) return ea.localeCompare(eb);
                return String(a.name || '').toLowerCase().localeCompare(String(b.name || '').toLowerCase());
            });
        } else if (sort === 'era') {
            cards.sort((a, b) => {
                const ea = String(a.era || '').toLowerCase();
                const eb = String(b.era || '').toLowerCase();
                if (ea !== eb) return ea.localeCompare(eb);
                const ga = String(a.group || '').toLowerCase();
                const gb = String(b.group || '').toLowerCase();
                if (ga !== gb) return ga.localeCompare(gb);
                return String(a.name || '').toLowerCase().localeCompare(String(b.name || '').toLowerCase());
            });
        } else if (sort === 'member') {
            cards.sort((a, b) => String(a.name || '').toLowerCase().localeCompare(String(b.name || '').toLowerCase()));
        } // default: keep original order

        // Build lines with display IDs, level/exp
        const lines = cards.map(c => {
            const typeId = cardsIndex.findCardIdByDetails(c.group, c.era, c.name) || 'N/A';
            const display = c.displayId || typeId;
            const lvl = c.level ?? 1;
            const exp = c.exp ?? 0;
            const star = c.rarity ?? 1;
            return `**ID ${typeId}** (Display ${display}) — [${c.group}] ${c.era} - ${c.name} (⭐ ${star}) • Lv ${lvl} • EXP ${exp}`;
        });

        const totalPages = Math.max(1, Math.ceil(lines.length / PAGE_SIZE));
        if (page > totalPages) page = totalPages;

        const makeEmbedFor = (p) => {
            const start = (p - 1) * PAGE_SIZE;
            const pageLines = lines.slice(start, start + PAGE_SIZE).join('\n');
            return new EmbedBuilder()
                .setTitle(`${interaction.user.username}'s Cards (${cards.length})`)
                .setThumbnail(interaction.user.displayAvatarURL())
                .setColor(0xFFFACD)
                .setDescription(pageLines || 'No cards on this page.')
                .setFooter({ text: `Page ${p}/${totalPages} • sort: ${sort}` });
        };

        const embed = makeEmbedFor(page);

        // Build navigation buttons if multiple pages
        let components = [];
        if (totalPages > 1) {
            const prev = new ButtonBuilder()
                .setCustomId('mycards_prev')
                .setLabel('◀ Prev')
                .setStyle(ButtonStyle.Primary)
                .setDisabled(page <= 1);
            const next = new ButtonBuilder()
                .setCustomId('mycards_next')
                .setLabel('Next ▶')
                .setStyle(ButtonStyle.Primary)
                .setDisabled(page >= totalPages);
            const row = new ActionRowBuilder().addComponents(prev, next);
            components = [row];
        }

        const replyMsg = await interaction.reply({ embeds: [embed], components, fetchReply: true });

        if (totalPages <= 1) return;

        const filter = i => i.user.id === userId && (i.customId === 'mycards_prev' || i.customId === 'mycards_next');
        const collector = replyMsg.createMessageComponentCollector({ filter, time: NAV_TIMEOUT });

        collector.on('collect', async btnInteraction => {
            try {
                if (btnInteraction.customId === 'mycards_prev') {
                    page = Math.max(1, page - 1);
                } else if (btnInteraction.customId === 'mycards_next') {
                    page = Math.min(totalPages, page + 1);
                }
                const newEmbed = makeEmbedFor(page);
                // update button disabled states
                const prevBtn = new ButtonBuilder()
                    .setCustomId('mycards_prev')
                    .setLabel('◀ Prev')
                    .setStyle(ButtonStyle.Primary)
                    .setDisabled(page <= 1);
                const nextBtn = new ButtonBuilder()
                    .setCustomId('mycards_next')
                    .setLabel('Next ▶')
                    .setStyle(ButtonStyle.Primary)
                    .setDisabled(page >= totalPages);
                const newRow = new ActionRowBuilder().addComponents(prevBtn, nextBtn);
                await btnInteraction.update({ embeds: [newEmbed], components: [newRow] });
            } catch (err) { /* ignore */ }
        });

        collector.on('end', async () => {
            try {
                const disabledRow = new ActionRowBuilder().addComponents(
                    new ButtonBuilder().setCustomId('mycards_prev').setLabel('◀ Prev').setStyle(ButtonStyle.Secondary).setDisabled(true),
                    new ButtonBuilder().setCustomId('mycards_next').setLabel('Next ▶').setStyle(ButtonStyle.Secondary).setDisabled(true)
                );
                await replyMsg.edit({ components: [disabledRow] });
            } catch (e) { /* ignore */ }
        });
    }
};