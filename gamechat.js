import {
    db,
    ref,
    push,
    set,
    get,
    remove,
    onValue,
    query,
    limitToLast
} from "./firebase.js";

import {
    getCurrentUser
} from "./script.js";

console.log("gamechat.js loaded");

let gameId = "";

let me = null;

let wrapper = null;
let windowUI = null;
let messagesBox = null;
let input = null;
let sendBtn = null;
let toggleBtn = null;

let opened = false;

let messageListener = null;

let sending = false;

const MAX_MESSAGE = 10;

const SPAM_TIME = 800;

let lastSend = 0;

const DEFAULT_AVATAR =
    "https://placehold.co/48x48";

export async function initGameChat(options){

    console.log("Init GameChat");

    if(wrapper){
        return;
    }

    gameId = options.gameId;

    me = await getCurrentUser();

    buildUI();

    await loadMessages();

}

export function destroyGameChat(){

    if(messageListener){

        messageListener();

        messageListener = null;

    }

    if(wrapper){

        wrapper.remove();

        wrapper = null;

    }

}

function buildUI(){

    console.log("Build UI");

    wrapper = document.createElement("div");

    wrapper.id = "gamechat";

    wrapper.innerHTML = `

<div id="gamechatToggle">

💬

</div>

<div id="gamechatWindow">

<div id="gamechatHeader">

<div>

Game Chat

</div>

<div id="gamechatClose">

✕

</div>

</div>

<div id="gamechatMessages">

</div>

<div id="gamechatBottom">

<textarea

id="gamechatInput"

maxlength="200"

placeholder="Type message..."

></textarea>

<button

id="gamechatSend">

Send

</button>

</div>

</div>

`;

    if(!document.getElementById("gamechat-style")){

    const link=document.createElement("link");

    link.id="gamechat-style";

    link.rel="stylesheet";

    link.href="../../gamechat.css";

    document.head.appendChild(link);

}

    document.body.appendChild(wrapper);

    windowUI =
        document.getElementById(
            "gamechatWindow"
        );

    messagesBox =
        document.getElementById(
            "gamechatMessages"
        );

    input =
        document.getElementById(
            "gamechatInput"
        );

    sendBtn =
        document.getElementById(
            "gamechatSend"
        );

    toggleBtn =
        document.getElementById(
            "gamechatToggle"
        );

    toggleBtn.onclick = ()=>{

        opened = !opened;

        if(opened){

            windowUI.classList.add(
                "open"
            );

            input.focus();

        }else{

            windowUI.classList.remove(
                "open"
            );

        }

    };

    document
        .getElementById(
            "gamechatClose"
        )
        .onclick = ()=>{

        opened = false;

        windowUI.classList.remove(
            "open"
        );

    };

    sendBtn.onclick = sendMessage;

    input.addEventListener(

        "keydown",

        e=>{

            if(

                e.key==="Enter"

                &&

                !e.shiftKey

            ){

                e.preventDefault();

                sendMessage();

            }

            if(

                e.key==="Escape"

            ){

                opened=false;

                windowUI.classList.remove(
                    "open"
                );

            }

        }

    );

}

async function loadMessages(){

    const chatRef = query(

        ref(

            db,

            "gameChats/" +

            gameId +

            "/messages"

        ),

        limitToLast(MAX_MESSAGE)

    );

    messageListener = onValue(

        chatRef,

        snapshot=>{

            messagesBox.innerHTML="";

            if(

                !snapshot.exists()

            ){

                return;

            }

            const arr=[];

            snapshot.forEach(

                item=>{

                    arr.push({

                        id:item.key,

                        ...item.val()

                    });

                }

            );

            arr.sort(

                (a,b)=>

                a.time-b.time

            );

            for(

                const msg

                of arr

            ){

                addMessage(msg);

            }

            messagesBox.scrollTop=

                messagesBox.scrollHeight;

        }

    );

}

async function sendMessage(){

    if(sending){
        return;
    }

    const now = Date.now();

    if(now - lastSend < SPAM_TIME){
        return;
    }

    const text = input.value.trim();

    if(text.length===0){
        return;
    }

    if(!me){
        me = await getCurrentUser();
        if(!me){
            return;
        }
    }

    sending = true;

    lastSend = now;

    const chatPath =
        "gameChats/" +
        gameId +
        "/messages";

    await push(
        ref(db, chatPath),
        {
            username:
                me.username,

            avatar:
                me.avatar ||
                DEFAULT_AVATAR,

            message:
                text,

            time:
                Date.now()
        }
    );

    input.value="";

    sending=false;

    await trimMessages();

}

async function trimMessages(){

    const snap =
        await get(
            query(
                ref(
                    db,
                    "gameChats/" +
                    gameId +
                    "/messages"
                ),
                limitToLast(
                    MAX_MESSAGE+1
                )
            )
        );

    if(!snap.exists()){
        return;
    }

    const list=[];

    snap.forEach(child=>{

        list.push({
            id:child.key,
            ...child.val()
        });

    });

    if(
        list.length<=MAX_MESSAGE
    ){
        return;
    }

    list.sort(
        (a,b)=>
        a.time-b.time
    );

    while(
        list.length>
        MAX_MESSAGE
    ){

        const oldest =
            list.shift();

        await remove(
            ref(
                db,
                "gameChats/" +
                gameId +
                "/messages/" +
                oldest.id
            )
        );

    }

}

function addMessage(data){

    const row =
        document.createElement(
            "div"
        );

    row.className =
        "gamechat-message";

    const avatar =
        document.createElement(
            "img"
        );

    avatar.className =
        "gamechat-avatar";

    avatar.src =
        data.avatar ||
        DEFAULT_AVATAR;

    avatar.draggable=false;

    const body =
        document.createElement(
            "div"
        );

    body.className =
        "gamechat-body";

    const top =
        document.createElement(
            "div"
        );

    top.className =
        "gamechat-top";

    const name =
        document.createElement(
            "span"
        );

    name.className =
        "gamechat-name";

    name.textContent =
        data.username;

    const time =
        document.createElement(
            "span"
        );

    time.className =
        "gamechat-time";

    const d =
        new Date(data.time);

    time.textContent =
        d.toLocaleTimeString(
            [],
            {
                hour:"2-digit",
                minute:"2-digit"
            }
        );

    top.appendChild(name);

    top.appendChild(time);

    const bubble =
        document.createElement(
            "div"
        );

    bubble.className =
        "gamechat-bubble";

    bubble.textContent =
        data.message;

    body.appendChild(top);

    body.appendChild(bubble);

    row.appendChild(avatar);

    row.appendChild(body);

    messagesBox.appendChild(row);

}