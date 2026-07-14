// ===========================================
// CONNECT WORDS - ENGINE V3 (MATCHED BUILD)
// ===========================================

import { getCurrentUser, requireLogin } from "../../script.js";

import {
    initGameChat,
    destroyGameChat
} from "../../gamechat.js";

console.log("GameChat module loaded");

import {
    db,
    ref,
    update,
    get,
    set,
    remove,
    onValue
} from "../../firebase.js";

// =====================
// PLAYER DATA
// =====================

const player={

    username:"Guest",

    hearts:2,

    cash:0,

    wins:0,

    winStreak:0

}

const bot = {
    hearts: 2
};

// =====================
// STATE
// =====================

const TURN_TIME = 20;

let timer = TURN_TIME;
let timerInterval = null;

let currentWord = "";
let usedWords = new Set();

let dictionary = new Set();
let wordMap = {};
let dictionaryLoaded = false;

let gameRunning = false;
let playerTurn = true;
let locked = false;
let rewardGiven = false;
let rematchStarting = false;

// ===========================================
// MULTIPLAYER STATE
// ===========================================

let multiplayer = false;

let searchingOnline = false;

let queueListener = null;

let myRole = "";

let currentMatchId = "";

let opponentName = "";

let stopMatchListener = null;

let onlineTimer = null;

let syncTimer = null;

let isMyTurn = false;

let onlineData = {

    host: "",

    guest: "",

    currentWord: "",

    turn: "",

    status: "",

    winner: "",

    hearts:{},

    usedWords:{},

    turnStarted:0

};

let onlineGameEnded = false;
let resultShown = false;


// =====================
// UI
// =====================

const el = {
    currentWord: document.getElementById("currentWord"),
    timer: document.getElementById("timer"),
    hearts: document.getElementById("heartCount"),
    cash: document.getElementById("cash"),
    input: document.getElementById("wordInput"),
    submit: document.getElementById("submitWord"),
    usedWords: document.getElementById("usedWords"),
    turnText: document.getElementById("turnText"),
    message: document.getElementById("gameMessage"),
    playerName: document.getElementById("playerName"),
    playerHearts: document.getElementById("playerHearts"),
    botHearts: document.getElementById("botHearts"),
    startBtn: document.getElementById("startBtn"),
    wins: document.getElementById("wins"),
    wordCount: document.getElementById("wordCount"),
    winStreak: document.getElementById("winStreak"),
    endGamePanel: document.getElementById("endGamePanel"),
    endTitle: document.getElementById("endTitle"),
    endReason: document.getElementById("endReason"),
    rematchBtn: document.getElementById("rematchBtn"),
    exitBtn: document.getElementById("exitBtn"),
    leaveBtn: document.getElementById("leaveBtn"),
    onlineBtn: document.getElementById("onlineBtn"),
    privateBtn: document.getElementById("privateBtn"),
    onlinePanel: document.getElementById("onlinePanel"),
    privateRoomPanel: document.getElementById("privateRoomPanel"),
    cancelSearchBtn: document.getElementById("cancelSearchBtn"),
    closeRoomBtn: document.getElementById("closeRoomBtn"),
    createRoomBtn: document.getElementById("createRoomBtn"),
    roomList: document.getElementById("roomList"),
    introScreen: document.getElementById("introScreen"),
    menuScreen: document.getElementById("menuScreen"),
    gameScreen: document.getElementById("gameScreen"),
    menuPlayerName: document.getElementById("menuPlayerName"),
    menuCoins: document.getElementById("menuCoins"),
    botBtn: document.getElementById("botBtn"),
    onlineBtn: document.getElementById("onlineBtn"),
    menuExitBtn: document.getElementById("menuExitBtn"),
    menuAvatar: document.getElementById("menuAvatar"),
    menuPlayerName: document.getElementById("menuPlayerName"),
    menuCoins: document.getElementById("menuCoins"),
    hostRoomPanel: document.getElementById("hostRoomPanel"),
    hostAvatar: document.getElementById("hostAvatar"),
    hostName: document.getElementById("hostName"),
    cancelRoomBtn: document.getElementById("cancelRoomBtn"),
    requestList: document.getElementById("requestList"),
};

// =====================
// MENU UPDATE
// =====================

function updateMenu(){

    if(el.menuPlayerName){

        el.menuPlayerName.textContent = player.username;

    }

    if(el.menuCoins){

        el.menuCoins.textContent = player.cash;

    }

}

// =====================
// START GAME BUTTON
// =====================

