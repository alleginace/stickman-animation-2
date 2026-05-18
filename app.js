/* ============================================================
   STICKMOTION AI — COMPLETE APPLICATION JAVASCRIPT
   Mobile-first AI Animated Stickman Video Generator
   ============================================================ */

'use strict';

// ============================================================
// GLOBAL STATE
// ============================================================
const State = {
  scenes: [],
  currentScene: 0,
  isPlaying: false,
  isGenerating: false,
  isExporting: false,
  totalDuration: 0,
  elapsedTime: 0,
  animFrameId: null,
  exportFrameId: null,
  mediaRecorder: null,
  audioChunks: [],
  characterCache: {},   // pose -> ImageBitmap
  backgroundCache: {},  // key -> ImageBitmap
  selectedVoice: null,
  settings: {},
  editingSceneIndex: -1,
  sceneAnimStates: [],
  playStartTime: 0,
  sceneTimings: [],     // cumulative start times
  lastRAF: 0,
};

// ============================================================
// CONSTANTS
// ============================================================
const POSES = ['idle','talking','walking','pointing','shocked','angry','sitting'];
const CANVAS_W = 1280;
const CANVAS_H = 720;
const CANVAS_ASPECT = CANVAS_W / CANVAS_H;

const BG_PRESETS = {
  cinematic: [
    'cinematic dark urban street at night, neon reflections, fog, dramatic shadows, hyperrealistic',
    'dark dramatic office interior, moody lighting, city view through window, cinematic',
    'space nebula black hole swirling cosmos dramatic lighting, sci-fi',
    'ancient ruins sunset dramatic sky epic landscape cinematic widescreen',
    'underground laboratory blue light equipment dramatic science fiction',
  ],
  neon: [
    'cyberpunk neon city street night rain reflections, purple blue neon signs',
    'neon lit arcade interior retro futuristic glowing signs vibrant',
    'futuristic rooftop neon skyline cityscape night purple blue',
    'holographic digital interface neon grid futuristic data visualization',
    'neon lit alley rain puddles reflections cyberpunk atmosphere',
  ],
  nature: [
    'epic mountain landscape golden hour dramatic sky panoramic',
    'deep ocean underwater coral reef dramatic lighting bioluminescent',
    'dense jungle waterfall morning light mist cinematic',
    'arctic tundra northern lights aurora borealis dramatic sky',
    'volcanic eruption lava dramatic night sky epic scale',
  ],
  minimal: [
    'clean modern white room minimal architecture soft lighting',
    'simple gradient background blue to purple smooth',
    'modern classroom bright clean whiteboard educational',
    'minimal stage spotlight dark background dramatic',
    'clean tech office glass walls modern minimalist',
  ],
};

const SCRIPT_TEMPLATES = {
  hook: [
    "What if I told you that {topic} could change everything you know?",
    "Most people have no idea how {topic} actually works. Until today.",
    "This is the untold story of {topic} — and it will blow your mind.",
    "In the next few minutes, you're going to learn the truth about {topic}.",
    "Scientists have been studying {topic} for decades. Here's what they found.",
  ],
  scene_intros: [
    "Let me take you back to the beginning.",
    "Here's where things get really interesting.",
    "Now pay close attention — this part is critical.",
    "But there's a dark side to all of this.",
    "The numbers tell a very different story.",
    "This is where most people get it completely wrong.",
    "Fast forward to today, and everything has changed.",
    "And this brings us to the most important point.",
    "Scientists were shocked by what they discovered next.",
  ],
  conclusions: [
    "So what does all this mean for you? The answer is simple.",
    "The truth is, {topic} affects every single one of us.",
    "Now you know the real story. What will you do with this information?",
    "This is just the beginning. The future of {topic} is going to be wild.",
  ],
};

// ============================================================
// DOM REFS
// ============================================================
const $ = id => document.getElementById(id);
const canvas = $('mainCanvas');
const ctx = canvas.getContext('2d');

// ============================================================
// INIT
// ============================================================
window.addEventListener('load', () => {
  initSplash();
  loadSettings();
  initVoices();
  initTabs();
  initEventListeners();
  initCanvas();
  gsap.registerPlugin(MotionPathPlugin);
});

function initSplash() {
  setTimeout(() => {
    $('splash').style.opacity = '0';
    $('splash').style.transition = 'opacity 0.5s ease';
    setTimeout(() => {
      $('splash').remove();
      $('app').classList.remove('hidden');
    }, 500);
  }, 2000);
}

function initCanvas() {
  ctx.fillStyle = '#050508';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#1a1a2e';
  ctx.font = 'bold 48px Syne, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#00f0ff22';
  ctx.fillText('StickMotion AI', CANVAS_W/2, CANVAS_H/2 - 20);
  ctx.font = '24px DM Sans, sans-serif';
  ctx.fillStyle = '#ffffff33';
  ctx.fillText('Enter a topic and press Generate', CANVAS_W/2, CANVAS_H/2 + 30);
}

// ============================================================
// SETTINGS
// ============================================================
function loadSettings() {
  try {
    const saved = localStorage.getItem('stickai_settings');
    if (saved) State.settings = JSON.parse(saved);
  } catch(e) {}
  if ($('geminiKey')) $('geminiKey').value = State.settings.geminiKey || '';
  if ($('openrouterKey')) $('openrouterKey').value = State.settings.openrouterKey || '';
  if ($('elevenKey')) $('elevenKey').value = State.settings.elevenKey || '';
}

function saveSettings() {
  State.settings.geminiKey = $('geminiKey').value.trim();
  State.settings.openrouterKey = $('openrouterKey').value.trim();
  State.settings.elevenKey = $('elevenKey').value.trim();
  State.settings.imageQuality = $('imageQuality').value;
  localStorage.setItem('stickai_settings', JSON.stringify(State.settings));
  toast('Settings saved!');
  $('settingsModal').classList.add('hidden');
}

// ============================================================
// VOICES
// ============================================================
function initVoices() {
  const populate = () => {
    const voices = speechSynthesis.getVoices();
    const container = $('voiceSelector');
    if (!voices.length) {
      container.innerHTML = '<div class="voice-loading">Browser TTS (default)</div>';
      return;
    }
    const useful = voices.filter(v =>
      v.lang.startsWith('en') || v.lang === ''
    ).slice(0, 12);
    container.innerHTML = '';
    useful.forEach((v, i) => {
      const btn = document.createElement('button');
      btn.className = 'voice-option' + (i === 0 ? ' selected' : '');
      btn.textContent = v.name.replace(/Microsoft |Google /, '').substring(0, 20);
      btn.dataset.index = i;
      btn.addEventListener('click', () => {
        document.querySelectorAll('.voice-option').forEach(b => b.classList.remove('selected'));
        btn.classList.add('selected');
        State.selectedVoice = v;
      });
      container.appendChild(btn);
    });
    if (useful.length) State.selectedVoice = useful[0];
  };
  if (speechSynthesis.getVoices().length) populate();
  else speechSynthesis.addEventListener('voiceschanged', populate);
}

