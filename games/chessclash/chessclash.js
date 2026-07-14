//==================================================
//
// CHESS CLASH
// MAIN ENGINE
// VERSION 1.0 CLEAN
//
//==================================================


//==================================================
// IMPORTS
//==================================================

import { Chess } from "./chess.js";

import { db } from "../../firebase.js";

import {

    ref,
    get,
    set,
    update,
    push,
    remove,
    onValue,
    serverTimestamp

} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js";

import {

    requireLogin,
    getCurrentUser

} from "../../script.js";


//==================================================
// LOGIN
//==================================================

await requireLogin();

const player = await getCurrentUser();

if(!player){

    location.href="login.html";

    throw new Error("Player not found");

}


//==================================================
// GAME STATE
//==================================================

const GameState={

    LOBBY:"lobby",

    MATCHMAKING:"matchmaking",

    PLAYING:"playing",

    FINISHED:"finished"

};

let gameState=GameState.LOBBY;

let uiState="LOBBY";

let gameMode=null;

let currentRoom=null;

let playingAs="w";

let gameStarted=false;


//==================================================
// MULTIPLAYER
//==================================================

let matchmaking = false;

let roomId = null;

let roomRef = null;

let roomListener = null;

let opponent = null;

let isHost = false;

let waitingForOpponent = false;

let reconnecting = false;


//==================================================
// FIREBASE PATHS
//==================================================

const MATCHMAKING_PATH = "chessclash/matchmaking";

const ROOMS_PATH = "chessclash/rooms";


//==================================================
// CHESS
//==================================================

let chess = new Chess();

let boardFlipped=false;


//==================================================
// INPUT STATE
//==================================================

let selectedSquare=null;

let legalMoves=[];

let draggedFrom=null;

let animationRunning=false;

let botThinking=false;


//==================================================
// BOARD INFO
//==================================================

const FILES=[

"a","b","c","d",

"e","f","g","h"

];

const RANKS=[

8,7,6,5,

4,3,2,1

];


//==================================================
// DOM
//==================================================

const board=document.getElementById("board");

const moveHistory=document.getElementById("moveHistory");

const chatMessages=document.getElementById("chatMessages");

const whiteUsername=document.getElementById("whiteUsername");

const blackUsername=document.getElementById("blackUsername");

const whiteAvatar=document.getElementById("whiteAvatar");

const blackAvatar=document.getElementById("blackAvatar");

const whiteClock=document.getElementById("whiteClock");

const blackClock=document.getElementById("blackClock");

const gameStatus=document.getElementById("gameStatus");


//==================================================
// PLAYER DATA
//==================================================

const currentPlayer={

    username:player.username,

    avatar:player.avatar ||

    "https://placehold.co/100",

    coins:player.coins || 0,

    elo:player.elo || 800,

    selectedPieces:

    player.selectedPieces ||

    "classic"

};


//==================================================
// LOAD PLAYER
//==================================================

function loadPlayer(){

    whiteUsername.textContent=

    currentPlayer.username;

    whiteAvatar.src=

    currentPlayer.avatar;

    document.getElementById(

        "whiteElo"

    ).textContent=

    currentPlayer.elo;

}

loadPlayer();


//==================================================
// STATUS
//==================================================

function setStatus(text){

    gameStatus.textContent=text;

}

setStatus("Ready");


//==================================================
// DEBUG
//==================================================

console.log(

"%cChess Clash",

"color:#18C964;font-size:22px;font-weight:bold;"

);

console.log(currentPlayer);


//==================================================
// PIECES
//==================================================

function getPieceImage(color,type){

    return `pieces/${currentPlayer.selectedPieces}/${color}${type}.png`;

}


//==================================================
// LOADING
//==================================================

const loadingScreen=

document.getElementById(

"loadingScreen"

);

setTimeout(()=>{

    loadingScreen.style.opacity="0";

    loadingScreen.style.pointerEvents="none";

    setTimeout(()=>{

        loadingScreen.style.display="none";

    },500);

},500);


//==================================================
// START GAME
//==================================================

function startGame(mode){

    gameMode=mode;

    gameState=GameState.PLAYING;

    uiState="PLAYING";

    chess.reset();

    selectedSquare=null;

    legalMoves=[];

    animationRunning=false;

    botThinking=false;

    document.body.classList.add(

        "playing"

    );

    initBoardSystem();

    updateTurn();

    updateMoveHistory();

    setStatus("Playing");

}

