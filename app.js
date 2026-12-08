"use strict";

const words = [
  "みかん", "りんご", "いちご", "ごはん", "おにぎり", "ぱん", "とんかつ", "みず", "おちゃ", "ぎゅうにゅう",
  "ほん", "かみ", "えんぴつ", "はさみ", "けしごむ", "のり", "ふでばこ", "いす", "つくえ", "えのぐ",
  "たつ", "すわる", "あるく", "はしる", "たべる", "のむ", "てをあらう", "あける", "しめる", "やすむ",
  "きく", "みる", "よむ", "かく", "うたう", "あそぶ", "ならぶ", "じゃんけん", "なわとび", "さんぽ",
  "うさぎ", "かめ", "かえる", "きんぎょ", "めだか", "あり", "せみ", "すずめ", "ぞう", "きりん",
];
const rows = ["わらやまはなたさかあ", "・り・みひにちしきい", "をるゆむふぬつすくう", "・れ・めへねてせけえ", "んろよもほのとそこお"];
const small = { ぁ: "あ", ぃ: "い", ぅ: "う", ぇ: "え", ぉ: "お", っ: "つ", ゃ: "や", ゅ: "ゆ", ょ: "よ" };
const base = (kana) => small[kana] ?? [...kana.normalize("NFD")][0];
const setSize = 30;
const $ = (id) => document.getElementById(id);
const keyboard = $("keyboard");
const answer = $("answer");
const keys = new Map();
const recording = $("recording");
let stopPlayback = null;
let order = [];
let question = 0;
let position = 0;
let letters = [];
let word = "";
let busy = false;
let drag = null;
let studyListening = false;
let upcomingArtwork = null;

function sample(size, count, random = Math.random) {
  const items = Array.from({ length: size }, (_, i) => i);
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(random() * (size - i));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items.slice(0, count);
}

function show(screen) {
  for (const name of ["study", "build", "finish"]) $(name).hidden = name !== screen;
  $("heading").textContent = { study: "ことばをしる", build: "ことばをつくる", finish: "ひらがなれんしゅう" }[screen];
  $("progress").textContent = screen === "finish" ? "" : `${question + 1} / ${setSize}`;
}

function loadArtwork(image, id) {
  const path = `assets/${String(id + 1).padStart(2, "0")}`;
  image.onerror = () => {
    image.onerror = null;
    image.src = `${path}.png`;
  };
  image.src = `${path}.webp`;
}

function showQuestion() {
  const id = order[question];
  word = words[id];
  letters = [...word];
  position = 0;
  busy = false;
  $("study-word").textContent = word;
  $("model").textContent = word;
  loadArtwork($("study-art"), id);
  loadArtwork($("build-art"), id);
  recording.src = `assets/voice-${String(id + 1).padStart(2, "0")}.wav`;
  recording.load();
  $("study-listen").disabled = false;
  $("build-listen").disabled = false;
  $("audio-error").hidden = true;
  $("continue").hidden = true;
  $("build-audio-error").hidden = true;
  $("build-continue").hidden = true;
  show("study");

  const nextId = order[question + 1];
  upcomingArtwork = nextId === undefined ? null : new Image();
  if (upcomingArtwork) {
    upcomingArtwork.fetchPriority = "low";
    loadArtwork(upcomingArtwork, nextId);
  }
}

function start() {
  order = sample(words.length, setSize);
  question = 0;
  showQuestion();
}

function playRecording() {
  stopPlayback?.();
  if (recording.readyState > 0 && recording.currentTime > 0) recording.currentTime = 0;
  return new Promise((resolve) => {
    const finish = (played) => {
      if (stopPlayback !== stop) return;
      stopPlayback = null;
      clearTimeout(timeout);
      recording.removeEventListener("ended", onEnded);
      recording.removeEventListener("error", stop);
      resolve(played);
    };
    const onEnded = () => finish(true);
    const stop = () => {
      if (stopPlayback !== stop) return;
      recording.pause();
      finish(false);
    };
    const timeout = setTimeout(stop, 8000);
    stopPlayback = stop;
    recording.addEventListener("ended", onEnded);
    recording.addEventListener("error", stop);
    // Call play during the tap or drop, while Safari still has user activation.
    try {
      recording.play().catch(stop);
    } catch {
      stop();
    }
  });
}

function updateKeys() {
  const remaining = new Map();
  for (const kana of letters.slice(position)) {
    const key = base(kana);
    if (!remaining.has(key)) remaining.set(key, kana);
  }
  for (const [kana, button] of keys) {
    const needed = remaining.get(kana);
    button.textContent = needed ?? kana;
    button.classList.toggle("lit", Boolean(needed));
    button.disabled = busy;
  }
}

function beginBuild() {
  answer.replaceChildren(...letters.map((_, index) => {
    const slot = document.createElement("span");
    slot.className = index === 0 ? "slot next" : "slot";
    return slot;
  }));
  updateKeys();
  show("build");
}