if(el.botBtn){

    el.botBtn.onclick = async()=>{

        el.menuScreen.style.display="none";

        el.gameScreen.style.display="block";

        await startGame();

    };

}

async function startGame() {

    if (gameRunning) return;


    await loadPlayer();

    console.log("Calling initGameChat");

    await initGameChat({
    gameId: "connectwords"
});

    console.log("Finished initGameChat");

    await loadDictionary();

    startRound();

    gameRunning = true;
}


// =====================
// PLAYER LOAD
// =====================

async function loadPlayer() {

    await requireLogin();

    const user = await getCurrentUser();

    if (!user) {

        player.username = "Guest";

        if (el.playerName) {
            el.playerName.textContent = "Guest";
        }

        return;
    }

    player.username = user.username;
    player.cash = user.coins || 0;
    
    const stats =
    user.stats?.connectWords || {};

player.wins =
    stats.wins || 0;

player.winStreak =
    stats.winStreak || 0;

    

    // ===== MENU =====

if (el.menuAvatar) {

    el.menuAvatar.src =
        user.avatar ||
        "https://placehold.co/80";

}

if (el.menuPlayerName) {

    el.menuPlayerName.textContent =
        player.username;

}

if (el.menuCoins) {

    el.menuCoins.textContent =
        player.cash;

}

    if (el.playerName) {
        el.playerName.textContent = player.username;
    }

    if (el.cash) {
        el.cash.textContent = player.cash;

        updateMenu();
    }

}


// =====================
// SAVE CASH
// =====================

async function savePlayerData() {

    await update(
    ref(db, "users/" + player.username),
    {
        coins: player.cash,
        "stats/connectWords/wins":
            player.wins,
        "stats/connectWords/winStreak":
            player.winStreak
        }
    );

}

// =====================
// DICTIONARY
// =====================

async function loadDictionary() {

    if(dictionaryLoaded){
        return;
    }

    const res = await fetch("words_alpha.txt");
    const text = await res.text();

    const words = text
        .split("\n")
        .map(w => w.trim().toUpperCase())
        .filter(w => w.length >= 3);

    dictionary = new Set(words);

    buildWordMap();

    dictionaryLoaded = true;
}

// =====================
// WORD MAP
// =====================

function buildWordMap() {

    wordMap = {};

    for (const w of dictionary) {

        const f = w[0];

        if (!wordMap[f]) wordMap[f] = [];

        wordMap[f].push(w);
    }
}

// =====================
// ROUND
// =====================

function startRound() {

    currentWord = randomStarter();

    usedWords.clear();
    usedWords.add(currentWord);

    player.hearts = 2;
    bot.hearts = 2;

    playerTurn = true;
    locked = false;

    updateUI();
    renderUsedWords();

    setTurn(true);
    startTimer();
    el.input.focus();
}

// =====================
// STARTER WORD
// =====================

function randomStarter() {

    const arr = [
        "APPLE","HOUSE","PLANET","FLOWER","BUTTON",
        "MUSIC","RIVER","FOREST","COMPUTER","MARKET"
    ];

    return arr[Math.floor(Math.random() * arr.length)];
}


// =====================
// TURN
// =====================

function setTurn(isPlayer) {

    playerTurn = isPlayer;

    el.input.disabled = !isPlayer;
    el.submit.disabled = !isPlayer;

    el.turnText.textContent = isPlayer ? "YOU" : "BOT";

    clearInterval(timerInterval); // 🔥 cực quan trọng
}

function switchTurn(isPlayer) {
    setTurn(isPlayer);
}

// =====================
// TIMER
// =====================

function startTimer() {

    clearInterval(timerInterval);

    timer = TURN_TIME;

    timerInterval = setInterval(() => {

        timer--;
        el.timer.textContent = timer;

        if (timer <= 0) {

            clearInterval(timerInterval);

            if (playerTurn) {
                loseHeart(() => botTurn());
            } else {
                botLoseHeart();
            }
        }

    }, 1000);
}

// =====================
// INPUT
// =====================

el.submit.onclick = submitWord;

async function submitWord() {

    if(multiplayer){

    return submitOnlineWord();

}

    if (!gameRunning || !playerTurn) return;

    const word = el.input.value.trim().toUpperCase();

    if (!dictionary.has(word)) return show("Invalid");
    if (usedWords.has(word)) return show("Used");

    if (currentWord && word[0] !== currentWord.slice(-1)) {
        return show("Wrong letter");
    }

    usedWords.add(word);
    currentWord = word;

    // +1 coins mỗi từ hợp lệ
    player.cash += 1;

    el.input.value = "";

    updateUI();
    renderUsedWords();
    await savePlayerData();

    clearInterval(timerInterval);   // 🔥 STOP TIMER
    setTurn(false);                 // 🔥 LOCK PLAYER

    setTimeout(() => {
        botTurn();                  // 🔥 FORCE BOT MOVE
    }, 600);
}