// ============================================================
// TABS
// ============================================================
function initTabs() {
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));
      tab.classList.add('active');
      $('tab-' + tab.dataset.tab).classList.remove('hidden');
    });
  });
}

// ============================================================
// EVENT LISTENERS
// ============================================================
function initEventListeners() {
  $('generateBtn').addEventListener('click', startGeneration);
  $('settingsBtn').addEventListener('click', () => $('settingsModal').classList.remove('hidden'));
  $('closeSettings').addEventListener('click', () => $('settingsModal').classList.add('hidden'));
  $('saveSettings').addEventListener('click', saveSettings);
  $('playBtn').addEventListener('click', togglePlay);
  $('exportBtn').addEventListener('click', startExport);
  $('saveBtn').addEventListener('click', saveProject);
  $('loadBtn').addEventListener('click', loadProject);
  $('addSceneBtn').addEventListener('click', addBlankScene);
  $('closeSceneModal').addEventListener('click', () => $('sceneModal').classList.add('hidden'));
  $('saveSceneEdit').addEventListener('click', saveSceneEdit);
  $('regenScene').addEventListener('click', regenCurrentScene);

  $('voiceSpeed').addEventListener('input', e => {
    $('speedVal').textContent = parseFloat(e.target.value).toFixed(1) + 'x';
  });
  $('voicePitch').addEventListener('input', e => {
    $('pitchVal').textContent = parseFloat(e.target.value).toFixed(1);
  });

  document.querySelectorAll('.chip').forEach(chip => {
    chip.addEventListener('click', () => {
      $('topicInput').value = chip.dataset.topic;
    });
  });

  $('settingsModal').addEventListener('click', e => {
    if (e.target === $('settingsModal')) $('settingsModal').classList.add('hidden');
  });
  $('sceneModal').addEventListener('click', e => {
    if (e.target === $('sceneModal')) $('sceneModal').classList.add('hidden');
  });

  $('seekBar').addEventListener('click', onSeekBarClick);
}

// ============================================================
// MAIN GENERATION PIPELINE
// ============================================================
async function startGeneration() {
  const topic = $('topicInput').value.trim();
  if (!topic) { toast('Please enter a topic first!'); return; }
  if (State.isGenerating) return;

  State.isGenerating = true;
  State.scenes = [];
  State.characterCache = {};
  State.backgroundCache = {};

  $('generateBtn').disabled = true;
  $('progressPanel').classList.remove('hidden');
  resetProgressUI();

  // Switch to create tab if not there
  switchTab('create');

  try {
    // STAGE 1: SCRIPT
    setStage('stageScript', 'active');
    log('🤖 Generating script…');
    const numScenes = parseInt($('durationSelect').value) / 20;
    const script = await generateScript(topic, numScenes);
    setProgress('pScript', 100);
    setStage('stageScript', 'done', '✅');
    log('✅ Script ready: ' + script.scenes.length + ' scenes');

    // STAGE 2: ASSETS
    setStage('stageAssets', 'active');
    log('🎨 Generating assets…');
    const style = $('styleSelect').value;
    await generateAssets(script, style);
    setProgress('pAssets', 100);
    setStage('stageAssets', 'done', '✅');
    log('✅ Assets loaded');

    // STAGE 3: ANIMATION BUILD
    setStage('stageAnimate', 'active');
    log('🎬 Building animation…');
    buildAnimationStates(script);
    setProgress('pAnimate', 100);
    setStage('stageAnimate', 'done', '✅');
    log('✅ Animation ready');

    // STAGE 4: VOICE
    setStage('stageVoice', 'active');
    log('🎙 Preparing voiceover…');
    prepareVoiceover(script);
    setProgress('pVoice', 100);
    setStage('stageVoice', 'done', '✅');
    log('✅ Voiceover ready');

    State.scenes = script.scenes;
    computeSceneTimings();
    renderSceneList();
    renderSceneStrip();
    renderSceneToCanvas(0);

    // Switch to preview
    switchTab('preview');
    toast('🎉 Video ready! Press ▶ to preview');
  } catch(err) {
    console.error(err);
    toast('Error: ' + err.message);
    log('❌ Error: ' + err.message);
  }

  State.isGenerating = false;
  $('generateBtn').disabled = false;
}

// ============================================================
// SCRIPT GENERATION
// ============================================================
async function generateScript(topic, numScenes) {
  numScenes = Math.max(3, Math.min(9, Math.round(numScenes)));

  // Try Gemini first
  if (State.settings.geminiKey) {
    try {
      const result = await callGemini(topic, numScenes);
      if (result) return result;
    } catch(e) { log('⚠ Gemini failed, trying OpenRouter…'); }
  }

  // Try OpenRouter
  if (State.settings.openrouterKey) {
    try {
      const result = await callOpenRouter(topic, numScenes);
      if (result) return result;
    } catch(e) { log('⚠ OpenRouter failed, using templates…'); }
  }

  // Fallback: template system
  return generateTemplateScript(topic, numScenes);
}

async function callGemini(topic, numScenes) {
  const prompt = buildScriptPrompt(topic, numScenes);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${State.settings.geminiKey}`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.8, maxOutputTokens: 4000 }
    })
  });
  if (!resp.ok) throw new Error('Gemini API error: ' + resp.status);
  const data = await resp.json();
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('No content from Gemini');
  return parseScriptJSON(text, topic);
}

async function callOpenRouter(topic, numScenes) {
  const prompt = buildScriptPrompt(topic, numScenes);
  const resp = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${State.settings.openrouterKey}`,
      'HTTP-Referer': window.location.origin,
    },
    body: JSON.stringify({
      model: 'meta-llama/llama-3.1-8b-instruct:free',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 4000, temperature: 0.8,
    })
  });
  if (!resp.ok) throw new Error('OpenRouter API error: ' + resp.status);
  const data = await resp.json();
  const text = data.choices?.[0]?.message?.content;
  if (!text) throw new Error('No content from OpenRouter');
  return parseScriptJSON(text, topic);
}

function buildScriptPrompt(topic, numScenes) {
  return `You are a YouTube video script writer. Create a ${numScenes}-scene animated explainer video script about: "${topic}"

Return ONLY valid JSON, no markdown, no explanation. Structure:
{
  "title": "video title",
  "topic": "${topic}",
  "scenes": [
    {
      "id": 1,
      "title": "scene title",
      "narration": "30-50 words of engaging narration for this scene",
      "subtitle": "short subtitle text shown on screen (max 8 words)",
      "pose": "one of: idle|talking|walking|pointing|shocked|angry|sitting",
      "camera": "one of: static|zoom_in|zoom_out|pan_left|pan_right|shake",
      "background": "detailed background description for image generation, cinematic and specific",
      "animation": "one of: bounce|float|walk_across|zoom_appear|shake_fear",
      "duration": 8
    }
  ]
}

Requirements:
- First scene has a HOOK that grabs attention
- Use dramatic pose/camera choices
- Each scene narration is 30-50 words
- Make it fast-paced YouTube style
- Total ${numScenes} scenes`;
}

