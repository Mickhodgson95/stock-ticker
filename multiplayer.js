import {db} from './firebase.js';
import {ref,set,get,onValue,runTransaction} from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-database.js';
import {requireAccount} from './account.js';
import {loadGames, rememberGame, migrateGames, saveGameTitle} from './saved-games.js';
const el=id=>document.getElementById(id),dialog=el('multi-dialog'),status=el('multi-status');
let uid,username,code,room,busy=false,unsub,connected=false,first=true,lastRestart;
const clone=x=>JSON.parse(JSON.stringify(x)),newPlayer=()=>({cash:10000,shares:[0,0,0,0,0,0]}),normalize=x=>x.trim().toUpperCase().replace(/[-\s]/g,''),roomRef=()=>ref(db,'rooms/'+code),stateRef=()=>ref(db,'rooms/'+code+'/state');
const message=t=>{status.textContent=t;el('multi-error').textContent=t};
const active=()=>connected&&!busy&&room?.state?.status==='playing'&&room.state.turn===uid;
const canRestart=()=>connected&&!busy&&room?.state?.status==='playing'&&!!room.state.players?.[uid];
const opening=s=>s?.status==='playing'&&s.phase==='roll'&&!s.dice;
const canTrade=()=>connected&&!busy&&!!room?.state?.players?.[uid]&&((opening(room.state)&&mode==='buy')||(active()&&room.state.phase==='roll'));
function gameName(r){const others=Object.entries(r.members||{}).filter(([id])=>id!==uid).map(([,p])=>p.name);return others.length?'Game with '+others.join(', '):'Waiting for players'}
async function showGames(){el('entry').hidden=true;el('lobby').hidden=true;el('my-games').hidden=false;const target=el('saved-games');target.textContent='Loading games…';const list=await loadGames(uid);const entries=await Promise.all(Object.keys(list).map(async c=>{try{const r=(await get(ref(db,'rooms/'+c))).val();if(!r?.members?.[uid])return null;return {c,r,meta:list[c]}}catch{return null}}));target.replaceChildren();for(const item of entries.filter(Boolean).sort((a,b)=>(b.r.members[uid].joined||0)-(a.r.members[uid].joined||0))){const {c,r,meta}=item;const row=document.createElement('div');row.className='saved-row';const open=document.createElement('button');open.textContent=meta.title||gameName(r);const detail=document.createElement('small');detail.textContent=new Date(r.members[r.host]?.joined||r.members[uid].joined).toLocaleDateString()+' · '+(r.state.status==='lobby'?'Lobby':r.state.turn===uid?'Your turn':'Waiting')+' · '+c.slice(-4);open.append(document.createElement('br'),detail);open.onclick=()=>{el('my-games').hidden=true;attach(c)};const rename=document.createElement('button');rename.textContent='Rename';rename.onclick=async()=>{
  const title=prompt('Game title (blank for automatic name)',meta.title||'');
  if(title===null)return;
  rename.disabled=true;
  try {
    await saveGameTitle(uid,c,title.trim().slice(0,80));
    await showGames();
  } catch(error) {
    message('Unable to rename game: '+error.message);
  } finally {
    rename.disabled=false;
  }
};row.append(open,rename);target.append(row)}if(!target.children.length)target.textContent='No accessible saved games on this device.'}
function advance(s){s.turn=s.order[(s.order.indexOf(s.turn)+1)%s.order.length];s.phase='roll';return s}
let migrating=false;
function finishLegacy(){if(migrating||!active()||room.state.phase!=='trade')return;migrating=true;act(()=>mutate(s=>{if(s.turn!==uid||s.phase!=='trade')return;return advance(s)})).finally(()=>{migrating=false})}

const randomCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),x=>x.toString(16).padStart(2,'0')).join('').toUpperCase();
const desktopChat = matchMedia('(min-width: 860px) and (hover: hover) and (pointer: fine)');
const chatToggle = el('chat-toggle');
let chatModule;