//==================================================
// CREATE BOARD
//==================================================

function createBoard(){

    board.innerHTML="";

    const files = boardFlipped
        ? [...FILES].reverse()
        : FILES;

    const ranks = boardFlipped
        ? [...RANKS].reverse()
        : RANKS;

    for(const rank of ranks){

        for(const file of files){

            const square=document.createElement("div");

            square.className="square";

            const light=

                (FILES.indexOf(file)+
                 RANKS.indexOf(rank))

                %2===0;

            square.classList.add(

                light
                ? "light"
                : "dark"

            );

            square.dataset.square=file+rank;

            square.addEventListener(

                "click",

                onSquareClick

            );

            square.addEventListener(

                "dragover",

                onDragOver

            );

            square.addEventListener(

                "drop",

                onDrop

            );

            board.appendChild(square);

        }

    }

}


//==================================================
// GET SQUARE
//==================================================

function getSquare(square){

    return document.querySelector(

        `[data-square="${square}"]`

    );

}


//==================================================
// CLEAR EFFECTS
//==================================================

function clearHighlights(){

    document

    .querySelectorAll(".square")

    .forEach(square=>{

        square.classList.remove(

            "selected",

            "legal",

            "capture",

            "lastMove",

            "check"

        );

    });

}


//==================================================
// COORDINATES
//==================================================

function renderCoordinates(){

    document

    .querySelectorAll(".square")

    .forEach(square=>{

        square.classList.remove(

            "file",

            "rank"

        );

        square.removeAttribute(

            "data-file"

        );

        square.removeAttribute(

            "data-rank"

        );

    });

    FILES.forEach(file=>{

        const sq=getSquare(file+"1");

        if(!sq) return;

        sq.classList.add("file");

        sq.dataset.file=file;

    });

    RANKS.forEach(rank=>{

        const sq=getSquare("a"+rank);

        if(!sq) return;

        sq.classList.add("rank");

        sq.dataset.rank=rank;

    });

}


//==================================================
// RENDER PIECES
//==================================================

function renderPieces(){

    document

    .querySelectorAll(".piece")

    .forEach(piece=>piece.remove());

    const boardData=chess.board();

    for(

        let row=0;

        row<8;

        row++

    ){

        for(

            let col=0;

            col<8;

            col++

        ){

            const piece=

                boardData[row][col];

            if(!piece) continue;

            const squareName=

                FILES[col]+

                (8-row);

            const square=

                getSquare(squareName);

            if(!square) continue;

            const img=

                document.createElement("img");

            img.className="piece";

            img.src=

                getPieceImage(

                    piece.color,

                    piece.type

                );

            img.draggable=true;

            img.dataset.square=

                squareName;

            img.dataset.color=

                piece.color;

            img.dataset.type=

                piece.type;

            square.appendChild(img);

        }

    }

    bindPieceEvents();

}


//==================================================
// BIND EVENTS
//==================================================

function bindPieceEvents(){

    document

    .querySelectorAll(".piece")

    .forEach(piece=>{

        piece.addEventListener(

            "dragstart",

            onDragStart

        );

        piece.addEventListener(

            "dragend",

            onDragEnd

        );

    });

}


//==================================================
// INIT BOARD
//==================================================

function initBoardSystem(){

    createBoard();

    renderCoordinates();

    renderPieces();

}

//==================================================
// SELECT PIECE
//==================================================

function trySelectPiece(square){

    if(gameMode==="online"){

    if(chess.turn()!==playingAs){

        return;

    }

}

    clearHighlights();

    selectedSquare = null;

    legalMoves = [];

    if(gameMode==="online"){

}

    const piece = chess.get(square);

if(!piece)return;

if(piece.color!==playingAs){

    return;

}


if(gameMode==="online" && piece.color!==playingAs){

    return;

}

    selectedSquare = square;

    const squareElement = getSquare(square);

    if(squareElement){

        squareElement.classList.add("selected");

    }

    legalMoves = chess.moves({

        square,

        verbose:true

    });

    for(const move of legalMoves){

        const target = getSquare(move.to);

        if(!target) continue;

        if(move.captured){

            target.classList.add("capture");

        }
        else{

            target.classList.add("legal");

        }

    }

}