function parseScriptJSON(text, topic) {
  try {
    // Extract JSON from response
    let json = text;
    const match = text.match(/\{[\s\S]*\}/);
    if (match) json = match[0];
    const parsed = JSON.parse(json);
    if (parsed.scenes && parsed.scenes.length > 0) return parsed;
  } catch(e) {}
  return generateTemplateScript(topic, 6);
}

function generateTemplateScript(topic, numScenes) {
  const hook = randomFrom(SCRIPT_TEMPLATES.hook).replace('{topic}', topic);
  const topicShort = topic.length > 30 ? topic.substring(0, 30) + '…' : topic;
  const style = $('styleSelect').value;
  const bgs = BG_PRESETS[style] || BG_PRESETS.cinematic;

  const scenes = [];
  const poses = ['shocked', 'talking', 'pointing', 'walking', 'talking', 'pointing', 'idle', 'shocked', 'talking'];
  const cameras = ['zoom_in', 'static', 'pan_right', 'zoom_out', 'pan_left', 'zoom_in', 'shake', 'static', 'zoom_in'];
  const animations = ['zoom_appear', 'bounce', 'walk_across', 'float', 'bounce', 'zoom_appear', 'shake_fear', 'float', 'bounce'];

  const narrations = [
    hook,
    `Let me explain exactly what ${topicShort} means and why it matters to you right now. This is the part most people never get to hear.`,
    `The history of ${topicShort} goes back further than you think. Scientists and experts have been fascinated by this for decades.`,
    `Here's the shocking truth: ${topicShort} affects billions of people every single day without them even realizing it.`,
    `The data is absolutely staggering. When researchers first discovered the true scale of ${topicShort}, they couldn't believe their own findings.`,
    `But here's what nobody tells you. The real secret behind ${topicShort} has been hiding in plain sight this entire time.`,
    `Experts are divided on what this means for our future. Some say ${topicShort} will completely transform life as we know it.`,
    `The implications are enormous. Once you understand ${topicShort} at this level, you'll never see the world the same way again.`,
    `So here's the bottom line. ${topicShort} is one of the most important things you can understand in today's world. Share this with someone who needs to know.`,
  ];

  for (let i = 0; i < Math.min(numScenes, 9); i++) {
    scenes.push({
      id: i + 1,
      title: i === 0 ? 'The Hook' : `Scene ${i + 1}`,
      narration: narrations[i] || narrations[1],
      subtitle: i === 0 ? topicShort.toUpperCase() : `Part ${i}: ${topicShort}`,
      pose: poses[i],
      camera: cameras[i],
      background: bgs[i % bgs.length],
      animation: animations[i],
      duration: 8,
    });
  }

  return { title: `The Truth About ${topic}`, topic, scenes };
}

// ============================================================
// ASSET GENERATION
// ============================================================
async function generateAssets(script, style) {
  const totalSteps = POSES.length + script.scenes.length;
  let done = 0;

  const updateP = () => {
    setProgress('pAssets', Math.round((done / totalSteps) * 100));
  };

  // Generate character poses
  log('🧍 Generating character poses…');
  const charPromises = POSES.map(async (pose) => {
    try {
      const img = await generateCharacterPose(pose, style);
      State.characterCache[pose] = img;
      log(`✅ Pose: ${pose}`);
    } catch(e) {
      log(`⚠ Pose ${pose} failed, using fallback`);
      State.characterCache[pose] = null; // will use canvas-drawn fallback
    }
    done++;
    updateP();
  });

  // Generate backgrounds
  const bgPromises = script.scenes.map(async (scene, i) => {
    const key = scene.background.substring(0, 40);
    if (State.backgroundCache[key]) {
      done++;
      updateP();
      return;
    }
    try {
      const img = await generateBackground(scene.background, style);
      State.backgroundCache[key] = img;
      log(`✅ Background ${i+1}`);
    } catch(e) {
      log(`⚠ Background ${i+1} failed, using gradient`);
      State.backgroundCache[key] = null;
    }
    done++;
    updateP();
  });

  // Run in parallel with concurrency limit
  await Promise.allSettled([...charPromises, ...bgPromises]);
}

async function generateCharacterPose(pose, style) {
  const poseDescriptions = {
    idle:     'standing upright relaxed arms at sides',
    talking:  'gesturing with one hand while speaking mouth open',
    walking:  'mid-stride walking pose legs apart arm swinging',
    pointing: 'arm extended pointing finger dramatic pose',
    shocked:  'hands raised mouth open wide eyes wide shocked expression',
    angry:    'fists clenched leaning forward angry expression',
    sitting:  'sitting on chair leaning forward engaged',
  };

  const styleDesc = {
    cinematic: 'dark dramatic lighting',
    neon: 'neon colored lighting cyberpunk',
    nature: 'natural warm lighting',
    minimal: 'clean white background minimal',
  }[style] || 'dramatic lighting';

  const prompt = encodeURIComponent(
    `animated cartoon stickman character ${poseDescriptions[pose]}, ${styleDesc}, ` +
    `transparent background, full body, clean lines, smooth style, high quality, ` +
    `simple stick figure with round head, thick outlines, 2D animation style`
  );

  const width = 256; const height = 512;
  const seed = pose.charCodeAt(0) + 1000;
  const url = `https://image.pollinations.ai/prompt/${prompt}?width=${width}&height=${height}&seed=${seed}&nologo=true&enhance=false`;

  return loadImage(url, 8000);
}

async function generateBackground(description, style) {
  const styleEnhance = {
    cinematic: 'cinematic lighting, dramatic, widescreen, 16:9, photorealistic',
    neon: 'neon lights, cyberpunk, vibrant colors, night scene',
    nature: 'epic natural landscape, golden hour, beautiful',
    minimal: 'clean modern, soft shadows, minimalist',
  }[style] || 'cinematic';

  const prompt = encodeURIComponent(
    `${description}, ${styleEnhance}, no people, background scene, widescreen landscape`
  );

  const seed = hashString(description) % 99999;
  const url = `https://image.pollinations.ai/prompt/${prompt}?width=1280&height=720&seed=${seed}&nologo=true`;

  return loadImage(url, 15000);
}

function loadImage(url, timeout = 10000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Image timeout')), timeout);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => { clearTimeout(timer); resolve(img); };
    img.onerror = () => { clearTimeout(timer); reject(new Error('Image load error')); };
    img.src = url;
  });
}

function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = ((hash << 5) - hash) + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

// ============================================================
// ANIMATION STATE BUILDER
// ============================================================
function buildAnimationStates(script) {
  State.sceneAnimStates = script.scenes.map((scene, i) => ({
    sceneIndex: i,
    charX: CANVAS_W * 0.35,
    charY: CANVAS_H * 0.55,
    charScale: 1,
    charOpacity: 1,
    cameraX: 0,
    cameraY: 0,
    cameraZoom: 1,
    bgParallax: 0,
    blinkTimer: 0,
    mouthOpen: false,
    mouthTimer: 0,
    walkCycle: 0,
    shakeX: 0,
    shakeY: 0,
    elapsed: 0,
    transitionAlpha: 0,
    subtitleAlpha: 0,
  }));
}

// ============================================================
// VOICEOVER SYSTEM
// ============================================================
function prepareVoiceover(script) {
  // Pre-process: store utterances for each scene
  script.scenes.forEach((scene, i) => {
    scene._utterance = null; // will be created on play
  });
}