chatToggle?.addEventListener('click', async () => {
  if (!desktopChat.matches || room?.state?.status !== 'playing' || !room.state.players?.[uid]) return;
  chatModule ??= import('./room-chat.js');
  try {
    const chat = await chatModule;
    chatToggle.textContent = 'Chat';
    if (desktopChat.matches) chat.toggleRoomChat(code, uid, room.members[uid].name, desktopChat, room.state.order);
  } catch {
    chatModule = undefined;
    chatToggle.textContent = 'Retry chat';
  }
});

function render(){if(!room)return;const s=room.state;if(chatToggle)chatToggle.hidden=s.status!=='playing'||!s.players?.[uid];el('room-code').textContent=code;el('player-list').replaceChildren(...Object.entries(room.members||{}).map(([id,p])=>{const n=document.createElement('div');n.textContent=p.name+(id===room.host?' (Host)':'');return n}));el('start-game').hidden=room.host!==uid;el('start-game').disabled=busy||!connected||Object.keys(room.members||{}).length<2;
if(s.status!=='playing'){el('lobby').hidden=false;return}if(!s.players?.[uid]){message('Game already started without you.');return}
dialog.close();el('multi-bar').hidden=false;el('multi-players').replaceChildren(...s.order.map(id=>{const p=s.players[id],n=document.createElement('div');n.dataset.player=id;n.className='player-card'+(id===s.turn?' current':'');const name=document.createElement('b');name.textContent=room.members[id]?.name||'Player';const worth=document.createElement('span');worth.textContent=money(p.cash+p.shares.reduce((sum,v,i)=>sum+v*s.prices[i]/100,0));n.append(name,worth);return n}));
const restarted=!first&&s.restartVersion!==lastRestart;
lastRestart=s.restartVersion;
const changed=JSON.stringify(g.dice)!==JSON.stringify(s.dice||null);g={s:[...s.players[uid].shares],p:[...s.prices],c:s.players[uid].cash,dice:s.dice||null,lastBuy:s.players[uid].lastBuy||{}};if(restarted){mode='trade';resetTradeSelection();el('roll').parentElement.classList.remove('rolling')}
else if(mode!=='buy'&&f!==null)q=Math.min(q,g.s[f]);extra=0;refresh();if(changed&&!first&&s.dice){const a=el('roll').parentElement;a.classList.add('rolling');setTimeout(()=>a.classList.remove('rolling'),500)}first=false;renderVotes(s);if(restarted)hideShares();else if(!peek.hidden)showShares();const execute=document.querySelector('[data-act="execute"]');if(execute&&!canTrade())execute.disabled=true;message(!connected?'Disconnected — reconnecting…':opening(s)?(s.turn===uid?'Opening purchases — everyone can buy; roll when everyone is ready':'Opening purchases — buy your initial shares'):s.turn===uid?(s.phase==='roll'?'Your turn — buy, sell or trade, then roll':'Passing turn…'):(room.members[s.turn]?.name||'Player')+"'s turn");if(s.phase==='trade')queueMicrotask(finishLegacy);}
async function attach(c){code=c;history.replaceState(null,'',location.pathname+'?multi=room&code='+encodeURIComponent(c));if(unsub)unsub();el('entry').hidden=true;el('lobby').hidden=false;let saved=false;unsub=onValue(roomRef(),snap=>{
  const previous = room;
  room = snap.val();
  if(!room){updateTurnIndicator();message('Room not found');return}
  // Votes belong to the room, but do not change the board or the trade being edited.
  if (room.state.status === 'playing' && room.state.players?.[uid] &&
      previous?.state.version === room.state.version && !first) {
    renderVotes(room.state);
    if (!peek.hidden) showShares();
    return;
  }
  render();
  if(!saved){saved=true;rememberGame(uid,c).catch(e=>message('Game opened. My Games sync failed: '+e.message))}},e=>message('Unable to open room: '+e.message))}
