const { QuickDB } = require('quick.db');
const db = new QuickDB();
const cardsIndex = require('./cardsIndex');
const cardsData = require('./cardsData'); // ensure present near top

// --- economy constants (move these near the top, before any use) ---
const cardPrices = {
    1: 20,
    2: 100,
    3: 200,
    4: 500,
    5: 1000
};

const rarityWeights = {
    1: 60,   // common
    2: 25,   // uncommon
    3: 10,   // rare
    4: 4,    // epic
    5: 1     // legendary
};

// --- display-id helpers (e.g. 1592, 1592A, 1592B) ---
// helper: convert 1 -> A, 27 -> AA
function numToLetters(n) {
    let s = '';
    while (n > 0) {
        n -= 1;
        s = String.fromCharCode(65 + (n % 26)) + s;
        n = Math.floor(n / 26);
    }
    return s || 'A';
}

// compute displayId for a new card instance given the owner's cards array
function computeDisplayIdForNew(ownerCards, card) {
    const typeId = String(cardsIndex.findCardIdByDetails(card.group, card.era, card.name) || 'N/A');
    const sameType = (ownerCards || []).filter(c =>
        String(cardsIndex.findCardIdByDetails(c.group, c.era, c.name) || 'N/A') === typeId
    );
    if (typeId === 'N/A') {
        // N/A + numeric suffix
        return `N/A${sameType.length + 1}`;
    }
    if (sameType.length === 0) {
        // first owned instance uses plain type id
        return typeId;
    }
    // duplicates get letter suffixes: A, B, C...
    return `${typeId}${numToLetters(sameType.length + 1)}`;
}

function assignDisplayIdsForUser(cards) {
    // cards: array of owned card instances (mutates objects)
    const groups = new Map(); // typeId -> array of indices
    for (let i = 0; i < cards.length; i++) {
        const c = cards[i];
        const typeId = String(cardsIndex.findCardIdByDetails(c.group, c.era, c.name) || 'N/A');
        if (!groups.has(typeId)) groups.set(typeId, []);
        groups.get(typeId).push(i);
    }

    for (const [typeId, indices] of groups.entries()) {
        if (typeId === 'N/A') {
            indices.forEach((idx, j) => {
                cards[idx].displayId = cards[idx].displayId || `N/A${j + 1}`;
            });
            continue;
        }
        if (indices.length === 1) {
            cards[indices[0]].displayId = cards[indices[0]].displayId || typeId;
        } else {
            for (let k = 0; k < indices.length; k++) {
                const suffix = numToLetters(k + 1);
                cards[indices[k]].displayId = cards[indices[k]].displayId || `${typeId}${suffix}`;
            }
        }
    }
    return cards;
}

// Ensure addCards always assigns displayId for the user's full set before saving.
async function addCards(userId, cardsToAdd) {
    if (!Array.isArray(cardsToAdd) || cardsToAdd.length === 0) return 0;
    const cards = await _getUserCards(userId);
    let added = 0;
    for (const card of cardsToAdd) {
        const canonical = {
            group: card.group,
            era: card.era,
            name: card.name,
            rarity: Number(card.rarity) || 1,
            level: Number(card.level) || 1,
            exp: Number(card.exp) || 0,
            price: card.price
        };
        // Use displayId instead of instanceId. Ensure `cards` (owner's cards array) is in scope — if not, use _getUserCards(userId).
        canonical.displayId = canonical.displayId || computeDisplayIdForNew(cards || (await _getUserCards(userId)), canonical);
        cards.push(canonical);
        added++;
    }
    if (added > 0) {
        assignDisplayIdsForUser(cards);
        await _setUserCards(userId, cards);
    }
    return added;
}
async function addCard(userId, card) {
    return addCards(userId, [card]);
}

// removeCardsByDetails unchanged but ensure it calls assignDisplayIdsForUser after modification
async function removeCardsByDetails(userId, cardsToRemove) {
    if (!Array.isArray(cardsToRemove) || cardsToRemove.length === 0) return 0;
    let cards = await _getUserCards(userId);
    const removeSet = new Set(cardsToRemove.map(c => `${c.group}|${c.era}|${c.name}|${c.rarity}`));
    const originalLength = cards.length;
    const newCards = cards.filter(c => !removeSet.has(`${c.group}|${c.era}|${c.name}|${c.rarity}`));
    const removedCount = originalLength - newCards.length;
    if (removedCount > 0) {
        assignDisplayIdsForUser(newCards);
        await _setUserCards(userId, newCards);
    }
    return removedCount;
}

async function removeCardByDetails(userId, card) {
    return (await removeCardsByDetails(userId, [card])) > 0;
}