let currentUtterance = null;

function speakScene(scene, onDone) {
  if (window.speechSynthesis) {
    speechSynthesis.cancel();
    const utt = new SpeechSynthesisUtterance(scene.narration);
    if (State.selectedVoice) utt.voice = State.selectedVoice;
    utt.rate = parseFloat($('voiceSpeed').value);
    utt.pitch = parseFloat($('voicePitch').value);
    utt.volume = 1;
    utt.onend = onDone;
    utt.onerror = onDone;
    currentUtterance = utt;
    speechSynthesis.speak(utt);
  } else {
    setTimeout(onDone, scene.duration * 1000);
  }
}

function stopVoice() {
  if (window.speechSynthesis) speechSynthesis.cancel();
  currentUtterance = null;
}

// ============================================================
// CANVAS RENDERING ENGINE
// ============================================================
function renderSceneToCanvas(sceneIdx, animState, t) {
  if (!State.scenes.length) return;
  const scene = State.scenes[sceneIdx];
  if (!scene) return;

  const anim = animState || { cameraX: 0, cameraY: 0, cameraZoom: 1, bgParallax: 0, charX: CANVAS_W*0.35, charY: CANVAS_H*0.55, charScale: 1, charOpacity: 1, shakeX: 0, shakeY: 0, walkCycle: 0, mouthOpen: false, blinkTimer: 0, elapsed: t || 0, transitionAlpha: 0, subtitleAlpha: 1 };
  const tt = t || 0;

  ctx.save();

  // Shake effect
  const sx = anim.shakeX || 0;
  const sy = anim.shakeY || 0;
  ctx.translate(sx, sy);

  // Camera transform
  const zoom = anim.cameraZoom || 1;
  const cx = (CANVAS_W / 2) + (anim.cameraX || 0);
  const cy = (CANVAS_H / 2) + (anim.cameraY || 0);
  ctx.translate(cx, cy);
  ctx.scale(zoom, zoom);
  ctx.translate(-CANVAS_W / 2, -CANVAS_H / 2);

  // === BACKGROUND ===
  const bgKey = scene.background.substring(0, 40);
  const bgImg = State.backgroundCache[bgKey];
  const parallax = (anim.bgParallax || 0);

  if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
    const scale = Math.max(CANVAS_W / bgImg.naturalWidth, CANVAS_H / bgImg.naturalHeight);
    const sw = bgImg.naturalWidth * scale;
    const sh = bgImg.naturalHeight * scale;
    const ox = (CANVAS_W - sw) / 2 + parallax;
    const oy = (CANVAS_H - sh) / 2;
    ctx.drawImage(bgImg, ox, oy, sw, sh);
  } else {
    drawGradientBackground(ctx, scene, sceneIdx);
  }

  // === GROUND LINE ===
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.fillRect(0, CANVAS_H * 0.78, CANVAS_W, CANVAS_H * 0.22);

  // === CHARACTER ===
  const charImg = State.characterCache[scene.pose];
  const cx2 = anim.charX || CANVAS_W * 0.35;
  const cy2 = anim.charY || CANVAS_H * 0.55;
  const cs = (anim.charScale || 1);

  ctx.globalAlpha = anim.charOpacity !== undefined ? anim.charOpacity : 1;

  if (charImg && charImg.complete && charImg.naturalWidth > 0) {
    const charH = CANVAS_H * 0.55 * cs;
    const charW = charH * (charImg.naturalWidth / charImg.naturalHeight);
    ctx.save();
    // Walking bob
    const bob = scene.pose === 'walking' ? Math.sin(anim.walkCycle * 0.3) * 6 : 0;
    ctx.translate(cx2, cy2 + bob);
    ctx.drawImage(charImg, -charW / 2, -charH, charW, charH);
    // Shadow
    ctx.globalAlpha = 0.2;
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.ellipse(0, 10, charW * 0.35, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    drawFallbackStickman(ctx, scene.pose, cx2, cy2, cs, anim);
  }

  ctx.globalAlpha = 1;
  ctx.restore();

  // === SUBTITLE / TEXT OVERLAY (outside camera transform) ===
  drawSubtitleBar(ctx, scene, anim);

  // === VIGNETTE ===
  drawVignette(ctx);

  // === SCENE TRANSITION ===
  if (anim.transitionAlpha > 0) {
    ctx.fillStyle = `rgba(0,0,0,${anim.transitionAlpha})`;
    ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  }
}

function drawGradientBackground(ctx, scene, idx) {
  const gradients = [
    ['#0a0015','#1a0030'],
    ['#000815','#001830'],
    ['#0f0a00','#2a1a00'],
    ['#050510','#0f0f25'],
    ['#001500','#002a00'],
  ];
  const [c1, c2] = gradients[idx % gradients.length];
  const grad = ctx.createLinearGradient(0, 0, CANVAS_W, CANVAS_H);
  grad.addColorStop(0, c1);
  grad.addColorStop(1, c2);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  // Stars for space-like scenes
  ctx.fillStyle = 'rgba(255,255,255,0.6)';
  const seed = idx * 7919;
  for (let i = 0; i < 80; i++) {
    const sx = pseudoRand(seed + i * 3) * CANVAS_W;
    const sy = pseudoRand(seed + i * 7) * CANVAS_H * 0.7;
    const sr = pseudoRand(seed + i * 11) * 2;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fill();
  }
}

function pseudoRand(seed) {
  const x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

function drawVignette(ctx) {
  const grad = ctx.createRadialGradient(
    CANVAS_W/2, CANVAS_H/2, CANVAS_H * 0.25,
    CANVAS_W/2, CANVAS_H/2, CANVAS_H * 0.85
  );
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.55)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
}