// =====================
// SUCCESS
// =====================

function success(word) {

    usedWords.add(word);
    currentWord = word;

    player.cash += 1;

    el.input.value = "";

    updateUI();
    renderUsedWords();

    switchTurn(false);

    setTimeout(botTurn, 500);
}

// =====================
// BOT
// =====================

function botTurn() {

    setTurn(false);

    const pool = wordMap[currentWord.slice(-1)] || [];
    const choices = pool.filter(w => !usedWords.has(w));

    if (!choices.length) return botLoseHeart();

    const word = choices[Math.floor(Math.random() * choices.length)];

    usedWords.add(word);
    currentWord = word;

    updateUI();
    renderUsedWords();

    setTurn(true);

    startTimer(); // 🔥 BOT XONG → RESET TIMER CHO PLAYER

    el.input.focus();
}

// =====================
// HEARTS
// =====================

function loseHeart(next) {

    player.hearts--;

    if (player.hearts <= 0) return gameOver();

    show("Time up!");

    setTimeout(() => {
        next(); // 🔥 botTurn
    }, 500);
}

function botLoseHeart() {

    bot.hearts--;

    if (bot.hearts <= 0) return win();

    setTurn(true);
    startTimer();
}

// =====================
// END
// =====================

function gameOver() {

    gameRunning = false;

    el.input.disabled = true;
    el.submit.disabled = true;

    show("Game Over");

    showEndPanel(
        "You Lost!",
        "You have no hearts remaining."
    );

}

// =====================
// WIN
// =====================

function win() {

    gameRunning = false;


    player.winStreak++;

    player.cash += 5; // +5 coins for winning

    updateUI();

    savePlayerData();

    showEndPanel(
        "Victory!",
        "The bot has no hearts remaining."
    );

}

// =====================
// UI
// =====================

function updateUI() {

    if(currentWord){

    const last =
        currentWord.slice(-1);

    const front =
        currentWord.slice(0,-1);

    el.currentWord.innerHTML =
        `${front}
        <span class="last-letter">
            ${last}
        </span>`;

}
    el.cash.textContent = player.cash;
    el.wordCount.textContent = usedWords.size;
    el.wins.textContent = player.wins;
    el.winStreak.textContent = player.winStreak;

    el.playerHearts.textContent =
    player.hearts <= 0
        ? "💀"
        : "❤️".repeat(player.hearts);

    el.botHearts.textContent =
    bot.hearts <= 0
        ? "💀"
        : "❤️".repeat(bot.hearts);

    if(multiplayer){

    document.getElementById("playerHeartName").textContent=player.username;

    document.getElementById("enemyHeartName").textContent=opponentName;

}else{

    document.getElementById("playerHeartName").textContent="Player";

    document.getElementById("enemyHeartName").textContent="Bot";

}
}

function renderUsedWords() {

    el.usedWords.innerHTML = "";

    const arr=[...usedWords];
    arr.forEach(w=>{
        const div = document.createElement("div");
        div.textContent = w;
        el.usedWords.appendChild(div);
    });
}

// =====================
// MESSAGE
// =====================

function show(t) {

    el.message.style.display = "block";
    el.message.textContent = t;

    clearTimeout(el.message.t);

    el.message.t = setTimeout(() => {
        el.message.style.display = "none";
    }, 1200);
}

// =====================
// LEAVE GAME
// =====================

async function leaveGame() {

    if(stopMatchListener){
    stopMatchListener();
    stopMatchListener = null;
}

    if(queueListener){
    queueListener();
    queueListener = null;
}
    searchingOnline = false;

    if (multiplayer && currentMatchId) {
    await remove(
        ref(
            db,
            "connectWordsMatches/" +
            currentMatchId
        )
    );
}

    await deleteMyRoom();

    clearInterval(timerInterval);

    gameRunning = false;

    destroyGameChat();

    location.href = "../../games.html";

}

el.leaveBtn.onclick = leaveGame;

// =====================
// REMATCH
// =====================