async function enter(kana) {
  if (busy || kana !== letters[position]) return;
  const slot = answer.children[position];
  slot.textContent = kana;
  slot.classList.remove("next", "ready");
  position++;
  if (position < letters.length) {
    answer.children[position].classList.add("next");
    updateKeys();
    return;
  }
  busy = true;
  updateKeys();
  await playCompletedWord();
}

function nextQuestion() {
  question++;
  if (question === order.length) show("finish");
  else showQuestion();
}

async function playCompletedWord() {
  $("build-listen").disabled = true;
  $("build-continue").hidden = true;
  $("build-audio-error").hidden = true;
  if (await playRecording()) {
    await new Promise((resolve) => setTimeout(resolve, 440));
    nextQuestion();
  } else {
    $("build-listen").disabled = false;
    $("build-audio-error").hidden = false;
    $("build-continue").hidden = false;
  }
}

function isNearSlot(slot, { clientX, clientY }) {
  const box = slot.getBoundingClientRect();
  const margin = Math.max(16, Math.min(30, box.width * 0.42));
  const dx = Math.max(box.left - clientX, clientX - box.right, 0);
  const dy = Math.max(box.top - clientY, clientY - box.bottom, 0);
  return Math.hypot(dx, dy) <= margin;
}

function moveDrag(event) {
  if (drag?.pointer !== event.pointerId) return;
  drag.ghost.style.left = `${event.clientX}px`;
  drag.ghost.style.top = `${event.clientY}px`;
  drag.slot.classList.toggle("ready", isNearSlot(drag.slot, event));
}

function keyAt(event) {
  const direct = event.target.closest(".key");
  if (direct) return direct;

  const reach = (parseFloat(getComputedStyle(keyboard).columnGap) || 0) / 2 + 1;
  let closest = null;
  let distance = Infinity;
  for (const key of keys.values()) {
    const box = key.getBoundingClientRect();
    const dx = Math.max(box.left - event.clientX, event.clientX - box.right, 0);
    const dy = Math.max(box.top - event.clientY, event.clientY - box.bottom, 0);
    const gap = Math.hypot(dx, dy);
    if (dx <= reach && dy <= reach && gap < distance) {
      closest = key;
      distance = gap;
    }
  }
  return closest;
}

function startDrag(event) {
  if (busy || drag || event.button !== 0 || !event.isPrimary) return;
  const button = keyAt(event);
  if (!button) return;
  event.preventDefault();
  const ghost = document.createElement("span");
  ghost.className = "drag-letter";
  ghost.textContent = button.textContent;
  document.body.append(ghost);
  const slot = answer.children[position];
  drag = { pointer: event.pointerId, ghost, slot };
  keyboard.setPointerCapture(event.pointerId);
  moveDrag(event);
}

function endDrag(event) {
  if (drag?.pointer !== event.pointerId) return;
  const { ghost, slot } = drag;
  ghost.remove();
  slot.classList.remove("ready");
  drag = null;
  if (event.type === "pointerup" && isNearSlot(slot, event)) enter(ghost.textContent);
}

for (const kana of rows.join("")) {
  if (kana === "・") {
    keyboard.append(document.createElement("span"));
    continue;
  }
  const button = document.createElement("button");
  button.type = "button";
  button.className = "key";
  button.textContent = kana;
  button.addEventListener("click", (event) => {
    if (event.detail === 0) enter(button.textContent);
  });
  keys.set(kana, button);
  keyboard.append(button);
}

keyboard.addEventListener("pointerdown", startDrag);
keyboard.addEventListener("pointermove", moveDrag);
for (const event of ["pointerup", "pointercancel", "lostpointercapture"]) keyboard.addEventListener(event, endDrag);
$("build").addEventListener("touchmove", (event) => {
  if (event.cancelable) event.preventDefault();
}, { passive: false });

async function listenToStudyWord() {
  if (studyListening || $("study").hidden) return;
  studyListening = true;
  const playback = playRecording();
  $("study-listen").disabled = true;
  $("audio-error").hidden = true;
  const played = await playback;
  studyListening = false;
  if (played) beginBuild();
  else {
    $("study-listen").disabled = false;
    $("audio-error").hidden = false;
    $("continue").hidden = false;
  }
}

const studyListen = $("study-listen");
studyListen.addEventListener("pointerup", (event) => {
  if (event.pointerType === "touch" && event.isPrimary) listenToStudyWord();
});
studyListen.addEventListener("click", listenToStudyWord);
$("continue").addEventListener("click", beginBuild);
$("build-continue").addEventListener("click", nextQuestion);
$("build-listen").addEventListener("click", async () => {
  if (busy) return playCompletedWord();
  $("build-listen").disabled = true;
  $("build-audio-error").hidden = true;
  const played = await playRecording();
  if (!busy) {
    $("build-listen").disabled = false;
    $("build-audio-error").hidden = played;
  }
});
$("restart").addEventListener("click", start);
start();