async function connect(){
  const account = await requireAccount(name => {username = name});
  if (!account) return false;
  uid = account.uid;
  username = account.username;
  onValue(ref(db,'.info/connected'),s=>{connected=s.val()===true;render()});
  await migrateGames(uid).catch(e=>message('My Games sync failed: '+e.message));
  return true;
}
async function create(){code=randomCode();await set(roomRef(),{host:uid,members:{[uid]:{name:username,joined:Date.now()}},state:{status:'lobby',version:0}});await attach(code)}
async function join(){const c=normalize(el('join-code').value);if(!/^[A-F0-9]{16}$/.test(c))throw Error('Enter the full room code');code=c;try{const existing=await get(roomRef());if(existing.val()?.members?.[uid]){await attach(code);return}}catch{}await set(ref(db,'rooms/'+code+'/members/'+uid),{name:username,joined:Date.now()});await attach(code)}
async function act(fn){if(busy)return;busy=true;render();try{await fn()}catch(e){message(e.message||String(e));alert(e.message||String(e))}finally{busy=false;render()}}
async function mutate(fn){if(!connected)throw Error('Not connected');const version=room.state.version;const result=await runTransaction(stateRef(),s=>{if(!s||s.version!==version)return;const n=fn(clone(s));if(!n)return;n.version=version+1;return n},{applyLocally:false});if(!result.committed)throw Error('Game changed — try again')}
function initialState(state, order) {
  return {
    ...state,
    status: 'playing',
    setup: true,
    order,
    turn: order[0],
    phase: 'roll',
    prices: [100,100,100,100,100,100],
    players: Object.fromEntries(order.map(id=>[id,newPlayer()])),
    dice: null
  };
}

const voteDialog = el('game-vote');
const readyButton = el('game-ready');
const peek = el('share-peek');
const roundOf = state => state.restartVersion ?? 0;
const needsSetup = state => state.setup && opening(state);
const consent = id => room.consent?.[id];
const isReady = id => consent(id)?.ready === roundOf(room.state);
const canRoll = state => !needsSetup(state) || state.order.every(isReady);
const currentRequest = () => room.restartRequest?.round === roundOf(room.state) ? room.restartRequest : null;
const approved = (request,id) => request.by === id || consent(id)?.approval === request.id;
const shareVote = id => {
  const share = consent(id)?.share;
  return share?.round === roundOf(room.state) ? share.yes : undefined;
};
let finalizing = false;
let voting = false;
async function submitVote(write) {
  if (voting || !connected || busy) return;
  voting = true;
  renderVotes(room.state);
  try {
    await write();
  } catch (error) {
    alert(error.message);
  } finally {
    voting = false;
    renderVotes(room.state);
  }
}

async function finishRestart(request) {
  if (finalizing || !connected) return;
  finalizing = true;
  try {
    await runTransaction(stateRef(), state => {
      if (!state || roundOf(state) !== request.round || currentRequest()?.id !== request.id) return;
      const version = state.version + 1;
      return {...initialState(state,state.order), version, restartVersion:version, restartId:request.id};
    }, {applyLocally:false});
  } catch (error) {
    if (currentRequest()?.id === request.id) message(error.message);
  } finally {
    finalizing = false;
  }
}

function voteRef(field) {
  return ref(db,'rooms/'+code+'/consent/'+uid+'/'+field);
}
const requestRef = () => ref(db,'rooms/'+code+'/restartRequest');
window.restartOnlineGame = () => {
  if (!canRestart() || currentRequest()) return;
  const round = roundOf(room.state);
  const id = randomCode()+randomCode();
  submitVote(()=>runTransaction(requestRef(), previous =>
    previous?.round === round ? undefined : {by:uid,round,id}, {applyLocally:false}));
};

readyButton.onclick = () => {
  const round = roundOf(room.state);
  submitVote(()=>set(voteRef('ready'),round));
};