//==================================================
// CLICK
//==================================================

function onSquareClick(event){

    if(gameState !== GameState.PLAYING){

        return;

    }

    if(animationRunning){

        return;

    }

    if(botThinking){

        return;

    }

    const square = event.currentTarget.dataset.square;

    // Chưa chọn quân
    if(selectedSquare == null){

        trySelectPiece(square);

        return;

    }

    // Bấm lại quân đang chọn
    if(square === selectedSquare){

        clearHighlights();

        selectedSquare = null;

        legalMoves = [];

        return;

    }

    // Kiểm tra nước đi hợp lệ
    const move = legalMoves.find(

        m=>m.to===square

    );

    if(move){

        makeMove({

            from:move.from,

            to:move.to,

            promotion:move.promotion

        });

        return;

    }

    // Đổi sang quân khác
    trySelectPiece(square);

}



//==================================================
// MAKE MOVE
//==================================================

async function makeMove(move){

    if(gameMode === "online"){

    if(chess.turn() !== playingAs){
        return false;
    }

}

    if(gameState !== GameState.PLAYING){

        return false;

    }

    if(animationRunning){

        return false;

    }

    animationRunning = true;

    clearHighlights();

    selectedSquare = null;

    legalMoves = [];

    const result = chess.move({

        from:move.from,

        to:move.to,

        promotion:move.promotion || "q"

    });


if(result == null){

    animationRunning = false;
    return false;

}

await syncGameState({

    from: result.from,

    to: result.to,

    san: result.san,

    piece: result.piece,

    captured: result.captured || null,

    promotion: result.promotion || null

    });


    renderPieces();

    renderLastMove(result);

    updateTurn();

    updateGameState();

    updateMoveHistory();

    playMoveSound(result);

    animationRunning = false;

    // Nếu chơi với bot thì bot đi sau người chơi
    if(

        gameMode==="bot" &&

        gameState===GameState.PLAYING &&

        chess.turn()==="b"

    ){

        botThinking = true;

        setTimeout(()=>{

            botMove();

        },300);

    }

    return true;

}

//==================================================
// LAST MOVE
//==================================================

function renderLastMove(move){

    clearHighlights();

    const from=getSquare(move.from);

    const to=getSquare(move.to);

    if(from){

        from.classList.add("lastMove");

    }

    if(to){

        to.classList.add("lastMove");

    }

}


//==================================================
// TURN
//==================================================

function updateTurn(){

    const turn=chess.turn();

    document.getElementById(

        "turnText"

    ).textContent=

        turn==="w"

        ? "White to Move"

        : "Black to Move";

}


//==================================================
// FIND KING
//==================================================

function findKing(color){

    const boardData=chess.board();

    for(let row=0;row<8;row++){

        for(let col=0;col<8;col++){

            const piece=boardData[row][col];

            if(

                piece &&

                piece.type==="k" &&

                piece.color===color

            ){

                return FILES[col]+(8-row);

            }

        }

    }

    return null;

}


//==================================================
// GAME STATE
//==================================================

function updateGameState(){

    const king=findKing(

        chess.turn()

    );

    if(king && chess.inCheck()){

        getSquare(king)

        ?.classList.add("check");

    }

    if(chess.isCheckmate()){

        gameState=

        GameState.FINISHED;

        setStatus("Checkmate");

        const winner =
    chess.turn() === "w"
        ? "Black"
        : "White";

showResult(
    "Checkmate",
    winner + " Wins"
);

        return;

    }

    if(

        chess.isDraw() ||

        chess.isStalemate() ||

        chess.isThreefoldRepetition() ||

        chess.isInsufficientMaterial()

    ){

        gameState=

        GameState.FINISHED;

        setStatus("Draw");

        showDraw();

    }

}


//==================================================
// RESULT
//==================================================

function showResult(title, text){

    document.getElementById("resultTitle").textContent = title;

    document.getElementById("resultDescription").textContent = text;

    document.getElementById("resultWindow").classList.remove("hidden");

}


function showDraw(){

    document.getElementById(

        "resultTitle"

    ).textContent="Draw";

    document.getElementById(

        "resultDescription"

    ).textContent=

        "Game drawn";

    document.getElementById(

        "resultWindow"

    ).classList.remove("hidden");

}


//==================================================
// MOVE HISTORY
//==================================================

