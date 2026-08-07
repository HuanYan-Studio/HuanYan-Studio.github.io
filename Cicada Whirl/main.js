'use strict';
// Canvas兼容补丁
if(!('roundRect' in CanvasRenderingContext2D.prototype)){
  CanvasRenderingContext2D.prototype.roundRect = function(x, y, w, h, r){
    r = Math.min(Math.abs(+r) || 0, w/2, h/2);
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r);
    this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r);
    this.arcTo(x, y, x + w, y, r);
    this.closePath();
    return this;
  };
}
const TAU = Math.PI * 2;
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const FONT = '"Songti SC","Noto Serif SC","Noto Serif CJK SC","STSong",serif';
// ========== 音频模块 纯Audio 大写Audio路径 支持playbackRate转调 ==========
const AUDIO_FILES = [
  'Audio/1.mp3',
  'Audio/37815454648-1-192.mp3',
  'Audio/37815454648-1-192_1.mp3',
  'Audio/37815454648-1-192_2.mp3',
  'Audio/40016871707-1-192.mp3',
  'Audio/40016871707-1-192_1.mp3',
  'Audio/40016871707-1-192_2.mp3',
  'Audio/40016871707-1-192_3.mp3',
  'Audio/40016871707-1-192_4.mp3',
  'Audio/ba4faa37240e4a2486cbe54b666d76a1.mp3',
  'Audio/ba4faa37240e4a2486cbe54b666d76a1_1.mp3',
  'Audio/ba4faa37240e4a2486cbe54b666d76a1_2.mp3',
  'Audio/ba4faa37240e4a2486cbe54b666d76a1_3.mp3',
  'Audio/ba4faa37240e4a2486cbe54b666d76a1_4.mp3',
  'Audio/ba4faa37240e4a2486cbe54b666d76a1_5.mp3',
  'Audio/ba4faa37240e4a2486cbe54b666d76a1_6.mp3',
  'Audio/一千万以内最好的.m4a',
  'Audio/这么好的车.m4a',
  'Audio/都买得起.m4a',
];
let audioList = [];
let curAudio = null;
let audioReady = false;
// 批量创建隐藏audio
function initAudioElements(){
  const wrap = document.querySelector('.audio-box');
  for(const src of AUDIO_FILES){
    const aud = new Audio(src);
    aud.loop = true;
    aud.preload = 'auto';
    aud.volume = 0;
    aud.playbackRate = 1;
    wrap.appendChild(aud);
    audioList.push(aud);
  }
}
// 交互解锁音频
function ensureAudio(){
  if(audioReady) return;
  audioList.forEach(a => a.play().then(()=>a.pause()).catch(()=>{}));
  audioReady = true;
}
// 随机切换音频
function playRandomAudio(){
  if(!audioReady || audioList.length === 0) return;
  if(curAudio){
    curAudio.pause();
    curAudio.currentTime = 0;
  }
  const idx = Math.floor(Math.random() * audioList.length);
  curAudio = audioList[idx];
  curAudio.play();
}
// 转速映射倍速实现转调
function getPlaySpeed(){
  return 0.5 + clamp(rps / 7, 0, 1) * (1.66 - 0.5);
}
// 每帧更新音量+音调
function updateAudio(){
  if(!curAudio) return;
  const vol = clamp(rps / 7, 0, 0.8);
  const speed = getPlaySpeed();
  curAudio.volume = vol;
  curAudio.playbackRate = speed;
  if(vol <= 0){
    curAudio.pause();
  }else if(curAudio.paused){
    playRandomAudio();
  }
}
// ========== 音频模块结束 ==========
// 画布图片资源
const cv = document.getElementById('cv');
const ctx = cv.getContext('2d');
const toyIcon = new Image();
toyIcon.src = '2D.png';
const toyIconFast = new Image();
toyIconFast.src = '2D_1.png';
const moonRevealImage = new Image();
moonRevealImage.src = 'moon.png';
const TOY_ICON_SIZE = 76;
const MOON_REVEAL_SIZE = 1024;
const moonTintCanvas = document.createElement('canvas');
moonTintCanvas.width = moonTintCanvas.height = MOON_REVEAL_SIZE;
const moonTintCtx = moonTintCanvas.getContext('2d');
const toyTintCanvas = document.createElement('canvas');
toyTintCanvas.width = toyTintCanvas.height = TOY_ICON_SIZE;
const toyTintCtx = toyTintCanvas.getContext('2d');
let W = 0, H = 0, DPR = 1;
const moonReveal = {visible:false,x:0,y:0,touchX:0,touchY:0,touchReady:false,holdTimer:0};
function isNearMoon(x,y){
  return Math.hypot(x - W*0.78, y - H*0.18) <= 55;
}
function setMoonReveal(x,y,visible){
  moonReveal.x = x; moonReveal.y = y; moonReveal.visible = visible;
}
// 物理参数
let ROPE_LEN = 150;
let AUTO_R = 58;
const ROPE_K = 2600, ROPE_D = 14, GRAV = 1150, AIR_DRAG = 0.35;
const stick = {x:0,y:0};
const target = {x:0,y:0};
const tube = {x:0,y:0,vx:0,vy:0};
const pointer = {down:false,id:null,lift:0};
const auto = {on:false,rps:0,phase:0,cx:0,cy:0};
// 手机摇晃检测变量
let shakeMode = false;
let shakeAcc = {x:0,y:0,z:0};
let shakeLast = {x:0,y:0,z:0};
let shakeTimer = 0;
let shakeThreshold = 12;