function rematch() {

    if(multiplayer){

        const rematch =
            onlineData.rematch || {};

        if(
            rematch[opponentName] &&
            !rematch[player.username]
        ){
            
            el.endTitle.textContent =
    "Rematch Request";

el.endReason.textContent =
    "Your opponent wants a rematch.";


            return acceptRematch();
        }

        return sendRematchRequest();
    }

    clearInterval(timerInterval);

    gameRunning = false;

    player.hearts = 2;
    bot.hearts = 2;

    playerTurn = true;

    timer = TURN_TIME;

    currentWord = "";

    usedWords.clear();

    el.input.value = "";

    el.endGamePanel.style.display = "none";

    startRound();

    gameRunning = true;
}

async function sendRematchRequest(){

    await update(
        ref(db,"connectWordsMatches/"+currentMatchId),
        {
            ["rematch/"+player.username]:true
        }
    );

    show("Waiting for opponent...");

    el.rematchBtn.textContent =
    "Request Sent";

el.rematchBtn.disabled = true;

el.rematchBtn.style.background =
    "#4a5568";

}

// =====================
// END GAME PANEL
// =====================

function showEndPanel(title, reason){

    clearInterval(timerInterval);

    gameRunning = false;

    el.input.disabled = true;
    el.submit.disabled = true;

    el.endTitle.textContent = title;
    el.endReason.textContent = reason;

    el.rematchBtn.textContent = "Rematch";
    el.rematchBtn.disabled = false;
    el.rematchBtn.style.background = "";

    el.endGamePanel.style.display = "flex";

}

// =====================
// ENTER TO SUBMIT
// =====================

if (el.input) {

    el.input.addEventListener("keydown", (event) => {

        if (event.key === "Enter") {

            event.preventDefault();

            if (!el.input.disabled) {
                submitWord();
            }

        }

    });

}

window.addEventListener("DOMContentLoaded", () => {

    if (el.leaveBtn) {
        el.leaveBtn.onclick = leaveGame;
    }

    if (el.rematchBtn) {
        el.rematchBtn.onclick = rematch;
    }

    if(el.exitBtn){

    el.exitBtn.onclick = async ()=>{

    const rematch =
        onlineData.rematch || {};

    if(
    multiplayer &&
    rematch[opponentName] &&
    !rematch[player.username]
){

    await update(
        ref(
            db,
            "connectWordsMatches/" +
            currentMatchId
        ),
        {
            ["rematch/" +
            player.username]:
                false
        }
    );

    multiplayer = false;

    el.endGamePanel.style.display =
        "none";

    el.gameScreen.style.display =
        "none";

    el.menuScreen.style.display =
        "flex";

    await remove(
    ref(
        db,
        "connectWordsMatches/" +
        currentMatchId +
        "/rematch"
    )
);

return;

        multiplayer = false;

        el.endGamePanel.style.display =
            "none";

        el.gameScreen.style.display =
            "none";

        el.menuScreen.style.display =
            "flex";

        return;
    }

    el.endGamePanel.style.display =
        "none";

    el.gameScreen.style.display =
        "none";

    el.menuScreen.style.display =
        "flex";
};

}

    if (el.menuExitBtn) {

    el.menuExitBtn.onclick = async () => {

    await deleteMyRoom();

    location.href="../../games.html";

        };

    }

});

window.addEventListener("DOMContentLoaded", async () => {

    await loadPlayer();

    await initGameChat({
    gameId: "connectwords"
});

    updateMenu();

    el.gameScreen.style.display = "none";

    setTimeout(() => {

        el.introScreen.classList.add("hide");

        setTimeout(() => {

            el.menuScreen.classList.add("show");

        }, 500);

    }, 1800);

});


// =====================
// ONLINE MENU
// =====================

if (el.onlineBtn) {

    el.onlineBtn.onclick = async () => {

    el.onlinePanel.style.display =
        "flex";

    await searchOnlineMatch();
};

}

if (el.cancelSearchBtn) {

    el.cancelSearchBtn.onclick =

async ()=>{

    const me =
        await getCurrentUser();

    await remove(
        ref(
            db,
            "connectWordsQueue/" +
            me.username
        )
    );

    searchingOnline = false;

    el.onlinePanel.style.display =
        "none";
};

}


// =====================
// SEARCH ONLINE MATCH
// =====================