function updateMoveHistory(){

    moveHistory.innerHTML="";

    const history=

        chess.history();

    for(

        let i=0;

        i<history.length;

        i+=2

    ){

        const row=

            document.createElement(

                "div"

            );

        row.className="moveRow";

        const num=

            document.createElement(

                "div"

            );

        num.className="moveNumber";

        num.textContent=

            (i/2+1)+".";

        const white=

            document.createElement(

                "div"

            );

        white.className="moveWhite";

        white.textContent=

            history[i] || "";

        const black=

            document.createElement(

                "div"

            );

        black.className="moveBlack";

        black.textContent=

            history[i+1] || "";

        row.append(

            num,

            white,

            black

        );

        moveHistory.appendChild(

            row

        );

    }

    moveHistory.scrollTop=

        moveHistory.scrollHeight;

}


//==================================================
// BOT
//==================================================

function botMove(){

    botThinking = false;

    if(gameState !== GameState.PLAYING){

        return;

    }

    if(chess.turn() !== "b"){

        return;

    }

    const moves = chess.moves({

        verbose:true

    });

    if(moves.length === 0){

        return;

    }

    // Ưu tiên ăn quân nếu có
    const captures = moves.filter(move=>move.captured);

    let move;

    if(captures.length>0){

        move = captures[
            Math.floor(
                Math.random()*captures.length
            )
        ];

    }else{

        move = moves[
            Math.floor(
                Math.random()*moves.length
            )
        ];

    }

    makeMove({

        from:move.from,

        to:move.to,

        promotion:move.promotion || "q"

    });

}

//==================================================
// SOUND
//==================================================

const moveSound=document.getElementById("moveSound");

const captureSound=document.getElementById("captureSound");

const checkSound=document.getElementById("checkSound");

function playMoveSound(move){

    if(move.captured){

        captureSound.currentTime=0;

        captureSound.play().catch(()=>{});

        return;

    }

    if(chess.inCheck()){

        checkSound.currentTime=0;

        checkSound.play().catch(()=>{});

        return;

    }

    moveSound.currentTime=0;

    moveSound.play().catch(()=>{});

}

//==================================================
// DRAG
//==================================================

let draggedPiece=null;

function onDragStart(event){

    if(animationRunning){

        event.preventDefault();

        return;

    }

    const square=event.target.dataset.square;

    const piece=chess.get(square);

    if(!piece){

        event.preventDefault();

        return;

    }

    if(gameMode==="online"){

    if(chess.turn()!==playingAs){

        event.preventDefault();

        return;

    }

    if(piece.color!==playingAs){

        event.preventDefault();

        return;

    }

if(gameMode==="online"){

    if(chess.turn()!==playingAs){

        event.preventDefault();

        return;

    }

    if(piece.color!==playingAs){

        event.preventDefault();

        return;

    }

}else{

    if(piece.color!==chess.turn()){

        event.preventDefault();

        return;

        }

    }

}

    draggedPiece=event.target;

    draggedFrom=square;

    legalMoves=chess.moves({

        square,

        verbose:true

    });

    clearHighlights();

    for(const move of legalMoves){

        const sq=getSquare(move.to);

        if(!sq) continue;

        if(move.captured){

            sq.classList.add("capture");

        }else{

            sq.classList.add("legal");

        }

    }

}

function onDragEnd(){

    draggedPiece=null;

    draggedFrom=null;

    legalMoves=[];

    clearHighlights();

}

function onDragOver(event){

    event.preventDefault();

}

function onDrop(event){

    event.preventDefault();

    if(!draggedFrom){

        return;

    }

    const target=event.currentTarget.dataset.square;

    const move=legalMoves.find(

        m=>m.to===target

    );

    if(move){

        makeMove({

            from:move.from,

            to:move.to,

            promotion:move.promotion

        });

    }

}


//==================================================
// FIND MATCH
//==================================================

async function findMatch(){


    try{

        if(matchmaking){
            
            return;
        }

        matchmaking = true;
        

        gameState = GameState.MATCHMAKING;
        setStatus("Finding opponent...");
    document
        .getElementById("matchmakingWindow")
        .classList.remove("hidden");
        

        const queueRef = ref(
            db,
            `${MATCHMAKING_PATH}/${currentPlayer.username}`
        );

       

        await set(queueRef,{
            username:currentPlayer.username,
            avatar:currentPlayer.avatar,
            elo:currentPlayer.elo,
            timestamp:Date.now(),
            matched:false,
            roomId:null
        });

        

        waitingForOpponent = true;

        waitForRoom();


        searchForOpponent();


    }catch(err){

        alert("Lỗi:\n" + err);

    }

}