function drawSubtitleBar(ctx, scene, anim) {
  const alpha = anim.subtitleAlpha !== undefined ? anim.subtitleAlpha : 1;
  if (alpha <= 0) return;
  const subtitle = scene.subtitle || scene.title || '';
  if (!subtitle) return;

  ctx.save();
  ctx.globalAlpha = alpha;

  const y = CANVAS_H * 0.84;
  const fontSize = Math.max(24, CANVAS_H * 0.038);
  ctx.font = `bold ${fontSize}px Syne, sans-serif`;
  const metrics = ctx.measureText(subtitle);
  const tw = metrics.width;
  const pad = 24;
  const bh = fontSize + pad;

  // Background pill
  ctx.fillStyle = 'rgba(0,0,0,0.7)';
  roundRect(ctx, CANVAS_W/2 - tw/2 - pad, y - bh*0.7, tw + pad*2, bh, 8);
  ctx.fill();

  // Text
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(subtitle, CANVAS_W/2, y);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

// ============================================================
// FALLBACK STICKMAN RENDERER (Canvas-drawn, animated)
// ============================================================
function drawFallbackStickman(ctx, pose, x, y, scale, anim) {
  const s = scale * (CANVAS_H / 720) * 0.85;
  const headR = 40 * s;
  const bodyLen = 110 * s;
  const legLen = 90 * s;
  const armLen = 80 * s;
  const t = anim.elapsed || 0;
  const walkCycle = anim.walkCycle || 0;

  ctx.save();
  ctx.translate(x, y);

  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(0, 15 * s, headR * 1.2, headR * 0.3, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#00f0ff';
  ctx.lineWidth = 4 * s;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Glow
  ctx.shadowColor = '#00f0ff';
  ctx.shadowBlur = 8 * s;

  const headTop = -bodyLen - headR * 2;
  const neckY = -bodyLen - headR * 0.1;
  const hipY = 0;
  const waistY = -bodyLen * 0.5;

  // === HEAD ===
  // Blink
  const blinkOpen = (anim.blinkTimer || 0) % 90 > 3;
  ctx.beginPath();
  ctx.arc(0, headTop - headR * 0.5, headR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(0,240,255,0.08)';
  ctx.fill();

  // Eyes
  ctx.fillStyle = '#00f0ff';
  ctx.shadowBlur = 4;
  if (blinkOpen) {
    ctx.beginPath(); ctx.arc(-headR * 0.32, headTop - headR * 0.6, 5 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(headR * 0.32, headTop - headR * 0.6, 5 * s, 0, Math.PI * 2); ctx.fill();
  } else {
    ctx.lineWidth = 2 * s;
    ctx.beginPath(); ctx.moveTo(-headR * 0.45, headTop - headR * 0.6); ctx.lineTo(-headR * 0.18, headTop - headR * 0.6); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(headR * 0.18, headTop - headR * 0.6); ctx.lineTo(headR * 0.45, headTop - headR * 0.6); ctx.stroke();
    ctx.lineWidth = 4 * s;
  }

  // Mouth
  ctx.strokeStyle = '#00f0ff';
  const mOpen = anim.mouthOpen || false;
  ctx.beginPath();
  if (pose === 'shocked') {
    ctx.arc(0, headTop - headR * 0.2, headR * 0.25, 0, Math.PI * 2);
    ctx.stroke();
  } else if (pose === 'angry') {
    ctx.moveTo(-headR * 0.38, headTop - headR * 0.15);
    ctx.lineTo(headR * 0.38, headTop - headR * 0.25);
    ctx.stroke();
  } else if (mOpen) {
    ctx.arc(0, headTop - headR * 0.18, headR * 0.22, 0.1, Math.PI - 0.1);
    ctx.stroke();
  } else {
    ctx.arc(0, headTop - headR * 0.28, headR * 0.22, 0.15, Math.PI - 0.15);
    ctx.stroke();
  }
  ctx.strokeStyle = '#00f0ff';
  ctx.lineWidth = 4 * s;
  ctx.shadowBlur = 8 * s;

  // === BODY ===
  ctx.beginPath();
  ctx.moveTo(0, neckY);
  ctx.lineTo(0, hipY);
  ctx.stroke();

  // === ARMS ===
  let lArmAngle, rArmAngle, lForeAngle, rForeAngle;
  if (pose === 'idle') {
    lArmAngle = -Math.PI * 0.15 + Math.sin(t * 0.05) * 0.05;
    rArmAngle = -Math.PI * 0.15 + Math.sin(t * 0.05 + 0.5) * 0.05;
    lForeAngle = Math.PI * 0.1;
    rForeAngle = Math.PI * 0.1;
  } else if (pose === 'talking') {
    lArmAngle = -Math.PI * 0.4 + Math.sin(t * 0.12) * 0.25;
    rArmAngle = -Math.PI * 0.3 + Math.cos(t * 0.1) * 0.15;
    lForeAngle = -Math.PI * 0.3 + Math.sin(t * 0.1) * 0.2;
    rForeAngle = 0;
  } else if (pose === 'walking') {
    lArmAngle = -Math.PI * 0.3 + Math.sin(walkCycle * 0.15) * 0.5;
    rArmAngle = -Math.PI * 0.3 - Math.sin(walkCycle * 0.15) * 0.5;
    lForeAngle = -0.1;
    rForeAngle = -0.1;
  } else if (pose === 'pointing') {
    lArmAngle = -Math.PI * 0.55;
    rArmAngle = -Math.PI * 0.15;
    lForeAngle = -Math.PI * 0.45;
    rForeAngle = 0;
  } else if (pose === 'shocked') {
    lArmAngle = -Math.PI * 0.65 + Math.sin(t * 0.2) * 0.1;
    rArmAngle = -Math.PI * 0.65 + Math.cos(t * 0.2) * 0.1;
    lForeAngle = -Math.PI * 0.35;
    rForeAngle = Math.PI * 0.35;
  } else if (pose === 'angry') {
    lArmAngle = -Math.PI * 0.25;
    rArmAngle = -Math.PI * 0.25;
    lForeAngle = -Math.PI * 0.2;
    rForeAngle = Math.PI * 0.2;
  } else if (pose === 'sitting') {
    lArmAngle = -Math.PI * 0.2 + Math.sin(t * 0.08) * 0.08;
    rArmAngle = -Math.PI * 0.2;
    lForeAngle = 0;
    rForeAngle = 0;
  } else {
    lArmAngle = -Math.PI * 0.15;
    rArmAngle = -Math.PI * 0.15;
    lForeAngle = 0.1;
    rForeAngle = 0.1;
  }

  const shoulderY = -bodyLen * 0.8;
  const armHalf = armLen * 0.6;

  // Left arm
  const lax = Math.cos(Math.PI + lArmAngle) * armHalf;
  const lay = Math.sin(Math.PI + lArmAngle) * armHalf;
  ctx.beginPath(); ctx.moveTo(0, shoulderY); ctx.lineTo(lax, shoulderY + lay); ctx.stroke();
  const lf2x = lax + Math.cos(Math.PI + lArmAngle + lForeAngle) * armHalf * 0.8;
  const lf2y = lay + Math.sin(Math.PI + lArmAngle + lForeAngle) * armHalf * 0.8;
  ctx.beginPath(); ctx.moveTo(lax, shoulderY + lay); ctx.lineTo(lf2x, shoulderY + lf2y); ctx.stroke();

  // Right arm
  const rax = Math.cos(rArmAngle) * armHalf;
  const ray = Math.sin(rArmAngle) * armHalf;
  ctx.beginPath(); ctx.moveTo(0, shoulderY); ctx.lineTo(rax, shoulderY + ray); ctx.stroke();
  const rf2x = rax + Math.cos(rArmAngle + rForeAngle) * armHalf * 0.8;
  const rf2y = ray + Math.sin(rArmAngle + rForeAngle) * armHalf * 0.8;
  ctx.beginPath(); ctx.moveTo(rax, shoulderY + ray); ctx.lineTo(rf2x, shoulderY + rf2y); ctx.stroke();

  // === LEGS ===
  let lLegAngle, rLegAngle, lKneeAngle, rKneeAngle;
  if (pose === 'walking') {
    lLegAngle = Math.sin(walkCycle * 0.15) * 0.5;
    rLegAngle = -Math.sin(walkCycle * 0.15) * 0.5;
    lKneeAngle = Math.abs(Math.sin(walkCycle * 0.15)) * 0.4;
    rKneeAngle = Math.abs(Math.cos(walkCycle * 0.15)) * 0.4;
  } else if (pose === 'sitting') {
    lLegAngle = Math.PI * 0.42;
    rLegAngle = Math.PI * 0.42;
    lKneeAngle = Math.PI * 0.45;
    rKneeAngle = Math.PI * 0.45;
  } else if (pose === 'shocked') {
    lLegAngle = -Math.PI * 0.1 + Math.sin(t * 0.2) * 0.05;
    rLegAngle = Math.PI * 0.1 + Math.cos(t * 0.2) * 0.05;
    lKneeAngle = 0;
    rKneeAngle = 0;
  } else {
    lLegAngle = -Math.PI * 0.1;
    rLegAngle = Math.PI * 0.1;
    lKneeAngle = 0;
    rKneeAngle = 0;
  }
  const legHalf = legLen * 0.55;

  // Left leg
  const llx = Math.cos(Math.PI * 0.5 + lLegAngle) * legHalf;
  const lly = Math.sin(Math.PI * 0.5 + lLegAngle) * legHalf;
  ctx.beginPath(); ctx.moveTo(0, hipY); ctx.lineTo(-llx, hipY + lly); ctx.stroke();
  const llf2x = -llx + Math.cos(Math.PI * 0.5 + lLegAngle + lKneeAngle) * legHalf;
  const llf2y = lly + Math.sin(Math.PI * 0.5 + lLegAngle + lKneeAngle) * legHalf;
  ctx.beginPath(); ctx.moveTo(-llx, hipY + lly); ctx.lineTo(-llf2x, hipY + llf2y); ctx.stroke();

  // Right leg
  const rlx = Math.cos(Math.PI * 0.5 + rLegAngle) * legHalf;
  const rly = Math.sin(Math.PI * 0.5 + rLegAngle) * legHalf;
  ctx.beginPath(); ctx.moveTo(0, hipY); ctx.lineTo(rlx, hipY + rly); ctx.stroke();
  const rlf2x = rlx + Math.cos(Math.PI * 0.5 + rLegAngle + rKneeAngle) * legHalf;
  const rlf2y = rly + Math.sin(Math.PI * 0.5 + rLegAngle + rKneeAngle) * legHalf;
  ctx.beginPath(); ctx.moveTo(rlx, hipY + rly); ctx.lineTo(rlf2x, hipY + rlf2y); ctx.stroke();

  ctx.restore();
}

// ============================================================
// PLAYBACK ENGINE
// ============================================================
function computeSceneTimings() {
  let t = 0;
  State.sceneTimings = State.scenes.map(scene => {
    const start = t;
    t += (scene.duration || 8) * 1000;
    return start;
  });
  State.totalDuration = t;
}

function togglePlay() {
  if (!State.scenes.length) { toast('Generate a video first!'); return; }
  State.isPlaying ? stopPlayback() : startPlayback();
}

function startPlayback() {
  State.isPlaying = true;
  $('playBtn').textContent = '⏸';
  State.playStartTime = performance.now() - State.elapsedTime;
  State.currentScene = getSceneAtTime(State.elapsedTime);
  speakScene(State.scenes[State.currentScene], () => {
    // voice finished — advance
  });
  requestAnimationFrame(animateLoop);
}

function stopPlayback() {
  State.isPlaying = false;
  $('playBtn').textContent = '▶';
  stopVoice();
  if (State.animFrameId) cancelAnimationFrame(State.animFrameId);
}

function animateLoop(timestamp) {
  if (!State.isPlaying) return;

  const elapsed = timestamp - State.playStartTime;
  State.elapsedTime = Math.min(elapsed, State.totalDuration);

  const sceneIdx = getSceneAtTime(State.elapsedTime);
  if (sceneIdx !== State.currentScene) {
    State.currentScene = sceneIdx;
    speakScene(State.scenes[sceneIdx], () => {});
  }

  // Scene-local time
  const sceneStart = State.sceneTimings[sceneIdx] || 0;
  const sceneT = State.elapsedTime - sceneStart;
  const scene = State.scenes[sceneIdx];
  const sceneDur = (scene.duration || 8) * 1000;

  // Build live anim state
  const anim = computeAnimState(sceneIdx, sceneT, sceneDur);

  // Render
  renderSceneToCanvas(sceneIdx, anim, sceneT);

  // Update subtitle overlay
  $('subtitleOverlay').textContent = scene.subtitle || '';

  // Update seek bar
  const pct = (State.elapsedTime / State.totalDuration) * 100;
  $('seekFill').style.width = pct + '%';
  $('seekThumb').style.right = (100 - pct) + '%';

  // Update time display
  const secs = Math.floor(State.elapsedTime / 1000);
  const totalSecs = Math.floor(State.totalDuration / 1000);
  $('timeDisplay').textContent = `${formatTime(secs)} / ${formatTime(totalSecs)}`;

  if (State.elapsedTime >= State.totalDuration) {
    State.elapsedTime = 0;
    stopPlayback();
    return;
  }

  State.animFrameId = requestAnimationFrame(animateLoop);
}

function computeAnimState(sceneIdx, sceneT, sceneDur) {
  const scene = State.scenes[sceneIdx];
  const progress = Math.min(sceneT / sceneDur, 1);
  const eased = easeInOut(progress);
  const t = sceneT;

  // Camera effects
  let cameraX = 0, cameraY = 0, cameraZoom = 1, bgParallax = 0;
  let shakeX = 0, shakeY = 0;

  switch (scene.camera) {
    case 'zoom_in':
      cameraZoom = 1 + eased * 0.18;
      break;
    case 'zoom_out':
      cameraZoom = 1.18 - eased * 0.18;
      break;
    case 'pan_left':
      cameraX = eased * -80;
      bgParallax = eased * 40;
      break;
    case 'pan_right':
      cameraX = eased * 80;
      bgParallax = eased * -40;
      break;
    case 'shake':
      if (t < 600) {
        shakeX = Math.sin(t * 0.18) * 12 * (1 - t/600);
        shakeY = Math.cos(t * 0.22) * 8 * (1 - t/600);
      }
      cameraZoom = 1 + Math.sin(t * 0.01) * 0.02;
      break;
    default:
      cameraZoom = 1 + Math.sin(t * 0.002) * 0.01; // subtle breathe
  }

  // Character position
  let charX = CANVAS_W * 0.38;
  let charY = CANVAS_H * 0.72;
  let charScale = 1;
  let charOpacity = 1;

  switch (scene.animation) {
    case 'zoom_appear':
      charScale = 0.2 + eased * 0.8;
      charOpacity = progress < 0.2 ? progress * 5 : 1;
      break;
    case 'walk_across':
      charX = CANVAS_W * (-0.1 + eased * 0.6);
      break;
    case 'float':
      charY = CANVAS_H * 0.72 + Math.sin(t * 0.003) * 20;
      break;
    case 'bounce':
      charY = CANVAS_H * 0.72 - Math.abs(Math.sin(t * 0.006)) * 30;
      break;
    case 'shake_fear':
      charX = CANVAS_W * 0.38 + Math.sin(t * 0.25) * 8;
      charY = CANVAS_H * 0.72 + Math.cos(t * 0.3) * 4;
      break;
  }

  // Talking mouth
  const mouthOpen = scene.pose === 'talking' || scene.pose === 'pointing'
    ? Math.sin(t * 0.018) > 0.1
    : false;

  // Blink
  const blinkTimer = t;

  // Subtitle
  const subtitleAlpha = progress < 0.1 ? progress * 10 : (progress > 0.88 ? (1 - progress) * 8.3 : 1);

  // Transition
  const transitionAlpha = progress > 0.9 ? (progress - 0.9) * 10 : 0;

  return {
    cameraX, cameraY, cameraZoom, bgParallax,
    shakeX, shakeY,
    charX, charY, charScale, charOpacity,
    walkCycle: t,
    mouthOpen, blinkTimer,
    subtitleAlpha, transitionAlpha,
    elapsed: t,
  };
}

function getSceneAtTime(t) {
  for (let i = State.sceneTimings.length - 1; i >= 0; i--) {
    if (t >= State.sceneTimings[i]) return i;
  }
  return 0;
}

function easeInOut(t) {
  return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
}

function formatTime(secs) {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function onSeekBarClick(e) {
  if (!State.scenes.length) return;
  const rect = $('seekBar').getBoundingClientRect();
  const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
  State.elapsedTime = pct * State.totalDuration;
  if (State.isPlaying) {
    State.playStartTime = performance.now() - State.elapsedTime;
  } else {
    const sceneIdx = getSceneAtTime(State.elapsedTime);
    renderSceneToCanvas(sceneIdx);
  }
}

// ============================================================
// SCENE LIST UI
// ============================================================
function renderSceneList() {
  const list = $('scenesList');
  if (!State.scenes.length) {
    list.innerHTML = '<div class="empty-state"><div class="big-icon">🎬</div><p>No scenes yet. Generate a video first!</p></div>';
    return;
  }
  list.innerHTML = '';
  State.scenes.forEach((scene, i) => {
    const card = document.createElement('div');
    card.className = 'scene-card';
    card.innerHTML = `
      <div class="scene-num">${i + 1}</div>
      <div class="scene-body">
        <div class="scene-title-row">
          <span class="scene-title">${escHtml(scene.title)}</span>
          <span class="scene-pose-badge">${scene.pose}</span>
        </div>
        <div class="scene-text">${escHtml(scene.narration.substring(0, 100))}${scene.narration.length > 100 ? '…' : ''}</div>
        <div class="scene-actions">
          <button class="scene-action-btn" data-action="edit" data-idx="${i}">✏️ Edit</button>
          <button class="scene-action-btn" data-action="preview" data-idx="${i}">▶ Preview</button>
          <button class="scene-action-btn" data-action="delete" data-idx="${i}">🗑 Delete</button>
        </div>
      </div>
    `;
    list.appendChild(card);
  });

  list.querySelectorAll('[data-action]').forEach(btn => {
    btn.addEventListener('click', e => {
      const action = btn.dataset.action;
      const idx = parseInt(btn.dataset.idx);
      if (action === 'edit') openSceneEditor(idx);
      else if (action === 'preview') { switchTab('preview'); renderSceneToCanvas(idx); }
      else if (action === 'delete') deleteScene(idx);
    });
  });
}

function renderSceneStrip() {
  const strip = $('sceneStrip');
  strip.innerHTML = '';
  State.scenes.forEach((scene, i) => {
    const thumb = document.createElement('div');
    thumb.className = 'scene-thumb' + (i === 0 ? ' active' : '');
    thumb.dataset.idx = i;
    const tc = document.createElement('canvas');
    tc.width = 200; tc.height = 120;
    thumb.appendChild(tc);
    const label = document.createElement('div');
    label.className = 'scene-thumb-label';
    label.textContent = scene.title.substring(0, 12);
    thumb.appendChild(label);
    strip.appendChild(thumb);

    // Draw thumbnail
    setTimeout(() => {
      const tctx = tc.getContext('2d');
      renderSceneThumbnail(tctx, scene, i);
    }, i * 100);

    thumb.addEventListener('click', () => {
      document.querySelectorAll('.scene-thumb').forEach(t => t.classList.remove('active'));
      thumb.classList.add('active');
      State.currentScene = i;
      renderSceneToCanvas(i);
    });
  });
}

function renderSceneThumbnail(tctx, scene, idx) {
  tctx.fillStyle = '#050508';
  tctx.fillRect(0, 0, 200, 120);
  const bgKey = scene.background.substring(0, 40);
  const bgImg = State.backgroundCache[bgKey];
  if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
    tctx.drawImage(bgImg, 0, 0, 200, 120);
  } else {
    const grad = tctx.createLinearGradient(0, 0, 200, 120);
    grad.addColorStop(0, '#0a0015'); grad.addColorStop(1, '#001830');
    tctx.fillStyle = grad; tctx.fillRect(0, 0, 200, 120);
  }
  tctx.fillStyle = 'rgba(0,0,0,0.35)';
  tctx.fillRect(0, 80, 200, 40);
  tctx.fillStyle = '#fff'; tctx.font = 'bold 11px sans-serif';
  tctx.textAlign = 'center'; tctx.textBaseline = 'middle';
  tctx.fillText(scene.title.substring(0, 14), 100, 98);
}

// ============================================================
// SCENE EDITOR
// ============================================================
function openSceneEditor(idx) {
  const scene = State.scenes[idx];
  State.editingSceneIndex = idx;
  $('editSceneTitle').value = scene.title;
  $('editSceneText').value = scene.narration;
  $('editSceneBg').value = scene.background;
  $('editScenePose').value = scene.pose;
  $('editSceneCamera').value = scene.camera;
  $('sceneModal').classList.remove('hidden');
}

function saveSceneEdit() {
  const idx = State.editingSceneIndex;
  if (idx < 0) return;
  State.scenes[idx].title = $('editSceneTitle').value;
  State.scenes[idx].narration = $('editSceneText').value;
  State.scenes[idx].background = $('editSceneBg').value;
  State.scenes[idx].pose = $('editScenePose').value;
  State.scenes[idx].camera = $('editSceneCamera').value;
  $('sceneModal').classList.add('hidden');
  renderSceneList();
  renderSceneStrip();
  toast('Scene saved!');
}

async function regenCurrentScene() {
  const idx = State.editingSceneIndex;
  if (idx < 0) return;
  const scene = State.scenes[idx];
  $('sceneModal').classList.add('hidden');
  toast('Regenerating scene…');
  try {
    const bgKey = scene.background.substring(0, 40);
    const img = await generateBackground(scene.background, $('styleSelect').value);
    State.backgroundCache[bgKey] = img;
    renderSceneStrip();
    toast('Scene regenerated!');
  } catch(e) {
    toast('Regen failed: ' + e.message);
  }
}

function deleteScene(idx) {
  if (State.scenes.length <= 1) { toast("Can't delete the only scene!"); return; }
  State.scenes.splice(idx, 1);
  computeSceneTimings();
  renderSceneList();
  renderSceneStrip();
  toast('Scene deleted');
}

function addBlankScene() {
  const style = $('styleSelect').value;
  const bgs = BG_PRESETS[style] || BG_PRESETS.cinematic;
  State.scenes.push({
    id: State.scenes.length + 1,
    title: `New Scene ${State.scenes.length + 1}`,
    narration: 'Add your narration here.',
    subtitle: 'NEW SCENE',
    pose: 'idle',
    camera: 'static',
    background: bgs[0],
    animation: 'float',
    duration: 8,
  });
  computeSceneTimings();
  renderSceneList();
  renderSceneStrip();
  openSceneEditor(State.scenes.length - 1);
}

// ============================================================
// VIDEO EXPORT
// ============================================================
async function startExport() {
  if (!State.scenes.length) { toast('Generate a video first!'); return; }
  if (State.isExporting) return;
  State.isExporting = true;
  $('exportBtn').disabled = true;
  $('exportProgress').classList.remove('hidden');
  $('exportResult').classList.add('hidden');
  stopPlayback();

  const lowRam = $('lowRamMode').checked;
  const resolution = parseInt($('resSelect').value);
  const quality = $('qualSelect').value;

  try {
    const blob = await renderVideoToBlob(resolution, quality, lowRam);
    const url = URL.createObjectURL(blob);
    const link = $('downloadLink');
    link.href = url;
    link.download = 'stickmotion-' + Date.now() + '.webm';
    $('exportResult').classList.remove('hidden');
    $('exportProgress').classList.add('hidden');
    toast('🎉 Export complete! Tap Download');
  } catch(err) {
    console.error(err);
    toast('Export error: ' + err.message);
    $('exportProgress').classList.add('hidden');
  }

  State.isExporting = false;
  $('exportBtn').disabled = false;
}

async function renderVideoToBlob(resolution, quality, lowRam) {
  const scale = resolution / 720;
  const W = Math.round(CANVAS_W * scale);
  const H = Math.round(CANVAS_H * scale);

  // Offscreen export canvas
  const expCanvas = document.createElement('canvas');
  expCanvas.width = W; expCanvas.height = H;
  const expCtx = expCanvas.getContext('2d');

  const qualBitrate = { low: 800000, medium: 2000000, high: 4000000 }[quality];

  // Check MediaRecorder support
  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ?
    'video/webm;codecs=vp9' : 'video/webm';

  const stream = expCanvas.captureStream(24);
  const chunks = [];
  const recorder = new MediaRecorder(stream, {
    mimeType, videoBitsPerSecond: qualBitrate,
  });
  recorder.ondataavailable = e => { if (e.data.size > 0) chunks.push(e.data); };

  return new Promise((resolve, reject) => {
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType });
      resolve(blob);
    };
    recorder.onerror = reject;
    recorder.start(100);

    let frameIdx = 0;
    const FPS = lowRam ? 20 : 24;
    const frameDur = 1000 / FPS;
    let totalFrames = Math.floor(State.totalDuration / frameDur);
    let rendered = 0;

    function renderNextFrame() {
      if (rendered >= totalFrames) {
        recorder.stop();
        return;
      }

      const t = rendered * frameDur;
      const pct = (t / State.totalDuration) * 100;
      $('exportFill').style.width = pct + '%';
      $('exportStatus').textContent = `Rendering frame ${rendered + 1} of ${totalFrames}…`;

      const sceneIdx = getSceneAtTime(t);
      const sceneStart = State.sceneTimings[sceneIdx] || 0;
      const sceneT = t - sceneStart;
      const scene = State.scenes[sceneIdx];
      const sceneDur = (scene.duration || 8) * 1000;
      const anim = computeAnimState(sceneIdx, sceneT, sceneDur);

      // Render to main canvas then copy to export canvas
      renderSceneToCanvas(sceneIdx, anim, sceneT);
      expCtx.drawImage(canvas, 0, 0, W, H);

      rendered++;
      if (lowRam) {
        setTimeout(renderNextFrame, 0);
      } else {
        requestAnimationFrame(renderNextFrame);
      }
    }

    renderNextFrame();
  });
}

// ============================================================
// PROJECT SAVE / LOAD
// ============================================================
function saveProject() {
  if (!State.scenes.length) { toast('Nothing to save!'); return; }
  const project = {
    version: '1.0',
    scenes: State.scenes,
    settings: { style: $('styleSelect').value },
    savedAt: Date.now(),
  };
  localStorage.setItem('stickai_project', JSON.stringify(project));
  toast('Project saved to device!');
}

function loadProject() {
  const saved = localStorage.getItem('stickai_project');
  if (!saved) { toast('No saved project found'); return; }
  try {
    const project = JSON.parse(saved);
    State.scenes = project.scenes;
    computeSceneTimings();
    renderSceneList();
    renderSceneStrip();
    if (State.scenes.length) renderSceneToCanvas(0);
    toast('Project loaded!');
    switchTab('preview');
  } catch(e) {
    toast('Failed to load project');
  }
}

// ============================================================
// UTILITY
// ============================================================
function switchTab(name) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.add('hidden'));
  const tab = document.querySelector(`.tab[data-tab="${name}"]`);
  if (tab) tab.classList.add('active');
  const content = $('tab-' + name);
  if (content) content.classList.remove('hidden');
}