async function searchOnlineMatch(){

    if(searchingOnline) return;

    searchingOnline = true;

    const me =
        await getCurrentUser();

        await remove(
    ref(
        db,
        "connectWordsMatches/" +
        me.username
    )
);

currentMatchId = "";
onlineData = {
    host: "",
    guest: "",
    currentWord: "",
    turn: "",
    status: "",
    winner: "",
    hearts: {},
    usedWords: {},
    turnStarted: 0
};

resultShown = false;
onlineGameEnded = false;
rewardGiven = false;

    const snap =
        await get(
            ref(
                db,
                "connectWordsQueue"
            )
        );

    if(
        snap.exists()
    ){

        const data =
            snap.val();

    let found = false;

        for(
            const username
            in data
        ){

            if (
    username !== me.username &&
    !found
) {

    const oldMatch = await get(
        ref(
            db,
            "connectWordsMatches/" + username
        )
    );

    if (
        oldMatch.exists() &&
        oldMatch.val().status === "playing"
    ) {
        continue;
    }

                currentMatchId =
                    username;

                await createOnlineMatch(
                    username,
                    me.username
                );
                found = true;

                await remove(
                    ref(
                        db,
                        "connectWordsQueue/" +
                        username
                    )
                );

                await startMultiplayer({
            owner: username,
            guest: me.username
        });

            listenMatch();

                await remove(
            ref(
            db,
            "connectWordsQueue/" +
            me.username
        )
    );

                el.onlinePanel.style.display =
                    "none";

                el.menuScreen.style.display =
                    "none";

                el.gameScreen.style.display =
                    "block";

                searchingOnline =
                    false;

                return;
            }
        }
    }

    await set(
        ref(
            db,
            "connectWordsQueue/" +
            me.username
        ),
        {
            createdAt: Date.now()
        }
    );

    listenQueueMatch();

}

function listenQueueMatch() {

    if (queueListener) {
        queueListener();
        queueListener = null;
    }

    queueListener = onValue(

        ref(
            db,
            "connectWordsMatches/" +
            player.username
        ),
        async snapshot => {

            if (!snapshot.exists()) return;

            const match = snapshot.val();

            currentMatchId = match.host;

            el.onlinePanel.style.display = "none";
            el.menuScreen.style.display = "none";
            el.gameScreen.style.display = "block";

            onlineGameEnded = false;
            resultShown = false;

            player.hearts = 2;
            bot.hearts = 2;

            usedWords.clear();
            currentWord = "";
            multiplayer = true;

    myRole =
    player.username === match.host
        ? "host"
        : "guest";

    opponentName =
    myRole === "host"
        ? match.guest
        : match.host;

    await loadDictionary();

    gameRunning = true;
    el.input.value = "";

            listenMatch();
        }
    );
}

// =====================
// PRIVATE ROOM MENU
// =====================

if (el.privateBtn) {

    el.privateBtn.onclick = () => {

        el.privateRoomPanel.style.display = "flex";

        loadRoomList();

    };

}

if (el.closeRoomBtn) {

    el.closeRoomBtn.onclick = () => {

        el.privateRoomPanel.style.display = "none";

    };

}

// =====================
// CREATE PRIVATE ROOM
// =====================

if (el.createRoomBtn) {

    el.createRoomBtn.onclick = createPrivateRoom;

}

let myRoom = null;
let roomListener = null;
let currentJoinedRoom = null;
let joinedRoomListener = null;
let myRoomListener = null;

async function createPrivateRoom() {

    const user = await getCurrentUser();

    if (!user) return;

    await update(
        ref(db, "connectWordsRooms/" + user.username),
        {

            owner: user.username,

            ownerAvatar: user.avatar || "",

            status: "waiting",

            createdAt: Date.now(),

            requests: {}

        }

    );

    el.privateRoomPanel.style.display = "none";

    el.hostRoomPanel.style.display = "flex";

    el.hostAvatar.src =
    user.avatar ||
    "../../images/default-avatar.png";

    el.hostName.textContent =
    user.username;

    myRoom = user.username;

    currentMatchId = user.username;

    listenRequests();

    loadRoomList();

    listenMyRoom();

}

// =====================
// LOAD ROOM LIST
// =====================

function loadRoomList() {

    onValue(
        ref(db, "connectWordsRooms"),

        snapshot => {

            if (!el.roomList) return;

            el.roomList.innerHTML = "";

            if (!snapshot.exists()) {

                el.roomList.innerHTML =
                    "No rooms available.";

                return;

            }

                snapshot.forEach(room => {

    const data = room.val();

    if (!data) return;

    if (data.status !== "waiting") {
        return;
    }

    if (data.owner === player.username) {
        return;
    }

    const div = document.createElement("div");

    div.className = "room-card";

    const requested =
    data.requests &&
    data.requests[player.username];

div.innerHTML = `
<div class="room-left">

    <img
        class="room-avatar"
        src="${
            data.ownerAvatar ||
            '../../images/default-avatar.png'
        }"
    >

    <div>

        <div class="room-name">
            ${data.owner}
        </div>

        <div class="room-status">
            Waiting for player...
        </div>

    </div>

</div>

<button class="join-btn">
    Join Room
</button>
`;

    const btn = div.querySelector(".join-btn");

    if(requested){

    btn.disabled = true;
    btn.style.background = "#3f4652";
    btn.style.cursor = "default";

}

btn.onclick = async () => {

    await joinRoom(data.owner);

    btn.textContent = "Join Request Sent";
    btn.disabled = true;
    btn.style.background = "#3f4652";
    btn.style.cursor = "default";
};

    el.roomList.appendChild(div);

            });

        }

    );

}