const desktop = matchMedia('(hover: hover) and (pointer: fine)');
const originalTitle = document.title;
const tabIcon = document.createElement('link');
tabIcon.rel = 'icon';
tabIcon.type = 'image/svg+xml';
function updateTurnIndicator() {
  const state = room?.state;
  const playing = desktop.matches && state?.status === 'playing' && state.players?.[uid];
  const myTurn = playing && connected && state.turn === uid && state.phase === 'roll' && canRoll(state);
  document.title = playing ? 'Stock Ticker' : originalTitle;
  if (!playing) {
    tabIcon.remove();
    return;
  }
  const icon = myTurn ? 'turn-icon.svg?v=56' : 'icon.svg';
  if (tabIcon.getAttribute('href') !== icon) tabIcon.href = icon;
  if (!tabIcon.isConnected) document.head.append(tabIcon);
}
desktop.addEventListener('change', updateTurnIndicator);
el('reset').textContent = 'New Game';

function renderVotes(state) {
  updateTurnIndicator();
  const request = currentRequest();
  const waiting = request && approved(request,uid);
  const askShare = state.setup && shareVote(uid) === undefined;
  const locked = voting || busy || !connected;
  el('roll').disabled = !active() || state.phase !== 'roll' || !canRoll(state);
  readyButton.hidden = !needsSetup(state) || canRoll(state);
  readyButton.disabled = locked || isReady(uid) || askShare;
  readyButton.textContent = (isReady(uid) ? 'Ready ✓' : 'Ready') +
    ' ('+state.order.filter(isReady).length+'/'+state.order.length+')';
  el('reset').disabled = locked || !canRestart() || !!request;
  if (!request && !askShare) {
    voteDialog.close();
    return;
  }
  const accept = el('vote-accept');
  const decline = el('vote-decline');
  el('vote-question').textContent = request
    ? (waiting ? 'Waiting for other players…' : 'Start new game?')
    : "View other players' shares?";
  accept.hidden = !!waiting;
  accept.textContent = request ? 'Confirm' : 'Yes';
  decline.textContent = request ? 'Cancel' : 'No';
  accept.disabled = decline.disabled = locked;
  const round = roundOf(state);
  const respond = yes => submitVote(() => {
    if (!request) return set(voteRef('share'),{round,yes});
    if (yes) return set(voteRef('approval'),request.id);
    return runTransaction(requestRef(), pending =>
      pending?.id === request.id ? null : undefined, {applyLocally:false});
  });
  accept.onclick = () => respond(true);
  decline.onclick = () => respond(false);
  voteDialog.oncancel = event => {
    event.preventDefault();
    if (!locked) respond(false);
  };
  if (!voteDialog.open) {
    hideShares();
    voteDialog.showModal();
  }
  if (request && state.order.every(id=>approved(request,id))) finishRestart(request);
}