// addExpToCardById: accept displayId (e.g. 1592A), or numeric type id (1592)
async function addExpToCardById(userId, cardIdOrDisplayId, expAmount = 0) {
    if (!userId || !cardIdOrDisplayId) return null;

    const cards = await _getUserCards(userId);
    if (!Array.isArray(cards) || cards.length === 0) return null;

    const inputRaw = String(cardIdOrDisplayId).trim();
    const inputNorm = inputRaw.toLowerCase().replace(/^display\s*/i, '').replace(/^id\s*/i, '').trim();

    const exp = Number(expAmount);
    if (!isFinite(exp) || exp <= 0) return null;

    // 1) exact normalized displayId match
    let idx = cards.findIndex(c => {
        const d = String(c.displayId || '').trim().toLowerCase().replace(/^display\s*/i, '').replace(/^id\s*/i, '').trim();
        return d === inputNorm;
    });

    // 2) fallback: treat input as type id and pick first owned instance of that type
    if (idx === -1) {
        const typeMeta = cardsIndex.getCardById(inputRaw);
        if (typeMeta) {
            idx = cards.findIndex(c =>
                String(c.group || '').toLowerCase() === String(typeMeta.group || '').toLowerCase() &&
                String(c.era || '').toLowerCase() === String(typeMeta.era || '').toLowerCase() &&
                String(c.name || '').toLowerCase() === String(typeMeta.name || '').toLowerCase() &&
                Number(c.rarity || typeMeta.rarity) === Number(typeMeta.rarity)
            );
        }
    }

    // 3) last resort: contains match on displayId
    if (idx === -1) {
        idx = cards.findIndex(c => String(c.displayId || '').toLowerCase().includes(inputNorm));
    }

    if (idx === -1) return null;

    const cardInst = cards[idx];

    // Ensure numeric fields
    cardInst.level = Number(cardInst.level ?? 1);
    cardInst.exp = Number(cardInst.exp ?? 0);
    cardInst.rarity = Number(cardInst.rarity ?? 1);

    const star = Number(cardInst.rarity || 1);
    const maxLevel = typeof maxLevelForStar === 'function' ? maxLevelForStar(star) : 10;
    const maxExp = typeof maxExpForStar === 'function' ? maxExpForStar(star) : EXP_PER_LEVEL - 1;

    // If already capped, nothing to add
    if (cardInst.level >= maxLevel && cardInst.exp >= maxExp) return null;

    // Add EXP and level accordingly
    cardInst.exp += exp;
    while (cardInst.exp >= EXP_PER_LEVEL && cardInst.level < maxLevel) {
        cardInst.exp -= EXP_PER_LEVEL;
        cardInst.level += 1;
    }

    // Enforce caps
    if (cardInst.level > maxLevel) cardInst.level = maxLevel;
    if (cardInst.level >= maxLevel && cardInst.exp > maxExp) cardInst.exp = maxExp;
    if (cardInst.exp < 0) cardInst.exp = 0;

    // Persist and return updated instance
    await _setUserCards(userId, cards);
    return cardInst;
}

