const { QuickDB } = require('quick.db');
const db = new QuickDB();

const rarityWeights = { 1: 70, 2: 15, 3: 10, 4: 4, 5: 1 };
const rarityPrices = {
    1: 10,
    2: 50,
    3: 100,
    4: 250,
    5: 500
};

const cardPrices = {
    1: 20,
    2: 100,
    3: 200,
    4: 500,
    5: 1000
};

// --- In-memory cache for leaderboards, stats, user cards, and tokens ---
const cache = {
    leaderboard: { data: null, expires: 0 },
    collectors: { data: null, expires: 0 },
    userStats: new Map(),
    userCards: new Map(),    // userId -> { data, expires }
    userTokens: new Map()    // userId -> { data, expires }
};
const CACHE_TTL = 10 * 1000; // 10 seconds

// --- Helper functions with caching ---
async function _getUserCards(userId) {
    const now = Date.now();
    if (cache.userCards.has(userId)) {
        const { data, expires } = cache.userCards.get(userId);
        if (expires > now) return [...data];
    }
    const cards = await db.get(`cards_${userId}`);
    const safeCards = Array.isArray(cards) ? [...cards] : [];
    cache.userCards.set(userId, { data: safeCards, expires: now + CACHE_TTL });
    return safeCards;
}
async function _setUserCards(userId, cards) {
    await db.set(`cards_${userId}`, [...cards]);
    cache.userCards.delete(userId); // Invalidate cache
    cache.userStats.delete(userId); // Invalidate stats cache
}

// --- Token functions with caching ---
async function getTokens(userId) {
    const now = Date.now();
    if (cache.userTokens.has(userId)) {
        const { data, expires } = cache.userTokens.get(userId);
        if (expires > now) return data;
    }
    const tokens = (await db.get(`tokens_${userId}`)) || 0;
    cache.userTokens.set(userId, { data: tokens, expires: now + CACHE_TTL });
    return tokens;
}
async function addTokens(userId, amount) {
    if (typeof amount !== 'number' || !isFinite(amount)) return null;
    const result = await db.add(`tokens_${userId}`, amount);
    cache.userTokens.delete(userId); // Invalidate cache
    cache.userStats.delete(userId);    // Invalidate stats cache
    return result;
}
async function setTokens(userId, amount) {
    if (typeof amount !== 'number' || !isFinite(amount)) return null;
    const result = await db.set(`tokens_${userId}`, amount);
    cache.userTokens.delete(userId); // Invalidate cache
    cache.userStats.delete(userId);    // Invalidate stats cache
    return result;
}
async function transferTokens(fromUserId, toUserId, amount) {
    if (amount <= 0) return false;
    const [fromTokens, toTokens] = await Promise.all([getTokens(fromUserId), getTokens(toUserId)]);
    if (fromTokens < amount) return false;
    await Promise.all([
        addTokens(fromUserId, -amount),
        addTokens(toUserId, amount)
    ]);
    return true;
}

// --- Daily reward functions (no caching needed) ---
async function getDaily(userId) {
    return db.get(`daily_${userId}`);
}
async function setDaily(userId, timestamp) {
    return db.set(`daily_${userId}`, timestamp);
}