let heldPlayer;
let holdTimer;
function hideShares() {
  clearTimeout(holdTimer);
  heldPlayer = null;
  peek.hidden = true;
}
function sharingAllowed() {
  return room.state.setup && room.state.order.every(id=>shareVote(id)===true);
}
function showShares() {
  if (!heldPlayer || !sharingAllowed()) return hideShares();
  const shares = room.state.players[heldPlayer].shares;
  peek.replaceChildren(...names.map((name,index)=>{
    const cell = document.createElement('div');
    const title = document.createElement('b');
    title.style.background = colors[index];
    title.textContent = name;
    cell.append(title,document.createTextNode(formatTradeAmount(shares[index])));
    return cell;
  }));
  peek.hidden = false;
}
el('multi-players').addEventListener('pointerdown',event=>{
  const card = event.target.closest('.player-card');
  if (!card || !event.isPrimary || event.button !== 0 || !sharingAllowed()) return;
  hideShares();
  heldPlayer = card.dataset.player;
  holdTimer = setTimeout(showShares,300);
});
for (const event of ['pointerup','pointercancel','blur','pagehide']) {
  window.addEventListener(event,hideShares);
}
document.addEventListener('visibilitychange',hideShares);
el('start-game').onclick=()=>act(()=>mutate(s=>{if(s.status!=='lobby'||room.host!==uid)return;const order=Object.keys(room.members).sort((a,b)=>room.members[a].joined-room.members[b].joined||a.localeCompare(b));if(order.length<2)return;return initialState(s,order)}));
el('room-copy').onclick=async()=>{const url=location.origin+location.pathname+'?multi=join&code='+code;try{await navigator.clipboard.writeText(url);el('room-copy').textContent='Copied!'}catch{prompt('Copy invitation link',url)}};
el('room-share').onclick=async()=>{const url=location.origin+location.pathname+'?multi=join&code='+code;try{if(navigator.share)await navigator.share({title:'Stock Ticker game',text:'Join my game: '+code,url});else el('room-copy').click()}catch{}};
window.multiTrade=()=>{if(!canTrade())return;const m=mode,from=f,to=t,qty=q,x=extra;if(!calc().valid)return;act(async()=>{await mutate(s=>{if(!(opening(s)&&m==='buy'&&s.players[uid])&&(s.turn!==uid||s.phase!=='roll'))return;const p=s.players[uid],sale=m==='buy'?0:qty*s.prices[from]/100,unit=m==='sell'?0:s.prices[to]*10;if(!Number.isSafeInteger(qty)||qty<=0||qty%1000||m!=='buy'&&qty>p.shares[from]||m==='trade'&&from===to)return;let n=m==='buy'?qty/1000:0;
if(m==='trade'){
  const low=Math.floor(sale/unit),max=Math.floor((sale+p.cash)/unit);
  n=low+Math.min(x,max-low);
}
const balance=round(p.cash+sale-n*unit);
if(!Number.isFinite(balance)||balance<0||m==='trade'&&n<=0)return;if(m!=='buy'){
  p.shares[from]-=qty;
  if(!p.shares[from]&&p.lastBuy)delete p.lastBuy[from];
}if(m!=='sell'){
  p.shares[to]+=n*1000;
  p.lastBuy??={};
  p.lastBuy[to]=s.prices[to];
}p.cash=balance;return s});if(mode===m&&f===from&&t===to)resetTradeSelection()})};
window.multiRoll=()=>{if(!active()||room.state.phase!=='roll')return;const dice=randomRoll();act(()=>mutate(s=>{if(s.turn!==uid||s.phase!=='roll'||!canRoll(s))return;const [i,a,n]=dice;s.dice=dice;if(a==='DIV'){if(s.prices[i]>=100)Object.values(s.players).forEach(p=>p.cash=round(p.cash+p.shares[i]*n/100))}else{const v=s.prices[i]+(a==='UP'?n:-n);if(v>=200){s.prices[i]=100;Object.values(s.players).forEach(p=>p.shares[i]*=2)}else if(v<=0){s.prices[i]=100;Object.values(s.players).forEach(p=>{p.shares[i]=0;if(p.lastBuy)delete p.lastBuy[i]})}else s.prices[i]=v}return advance(s)}))};
window.multiCanTrade=canTrade;
const params=new URLSearchParams(location.search),kind=params.get('multi');el('join-code').value=params.get('code')||'';el('join-code').hidden=kind!=='join';el('entry-submit').textContent=kind==='create'?'Create Game':'Join Game';if(!dialog.open)dialog.showModal();dialog.addEventListener('cancel',e=>e.preventDefault());el('entry-submit').disabled=true;
try{if(await connect()){el('entry-submit').disabled=false;el('entry-submit').onclick=()=>act(async()=>{if(kind==='create')await create();else if(kind==='join')await join();else await showGames()});if(kind==='resume'||kind==='games')await showGames();if(kind==='room'){const c=normalize(params.get('code')||'');if(!/^[A-F0-9]{16}$/.test(c))throw Error('Invalid room code');await attach(c)}}}catch(e){message('Unable to open multiplayer: '+e.message)}