window.joinRoom = joinRoom;

async function joinRoom(owner){

    const room =
(
    await get(
        ref(
            db,
            "connectWordsRooms/" +
            owner
        )
    )
).val();

if(
    !room ||
    room.status !== "waiting"
){
    show("Room already started.");
    return;
}

    const me = await getCurrentUser();

    if(!me) return;

    await update(
        ref(db,`connectWordsRooms/${owner}/requests/${me.username}`),
        {
            username: me.username,
            avatar: me.avatar || "",
            status: "pending"
        }
    );

    currentJoinedRoom = owner;

    currentMatchId = owner;

    listenJoinedRoom();

    show("Join request sent!");

}

function listenJoinedRoom(){

    if(joinedRoomListener){
        joinedRoomListener();
        joinedRoomListener = null;
    }

    joinedRoomListener = onValue(
        ref(db, "connectWordsRooms/" + currentJoinedRoom),
        async snapshot => {

            if(!snapshot.exists()) return;

            const room = snapshot.val();

            if(room.status === "starting"){

                if(player.username === room.owner){
                    await remove(
                        ref(
                            db,
                            "connectWordsRooms/" +
                            room.owner
                        )
                    );
                }

                el.privateRoomPanel.style.display = "none";
                el.menuScreen.style.display = "none";
                el.gameScreen.style.display = "block";

                await startMultiplayer(room);
                listenMatch();
            }

        }
    );

}

async function deleteMyRoom() {

    if(!myRoom) return;

    await remove(
        ref(
            db,
            "connectWordsRooms/" + myRoom
        )
    );

    await remove(
        ref(
            db,
            "connectWordsMatches/" + myRoom
        )
    );

    myRoom = null;
}

if (el.cancelRoomBtn) {

    el.cancelRoomBtn.onclick = async () => {

        await deleteMyRoom();

        el.hostRoomPanel.style.display = "none";

        el.privateRoomPanel.style.display = "flex";

    };

}

window.addEventListener("beforeunload", () => {

    destroyGameChat();

    if (multiplayer && currentMatchId) {
        remove(
            ref(
                db,
                "connectWordsMatches/" +
                currentMatchId
            )
        );
    }

    deleteMyRoom();
});

function listenRequests(){

    onValue(
        ref(db,`connectWordsRooms/${myRoom}/requests`),
        snapshot=>{

            const box=document.getElementById("requestList");

            if(!box) return;

            box.innerHTML="";

            if(!snapshot.exists()){

                box.innerHTML="No requests.";

                return;

            }

            snapshot.forEach(player=>{

                const data=player.val();

                const div=document.createElement("div");

                div.className="request-card";

                div.innerHTML=`

<img src="${data.avatar}" class="request-avatar">

<div class="request-info">

<b>${data.username}</b>

</div>

<button onclick="acceptRequest('${data.username}')">

Accept

</button>

<button onclick="rejectRequest('${data.username}')">

Reject

</button>

`;

                box.appendChild(div);

            });

        }
    );

}

function listenMyRoom(){

    if(myRoomListener){
        myRoomListener();
        myRoomListener = null;
    }

    myRoomListener = onValue(
        ref(db, "connectWordsRooms/" + myRoom),
        async snapshot => {

            if(!snapshot.exists()) return;

            const room = snapshot.val();

            if(room.status === "starting"){

                el.hostRoomPanel.style.display = "none";
                el.menuScreen.style.display = "none";
                el.gameScreen.style.display = "block";

                await startMultiplayer(room);
                listenMatch();

                await remove(
                    ref(
                        db,
                        "connectWordsRooms/" + myRoom
                    )
                );
            }

        }
    );

}

window.acceptRequest = acceptRequest;
window.rejectRequest = rejectRequest;

// =====================
// ACCEPT REQUESTS
// =====================