//==================================================
// SEARCH OPPONENT
//==================================================

async function searchForOpponent(){

    if(!matchmaking){

        return;

    }

    const snapshot = await get(

        ref(

            db,

            MATCHMAKING_PATH

        )

    );

    if(!snapshot.exists()){

        setTimeout(

            searchForOpponent,

            1000

        );

        return;

    }

    const players = snapshot.val();

    const usernames = Object.keys(players);

    if(usernames.length < 2){

        setTimeout(

            searchForOpponent,

            1000

        );

        return;

    }

    usernames.sort((a,b)=>{

        return players[a].timestamp -

               players[b].timestamp;

    });

    const first = usernames[0];

    const second = usernames[1];

    if(

        currentPlayer.username !== first &&

        currentPlayer.username !== second

    ){

        setTimeout(

            searchForOpponent,

            1000

        );

        return;

    }

   if(currentPlayer.username === first){

    await createRoom(

        players[first],

        players[second]

    );

    return;

}else{

    // Người thứ hai chỉ tiếp tục chờ host tạo room

    setTimeout(searchForOpponent,1000);

    }

}

//==================================================
// CREATE ROOM ID
//==================================================

function createRoomId(){

    return "room_" +

        Math.random()

        .toString(36)

        .substring(2,12);

}

//==================================================
// CREATE ROOM
//==================================================

async function createRoom(player1, player2) {

    if (roomId) return;

    waitingForOpponent = false;
    matchmaking = false;

    roomId = createRoomId();

    roomRef = ref(db, `${ROOMS_PATH}/${roomId}`);

    isHost = true;

    playingAs = "w";

    opponent = player2;

    const gameData = {

        fen: chess.fen(),

        turn: "w",

        status: "playing",

        winner: null,

        reason: null,

        lastMove: null,

        history: [],

        whiteTime: 600,

        blackTime: 600,

        drawOffer: null,

        rematch: {

            white: false,

            black: false

        }

    };

    await set(roomRef, {

        white: {

            username: player1.username,

            avatar: player1.avatar,

            elo: player1.elo

        },

        black: {

            username: player2.username,

            avatar: player2.avatar,

            elo: player2.elo

        },

        game: gameData,

        chat: {},

        createdAt: serverTimestamp()

    });

    await Promise.all([

        update(

            ref(db, `${MATCHMAKING_PATH}/${player1.username}`),

            {

                matched: true,

                roomId

            }

        ),

        update(

            ref(db, `${MATCHMAKING_PATH}/${player2.username}`),

            {

                matched: true,

                roomId

            }

        )

    ]);

    setTimeout(async () => {

        await remove(ref(db, `${MATCHMAKING_PATH}/${player1.username}`));

        await remove(ref(db, `${MATCHMAKING_PATH}/${player2.username}`));

    }, 1000);

    listenForRoom();

}

async function syncGameState(lastMove = null) {

    if (!roomRef) return;

    await update(roomRef, {

        "game/fen": chess.fen(),

        "game/turn": chess.turn(),

        "game/history": chess.history(),

        "game/lastMove": lastMove

    });

}

//==================================================
// WAIT ROOM
//==================================================

function waitForRoom(){

    const playerRef=ref(

        db,

        `${MATCHMAKING_PATH}/${currentPlayer.username}`

    );

    roomListener = onValue(playerRef, (snapshot) => {

    if(!snapshot.exists()){
        return;
    }

    const data = snapshot.val();

    if(data.matched && data.roomId){

        if(roomListener){
            roomListener();
            roomListener = null;
        }

        roomId = data.roomId;
        roomRef = ref(db, `${ROOMS_PATH}/${roomId}`);

        matchmaking = false;
        waitingForOpponent = false;

        listenForRoom();
    }

});

}

//==================================================
// ROOM LISTENER
//==================================================