function toast(msg, duration = 2500) {
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), duration);
}

function log(msg) {
  const logEl = $('progressLog');
  if (!logEl) return;
  logEl.textContent += msg + '\n';
  logEl.scrollTop = logEl.scrollHeight;
}

function setProgress(id, pct) {
  const el = $(id);
  if (el) el.style.width = pct + '%';
}

function setStage(stageId, state, icon) {
  const el = $(stageId);
  if (!el) return;
  el.classList.remove('active', 'done');
  if (state === 'active') el.classList.add('active');
  if (state === 'done') el.classList.add('done');
  const statusEl = el.querySelector('.stage-status');
  if (statusEl && icon) statusEl.textContent = icon;
  if (state === 'active') { const s = el.querySelector('.stage-status'); if(s) s.textContent = '⏳'; }
}

function resetProgressUI() {
  ['stageScript','stageAssets','stageAnimate','stageVoice'].forEach(id => {
    const el = $(id);
    if (el) { el.classList.remove('active','done'); const s = el.querySelector('.stage-status'); if(s) s.textContent = '⏳'; }
  });
  ['pScript','pAssets','pAnimate','pVoice'].forEach(id => setProgress(id, 0));
  if ($('progressLog')) $('progressLog').textContent = '';
}

function randomFrom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function escHtml(str) {
  return (str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ============================================================
// PERFORMANCE WATCHDOG (memory cleanup for mobile)
// ============================================================
setInterval(() => {
  if (!State.isPlaying && !State.isGenerating && !State.isExporting) {
    // Light cleanup
    if (window.gc) window.gc();
  }
}, 30000);

// Prevent scroll bounce on iOS
document.addEventListener('touchmove', e => {
  if (!e.target.closest('.tab-content, .modal-body, .voice-selector, .scene-strip, .scenes-list')) {
    e.preventDefault();
  }
}, { passive: false });

console.log('StickMotion AI loaded ✅');