async function acceptRequest(username){

    const roomSnap =
    await get(
        ref(
            db,
            "connectWordsRooms/" +
            myRoom
        )
    );

if(
    !roomSnap.exists()
) return;

const room =
    roomSnap.val();

if(
    room.status !== "waiting"
){
    return;
}

    await createOnlineMatch(
    myRoom,
    username
);

await update(
    ref(db,`connectWordsRooms/${myRoom}`),
    {
        guest: username,
        status:"starting"
    }
);

await remove(
    ref(
        db,
        `connectWordsRooms/${myRoom}/requests`
    )
);

    setTimeout(async ()=>{

        await remove(
            ref(db,`connectWordsRooms/${myRoom}/requests/${username}`)
        );

    },3000);

}



// =====================
// REJECT REQUESTS
// =====================
async function rejectRequest(username){

    await remove(
        ref(db,`connectWordsRooms/${myRoom}/requests/${username}`)
    );

}

// ===========================================
// MULTIPLAYER ENGINE
// ===========================================

async function createOnlineMatch(host, guest){

    await remove(
    ref(
        db,
        "connectWordsMatches/" +
        host
    )
);

    currentMatchId = host;

    const starter = randomStarter();

    await set(
        ref(db, "connectWordsMatches/" + host),
        {
            host,
            guest,
            currentWord: starter,
            usedWords: [starter],
            hearts: {
                [host]: 2,
                [guest]: 2
            },
            turn: host,
            status: "playing",
            winner: "",
            turnStarted: Date.now()
        }
    );
}

// ===========================================
// START MULTIPLAYER
// ===========================================

async function startMultiplayer(room){

    rewardGiven = false;

    resultShown = false;

    onlineGameEnded = false;

    multiplayer=true;

    currentMatchId = room.owner;

    myRole=

        player.username===room.owner

        ?"host"

        :"guest";

    opponentName=

        myRole==="host"

        ?room.guest

        :room.owner;

    await loadDictionary();

    gameRunning=true;

    el.input.value="";

    updateUI();
    renderUsedWords();

    clearInterval(onlineTimer);
    el.timer.textContent = TURN_TIME;

}

// ===========================================
// LISTEN MATCH
// ===========================================

function listenMatch(){

    if (stopMatchListener) {
    stopMatchListener();
    stopMatchListener = null;
}

    stopMatchListener =

    onValue(

        ref(db,"connectWordsMatches/"+currentMatchId),

        async snapshot => {

            if (!snapshot.exists()) {

    clearInterval(onlineTimer);

    multiplayer = false;
    gameRunning = false;
    onlineGameEnded = true;
    resultShown = true;

    el.input.disabled = true;
    el.submit.disabled = true;

    showEndPanel(
        "Opponent Left",
        opponentName + " left the match."
    );

    return;
}

            onlineData=snapshot.val();

            if (onlineData.status === "playing") {
    resultShown = false;
    onlineGameEnded = false;
    rewardGiven = false;
}

            const rematch=onlineData.rematch||{};


    if(
    rematch[opponentName] &&
    !rematch[player.username]
){

    el.rematchBtn.textContent =
    "Accept Rematch";

    el.exitBtn.textContent =
    "Back To Lobby";

}

else{

    el.rematchBtn.textContent =
        "Rematch";

    el.exitBtn.textContent =
        "Back To Lobby";
}

if (
    rematch[player.username] &&
    rematch[opponentName]
) {

    el.endGamePanel.style.display = "none";

    if (
        onlineData.status === "finished"
    ) {

        if (
            myRole === "host" &&
            !rematchStarting
        ) {
            rematchStarting = true;
            await restartOnlineMatch();
        }

        return;
    }
}

            if (onlineData.status === "finished") {
    clearInterval(onlineTimer);
    multiplayerResult();
    return;
}


            currentWord=

                onlineData.currentWord;

            usedWords=new Set(

            onlineData.usedWords||[]

            );

            if(!onlineData.hearts){
    return;
}

player.hearts =
    onlineData.hearts[player.username] ?? 2;

bot.hearts =
    onlineData.hearts[opponentName] ?? 2;

player.hearts =
    Math.max(player.hearts, 0);

bot.hearts =
    Math.max(bot.hearts, 0);

        if(
    onlineData.status === "finished"
){
    return;
}

            isMyTurn=

                onlineData.turn===player.username;

                playerTurn=isMyTurn;

    el.input.disabled=!isMyTurn;

    el.submit.disabled=!isMyTurn;

    el.turnText.textContent=

    isMyTurn

    ?`Your turn`

    :`${opponentName}'s turn`;

            updateUI();

            renderUsedWords();

            startOnlineTimer();

            el.input.focus();

        }

    );

}

// ===========================================
// ONLINE SUBMIT
// ===========================================