// --- Leaderboard (with cache) ---
async function getLeaderboard(limit = 10) {
    const now = Date.now();
    if (cache.leaderboard.data && cache.leaderboard.expires > now) {
        return cache.leaderboard.data;
    }
    const all = await db.all();
    const tokens = all
        .filter(entry => entry.id.startsWith('tokens_'))
        .map(entry => ({
            userId: entry.id.replace('tokens_', ''),
            tokens: entry.value
        }))
        .sort((a, b) => b.tokens - a.tokens)
        .slice(0, limit);
    cache.leaderboard = { data: tokens, expires: now + CACHE_TTL };
    return tokens;
}
async function getTopCollectors(limit = 10) {
    const now = Date.now();
    if (cache.collectors.data && cache.collectors.expires > now) {
        return cache.collectors.data;
    }
    const all = await db.all();
    const collectors = all
        .filter(entry => entry.id.startsWith('cards_'))
        .map(entry => ({
            userId: entry.id.replace('cards_', ''),
            count: Array.isArray(entry.value) ? entry.value.length : 0
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, limit);
    cache.collectors = { data: collectors, expires: now + CACHE_TTL };
    return collectors;
}

// --- Card collection functions (invalidate cache on change) ---
async function addCards(userId, cardsToAdd) {
    if (!Array.isArray(cardsToAdd) || cardsToAdd.length === 0) return 0;
    const cards = await _getUserCards(userId);
    const existing = new Set(cards.map(c => `${c.group}|${c.era}|${c.name}|${c.rarity}`));
    let added = 0;
    for (const card of cardsToAdd) {
        const key = `${card.group}|${card.era}|${card.name}|${card.rarity}`;
        if (!existing.has(key)) {
            cards.push({ ...card });
            existing.add(key);
            added++;
        }
    }
    if (added > 0) await _setUserCards(userId, cards);
    return added;
}
async function addCard(userId, card) {
    return addCards(userId, [card]);
}
async function removeCardsByDetails(userId, cardsToRemove) {
    if (!Array.isArray(cardsToRemove) || cardsToRemove.length === 0) return 0;
    let cards = await _getUserCards(userId);
    const removeSet = new Set(cardsToRemove.map(c => `${c.group}|${c.era}|${c.name}|${c.rarity}`));
    const originalLength = cards.length;
    cards = cards.filter(c => !removeSet.has(`${c.group}|${c.era}|${c.name}|${c.rarity}`));
    if (cards.length !== originalLength) await _setUserCards(userId, cards);
    return originalLength - cards.length;
}
async function removeCardByDetails(userId, card) {
    return (await removeCardsByDetails(userId, [card])) > 0;
}
async function transferCard(fromUserId, toUserId, card) {
    const removed = await removeCardByDetails(fromUserId, card);
    if (!removed) return false;
    await addCard(toUserId, card);
    return true;
}

// --- Efficient stats with memoization ---
async function getUserStats(userId) {
    const now = Date.now();
    if (cache.userStats.has(userId)) {
        const { data, expires } = cache.userStats.get(userId);
        if (expires > now) return data;
    }
    const [tokens, cards] = await Promise.all([getTokens(userId), _getUserCards(userId)]);
    const cardCounts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    const groups = new Set();
    const eras = new Set();
    for (const card of cards) {
        if (cardCounts[card.rarity] !== undefined) cardCounts[card.rarity]++;
        groups.add(card.group);
        eras.add(card.era);
    }
    const data = {
        userId,
        tokens,
        totalCards: cards.length,
        cardCounts,
        uniqueGroups: [...groups],
        uniqueEras: [...eras]
    };
    cache.userStats.set(userId, { data, expires: now + CACHE_TTL });
    return data;
}

// --- Other utility functions (use cached _getUserCards) ---
async function getCards(userId) { return await _getUserCards(userId); }
async function getCardsByRarity(userId, rarity) {
    const cards = await _getUserCards(userId);
    return cards.filter(card => card.rarity === rarity);
}
async function countCardsByRarity(userId, rarity) {
    const cards = await _getUserCards(userId);
    return cards.filter(card => card.rarity === rarity).length;
}
async function getCardsByGroup(userId, group) {
    const cards = await _getUserCards(userId);
    return cards.filter(card => card.group === group);
}
async function getCardsByEra(userId, era) {
    const cards = await _getUserCards(userId);
    return cards.filter(card => card.era === era);
}
async function getCardsByName(userId, name) {
    const cards = await _getUserCards(userId);
    return cards.filter(card => card.name === name);
}
async function getCardsByGroupAndEra(userId, group, era) {
    const cards = await _getUserCards(userId);
    return cards.filter(card => card.group === group && card.era === era);
}
async function countCards(userId) {
    const cards = await _getUserCards(userId);
    return cards.length;
}
async function clearCards(userId) {
    await _setUserCards(userId, []);
}
async function getAllUsers() {
    const all = await db.all();
    const userIds = new Set();
    all.forEach(entry => {
        if (entry.id.startsWith('cards_') || entry.id.startsWith('tokens_')) {
            userIds.add(entry.id.replace(/^cards_|^tokens_/, ''));
        }
    });
    return Array.from(userIds);
}
async function getCardCountsByRarity(userId) {
    const cards = await _getUserCards(userId);
    const counts = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    for (const card of cards) {
        if (counts[card.rarity] !== undefined) counts[card.rarity]++;
    }
    return counts;
}
async function getUniqueGroups(userId) {
    const cards = await _getUserCards(userId);
    return [...new Set(cards.map(card => card.group))];
}
async function getUniqueEras(userId) {
    const cards = await _getUserCards(userId);
    return [...new Set(cards.map(card => card.era))];
}
async function getCardHistory(userId) {
    const cards = await _getUserCards(userId);
    return cards
        .filter(card => card._addedAt)
        .map(card => ({
            ...card,
            addedAt: card._addedAt
        }));
}
async function resetAllTokens() {
    const all = await db.all();
    const promises = [];
    all.forEach(entry => {
        if (entry.id.startsWith('tokens_')) {
            promises.push(db.set(entry.id, 0));
            cache.userTokens.delete(entry.id.replace('tokens_', ''));
            cache.userStats.delete(entry.id.replace('tokens_', ''));
        }
    });
    await Promise.all(promises);
    cache.leaderboard = { data: null, expires: 0 };
}

// --- Favorite group functions ---
async function setFavoriteGroup(userId, group) {
    await db.set(`favorite_group_${userId}`, group);
    cache.userStats.delete(userId); // Invalidate stats cache if needed
}

async function getFavoriteGroup(userId) {
    return (await db.get(`favorite_group_${userId}`)) || null;
}

/**
 * Sells a card for 50% of its price, remove from user, and add tokens
 * Returns the sell price or null if user doesn't own the card.
 */
async function sellCard(userId, card) {
    const userCards = await getCards(userId);
    const userCardIndex = userCards.findIndex(
        c => c.group === card.group && c.era === card.era && c.name === card.name && c.rarity === card.rarity
    );
    if (userCardIndex === -1) return null;

    const basePrice = cardPrices[card.rarity] || 10;
    const sellPrice = Math.floor(basePrice * 0.5);

    await removeCardByDetails(userId, card);
    await addTokens(userId, sellPrice);
    return sellPrice;
}

async function userOwnsCard(userId, cardId) {
    // Example: assuming you store user cards as an array in the DB
    const userCards = await db.get(`user_${userId}.cards`) || [];
    return userCards.includes(cardId);
}

// --- Favorite card functions ---
async function setFavoriteCard(userId, cardId) {
    await db.set(`user_${userId}.favoriteCard`, cardId);
}

async function getFavoriteCard(userId) {
    return await db.get(`user_${userId}.favoriteCard`);
}

module.exports = {
    rarityWeights,
    rarityPrices,
    // Tokens
    getTokens,
    addTokens,
    setTokens,
    transferTokens,
    resetAllTokens,
    // Daily
    getDaily,
    setDaily,
    // Leaderboard
    getLeaderboard,
    getTopCollectors,
    // Card collection
    addCard,
    addCards,
    removeCardByDetails,
    removeCardsByDetails,
    transferCard,
    getCards,
    getCardsByRarity,
    countCardsByRarity,
    getCardsByGroup,
    getCardsByEra,
    getCardsByName,
    getCardsByGroupAndEra,
    countCards,
    clearCards,
    getAllUsers,
    getCardCountsByRarity,
    getUniqueGroups,
    getUniqueEras,
    getUserStats,
    getCardHistory,
    setFavoriteGroup,
    getFavoriteGroup,
    sellCard,
    userOwnsCard,
    setFavoriteCard,
    getFavoriteCard,
};