// Updated forgeCards to accept/display displayId and to recompute displayIds after transform
async function forgeCards(userId, idA, idB) {
    if (!idA || !idB) return null;
    const cards = await _getUserCards(userId);
    if (!Array.isArray(cards) || cards.length === 0) return null;

    // resolve inputs -> indices
    function resolveIndices(input) {
        // exact displayId match
        const byDisplay = cards.map((c, i) => c.displayId === String(input) ? i : -1).filter(i => i !== -1);
        if (byDisplay.length) return byDisplay;
        // numeric type fallback
        const type = cardsIndex.getCardById(String(input));
        if (!type) return [];
        return cards.map((c, i) => {
            return String(c.group || '').toLowerCase() === String(type.group || '').toLowerCase() &&
                   String(c.name || '').toLowerCase() === String(type.name || '').toLowerCase() &&
                   Number(c.rarity || type.rarity) === Number(type.rarity) ? i : -1;
        }).filter(i => i !== -1);
    }

    const idxAList = resolveIndices(idA);
    const idxBList = resolveIndices(idB);
    if (idxAList.length === 0 || idxBList.length === 0) return null;

    // build pairs of distinct indices
    const pairs = [];
    for (const ia of idxAList) for (const ib of idxBList) if (ia !== ib) pairs.push([ia, ib]);
    if (pairs.length === 0) return null;

    for (const [ia, ib] of pairs) {
        const a = cards[ia], b = cards[ib];
        if (!a || !b) continue;
        if (
            String(a.group || '').toLowerCase() !== String(b.group || '').toLowerCase() ||
            String(a.name || '').toLowerCase() !== String(b.name || '').toLowerCase() ||
            Number(a.rarity || 1) !== Number(b.rarity || 1)
        ) continue;

        const requiredLevel = maxLevelForStar(Number(a.rarity || 1));
        const requiredExp = maxExpForStar(Number(a.rarity || 1));
        if (!(Number(a.level || 1) >= requiredLevel && Number(a.exp || 0) >= requiredExp &&
              Number(b.level || 1) >= requiredLevel && Number(b.exp || 0) >= requiredExp)) continue;

        // remove higher indices first
        const removeIdxs = [ia, ib].sort((x, y) => y - x);
        for (const ri of removeIdxs) cards.splice(ri, 1);

        const oldStar = Number(a.rarity || 1);
        if (oldStar >= 5) return null;
        const newStar = Math.min(5, oldStar + 1);

        const canonical = cardsData.find(c =>
            String(c.group || '').toLowerCase() === String(a.group || '').toLowerCase() &&
            String(c.name || '').toLowerCase() === String(a.name || '').toLowerCase() &&
            Number(c.rarity || 0) === newStar
        ) || cardsData.find(c =>
            String(c.group || '').toLowerCase() === String(a.group || '').toLowerCase() &&
            Number(c.rarity || 0) === newStar
        ) || null;

        const newCard = canonical
            ? { group: canonical.group, era: canonical.era, name: canonical.name, rarity: Number(canonical.rarity || newStar), level: 1, exp: 0, price: canonical.price }
            : { group: a.group, era: a.era, name: a.name, rarity: newStar, level: 1, exp: 0 };

        cards.push(newCard);
        // recompute displayIds for user after change
        assignDisplayIdsForUser(cards);
        await _setUserCards(userId, cards);

        const newCardId = cardsIndex.findCardIdByDetails(newCard.group, newCard.era, newCard.name) || null;
        return { card: newCard, cardId: newCardId };
    }

    return null;
}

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
    let added = 0;
    for (const card of cardsToAdd) {
        const canonical = {
            group: card.group,
            era: card.era,
            name: card.name,
            rarity: Number(card.rarity) || 1,
            level: Number(card.level) || 1,
            exp: Number(card.exp) || 0,
            ...(card.price ? { price: card.price } : {})
        };
        // allow duplicates as separate instances
        cards.push(canonical);
        added++;
    }
    if (added > 0) await _setUserCards(userId, cards);
    return added;
}
async function addCard(userId, card) {
    return addCards(userId, [card]);
}

// Level/EXP helpers — must be defined before addExpToCardById and forge logic
const EXP_PER_LEVEL = 100;

function maxLevelForStar(star) {
    // star 1 -> 10, star 2 -> 20, ..., cap at 50
    return Math.min(50, (Number(star) || 1) * 10);
}

function maxExpForStar(star) {
    // optional soft cap for leftover EXP when at max level
    return Math.min(5000, (Number(star) || 1) * 1000);
}

// Add EXP to a single owned card (identified by numeric cardId from cardsIndex).
// Returns updated card instance or null if not found.
async function addExpToCardById(userId, cardIdOrInstanceId, expAmount = 0) {
    if (!cardIdOrInstanceId || !expAmount) return null;
    const cards = await _getUserCards(userId);

    // if instance id (starts with i_), find that exact instance
    let idx = -1;
    if (String(cardIdOrInstanceId).startsWith('i_')) {
        idx = cards.findIndex(c =>
          String(c.displayId || '').trim().toLowerCase() === String(cardIdOrInstanceId || '').trim().toLowerCase()
        );
    } else {
        // fallback: treat as card-type id (numeric) and find first matching instance
        const indexCard = cardsIndex.getCardById(String(cardIdOrInstanceId));
        if (!indexCard) return null;
        idx = cards.findIndex(c =>
          String(c.displayId || '').trim().toLowerCase() === String(cardIdOrInstanceId || '').trim().toLowerCase()
        );
    }
    if (idx === -1) return null;

    const cardInst = cards[idx];
    cardInst.level = Number(cardInst.level ?? 1);
    cardInst.exp = Number(cardInst.exp ?? 0);
    cardInst.rarity = Number(cardInst.rarity ?? 1);

    // Add EXP
    cardInst.exp = Number(cardInst.exp) + Number(expAmount || 0);

    const star = Number(cardInst.rarity || 1);
    const maxLevel = maxLevelForStar(star);
    const maxExp = maxExpForStar(star);

    while (cardInst.exp >= EXP_PER_LEVEL && cardInst.level < maxLevel) {
        cardInst.exp -= EXP_PER_LEVEL;
        cardInst.level += 1;
    }

    if (cardInst.level > maxLevel) cardInst.level = maxLevel;
    if (cardInst.level >= maxLevel && cardInst.exp > maxExp) cardInst.exp = maxExp;
    if (cardInst.exp < 0) cardInst.exp = 0;

    await _setUserCards(userId, cards);
    return cardInst;
}