async function submitOnlineWord(){

    if(!isMyTurn) return;

    const word=

        el.input.value

        .trim()

        .toUpperCase();

    if(!dictionary.has(word)){

        show("Invalid");

        return;

    }

    if(usedWords.has(word)){

        show("Used");

        return;

    }

    if(

        currentWord &&

        word[0]!==currentWord.slice(-1)

    ){

        show("Wrong letter");

        return;

    }

    player.cash++;

    await savePlayerData();

    const next=

        opponentName;

    await update(

        ref(db,"connectWordsMatches/"+currentMatchId),

        {

            currentWord:word,

            usedWords:[
    ...onlineData.usedWords,
    word
],

            turn:next,

            turnStarted:Date.now()

        }

    );

    el.input.value="";

}

async function onlineTimeout(){

    if(!isMyTurn) return;

    clearInterval(onlineTimer);

    const myHearts =
        Math.max(
            onlineData.hearts[player.username] - 1,
            0
        );

    await update(
        ref(
            db,
            "connectWordsMatches/" +
            currentMatchId
        ),
        {
            ["hearts/" + player.username]:
                myHearts,

            turn:
                myHearts > 0
                    ? opponentName
                    : onlineData.turn,

            winner:
                myHearts <= 0
                    ? opponentName
                    : "",

            status:
                myHearts <= 0
                    ? "finished"
                    : "playing",

            turnStarted:
                Date.now()
        }
    );
}

function startOnlineTimer(){

    clearInterval(onlineTimer);

    onlineTimer=setInterval(()=>{

        if(!onlineData.turnStarted) return;

        const left=

            TURN_TIME-

            Math.floor(

                (Date.now()-onlineData.turnStarted)/1000

            );

        el.timer.textContent=Math.max(left,0);

        if(left<=0){

            clearInterval(onlineTimer);

            if(isMyTurn){

                onlineTimeout();

            }

        }

    },200);

}


async function onlineLoseHeart(){

    const hearts=

    Math.max(

    onlineData.hearts[player.username]-1,

    0

    );

    await update(

        ref(db,"connectWordsMatches/"+currentMatchId),

        {

            ["hearts/"+player.username]:hearts,

            turn:opponentName,

            turnStarted:Date.now()

        }

    );

}

async function finishOnlineGame(winner){

    if(onlineGameEnded) return;

    onlineGameEnded=true;

    await update(

        ref(

            db,

            "connectWordsMatches/"+currentMatchId

        ),

        {

            winner,

            status:"finished"

        }

    );

}

async function multiplayerResult(){

    if (
        resultShown ||
        onlineData.status !== "finished"
    ) {
        return;
    }

    resultShown = true;

    if (
    onlineData.winner === player.username
) {

    if (!rewardGiven) {
        rewardGiven = true;

        player.cash += 5;
        player.wins++;
        player.winStreak++;

        await savePlayerData();
    }

    updateUI();
    updateMenu();

    showEndPanel(
        "Victory!",
        "You defeated " + opponentName
    );
}


    else{

    player.winStreak = 0;

    await savePlayerData();

    updateUI();

    showEndPanel(
        "Defeat",
        opponentName +
        " won the match."
        );
    }

    await remove(
    ref(
        db,
        "connectWordsQueue/" +
        player.username
    )
);

if (myRoom) {
    await remove(
        ref(
            db,
            "connectWordsRooms/" +
            myRoom
        )
    );
    myRoom = null;
}

}


async function restartOnlineMatch() {

    clearInterval(onlineTimer);

    multiplayer = true;
    gameRunning = true;

    resultShown = false;
    onlineGameEnded = false;
    rewardGiven = false;

    playerTurn = false;
    isMyTurn = false;

    el.input.value = "";
    el.endGamePanel.style.display = "none";

    const starter = randomStarter();

    await update(
        ref(db, "connectWordsMatches/" + currentMatchId),
        {
            currentWord: starter,
            usedWords: [starter],
            hearts: {
                [onlineData.host]: 2,
                [onlineData.guest]: 2
            },
            turn: onlineData.host,
            winner: "",
            status: "playing",
            turnStarted: Date.now()
        }
    );

    await remove(
        ref(
            db,
            "connectWordsMatches/" +
            currentMatchId +
            "/rematch"
        )
    );

    rematchStarting = false;
}

async function acceptRematch(){

    await update(
        ref(
            db,
            "connectWordsMatches/" +
            currentMatchId
        ),
        {
            ["rematch/"+player.username]:
                true
        }
    );

    document.getElementById(
        "rematchRequestBox"
    ).style.display = "none";
}