const { QuickDB } = require('quick.db');
const db = new QuickDB();
const cardsIndex = require('../utils/cardsIndex');

function numToLetters(n){let s='';while(n>0){n-=1;s=String.fromCharCode(65+(n%26))+s;n=Math.floor(n/26);}return s;}

function assignDisplayIds(cards){
  const groups = new Map();
  for(let i=0;i<cards.length;i++){
    const c=cards[i];
    const typeId=String(cardsIndex.findCardIdByDetails(c.group,c.era,c.name)||'N/A');
    if(!groups.has(typeId)) groups.set(typeId,[]);
    groups.get(typeId).push(i);
  }
  for(const [typeId, idxs] of groups.entries()){
    if(typeId==='N/A'){ idxs.forEach((idx,j)=>cards[idx].displayId = cards[idx].displayId || `N/A${j+1}`); continue; }
    if(idxs.length===1) cards[idxs[0]].displayId = typeId;
    else for(let k=0;k<idxs.length;k++) cards[idxs[k]].displayId = `${typeId}${numToLetters(k+1)}`;
  }
  return cards;
}

const userId = process.argv[2];
if(!userId) return console.error('Usage: node scripts/reassignDisplayIdsForUser.js <USER_ID>');
(async()=>{
  const key = `cards_${userId}`;
  const cards = (await db.get(key)) || [];
  if(!cards.length) return console.log('no cards');
  assignDisplayIds(cards);
  await db.set(key, cards);
  console.log('Reassigned displayIds for', userId);
  process.exit(0);
})();