let interacted = false;
function recenterToy(){
  target.x = stick.x = W*0.5;
  target.y = stick.y = H*0.42;
  tube.x = stick.x + 8;
  tube.y = stick.y + ROPE_LEN*0.92;
  tube.vx = 34; tube.vy = 0;
  prevTheta = Math.atan2(tube.x - stick.x, tube.y - stick.y);
}
let theta = 0, prevTheta = 0, omega = 0;
let rps = 0, drive = 0, active = 0;
let singTime = 0, hintGone = false;
let idleTime = 0, revAccum = 0, needSoundTime = 0;
// 场景缓存
let bgLayer = null, moonBambooLayer = null, fgLayer = null;
let stars = [], flies = [], grainTile = null;
let stickGrad = null, tubeGrad = null;
function mulberry32(seed){
  return function(){
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t >>> 0) / 4294967296);
  }
}
function resize(){
  if(!(window.innerWidth > 0 && window.innerHeight > 0)) return;
  DPR = Math.min(2, window.devicePixelRatio || 1);
  W = window.innerWidth; H = window.innerHeight;
  cv.width = W * DPR; cv.height = H * DPR;
  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const minDim = Math.min(W, H);
  ROPE_LEN = clamp(minDim*0.28, 90, 150);
  AUTO_R = clamp(minDim*0.13, 38, 58);
  if(!interacted) recenterToy();
  else {
    target.x = clamp(target.x, 0, W);
    target.y = clamp(target.y, 0, H);
  }
  if(auto.on){
    auto.cx = clamp(auto.cx, W*0.28, W*0.72);
    auto.cy = clamp(auto.cy, H*0.26, H*0.6);
  }
  const rnd = mulberry32(2024);
  stars = [];
  for(let i = 0; i < 110; i++){
    stars.push({x:rnd()*W,y:rnd()*H*0.72,r:0.5+rnd()*1.1,a:0.15+rnd()*0.55,ph:rnd()*TAU,sp:0.4+rnd()*1.2});
  }
  flies = [];
  for(let i = 0; i < 12; i++){
    flies.push({x:rnd()*W,y:H*(0.45+rnd()*0.5),vx:(rnd()-0.5)*22,vy:(rnd()-0.5)*12,ph:rnd()*TAU,sp:0.8+rnd()*1.4});
  }
  buildBgLayer(); buildMoonBambooLayer(); buildFgLayer();
}
function newLayer(){
  const c = document.createElement('canvas');
  c.width = W * DPR; c.height = H * DPR;
  const g = c.getContext('2d');
  g.setTransform(DPR,0,0,DPR,0,0);
  return [c,g];
}
function buildBgLayer(){
  const [c,b] = newLayer();
  const sky = b.createLinearGradient(0,0,0,H);
  sky.addColorStop(0,'#0a1028');
  sky.addColorStop(0.45,'#16204a');
  sky.addColorStop(0.78,'#2c2a55');
  sky.addColorStop(1,'#43325a');
  b.fillStyle = sky; b.fillRect(0,0,W,H);
  const glow = b.createRadialGradient(W*0.5,H*1.12,0,W*0.5,H*1.12,H*0.75);
  glow.addColorStop(0,'rgba(232,140,84,0.16)');
  glow.addColorStop(1,'rgba(232,140,84,0)');
  b.fillStyle = glow; b.fillRect(0,0,W,H);
  bgLayer = c;
}
function buildMoonBambooLayer(){
  const [c,b] = newLayer();
  const mx = W*0.78, my = H*0.18;
  const mg = b.createRadialGradient(mx,my,4,mx,my,150);
  mg.addColorStop(0,'rgba(247,232,200,0.32)');
  mg.addColorStop(0.25,'rgba(247,232,200,0.10)');
  mg.addColorStop(1,'rgba(247,232,200,0)');
  b.fillStyle = mg; b.beginPath(); b.arc(mx,my,150,0,TAU); b.fill();
  b.fillStyle = '#f5e9cb'; b.beginPath(); b.arc(mx,my,30,0,TAU); b.fill();
  b.fillStyle = 'rgba(200,180,150,0.35)';
  b.beginPath(); b.arc(mx-9,my+5,6,0,TAU); b.fill();
  b.beginPath(); b.arc(mx+8,my-8,4,0,TAU); b.fill();
  const rnd = mulberry32(7);
  function stalk(x0,lean,w){
    let y = H+20, x = x0;
    b.fillStyle = 'rgba(8,11,26,0.92)';
    while(y > -40){
      const seg = 80 + rnd()*70;
      b.save(); b.translate(x,y); b.rotate(lean);
      b.beginPath(); b.roundRect(-w/2,-seg,w,seg-4,w/2); b.fill();
      b.restore();
      if(rnd() < 0.75 && y < H*0.95){
        const nLeaf = 2 + (rnd()*3 | 0);
        for(let i = 0; i < nLeaf; i++){
          const side = rnd() < 0.5 ? -1 : 1;
          const ang = side * (0.5 + rnd()*0.9) + lean;
          const len = 34 + rnd()*30;
          b.save(); b.translate(x + side*w*0.4, y - seg + rnd()*seg*0.4);
          b.rotate(ang);
          b.beginPath(); b.moveTo(0,0);
          b.quadraticCurveTo(len*0.5,-len*0.16,len,0);
          b.quadraticCurveTo(len*0.5,len*0.16,0,0);
          b.fill(); b.restore();
        }
      }
      y -= seg;
      x += Math.sin(lean)*seg*0.4 + (rnd()-0.5)*6;
    }
  }
  stalk(36,-0.05,13); stalk(86,0.07,9);
  if(W>700){ stalk(W-52,0.05,11); stalk(W-108,-0.08,7); }
  moonBambooLayer = c;
}
function buildFgLayer(){
  if(!grainTile){
    grainTile = document.createElement('canvas');
    grainTile.width = grainTile.height = 128;
    const g = grainTile.getContext('2d');
    const img = g.createImageData(128,128);
    const rnd = mulberry32(99);
    for(let i = 0; i < img.data.length; i +=4){
      const v = rnd()*255 | 0;
      img.data[i] = img.data[i+1] = img.data[i+2] = v;
      img.data[i+3] = 7;
    }
    g.putImageData(img,0,0);
  }
  const [c,b] = newLayer();
  const vig = b.createRadialGradient(W*0.5,H*0.46,Math.min(W,H)*0.35,W*0.5,H*0.5,Math.max(W,H)*0.75);
  vig.addColorStop(0,'rgba(5,6,16,0)');
  vig.addColorStop(1,'rgba(5,6,16,0.55)');
  b.fillStyle = vig; b.fillRect(0,0,W,H);
  b.fillStyle = b.createPattern(grainTile,'repeat'); b.fillRect(0,0,W,H);
  fgLayer = c;
}
// 物理单步
function physStep(h){
  const dx = tube.x - stick.x, dy = tube.y - stick.y;
  const d = Math.hypot(dx,dy) || 1e-6;
  const ux = dx/d, uy = dy/d;
  let ax = 0, ay = GRAV;
  if(d > ROPE_LEN){
    const vrad = tube.vx*ux + tube.vy*uy;
    const f = -ROPE_K*(d - ROPE_LEN) - ROPE_D*vrad;
    ax += f*ux; ay += f*uy;
  }
  ax -= AIR_DRAG*tube.vx;
  ay -= AIR_DRAG*tube.vy;
  tube.vx += ax*h; tube.vy += ay*h;
  tube.x += tube.vx*h; tube.y += tube.vy*h;
}
function update(dt){
  // 摇晃模式逻辑
  if(shakeMode){
    shakeTimer -= dt;
    if(shakeTimer <= 0){
      shakeMode = false;
      shakeBtn.classList.remove('on');
    }else{
      auto.rps += (4.2 - auto.rps) * Math.min(1, dt*1.3);
      auto.phase += auto.rps * TAU * dt;
      target.x = auto.cx + AUTO_R * Math.cos(auto.phase);
      target.y = auto.cy + AUTO_R * Math.sin(auto.phase);
    }
  }else if(auto.on){
    auto.rps += (3.4 - auto.rps)*Math.min(1,dt*1.1);
    auto.phase += auto.rps*TAU*dt;
    target.x = auto.cx + AUTO_R*Math.cos(auto.phase);
    target.y = auto.cy + AUTO_R*Math.sin(auto.phase);
  }else{
    auto.rps *= Math.max(0,1-dt*3);
  }
  const k = 1 - Math.exp(-dt*26);
  stick.x += (target.x - stick.x)*k;
  stick.y += (target.y - stick.y)*k;
  let acc = dt;
  const h = 1/240;
  while(acc > 1e-6){ const s = Math.min(h,acc); physStep(s); acc -= s; }
  theta = Math.atan2(tube.y - stick.y, tube.x - stick.x);
  let dth = theta - prevTheta;
  while(dth > Math.PI) dth -= TAU;
  while(dth < -Math.PI) dth += TAU;
  omega += (dth/dt - omega)*Math.min(1,dt*9);
  prevTheta = theta;
  rps = Math.abs(omega)/TAU;
  if(!auto.on && !shakeMode && active > 0.3){
    revAccum += Math.abs(dth);
    if(revAccum >= TAU){
      const n = Math.floor(revAccum/TAU);
      revAccum -= n*TAU;
      addWah(n);
    }
  }else revAccum = 0;
  const ropeDist = Math.hypot(tube.x - stick.x, tube.y - stick.y);
  const taut = clamp((ropeDist/ROPE_LEN - 0.88)/0.12,0,1);
  drive = clamp((rps - 1.1)/2.6,0,1);
  const tgt = Math.pow(drive,1.25)*taut;
  active += (tgt - active)*Math.min(1,dt*(tgt>active?10:3.2));
  if(active < 0.02 && rps < 0.15 && !pointer.down && !auto.on && !shakeMode){ idleTime += dt; }else idleTime = 0;
  updateAudio();
  const wantSound = auto.on || pointer.down || shakeMode || active > 0.05;
  if(wantSound && !audioReady) needSoundTime += dt; else needSoundTime = 0;
  stEls.mineWrap.classList.toggle('hot', active > 0.3);
  if(active > 0.3){
    singTime += dt;
    if(!hintGone && singTime > 1.0){
      hintGone = true;
      document.getElementById('hint').classList.add('gone');
    }
  }
  spawnFx(dt);
}
// 粒子特效
const ripples = [], cries = [], trail = [];
let rippleTimer = 0, cryTimer = 0;
const CRY_TEXTS = ['领先','遥遥领先','啊这个','这个是吧','我们是吧','啊我们','啊我们这个是吧','正直','诚实','这么好的网站怎么不早点告诉我','1000万以内最好的','人人都能买得起'];
function spawnFx(dt){
  trail.unshift({x:tube.x,y:tube.y});
  if(trail.length > 16) trail.pop();
  rippleTimer -= dt; cryTimer -= dt;
  if(active > 0.15 && rippleTimer <= 0){ rippleTimer = 0.09; ripples.push({x:tube.x,y:tube.y,r:16,age:0,life:0.7,str:active}); }
  if(active > 0.3 && cryTimer <= 0 && cries.length < 36){
    cryTimer = 0.22;
    const ux = (tube.x - stick.x)/(ropeDist || 1);
    const uy = (tube.y - stick.y)/(ropeDist || 1);
    const sgn = omega >= 0 ? 1 : -1;
    const tx = -uy*sgn, ty = ux*sgn;
    const sp = 90 + Math.random()*60;
    cries.push({
      x:tube.x+ux*14,y:tube.y+uy*14,
      vx:tx*sp+ux*30,vy:ty*sp+uy*30-20,
      age:0,life:1.1,
      size:(20+30*active)*(0.5+Math.random()*0.94),
      text:CRY_TEXTS[Math.floor(Math.random()*CRY_TEXTS.length)],
      red:textRedFilterStrength(performance.now()/1000),
      rot:(Math.random()-0.5)*0.8
    });
  }
  for(let i = ripples.length-1;i>=0;i--){
    const p = ripples[i]; p.age += dt; p.r += (200+160*p.str)*dt; if(p.age >= p.life) ripples.splice(i,1);
  }
  for(let i = cries.length-1;i>=0;i--){
    const p = cries[i]; p.age += dt; p.x += p.vx*dt; p.y += p.vy*dt; p.vx *= 1-dt*1.2; p.vy = p.vy*(1-dt)-26*dt;
    if(p.age >= p.life) cries.splice(i,1);
  }
}
function redFilterStrength(now){
  const pulse = 0.5 + 0.5*Math.sin(now*TAU/1.6);
  const speedRed = clamp(rps/6.5,0,1);
  return 0.1 + 0.1*pulse + 0.42*speedRed;
}
function textRedFilterStrength(now){
  const pulse = 0.5 + 0.5*Math.sin(now*TAU/1.6);
  const speedRed = clamp(rps/6.5,0,1);
  return clamp(0.04 + 0.32*pulse + 0.55*speedRed,0,0.95);
}
// 绘制画面
function draw(now,dt){
  if(bgLayer) ctx.drawImage(bgLayer,0,0,W,H);
  for(const s of stars){
    const tw = s.a*(0.6+0.4*Math.sin(now*s.sp+s.ph));
    ctx.globalAlpha = tw; ctx.fillStyle='#e8ecff'; ctx.beginPath(); ctx.arc(s.x,s.y,s.r,0,TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  if(moonBambooLayer) ctx.drawImage(moonBambooLayer,0,0,W,H);
  if(moonReveal.visible && moonRevealImage.complete){
    const inter = pointer.down || auto.on || shakeMode || active>0.02;
    const mr = inter ? redFilterStrength(now) : 0;
    moonTintCtx.clearRect(0,0,MOON_REVEAL_SIZE,MOON_REVEAL_SIZE);
    moonTintCtx.drawImage(moonRevealImage,0,0,MOON_REVEAL_SIZE,MOON_REVEAL_SIZE);
    if(mr>0){
      moonTintCtx.globalCompositeOperation='source-atop';
      moonTintCtx.fillStyle=`rgba(205,18,18,${mr})`;
      moonTintCtx.fillRect(0,0,MOON_REVEAL_SIZE,MOON_REVEAL_SIZE);
    }
    ctx.drawImage(moonTintCanvas,moonReveal.x-MOON_REVEAL_SIZE/2,moonReveal.y-MOON_REVEAL_SIZE/2);
  }
  for(const f of flies){
    f.x += f.vx*dt; f.y += f.vy*dt;
    if(f.x<-10)f.x=W+10; if(f.x>W+10)f.x=-10;
    if(f.y<H*0.3)f.vy=Math.abs(f.vy); if(f.y>H+10)f.y=H*0.5;
    f.vx += Math.sin(now*0.7+f.ph)*18*dt;
    f.vy += Math.cos(now*0.9+f.ph)*12*dt;
    const glow = Math.max(0,Math.sin(now*f.sp+f.ph));
    if(glow<0.05)continue;
    ctx.globalAlpha=glow*0.85; ctx.fillStyle='#ffd98a'; ctx.shadowColor='#ffc35e'; ctx.shadowBlur=12;
    ctx.beginPath(); ctx.arc(f.x,f.y,1.8,0,TAU); ctx.fill(); ctx.shadowBlur=0;
  }
  ctx.globalAlpha=1;
  for(const p of ripples){
    const t = p.age/p.life; ctx.globalAlpha=(1-t)*0.35*p.str;
    ctx.strokeStyle='#ffcf9e'; ctx.lineWidth=1.5; ctx.beginPath(); ctx.arc(p.x,p.y,p.r,0,TAU); ctx.stroke();
  }
  ctx.globalAlpha=1;
  const spNorm = clamp(rps/4,0,1);
  if(spNorm>0.05&&trail.length>2){
    ctx.fillStyle='#ffb36b';
    for(let i=1;i<trail.length;i++){
      const f = 1 - i/trail.length;
      ctx.globalAlpha=f*0.3*spNorm; ctx.beginPath(); ctx.arc(trail[i].x,trail[i].y,1.5+3.5*f,0,TAU); ctx.fill();
    }
  }
  ctx.globalAlpha=1;
  drawToy(now);
  ctx.textAlign='center'; ctx.textBaseline='middle';
  for(const p of cries){
    const t = p.age/p.life;
    const r = Math.round(255 + (205-255)*p.red);
    const g = Math.round(176 + (18-176)*p.red);
    const b = Math.round(102 + (18-102)*p.red);
    ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.rot*t);
    ctx.globalAlpha=(1-t)*(1-t)*0.95;
    ctx.font=`${(p.size*(1+0.5*t)).toFixed(1)}px ${FONT}`;
    ctx.shadowColor=`rgb(${r},${g},${b})`; ctx.shadowBlur=18*(1-t);
    ctx.fillStyle=`rgb(${r},${g},${b})`; ctx.fillText(p.text,0,0);
    ctx.shadowBlur=0; ctx.restore();
  }
  ctx.globalAlpha=1;
  if(fgLayer) ctx.drawImage(fgLayer,0,0,W,H);
}
function drawToy(now){
  const dx = tube.x - stick.x, dy = tube.y - stick.y;
  const d = Math.hypot(dx,dy) || 1e-6;
  const ux = dx/d, uy = dy/d;
  ctx.strokeStyle='rgba(216,74,53,0.92)'; ctx.lineWidth=1.6;
  ctx.beginPath(); ctx.moveTo(stick.x,stick.y);
  if(d < ROPE_LEN*0.97){
    const sag = (ROPE_LEN - d)*0.55;
    ctx.quadraticCurveTo((stick.x+tube.x)/2,(stick.y+tube.y)+sag,tube.x,tube.y);
  }else ctx.lineTo(tube.x,tube.y);
  ctx.stroke();
  const sa = 1.15, sdx = Math.cos(sa), sdy = Math.sin(sa);
  ctx.save(); ctx.translate(stick.x,stick.y);
  if(!stickGrad){
    stickGrad = ctx.createLinearGradient(0,0,sdx*88,sdy*88);
    stickGrad.addColorStop(0,'#e2cd9a'); stickGrad.addColorStop(1,'#a8894f');
  }
  ctx.strokeStyle=stickGrad; ctx.lineWidth=5; ctx.lineCap='round';
  ctx.beginPath(); ctx.moveTo(sdx*8,sdy*8); ctx.lineTo(sdx*88,sdy*88); ctx.stroke();
  ctx.strokeStyle='rgba(255,240,200,0.35)'; ctx.lineWidth=1.4;
  ctx.beginPath(); ctx.moveTo(sdx*12-sdy*1.4,sdy*12+sdx*1.4); ctx.lineTo(sdx*76-sdy*1.4,sdy*76+sdx*1.4); ctx.stroke();
  const bead = (bx,by,r)=>{
    ctx.fillStyle='#c23324'; ctx.beginPath(); ctx.arc(bx,by,r); ctx.fill();
    ctx.fillStyle='rgba(255,200,180,0.55)'; ctx.beginPath(); ctx.arc(bx-r*0.3,by-r*0.35,r*0.32); ctx.fill();
  };
  bead(sdx*14,sdy*14,4.6); bead(sdx*4,sdy*4,6);
  ctx.restore();
  let icon = rps >=6.5 ? toyIconFast : toyIcon;
  const ratio = clamp(rps/6.5,0,1);
  const interval = 0.65 + (0.08-0.65)*ratio;
  if(Math.floor(now/interval)%2) icon = toyIconFast;
  if(!icon.complete) icon = toyIconFast;
  const redA = redFilterStrength(now);
  toyTintCtx.clearRect(0,0,TOY_ICON_SIZE,TOY_ICON_SIZE);
  toyTintCtx.drawImage(icon,0,0,TOY_ICON_SIZE,TOY_ICON_SIZE);
  toyTintCtx.globalCompositeOperation='source-atop';
  toyTintCtx.fillStyle=`rgba(205,18,18,${redA})`;
  toyTintCtx.fillRect(0,0,TOY_ICON_SIZE,TOY_ICON_SIZE);
  ctx.save(); ctx.translate(tube.x,tube.y);
  ctx.rotate(Math.atan2(uy,ux)-Math.PI/2);
  ctx.drawImage(toyTintCanvas,-TOY_ICON_SIZE/2,-TOY_ICON_SIZE,TOY_ICON_SIZE,TOY_ICON_SIZE);
  ctx.restore();
}
// 统计DOM
const stEls = {
  root:document.getElementById('stats'),
  wahs:document.getElementById('stWahs'),
  mine:document.getElementById('stMine'),
  mineWrap:document.getElementById('stMineWrap'),
};
let myWah = 0;
try{
  myWah = parseInt(localStorage.getItem('zzl_mywah') || '0',10) || 0;
}catch(e){}
function renderMine(){
  stEls.mine.textContent = String(myWah);
}
function addWah(n){
  myWah += n;
  renderMine();
  stEls.mineWrap.classList.remove('minepop');
  void stEls.mineWrap.offsetWidth;
  stEls.mineWrap.classList.add('minepop');
  clearTimeout(window.mySaveTimer);
  window.mySaveTimer = setTimeout(()=>{
    try{localStorage.setItem('zzl_mywah',String(myWah));}catch(e){}
  },800);
}
renderMine();
// 自动甩、甩手机按钮
const autoBtn = document.getElementById('autoBtn');
const shakeBtn = document.getElementById('shakeBtn');

function setAuto(on){
  auto.on = on;
  autoBtn.classList.toggle('on',on);
  autoBtn.textContent = on ? '停一停' : '自动甩';
  if(on){
    shakeMode = false;
    shakeBtn.classList.remove('on');
    interacted = true;
    auto.cx = clamp(stick.x,W*0.28,W*0.72);
    auto.cy = clamp(stick.y,H*0.26,H*0.6);
    auto.phase = Math.atan2(stick.y-auto.cy,stick.x-auto.cx);
    ensureAudio();
    playRandomAudio();
  }
}
autoBtn.addEventListener('click',e=>{
  e.stopPropagation();
  setAuto(!auto.on);
});

// 甩手机按钮逻辑
function setShakeMode(on){
  shakeMode = on;
  shakeBtn.classList.toggle('on', on);
  if(on){
    auto.on = false;
    autoBtn.classList.remove('on');
    autoBtn.textContent = '自动甩';
    shakeTimer = 4; // 持续4秒摇晃
    interacted = true;
    auto.cx = clamp(stick.x,W*0.28,W*0.72);
    auto.cy = clamp(stick.y,H*0.26,H*0.6);
    auto.phase = Math.atan2(stick.y-auto.cy,stick.x-auto.cx);
    ensureAudio();
    playRandomAudio();
  }
}
shakeBtn.addEventListener('click',e=>{
  e.stopPropagation();
  setShakeMode(!shakeMode);
});

// 画布拖拽
cv.addEventListener('pointerdown',e=>{
  if(pointer.down) return;
  pointer.down = true; pointer.id = e.pointerId;
  if(e.pointerType === 'touch'){
    moonReveal.touchX = e.clientX;
    moonReveal.touchY = e.clientY;
    moonReveal.touchReady = false;
    clearTimeout(moonReveal.holdTimer);
    moonReveal.holdTimer = setTimeout(()=>{
      moonReveal.touchReady = true;
      setMoonReveal(moonReveal.touchX,moonReveal.touchY,isNearMoon(moonReveal.touchX,moonReveal.touchY));
    },550);
  }
  pointer.lift = e.pointerType === 'touch' ? Math.min(110,ROPE_LEN*0.9) : 0;
  interacted = true;
  cv.classList.add('holding');
  cv.setPointerCapture(e.pointerId);
  if(auto.on) setAuto(false);
  if(shakeMode) setShakeMode(false);
  target.x = e.clientX;
  target.y = Math.max(12,e.clientY-pointer.lift);
  ensureAudio(); playRandomAudio();
});
cv.addEventListener('pointermove',e=>{
  if(e.pointerType === 'mouse') setMoonReveal(e.clientX,e.clientY,isNearMoon(e.clientX,e.clientY));
  else if(e.pointerType === 'touch' && pointer.down && e.pointerId === pointer.id){
    moonReveal.touchX = e.clientX; moonReveal.touchY = e.clientY;
    if(moonReveal.touchReady) setMoonReveal(e.clientX,e.clientY,isNearMoon(e.clientX,e.clientY));
  }
  if(!pointer.down || e.pointerId !== pointer.id) return;
  target.x = e.clientX; target.y = Math.max(12,e.clientY-pointer.lift);
});
function releaseEv(e){
  if(pointer.down && e && e.pointerId !== pointer.id) return;
  clearTimeout(moonReveal.holdTimer);
  moonReveal.holdTimer = 0; moonReveal.touchReady = false;
  if(!e || e.pointerType !== 'mouse') moonReveal.visible = false;
  pointer.down = false; pointer.id = null;
  cv.classList.remove('holding');
  ensureAudio();
}
cv.addEventListener('pointerup',releaseEv);
cv.addEventListener('pointercancel',releaseEv);
cv.addEventListener('pointerleave',e=>{
  if(e.pointerType === 'mouse') moonReveal.visible = false;
});
// 全局交互解锁音频
['touchend','click','keydown'].forEach(type=>{
  document.addEventListener(type,()=>ensureAudio(),{capture:true,passive:true});
});
// 解锁弹窗
const unlockEl = document.getElementById('unlock');
unlockEl.addEventListener('click',e=>{
  e.stopPropagation(); ensureAudio();
});
function syncUnlock(){
  if(audioReady){
    if(!unlockEl.hidden && !unlockEl.classList.contains('gone')){
      unlockEl.classList.add('gone');
      setTimeout(()=>{if(unlockEl.classList.contains('gone')) unlockEl.hidden=true;},600);
    }
  }else if(needSoundTime>1.2){
    unlockEl.classList.remove('gone'); unlockEl.hidden = false;
  }
}
window.addEventListener('keydown',e=>{
  if(e.code === 'Space' && !e.repeat){
    e.preventDefault(); setAuto(!auto.on);
  }
});
cv.addEventListener('contextmenu',e=>e.preventDefault());
// 渲染循环
let last = performance.now();
let hudTimer = 0;
const rpsEl = document.getElementById('rps');
function frame(now){
  if(window.innerWidth>0 && (window.innerWidth !== W || window.innerHeight !== H)) resize();
  const dt = Math.min(0.05,(now-last)/1000) || 0.016;
  last = now;
  update(dt);
  draw(now/1000,dt);
  hudTimer -= dt;
  if(hudTimer <= 0){
    hudTimer = 0.15;
    rpsEl.textContent = rps.toFixed(1);
    syncUnlock();
  }
  requestAnimationFrame(frame);
}
// 页面初始化
window.addEventListener('resize',resize);
initAudioElements();
resize();
requestAnimationFrame(frame);