function listenForRoom(){

    onValue(roomRef,(snapshot)=>{

        if(!snapshot.exists()){

            return;

        }

       const room = snapshot.val();

       if(room.game.status === "finished"){

    gameState = GameState.FINISHED;

    if(room.game.reason === "resign"){

        const winner =
            room.game.winner === "white"
                ? "White"
                : "Black";

        showResult(
            "Resigned",
            winner + " Wins"
        );

        return;
    }

}

currentRoom = room;


if(room.game){

    const localHistory = chess.history();
    const remoteHistory = room.game.history || [];

    if(JSON.stringify(localHistory) !== JSON.stringify(remoteHistory)){

        chess = new Chess();

        for(const san of remoteHistory){

            chess.move(san);

        }

        createBoard();
        renderCoordinates();
        renderPieces();
        updateMoveHistory();
        updateTurn();

    }

}


        currentRoom=room;

        playingAs =
    room.white.username === currentPlayer.username
        ? "w"
        : "b";

boardFlipped = (playingAs === "b");

        whiteUsername.textContent=

            room.white.username;

        blackUsername.textContent=

            room.black.username;

        whiteAvatar.src=

            room.white.avatar;

        blackAvatar.src=

            room.black.avatar;

        if(gameState!==GameState.PLAYING){

            document
    .getElementById("matchmakingWindow")
    .classList.add("hidden");

    gameMode="online";

    gameState=GameState.PLAYING;

    boardFlipped = (playingAs === "b");

    uiState="PLAYING";

    document.body.classList.add("playing");

    if(room.game && room.game.fen){

    chess.load(room.game.fen);

    renderPieces();
    updateMoveHistory();
    updateTurn();

}

playingAs =
room.white.username === currentPlayer.username
? "w"
: "b";

boardFlipped = (playingAs === "b");

initBoardSystem();

        }

    });

}

//==================================================
// BUTTONS
//==================================================

document
.getElementById("vsBotButton")
.addEventListener("click",()=>{

    startGame("bot");

});

document.getElementById("multiButton").addEventListener("click", () => {

    console.log("MULTI CLICK");


    findMatch();

});

//==================================================
// UI BUTTONS
//==================================================

document.getElementById("flipButton").onclick=()=>{

    boardFlipped=!boardFlipped;



};

document.getElementById("undoButton").onclick=()=>{

    if(gameMode!=="bot") return;

    if(chess.history().length===0) return;

    chess.undo();

    if(chess.history().length>0){

        chess.undo();

    }

    renderPieces();

    updateMoveHistory();

    updateTurn();

};

document.getElementById("drawButton").onclick=()=>{

    alert("Draw offer will be available in Multiplayer.");

};

document.getElementById("resignButton").onclick = async () => {

    if(!confirm("Resign this game?")) return;

    if(gameMode === "online"){

        await update(roomRef,{

            "game/status":"finished",

            "game/reason":"resign",

            "game/winner": playingAs === "w" ? "black" : "white"

        });

        return;

    }

    gameState = GameState.FINISHED;

    const winner =
        playingAs === "w"
            ? "Black"
            : "White";

    showResult(
        "Resigned",
        winner + " Wins"
    );

};

document.getElementById("exitButton").onclick=()=>{

    location.href="../../games.html";

};

document.getElementById("settingsButton").onclick=()=>{

    document

    .getElementById("settingsWindow")

    .classList.remove("hidden");

};

document.getElementById("shopButton").onclick=()=>{

    document

    .getElementById("shopWindow")

    .classList.remove("hidden");

};

document.getElementById("friendsButton").onclick=()=>{

    document

    .getElementById("friendsWindow")

    .classList.remove("hidden");

};

document.getElementById("playAgainButton").onclick=()=>{

    document

    .getElementById("resultWindow")

    .classList.add("hidden");

    startGame(gameMode);

};

document.getElementById("returnHomeButton").onclick=()=>{

    location.href="../../games.html";

};

document.getElementById("sendButton").onclick=()=>{

    const input=document.getElementById("chatInput");

    if(input.value.trim()==="") return;

    const div=document.createElement("div");

    div.textContent=currentPlayer.username+": "+input.value;

    chatMessages.appendChild(div);

    chatMessages.scrollTop=chatMessages.scrollHeight;

    input.value="";

};

document.getElementById("chatInput").addEventListener("keydown",e=>{

    if(e.key==="Enter"){

        document.getElementById("sendButton").click();

    }

});