// Forge two fully-leveled identical cards (accepts type IDs like "1591" OR instance IDs like "i_abcd")
// Returns { card, cardId } on success or null on failure.
async function forgeCards(userId, idA, idB) {
    if (!idA || !idB) return null;
    const cards = await _getUserCards(userId);
    if (!Array.isArray(cards) || cards.length === 0) return null;

    // resolve inputs -> indices
    function resolveIndices(input) {
        // exact displayId match
        const byDisplay = cards.map((c, i) => c.displayId === String(input) ? i : -1).filter(i => i !== -1);
        if (byDisplay.length) return byDisplay;
        // numeric type fallback
        const type = cardsIndex.getCardById(String(input));
        if (!type) return [];
        return cards.map((c, i) => {
            return String(c.group || '').toLowerCase() === String(type.group || '').toLowerCase() &&
                   String(c.name || '').toLowerCase() === String(type.name || '').toLowerCase() &&
                   Number(c.rarity || type.rarity) === Number(type.rarity) ? i : -1;
        }).filter(i => i !== -1);
    }

    const idxAList = resolveIndices(idA);
    const idxBList = resolveIndices(idB);
    if (idxAList.length === 0 || idxBList.length === 0) return null;

    // build pairs of distinct indices
    const pairs = [];
    for (const ia of idxAList) for (const ib of idxBList) if (ia !== ib) pairs.push([ia, ib]);
    if (pairs.length === 0) return null;

    for (const [ia, ib] of pairs) {
        const a = cards[ia], b = cards[ib];
        if (!a || !b) continue;
        if (
            String(a.group || '').toLowerCase() !== String(b.group || '').toLowerCase() ||
            String(a.name || '').toLowerCase() !== String(b.name || '').toLowerCase() ||
            Number(a.rarity || 1) !== Number(b.rarity || 1)
        ) continue;

        const requiredLevel = maxLevelForStar(Number(a.rarity || 1));
        const requiredExp = maxExpForStar(Number(a.rarity || 1));
        if (!(Number(a.level || 1) >= requiredLevel && Number(a.exp || 0) >= requiredExp &&
              Number(b.level || 1) >= requiredLevel && Number(b.exp || 0) >= requiredExp)) continue;

        // remove higher indices first
        const removeIdxs = [ia, ib].sort((x, y) => y - x);
        for (const ri of removeIdxs) cards.splice(ri, 1);

        const oldStar = Number(a.rarity || 1);
        if (oldStar >= 5) return null;
        const newStar = Math.min(5, oldStar + 1);

        const canonical = cardsData.find(c =>
            String(c.group || '').toLowerCase() === String(a.group || '').toLowerCase() &&
            String(c.name || '').toLowerCase() === String(a.name || '').toLowerCase() &&
            Number(c.rarity || 0) === newStar
        ) || cardsData.find(c =>
            String(c.group || '').toLowerCase() === String(a.group || '').toLowerCase() &&
            Number(c.rarity || 0) === newStar
        ) || null;

        const newCard = canonical
            ? { group: canonical.group, era: canonical.era, name: canonical.name, rarity: Number(canonical.rarity || newStar), level: 1, exp: 0, price: canonical.price }
            : { group: a.group, era: a.era, name: a.name, rarity: newStar, level: 1, exp: 0 };

        cards.push(newCard);
        // recompute displayIds for user after change
        assignDisplayIdsForUser(cards);
        await _setUserCards(userId, cards);

        const newCardId = cardsIndex.findCardIdByDetails(newCard.group, newCard.era, newCard.name) || null;
        return { card: newCard, cardId: newCardId };
    }

    return null;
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
async function setFavoriteGroup(userId, groupIdOrName) {
    // accept either group id or group name; store group id
    let groupId = groupIdOrName;
    if (!groupId) return null;
    // if a name was supplied, try to resolve to id
    const resolvedByName = cardsIndex.findGroupIdByName(groupIdOrName);
    if (resolvedByName) groupId = resolvedByName;
    // verify exists
    const group = cardsIndex.getGroupById(groupId);
    if (!group) return null;
    await db.set(`favgroup_${userId}`, group.id);
    return group.id;
}

async function getFavoriteGroup(userId) {
    const id = await db.get(`favgroup_${userId}`);
    if (!id) return null;
    const group = cardsIndex.getGroupById(id);
    return group ? group.name : null;
}

/**
 * Sells a card for 50% of its price, removes from user, and adds tokens.
 * card should be an object with group/era/name/rarity (canonical from cardsData).
 * Returns the sell price (number) or null if user doesn't own the card.
 */
async function sellCard(userId, card, priceOverride) {
    if (!card || !card.group) return null;
    // attempt to remove the card (persisted by removeCardsByDetails)
    const removed = await removeCardsByDetails(userId, [card]);
    if (!removed) return null;
    const base = typeof priceOverride === 'number'
        ? priceOverride
        : (card.price || cardPrices[card.rarity] || 0);
    const sellPrice = Math.floor(base * 0.5);
    await addTokens(userId, sellPrice);
    return sellPrice;
}

async function userOwnsCard(userId, cardIdOrDisplayId) {
    if (!userId || !cardIdOrDisplayId) return false;
    const cards = await _getUserCards(userId);
    if (!Array.isArray(cards) || cards.length === 0) return false;

    const raw = String(cardIdOrDisplayId).trim();
    const norm = raw.toLowerCase().replace(/^display\s*/i, '').replace(/^id\s*/i, '').trim();

    // 1) exact normalized displayId match
    const exact = cards.some(c => {
        const d = String(c.displayId || '').trim().toLowerCase().replace(/^display\s*/i, '').replace(/^id\s*/i, '').trim();
        return d === norm;
    });
    if (exact) return true;

    // 2) type id fallback: resolve via cardsIndex and match canonical fields
    const typeMeta = cardsIndex.getCardById(raw);
    if (typeMeta) {
        const hasType = cards.some(c =>
            String(c.group || '').toLowerCase() === String(typeMeta.group || '').toLowerCase() &&
            String(c.name || '').toLowerCase() === String(typeMeta.name || '').toLowerCase() &&
            String(c.era || '').toLowerCase() === String(typeMeta.era || '').toLowerCase() &&
            Number(c.rarity || typeMeta.rarity) === Number(typeMeta.rarity)
        );
        if (hasType) return true;
    }

    // 3) partial contains match on displayId (last resort)
    if (cards.some(c => String(c.displayId || '').toLowerCase().includes(norm))) return true;

    return false;
}

// --- Favorite card functions ---
async function setFavoriteCard(userId, cardId) {
    const card = cardsIndex.getCardById(String(cardId));
    if (!card) return null;
    const owns = await userOwnsCard(userId, cardId);
    if (!owns) return null;
    await db.set(`favcard_${userId}`, String(cardId));
    return String(cardId);
}

async function getFavoriteCard(userId) {
    const id = await db.get(`favcard_${userId}`);
    if (!id) return null;
    const card = cardsIndex.getCardById(String(id));
    if (!card) return null;
    return `[${card.group}] ${card.era} - ${card.name}`;
}

// --- Card removal helpers (ensure these exist before module.exports) ---
async function removeCardsByDetails(userId, cardsToRemove) {
    if (!Array.isArray(cardsToRemove) || cardsToRemove.length === 0) return 0;
    let cards = await _getUserCards(userId);
    const removeSet = new Set(cardsToRemove.map(c => `${c.group}|${c.era}|${c.name}|${c.rarity}`));
    const originalLength = cards.length;
    const newCards = cards.filter(c => !removeSet.has(`${c.group}|${c.era}|${c.name}|${c.rarity}`));
    const removedCount = originalLength - newCards.length;
    if (removedCount > 0) {
        assignDisplayIdsForUser(newCards);
        await _setUserCards(userId, newCards);
    }
    return removedCount;
}

async function removeCardByDetails(userId, card) {
    return (await removeCardsByDetails(userId, [card])) > 0;
}

// Transfer a single card object from one user to another.
// Returns true on success, false if the sender doesn't own the card.
async function transferCard(fromUserId, toUserId, card) {
    if (!fromUserId || !toUserId || !card) return false;
    const removed = await removeCardByDetails(fromUserId, card);
    if (!removed) return false;
    await addCard(toUserId, card);
    return true;
}

// module.exports = { ... } (keep this after the functions)
module.exports = {
    rarityWeights,
    getTokens,
    addTokens,
    setTokens,
    transferTokens,
    resetAllTokens,
    getDaily,
    setDaily,
    getLeaderboard,
    getTopCollectors,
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
    cardPrices, // export for other modules if needed
    addCards,
    addCard,
    addExpToCardById,
    forgeCards,
};