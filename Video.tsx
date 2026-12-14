import React, {useMemo} from 'react';
import {AbsoluteFill, Audio, Composition, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {ThreeCanvas} from '@remotion/three';
import {useThree} from '@react-three/fiber';
import * as THREE from 'three';

type Word = {w: string; s: number; e: number};
type Props = {words: Word[]; duration: number; sfx: boolean};
type V3 = [number, number, number];

// ---------------------------------------------------------------- helpers
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const ease = (x: number) => { const t = clamp(x); return t * t * (3 - 2 * t); };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const mix3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

// ---------------------------------------------------------------- beats from narration
const beats = (words: Word[], duration: number) => {
  const seq = words.map((w) => norm(w.w));
  let from = 0;
  const at = (phrase: string, frac: number) => {
    const k = phrase.split(' ').map(norm);
    for (let i = from; i <= seq.length - k.length; i++) {
      if (k.every((x, j) => seq[i + j] === x)) { from = i + 1; return words[i].s; }
    }
    return duration * frac;
  };
  // order matters: each search starts after the previous hit
  return {
    search: at('He was searching', 0.08), torch: at('Then his torch', 0.12),
    size: at('about six metres', 0.16), branch: at('She looked like', 0.20),
    closer: at('Just a little', 0.23), sudden: at('Suddenly', 0.27),
    teeth: at('teeth caught', 0.29), coils: at('Heavy loops', 0.33),
    bones: at('But she', 0.36), tests: at('In tests', 0.41),
    blur: at('His torchlight', 0.49), froze: at('So he froze', 0.51),
    against: at('Against her', 0.56), thump: at('Thump', 0.59),
    feel: at('Boas can feel', 0.63), study: at('In another study', 0.66),
    choice: at('Max had no', 0.74), boots: at('Boots splashed', 0.77),
    guide: at('His guide', 0.79), air: at('Air rushed', 0.85),
    slid: at('The python slid', 0.87), photo: at('Max never got', 0.91),
    hold: at('You can hold', 0.94), heart: at('but your heart', 0.96),
  };
};
type Beats = ReturnType<typeof beats>;

// ---------------------------------------------------------------- canvas textures
const canvasTex = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d') as CanvasRenderingContext2D);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};

const speckle = (base: string, dots: string[], seed: number, size = 512, count = 2600, streak = false) => {
  const r = rng(seed);
  const t = canvasTex(size, size, (g) => {
    g.fillStyle = base; g.fillRect(0, 0, size, size);
    for (let i = 0; i < count; i++) {
      g.fillStyle = dots[Math.floor(r() * dots.length)];
      g.globalAlpha = 0.25 + r() * 0.5;
      const x = r() * size, y = r() * size;
      if (streak) g.fillRect(x, y, 2 + r() * 5, 20 + r() * 80);
      else { g.beginPath(); g.ellipse(x, y, 1 + r() * 9, 1 + r() * 5, r() * 3, 0, 7); g.fill(); }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
};

type Look = {
  who: 'max' | 'guide' | 'helper';
  face: 'calm' | 'sly' | 'shock' | 'scared' | 'dizzy' | 'closed' | 'relief' | 'sad' | 'shout';
  arms: 'idle' | 'camera' | 'up' | 'limp' | 'torch' | 'pull';
  talk: boolean; step: number;
};

const INK = '#241a1c';

// Pill-bodied cut-out character, 600x900, feet at y=870
const drawCharacter = (g: CanvasRenderingContext2D, o: Look) => {
  g.lineCap = 'round'; g.lineJoin = 'round';
  const ink = (w: number) => { g.strokeStyle = INK; g.lineWidth = w; g.stroke(); };
  const path = (pts: number[][]) => { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); pts.slice(1).forEach((p) => g.lineTo(p[0], p[1])); };
  const poly = (pts: number[][], fill: string, w = 12) => { path(pts); g.closePath(); g.fillStyle = fill; g.fill(); ink(w); };
  const oval = (x: number, y: number, rx: number, ry: number, fill: string, w = 0, rot = 0) => {
    g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); if (w) ink(w);
  };
  const shirt = o.who === 'max' ? '#c99a4b' : o.who === 'guide' ? '#4f7d52' : '#3f74b5';

  // legs
  const s = o.step * 46;
  [[262, -1], [338, 1]].forEach(([x, d]) => {
    path([[x, 650], [x + d * 18 + s * d, 755], [x + d * 8 + s * d * 1.5, 855]]); ink(17);
    oval(x + d * 20 + s * d * 1.5, 862, 30, 15, INK);
  });

  // body
  g.beginPath(); g.moveTo(215, 420);
  g.bezierCurveTo(190, 520, 180, 690, 255, 692);
  g.bezierCurveTo(300, 700, 410, 700, 405, 640);
  g.bezierCurveTo(415, 520, 400, 420, 370, 405);
  g.closePath();
  const grad = g.createLinearGradient(190, 400, 420, 700);
  grad.addColorStop(0, shirt); grad.addColorStop(1, '#6a4a33');
  g.fillStyle = shirt; g.fill();
  g.save(); g.clip(); g.globalAlpha = 0.45; g.fillStyle = grad; g.fillRect(320, 380, 120, 340); g.restore();
  g.globalAlpha = 1; ink(14);
  path([[300, 440], [300, 640]]); ink(7);
  [470, 525, 580].forEach((y) => oval(300, y, 8, 8, INK));
  [[225, 500], [330, 500]].forEach(([x, y]) => { g.strokeStyle = INK; g.lineWidth = 7; g.strokeRect(x, y, 52, 50); });
  g.fillStyle = '#5a3a26'; g.fillRect(205, 628, 196, 30); g.fillStyle = '#e6b84a'; g.fillRect(284, 626, 36, 34);
  if (o.who === 'max') { path([[220, 430], [395, 625]]); g.strokeStyle = '#6b4228'; g.lineWidth = 20; g.stroke(); }

  // head
  g.beginPath(); g.ellipse(300, 272, 148, 152, 0.05, 0, Math.PI * 2);
  g.fillStyle = '#fdf9f4'; g.fill();
  g.save(); g.clip(); g.globalAlpha = 0.5; oval(395, 330, 110, 150, '#e6dde6'); g.restore(); g.globalAlpha = 1;
  g.beginPath(); g.ellipse(300, 272, 148, 152, 0.05, 0, Math.PI * 2); ink(14);

  // eyes and brows
  const brow = (x: number, y: number, d: number, tilt: number) =>
    poly([[x - d * 40, y - tilt - 2], [x + d * 30, y + tilt - 10], [x + d * 28, y + tilt + 12]], INK, 4);
  const f = o.face;
  const tilt = f === 'shock' || f === 'scared' || f === 'sad' || f === 'shout' ? -13 : f === 'sly' ? 11 : 2;
  const by = f === 'shock' || f === 'shout' ? 193 : f === 'sly' ? 218 : 208;
  brow(245, by, 1, tilt); brow(362, by - (f === 'sly' ? 10 : 0), -1, tilt);
  [245, 362].forEach((x, i) => {
    const y = 262;
    if (f === 'closed' || f === 'relief') { g.beginPath(); g.arc(x, y - 8, 24, 0.25, Math.PI - 0.25); ink(11); }
    else if (f === 'dizzy') { g.beginPath(); for (let a = 0; a < 12; a += 0.4) g.lineTo(x + Math.cos(a) * a * 2.3, y + Math.sin(a) * a * 2.3); ink(7); }
    else if (f === 'shock' || f === 'scared' || f === 'shout') { oval(x, y, 27, 34, '#fff', 8); oval(x + (i ? -4 : 4), y + 4, 11, 14, INK); }
    else { oval(x, y, 17, 27, INK); if (f === 'sly' || f === 'sad') { g.fillStyle = '#fdf9f4'; g.fillRect(x - 25, y - 34, 50, 24); path([[x - 24, y - 10], [x + 24, y - 10]]); ink(9); } oval(x - 5, y - 1, 4, 5, '#fff'); }
  });

  // mouth
  const my = 352;
  if (f === 'shout' || (o.talk && f !== 'closed')) { oval(305, my, 32, f === 'shout' ? 42 : 24, '#5a1f26', 9); oval(305, my + 14, 18, 8, '#d9646a'); }
  else if (f === 'shock') oval(305, my, 18, 24, '#5a1f26', 9);
  else if (f === 'scared' || f === 'dizzy') { path([[268, my + 8], [287, my - 6], [306, my + 8], [325, my - 6], [344, my + 8]]); ink(9); }
  else if (f === 'sad') { g.beginPath(); g.arc(305, my + 30, 34, Math.PI + 0.6, Math.PI * 2 - 0.6); ink(10); }
  else if (f === 'closed') { path([[285, my], [325, my]]); ink(10); }
  else { g.beginPath(); g.arc(305, my - 24, 40, 0.55, f === 'sly' ? 1.8 : 2.4); ink(10); }
  if (f === 'scared' || f === 'dizzy') { g.beginPath(); g.moveTo(425, 195); g.quadraticCurveTo(455, 245, 425, 250); g.quadraticCurveTo(398, 245, 425, 195); g.fillStyle = '#8fd0ee'; g.fill(); ink(7); }

  // hats
  g.save(); g.translate(300, 158); g.rotate(o.who === 'max' ? -0.09 : 0.07);
  if (o.who === 'helper') {
    g.beginPath(); g.ellipse(0, 6, 142, 70, 0, Math.PI, Math.PI * 2); g.closePath(); g.fillStyle = '#d9533f'; g.fill(); ink(12);
    poly([[-140, 0], [-195, 34], [-132, 36]], '#d9533f', 10);
  } else {
    const hat = o.who === 'max' ? '#9b7443' : '#546144';
    g.beginPath(); g.moveTo(-105, 12); g.bezierCurveTo(-100, -105, -40, -112, 0, -92); g.bezierCurveTo(45, -112, 105, -98, 108, 12); g.closePath(); g.fillStyle = hat; g.fill(); ink(13);
    g.beginPath(); g.moveTo(-200, 14); g.quadraticCurveTo(0, -30, 200, 4); g.quadraticCurveTo(0, 66, -200, 14); g.closePath(); g.fillStyle = hat; g.fill(); ink(13);
    path([[-104, -10], [0, -22], [106, -12]]); g.strokeStyle = '#4b2f22'; g.lineWidth = 20; g.stroke();
    if (o.who === 'guide') { oval(0, -34, 30, 30, '#ffd45a', 9); oval(0, -34, 12, 12, '#fffbe0'); }
  }
  g.restore();

  // arms
  const arm = (pts: number[][]) => { g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); g.quadraticCurveTo(pts[1][0], pts[1][1], pts[2][0], pts[2][1]); ink(17); oval(pts[2][0], pts[2][1], 24, 24, INK); };
  if (o.arms === 'camera') {
    poly([[350, 462], [500, 462], [500, 560], [350, 560]], '#3a3f48'); poly([[378, 440], [430, 440], [430, 464], [378, 464]], '#3a3f48', 9);
    oval(425, 511, 37, 37, '#8fc7e8', 11); oval(414, 500, 9, 9, '#fff');
    arm([[220, 470], [200, 610], [358, 540]]); arm([[385, 462], [560, 450], [500, 530]]);
  } else if (o.arms === 'up') { arm([[220, 470], [90, 470], [105, 320]]); arm([[385, 462], [520, 470], [500, 315]]); }
  else if (o.arms === 'limp') { arm([[220, 470], [140, 560], [145, 680]]); arm([[385, 462], [465, 560], [455, 680]]); }
  else if (o.arms === 'torch') {
    arm([[220, 470], [150, 560], [180, 640]]); arm([[385, 462], [470, 560], [505, 505]]);
    poly([[478, 488], [565, 465], [580, 520], [492, 535]], '#59616c', 10); oval(575, 492, 13, 30, '#fff3ae', 8, -0.25);
  } else if (o.arms === 'pull') { arm([[240, 470], [330, 620], [500, 570]]); arm([[385, 462], [470, 480], [535, 555]]); }
  else { arm([[220, 470], [145, 540], [175, 640]]); arm([[385, 462], [460, 540], [430, 640]]); }
};

// ---------------------------------------------------------------- python geometry
const SEG = 150, RAD = 14, N = 24;
const radiusAt = (u: number) => {
  const pts = [[0, 0.015], [0.12, 0.09], [0.35, 0.19], [0.6, 0.21], [0.85, 0.15], [0.94, 0.115], [1, 0.12]];
  for (let i = 1; i < pts.length; i++) if (u <= pts[i][0]) return lerp(pts[i - 1][1], pts[i][1], (u - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]));
  return 0.12;
};

const scaleTexture = () => {
  const r = rng(11);
  const t = canvasTex(2048, 256, (g) => {
    g.fillStyle = '#8a7436'; g.fillRect(0, 0, 2048, 256);
    g.fillStyle = '#e9d9a6'; g.fillRect(0, 0, 2048, 45); g.fillRect(0, 211, 2048, 45);
    for (let i = 0; i < 16; i++) {
      const x = i * 128 + 64;
      const diamond = (dx: number, w: number, h: number, c: string) => {
        g.beginPath(); g.moveTo(x - w + dx, 128); g.lineTo(x + dx, 128 - h); g.lineTo(x + w + dx, 128); g.lineTo(x + dx, 128 + h); g.closePath(); g.fillStyle = c; g.fill();
      };
      diamond(0, 70, 66, '#1d1a12'); diamond(0, 50, 46, '#c79a3a'); diamond(0, 22, 20, '#5c4a22');
      [62, 194].forEach((y) => { g.fillStyle = '#1d1a12'; g.beginPath(); g.ellipse(x + 64, y, 34, 22, 0, 0, 7); g.fill(); g.fillStyle = '#efe6c4'; g.beginPath(); g.ellipse(x + 64, y, 12, 9, 0, 0, 7); g.fill(); });
    }
    g.strokeStyle = 'rgba(20,14,4,0.28)'; g.lineWidth = 2;
    for (let x = 0; x < 2060; x += 17) for (let y = 0; y < 262; y += 13) { g.beginPath(); g.arc(x + ((y / 13) % 2) * 8, y, 8, -1.3, 1.3); g.stroke(); }
    for (let x = 0; x < 2048; x += 34) { g.strokeStyle = 'rgba(90,60,20,0.4)'; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + r() * 5, 44); g.moveTo(x, 212); g.lineTo(x, 256); g.stroke(); }
  });
  t.wrapS = THREE.RepeatWrapping;
  return t;
};

const makeSnake = () => {
  const geo = new THREE.BufferGeometry();
  const count = (SEG + 1) * (RAD + 1);
  const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), uv = new Float32Array(count * 2);
  const idx: number[] = [];
  for (let i = 0; i <= SEG; i++) for (let j = 0; j <= RAD; j++) {
    const k = i * (RAD + 1) + j;
    uv[k * 2] = (i / SEG) * 1.6; uv[k * 2 + 1] = j / RAD;
    if (i < SEG && j < RAD) idx.push(k, k + RAD + 1, k + 1, k + 1, k + RAD + 1, k + RAD + 2);
  }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const skin = new THREE.MeshStandardMaterial({map: scaleTexture(), roughness: 0.5, metalness: 0.05, side: THREE.DoubleSide});
  const body = new THREE.Mesh(geo, skin);
  body.castShadow = true; body.receiveShadow = true; body.frustumCulled = false;

  // head: overlapping rounded forms, +z is forward
  const head = new THREE.Group();
  const olive = new THREE.MeshStandardMaterial({color: '#8a7436', roughness: 0.5});
  const dark = new THREE.MeshStandardMaterial({color: '#1d1a12', roughness: 0.6});
  const cream = new THREE.MeshStandardMaterial({color: '#e9d9a6', roughness: 0.6});
  const ball = (m: THREE.Material, s: V3, p: V3, parent: THREE.Object3D = head) => {
    const o = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), m);
    o.scale.set(...s); o.position.set(...p); o.castShadow = true; parent.add(o); return o;
  };
  ball(olive, [0.17, 0.11, 0.2], [0, 0.02, 0]);
  ball(olive, [0.12, 0.075, 0.2], [0, 0.025, 0.16]);
  ball(dark, [0.035, 0.02, 0.24], [0, 0.118, 0.07]);
  const jaw = new THREE.Group(); jaw.position.set(0, -0.025, -0.05); head.add(jaw);
  ball(cream, [0.125, 0.04, 0.22], [0, -0.02, 0.17], jaw);
  [-1, 1].forEach((d) => {
    ball(new THREE.MeshBasicMaterial({color: '#ffae1f'}), [0.047, 0.047, 0.047], [d * 0.115, 0.07, 0.14]);
    ball(dark, [0.012, 0.04, 0.016], [d * 0.158, 0.07, 0.155]);
    ball(dark, [0.05, 0.022, 0.09], [d * 0.11, 0.115, 0.13]);
    ball(dark, [0.014, 0.012, 0.014], [d * 0.05, 0.055, 0.345]);
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.08, 6), cream);
    tooth.position.set(d * 0.07, -0.05, 0.27); tooth.rotation.x = Math.PI; head.add(tooth);
  });
  const tongue = new THREE.Group(); tongue.position.set(0, -0.015, 0.33); head.add(tongue);
  const red = new THREE.MeshBasicMaterial({color: '#7a1f33'});
  [0, -1, 1].forEach((d) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.008, d ? 0.09 : 0.14), red);
    m.position.set(d * 0.026, 0, d ? 0.17 : 0.07); m.rotation.y = d * 0.5; tongue.add(m);
  });
  head.scale.setScalar(1.25);

  const T = new THREE.Vector3(), n = new THREE.Vector3(), b = new THREE.Vector3(), p = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  const update = (pts: V3[], time: number, mouth: number) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(...q)), false, 'centripetal');
    n.set(0, 1, 0);
    for (let i = 0; i <= SEG; i++) {
      const u = i / SEG;
      curve.getPoint(u, p); curve.getTangent(u, T);
      n.addScaledVector(up, 0.12).addScaledVector(T, -n.dot(T));
      if (n.lengthSq() < 1e-4) n.set(1, 0, 0).addScaledVector(T, -T.x);
      n.normalize(); b.crossVectors(T, n).normalize();
      const r = radiusAt(u) * (1 + 0.025 * Math.sin(time * 2.4 - u * 9));
      for (let j = 0; j <= RAD; j++) {
        const a = (j / RAD) * Math.PI * 2 - Math.PI;
        const c = Math.cos(a), s = Math.sin(a), k = (i * (RAD + 1) + j) * 3;
        const nx = c * n.x + s * b.x, ny = c * n.y + s * b.y, nz = c * n.z + s * b.z;
        pos[k] = p.x + r * nx; pos[k + 1] = p.y + r * ny; pos[k + 2] = p.z + r * nz;
        nor[k] = nx; nor[k + 1] = ny; nor[k + 2] = nz;
      }
    }
    geo.attributes.position.needsUpdate = true;
    geo.attributes.normal.needsUpdate = true;
    curve.getPoint(1, p); curve.getTangent(1, T);
    head.position.copy(p).addScaledVector(T, 0.1);
    head.lookAt(p.x + T.x * 3, p.y + T.y * 3, p.z + T.z * 3);
    jaw.rotation.x = mouth * 0.75;
    const flick = Math.max(0, Math.sin(time * 5.5)) * (Math.sin(time * 1.7) > 0 ? 1 : 0);
    tongue.scale.set(1, 1, 0.2 + flick); tongue.visible = flick > 0.05;
  };
  return {body, head, update};
};

// ---------------------------------------------------------------- python poses (tail -> head)
const M: V3 = [0, 0, 0.6]; // where Max stands during the attack
const make = (f: (i: number, u: number) => V3): V3[] => Array.from({length: N}, (_, i) => f(i, i / (N - 1)));
const branchPose = make((_, u) => [lerp(-3.9, 1.45, u), 0.2 + 0.03 * Math.sin(u * 14), lerp(-2.6, 0.35, u * u) + 0.2 * Math.sin(u * 9)]);
const rearPose = make((i, u) => {
  const p = branchPose[i], k = ease((u - 0.68) / 0.32);
  return [p[0] - k * 0.15, p[1] + k * 1.05, p[2] + k * 0.25];
});
const strikePose = make((i, u) => mix3(rearPose[i], [M[0] + 0.28, 0.5, M[2] + 0.25], Math.pow(clamp((u - 0.62) / 0.38), 2)));
const neck: V3[] = [[0.82, 1.18, 0.82], [1.05, 1.4, 0.92], [1.12, 1.66, 1.0], [0.98, 1.8, 1.08], [0.78, 1.72, 1.16]];
const wrapPose = (radius: number): V3[] => make((i) => {
  if (i < 4) return [[-2.3, 0.07, 1.1], [-1.75, 0.1, 0.5], [-1.2, 0.14, -0.1], [-0.55, 0.24, -0.15]][i] as V3;
  if (i < 19) {
    const k = (i - 4) / 14, a = -Math.PI / 2 + k * Math.PI * 4.5;
    return [M[0] + Math.cos(a) * radius, 0.38 + 0.68 * k, M[2] + Math.sin(a) * radius];
  }
  return neck[i - 19];
});
const loosePose: V3[] = make((i) => {
  if (i < 4) return [[-1.05, 0.78, 1.05], [-1.3, 0.55, 0.6], [-1.3, 0.25, 0.1], [-1.0, 0.18, -0.25]][i] as V3;
  if (i < 19) {
    const k = (i - 4) / 14, a = -Math.PI / 2 + k * Math.PI * 3;
    return [M[0] + Math.cos(a) * (1.05 + k * 0.3), 0.18, M[2] + Math.sin(a) * (1.0 + k * 0.2) - k * 0.4];
  }
  return [[1.55, 0.2, -0.1], [1.9, 0.25, -0.4], [2.1, 0.35, -0.75], [1.95, 0.45, -1.1], [1.65, 0.48, -1.3]][i - 19] as V3;
});
const route = new THREE.CatmullRomCurve3(
  [[-1, 0.2, 0.3], [0.9, 0.2, -0.3], [2.2, 0.2, -1.8], [0.7, 0.2, -3.6], [1.6, 0.1, -5.6], [2.6, -0.5, -6.8], [4.5, -1.4, -7.4], [7, -1.6, -7.6]]
    .map((q) => new THREE.Vector3(...(q as V3))), false, 'centripetal');
const slidePose = (prog: number, time: number): V3[] => make((_, u) => {
  const s = clamp(u * 0.42 + prog * 0.58);
  const p = route.getPoint(s);
  return [p.x + 0.2 * Math.sin(u * 13 - time * 5), p.y, p.z];
});
const blend = (a: V3[], b: V3[], w: (u: number) => number) => make((i, u) => mix3(a[i], b[i], ease(w(u))));

const snakeAt = (t: number, B: Beats) => {
  const beat = t > B.against && t < B.choice ? Math.pow(Math.max(0, Math.sin((t - B.against) * Math.PI * 2.66)), 6) : 0;
  const tight = lerp(0.62, 0.5, ease((t - B.coils - 1.5) / 3)) - beat * 0.025;
  const wrap = wrapPose(tight);
  let pts: V3[] = branchPose, mouth = 0;
  if (t < B.search) { pts = wrap; }
  else if (t < B.sudden) pts = branchPose;
  else if (t < B.teeth) { pts = blend(branchPose, rearPose, () => (t - B.sudden) / 0.45); mouth = ease((t - B.sudden) / 0.5); }
  else if (t < B.coils) { pts = blend(rearPose, strikePose, () => (t - B.teeth) / 0.22); mouth = t < B.teeth + 0.25 ? 1 : 0.15; }
  else if (t < B.guide) pts = blend(strikePose, wrap, (u) => ((t - B.coils) / 2.4) * 1.6 - (1 - u) * 0.6);
  else if (t < B.slid) pts = blend(wrap, loosePose, (u) => ((t - B.guide - 0.3) / Math.max(1.5, B.air - B.guide - 0.6)) * 1.7 - u * 0.7);
  else {
    const k = t - B.slid;
    pts = blend(loosePose, slidePose(clamp((k - 0.9) / 4.5), t), () => k / 1.1);
  }
  return {pts, mouth, beat};
};

// ---------------------------------------------------------------- world
const groundY = (x: number, z: number) => {
  const river = ease(1 - Math.abs(z + 7) / 2);
  const hills = ease((Math.hypot(x * 1.3, z) - 6) / 10);
  return hills * (Math.sin(x * 0.45) * Math.cos(z * 0.37) * 0.9 + 0.5) - river * 0.8;
};

const buildWorld = () => {
  const root = new THREE.Group();
  const r = rng(42);
  const add = <T extends THREE.Object3D>(o: T) => { root.add(o); return o; };
  const lambert = (color: string, map?: THREE.Texture) => new THREE.MeshLambertMaterial({color, map: map ?? null});

  // sky
  const skyTex = canvasTex(1024, 1024, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 1024);
    gr.addColorStop(0, '#17324a'); gr.addColorStop(0.32, '#2f6673'); gr.addColorStop(0.45, '#d99a57'); gr.addColorStop(0.52, '#ffd994'); gr.addColorStop(1, '#2a4a3a');
    g.fillStyle = gr; g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 380; i++) { g.fillStyle = `rgba(255,225,190,${0.02 + r() * 0.08})`; g.beginPath(); g.ellipse(r() * 1024, 150 + r() * 320, 20 + r() * 90, 5 + r() * 20, 0, 0, 7); g.fill(); }
  });
  const skyMat = new THREE.MeshBasicMaterial({map: skyTex, side: THREE.BackSide, fog: false});
  add(new THREE.Mesh(new THREE.SphereGeometry(70, 32, 24), skyMat));

  // terrain
  const soil = speckle('#7d6a42', ['#3e5227', '#a98d58', '#4a3a22', '#6d8a3a', '#c2a970'], 3);
  soil.repeat.set(14, 14);
  const ground = new THREE.PlaneGeometry(70, 70, 140, 140);
  ground.rotateX(-Math.PI / 2);
  const gp = ground.attributes.position;
  for (let i = 0; i < gp.count; i++) gp.setY(i, groundY(gp.getX(i), gp.getZ(i)));
  ground.computeVertexNormals();
  const floor = add(new THREE.Mesh(ground, lambert('#ffffff', soil)));
  floor.receiveShadow = true;
  const ripple = speckle('#2f6a70', ['#9fd8d0', '#1c454f', '#d8b978'], 9, 256, 700);
  ripple.repeat.set(10, 1);
  const water = add(new THREE.Mesh(new THREE.PlaneGeometry(70, 3.6), new THREE.MeshLambertMaterial({map: ripple, transparent: true, opacity: 0.88})));
  water.rotation.x = -Math.PI / 2; water.position.set(0, -0.12, -7);

  // far mountains
  for (let i = 0; i < 9; i++) {
    const m = add(new THREE.Mesh(new THREE.ConeGeometry(7 + r() * 5, 6 + r() * 6, 7), lambert(i % 2 ? '#33625a' : '#487a68')));
    m.position.set(-36 + i * 9, 1.5, -34 - r() * 10);
  }

  // trees with buttress roots, canopy and vines
  const bark = speckle('#6a4a30', ['#2f2016', '#94704a', '#4d6134'], 5, 512, 900, true);
  const trunkMat = lambert('#ffffff', bark);
  const leafMats = ['#2f6a2c', '#48883a', '#1f4f2e', '#6b9a35'].map((c) => new THREE.MeshLambertMaterial({color: c, flatShading: true}));
  const clumpGeo = new THREE.IcosahedronGeometry(1, 1);
  const spots: number[][] = [[-3.6, -2.2], [3.8, -2.8], [-5.5, -5], [5.8, -4.6], [-2.4, -9.5], [2.8, -10.5], [-8, -10], [8, -11], [0.2, -14], [-5, -14], [6, -15], [-9, -2], [9.5, -1]];
  spots.forEach(([x, z], n) => {
    const h = 7 + r() * 3, rad = 0.3 + r() * 0.25;
    const trunk = add(new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.65, rad * 1.25, h, 10, 4), trunkMat));
    trunk.position.set(x, h / 2 - 0.3, z); trunk.castShadow = n < 4;
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + r();
      const root2 = add(new THREE.Mesh(new THREE.ConeGeometry(rad * 0.55, 1.7, 6), trunkMat));
      root2.position.set(x + Math.cos(a) * rad * 1.5, 0.35, z + Math.sin(a) * rad * 1.5);
      root2.rotation.set(Math.sin(a) * 0.65, 0, -Math.cos(a) * 0.65);
    }
    for (let k = 0; k < 9; k++) {
      const c = add(new THREE.Mesh(clumpGeo, leafMats[Math.floor(r() * 4)]));
      c.position.set(x + (r() - 0.5) * 4.2, h - 1.6 + r() * 2.2, z + (r() - 0.5) * 2.5);
      c.scale.set(0.8 + r() * 0.8, 0.5 + r() * 0.4, 0.8 + r() * 0.6); c.rotation.set(r(), r(), r());
    }
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(x, h - 2, z + 0.4), new THREE.Vector3(x + 0.9, h - 4.3 - r(), z + 0.7), new THREE.Vector3(x + 1.9, h - 2.2, z + 0.4)]);
    add(new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.035, 5), leafMats[2]));
  });

  // ferns, broad leaves and grass (instanced)
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, 0); leafShape.quadraticCurveTo(0.24, 0.42, 0, 1); leafShape.quadraticCurveTo(-0.24, 0.42, 0, 0);
  const leafGeo = new THREE.ShapeGeometry(leafShape, 8);
  const lp = leafGeo.attributes.position;
  for (let i = 0; i < lp.count; i++) lp.setZ(i, lp.getY(i) * lp.getY(i) * 0.45);
  leafGeo.computeVertexNormals();
  const dummy = new THREE.Object3D();
  const scatter = (count: number, blades: number, color: string, size: number, spread: number) => {
    const inst = new THREE.InstancedMesh(leafGeo, new THREE.MeshLambertMaterial({color, side: THREE.DoubleSide}), count * blades);
    let k = 0;
    for (let c = 0; c < count; c++) {
      let x = 0, z = 0;
      do { x = (r() - 0.5) * 24; z = -13 + r() * 18; } while ((Math.abs(x) < 3.1 && z > -3.4) || (z < -5 && z > -9));
      const s = size * (0.6 + r() * 0.7);
      for (let j = 0; j < blades; j++) {
        dummy.position.set(x, groundY(x, z), z);
        dummy.rotation.set(0, (j / blades) * Math.PI * 2 + r(), 0);
        dummy.rotateX(spread + r() * 0.3);
        dummy.scale.set(s, s * 1.15, s); dummy.updateMatrix();
        inst.setMatrixAt(k++, dummy.matrix);
      }
    }
    add(inst);
  };
  scatter(70, 9, '#3f8a35', 1.0, 0.55);
  scatter(36, 6, '#1f5b3a', 1.7, 0.35);
  scatter(150, 5, '#8aa23c', 0.42, 0.2);

  // small plants inside the clearing edge and rocks
  const rock = speckle('#77746a', ['#4a4a42', '#a5a294', '#59733a'], 8, 256, 900);
  const rockGeo = new THREE.DodecahedronGeometry(1, 1);
  for (let i = 0; i < 34; i++) {
    const side = i % 2 ? 1 : -1;
    const m = add(new THREE.Mesh(rockGeo, lambert('#ffffff', rock)));
    const s = 0.08 + r() * (i < 8 ? 0.55 : 0.2);
    m.position.set(side * (2.6 + r() * 4), s * 0.3, -4.5 + r() * 6); m.scale.set(s * 1.4, s, s); m.rotation.set(r(), r() * 3, r());
    m.castShadow = i < 8; m.receiveShadow = true;
  }

  // light shafts, mist, fireflies
  const soft = (inner: string) => canvasTex(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 2, 64, 64, 62);
    gr.addColorStop(0, inner); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  });
  const glow = soft('rgba(255,255,255,1)');
  const additive = (color: string, opacity: number) => new THREE.MeshBasicMaterial({map: glow, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide});
  const shaftMat = additive('#ffd28a', 0.2);
  [-3, -0.6, 2.4, 4.6].forEach((x, i) => {
    const s = add(new THREE.Mesh(new THREE.PlaneGeometry(1.1 + i * 0.2, 13), shaftMat));
    s.position.set(x, 4.2, -4.4 - i * 0.5); s.rotation.z = -0.42;
  });
  const mists = Array.from({length: 9}, (_, i) => {
    const s = add(new THREE.Sprite(new THREE.SpriteMaterial({map: glow, color: '#cfe8da', transparent: true, opacity: 0.13, depthWrite: false})));
    s.scale.set(6, 1.6, 1); s.position.set(-9 + i * 2.3, 0.45, -4.5 - (i % 3) * 1.8); return s;
  });
  const flies = Array.from({length: 46}, () => {
    const s = add(new THREE.Sprite(new THREE.SpriteMaterial({map: glow, color: '#e8ff8a', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending})));
    s.userData.p = [(r() - 0.5) * 11, 0.3 + r() * 3.2, -5 + r() * 6, r() * 6.28];
    s.scale.setScalar(0.07); return s;
  });

  // family car silhouette for the size comparison
  const car = add(new THREE.Group());
  const paint = new THREE.MeshLambertMaterial({color: '#e8f4ff', transparent: true, opacity: 0.72, emissive: '#28485c'});
  const shell = new THREE.Shape();
  [[-2.7, 0.35], [-2.65, 0.95], [-1.7, 1.1], [-1.0, 1.75], [0.9, 1.75], [1.65, 1.12], [2.65, 0.98], [2.7, 0.35]]
    .forEach(([x, y], i) => (i ? shell.lineTo(x, y) : shell.moveTo(x, y)));
  car.add(new THREE.Mesh(new THREE.ExtrudeGeometry(shell, {depth: 1.1, bevelEnabled: true, bevelSize: 0.08, bevelThickness: 0.08}), paint));
  [-1.75, 1.75].forEach((x) => {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.34, 20), lambert('#1c252c'));
    w.rotation.x = Math.PI / 2; w.position.set(x, 0.42, 0.55); car.add(w);
  });
  car.position.set(-1.0, 0, -4.4);

  // python
  const snake = makeSnake();
  add(snake.body); add(snake.head);

  // characters: unlit cut-outs on planes
  const cache = new Map<string, THREE.CanvasTexture>();
  const texFor = (o: Look) => {
    const key = [o.who, o.face, o.arms, o.talk, o.step].join('|');
    let t = cache.get(key);
    if (!t) { t = canvasTex(600, 900, (g) => drawCharacter(g, o)); cache.set(key, t); }
    return t;
  };
  const shadowTex = soft('rgba(0,0,0,0.75)');
  const character = (first: Look) => {
    const holder = add(new THREE.Group());
    const mat = new THREE.MeshBasicMaterial({map: texFor(first), alphaTest: 0.5});
    const plane = new THREE.PlaneGeometry(1.6, 2.4); plane.translate(0, 1.16, 0);
    const mesh = new THREE.Mesh(plane, mat); holder.add(mesh);
    const blob = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.6), new THREE.MeshBasicMaterial({map: shadowTex, transparent: true, depthWrite: false}));
    blob.rotation.x = -Math.PI / 2; blob.position.y = 0.025; holder.add(blob);
    return {holder, mesh, mat, set: (o: Look) => { mat.map = texFor(o); }};
  };
  const max = character({who: 'max', face: 'calm', arms: 'idle', talk: false, step: 0});
  const guide = character({who: 'guide', face: 'shout', arms: 'torch', talk: false, step: 0});
  const helper = character({who: 'helper', face: 'scared', arms: 'pull', talk: false, step: 0});

  // glowing heart
  const heartTex = canvasTex(256, 256, (g) => {
    g.shadowColor = '#ff2a3d'; g.shadowBlur = 34; g.fillStyle = '#ff3b4a';
    g.beginPath(); g.moveTo(128, 210); g.bezierCurveTo(-10, 120, 55, 20, 128, 85); g.bezierCurveTo(201, 20, 266, 120, 128, 210); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 8; g.stroke();
  });
  const heart = add(new THREE.Sprite(new THREE.SpriteMaterial({map: heartTex, transparent: true, depthTest: false, depthWrite: false})));
  heart.renderOrder = 10;

  // broken camera in the mud
  const dropped = add(new THREE.Group());
  dropped.add(new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.25, 0.18), lambert('#2d323a')));
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.14, 16), lambert('#7fbbe0'));
  lens.rotation.x = Math.PI / 2; lens.position.z = 0.14; dropped.add(lens);
  dropped.position.set(0.75, 0.12, 1.4); dropped.rotation.set(0.1, -0.5, 0.35);

  // lights
  const hemi = add(new THREE.HemisphereLight('#bfe0ff', '#4a3a22', 1.4));
  const sun = add(new THREE.DirectionalLight('#ffd9a0', 2.6));
  sun.position.set(-6, 9, 5); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 26});
  sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.03;
  const rim = add(new THREE.DirectionalLight('#6fd8ff', 1.1)); rim.position.set(5, 4, -7);
  const torch = add(new THREE.PointLight('#fff0b8', 0, 9, 1.4));
  const beamGeo = new THREE.ConeGeometry(0.6, 3.6, 20, 1, true); beamGeo.translate(0, -1.8, 0); beamGeo.rotateX(-Math.PI / 2);
  const beam = add(new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({color: '#fff2b0', transparent: true, opacity: 0.11, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide})));

  const update = (t: number, B: Beats, words: Word[]) => {
    const s = snakeAt(t, B);
    snake.update(s.pts, t, s.mouth);
    car.visible = t >= B.size && t < B.branch;
    ripple.offset.x = t * 0.02;
    mists.forEach((m, i) => { m.position.x = -9 + i * 2.3 + Math.sin(t * 0.18 + i) * 1.2; });
    flies.forEach((f) => {
      const [x, y, z, ph] = f.userData.p;
      f.position.set(x + Math.sin(t * 0.5 + ph) * 0.4, y + Math.sin(t * 0.9 + ph * 2) * 0.25, z);
      (f.material as THREE.SpriteMaterial).opacity = 0.35 + 0.5 * Math.max(0, Math.sin(t * 2 + ph * 3));
    });

    // mood: dusk -> night during the attack -> warmer after rescue
    const night = ease((t - B.sudden) / 3) * (1 - ease((t - B.air) / 3) * 0.7);
    hemi.intensity = lerp(1.5, 1.0, night);
    sun.intensity = lerp(2.7, 1.5, night);
    sun.color.set('#ffd9a0').lerp(new THREE.Color('#9fc0ff'), night);
    skyMat.color.set('#ffffff').lerp(new THREE.Color('#546a9a'), night);
    shaftMat.opacity = 0.22 * (1 - night * 0.75);

    // who says what (mouth flaps on dialogue)
    const spoken = words.find((w) => t >= w.s && t < w.e);
    const inQuote = (t > B.closer && t < B.closer + 1.2) || (spoken && norm(spoken.w) === 'help');
    const talk = Boolean(inQuote && Math.floor(t * 9) % 2 === 0);

    // Max
    let face: Look['face'] = 'calm', arms: Look['arms'] = 'idle', step = 0, rot = 0, y = 0;
    let x = M[0], z = M[2];
    if (t < B.search) { face = t > 2.2 ? 'closed' : 'scared'; arms = 'limp'; }
    else if (t < B.closer) {
      const k = ease((t - B.search) / Math.max(1, B.torch - B.search + 1));
      x = lerp(-2.0, -0.35, k); z = lerp(1.5, 0.9, k); arms = 'torch';
      if (k < 0.98) { step = [-1, 0, 1, 0][Math.floor(t * 7) % 4]; y = Math.abs(Math.sin(t * 11)) * 0.05; }
      if (t > B.size) face = 'shock';
    } else if (t < B.sudden) {
      const k = ease((t - B.closer) / 2); x = lerp(-0.35, M[0], k); z = lerp(0.9, M[2], k); face = 'sly'; arms = 'camera';
    } else if (t < B.coils) {
      face = 'shock'; arms = 'up';
      const fall = ease((t - B.teeth) / 0.45); rot = fall * 0.8; y = fall * 0.05;
    } else if (t < B.blur) {
      rot = lerp(0.8, 0.05, ease((t - B.coils) / 1.5)); face = t < B.bones ? 'shout' : 'scared'; arms = t < B.bones ? 'up' : 'limp';
    } else if (t < B.choice) {
      arms = 'limp'; face = t < B.froze ? 'dizzy' : t < B.thump ? 'closed' : 'scared';
    } else if (t < B.air) { face = t < B.boots ? 'shout' : 'scared'; arms = t < B.guide ? 'up' : 'limp'; }
    else if (t < B.photo) { face = 'relief'; arms = 'limp'; }
    else { face = t < B.hold ? 'sad' : t < B.heart ? 'closed' : 'shock'; arms = 'idle'; }
    max.set({who: 'max', face, arms, talk, step});
    max.holder.position.set(x, y, z);
    max.mesh.rotation.z = rot + (face === 'dizzy' ? Math.sin(t * 4) * 0.07 : 0);
    const breathe = face === 'closed' ? 0 : Math.sin(t * 3.2) * 0.008;
    max.mesh.scale.set(1 - breathe, 1 + breathe, 1);

    // rescuers
    const gin = ease((t - B.boots) / 1.2);
    guide.holder.visible = t >= B.boots && t < B.photo;
    guide.holder.position.set(lerp(-4.2, -1.45, gin), gin < 1 ? Math.abs(Math.sin(t * 12)) * 0.08 : 0, 1.0);
    guide.set({who: 'guide', face: t < B.air ? 'scared' : 'relief', arms: t < B.guide ? 'torch' : 'pull', talk: false, step: gin < 1 ? (Math.floor(t * 8) % 2 ? 1 : -1) : 0});
    const hin = ease((t - B.guide - 0.8) / 1.2);
    helper.holder.visible = t >= B.guide + 0.8 && t < B.photo;
    helper.holder.position.set(lerp(3.8, 1.4, hin), 0, -0.1);
    helper.set({who: 'helper', face: t < B.air ? 'scared' : 'relief', arms: t < B.air ? 'up' : 'idle', talk: false, step: hin < 1 ? (Math.floor(t * 8) % 2 ? 1 : -1) : 0});

    // torch light and beam
    const searching = t >= B.search && t < B.closer;
    const rescuing = t >= B.boots && t < B.guide;
    torch.intensity = searching || rescuing ? 14 : night * 5;
    const from = rescuing ? new THREE.Vector3(guide.holder.position.x + 0.7, 1.25, 1.1) : new THREE.Vector3(x + 0.7, 1.25, z + 0.1);
    torch.position.set(searching || rescuing ? from.x + 0.5 : 0.8, searching || rescuing ? 1.2 : 2.4, searching || rescuing ? from.z : 2.4);
    beam.visible = searching || rescuing;
    beam.position.copy(from);
    beam.lookAt(rescuing ? new THREE.Vector3(M[0], 0.9, M[2]) : new THREE.Vector3(1.6, 0.2, 0.2));

    // heart glow, from the freeze on
    const thumpWord = words.find((w) => norm(w.w) === 'thump' && t >= w.s && t < w.s + 0.45);
    const showHeart = (t > B.against && t < B.choice) || t > B.heart;
    const pulse = Math.max(s.beat, thumpWord ? 1 - (t - thumpWord.s) / 0.45 : 0, t > B.heart ? Math.pow(Math.max(0, Math.sin((t - B.heart) * 7.8)), 6) : 0);
    heart.visible = showHeart;
    heart.position.set(x + 0.04, 0.98, z + 0.05);
    heart.scale.setScalar(0.42 + pulse * 0.3);
    dropped.visible = t >= B.photo;
    return {night};
  };
  return {root, update};
};

// ---------------------------------------------------------------- camera
type Shot = {t: number; a: V3; b: V3; la: V3; lb: V3; shake?: number};
const shotList = (B: Beats): Shot[] => {
  const S = (t: number, a: V3, b: V3, la: V3, lb: V3 = la, shake = 0): Shot => ({t, a, b, la, lb, shake});
  return [
    S(0, [0.3, 1.9, 6.2], [0.15, 1.75, 5.0], [0.1, 1.15, 0.6]),
    S(B.search, [1.6, 2.9, 9.6], [0.8, 2.3, 8.2], [-0.3, 1.0, 0]),
    S(B.torch, [2.9, 1.3, 4.6], [2.2, 0.9, 3.4], [1.3, 0.35, 0.3]),
    S(B.size, [0.4, 5.6, 14.5], [-0.6, 5.0, 13.2], [-0.8, 0.2, -2.2]),
    S(B.branch, [-2.6, 0.9, 3.6], [0.4, 0.8, 4.0], [-1.6, 0.3, -1.4], [0.6, 0.3, -0.3]),
    S(B.closer, [-0.5, 1.6, 6.0], [-0.1, 1.5, 4.8], [0.15, 1.15, 0.6]),
    S(B.sudden, [1.2, 1.6, 7.4], [0.8, 1.3, 5.8], [0.4, 0.9, 0.5], [0.35, 0.75, 0.6], 0.09),
    S(B.coils, [-1.8, 2.3, 6.4], [1.3, 1.9, 5.8], [0.15, 0.95, 0.6], [0.15, 1.05, 0.6], 0.035),
    S(B.bones, [1.0, 1.7, 5.4], [0.7, 1.6, 4.7], [0.3, 1.2, 0.6]),
    S(B.tests, [0.2, 2.2, 7.0], [-0.2, 2.1, 6.3], [0.1, 1.45, 0.6]),
    S(B.blur, [-0.4, 1.7, 4.6], [0.3, 1.65, 4.1], [0.05, 1.3, 0.6]),
    S(B.froze, [0.1, 1.6, 4.9], [0.1, 1.55, 4.4], [0.1, 1.2, 0.6]),
    S(B.against, [0.5, 1.4, 5.0], [0.1, 1.2, 3.8], [0.05, 0.98, 0.6]),
    S(B.feel, [2.3, 2.0, 4.6], [1.7, 1.8, 4.2], [0.55, 1.35, 0.9]),
    S(B.study, [-0.6, 2.2, 7.0], [0.4, 2.1, 6.4], [0.1, 1.45, 0.6]),
    S(B.choice, [0, 1.7, 5.4], [0, 1.65, 4.8], [0.1, 1.25, 0.6], [0.1, 1.25, 0.6], 0.03),
    S(B.boots, [1.6, 2.1, 9.0], [0.8, 1.9, 8.0], [-0.7, 1.0, 0.6], [-0.5, 1.0, 0.6], 0.025),
    S(B.guide, [-0.6, 3.0, 9.0], [0.6, 2.6, 8.2], [-0.1, 0.9, 0.5]),
    S(B.air, [0.1, 1.8, 5.6], [0.1, 1.65, 4.8], [0.05, 1.2, 0.6]),
    S(B.slid, [-0.5, 3.0, 7.5], [1.2, 3.4, 6.5], [0.7, 0.4, -1.0], [1.8, 0.2, -4.0]),
    S(B.photo, [-0.3, 1.8, 6.8], [0.1, 1.6, 5.8], [0.3, 0.95, 0.8]),
    S(B.hold, [0.3, 1.65, 4.8], [0.1, 1.5, 3.9], [0.05, 1.15, 0.6]),
  ];
};

const Scene: React.FC<Props & {B: Beats}> = ({words, duration, B}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const {camera, scene} = useThree();
  const world = useMemo(() => buildWorld(), []);
  const shots = useMemo(() => shotList(B), [B]);
  const t = frame / fps;

  const {night} = world.update(t, B, words);
  let i = 0;
  while (i < shots.length - 1 && t >= shots[i + 1].t) i++;
  const s = shots[i];
  const end = i < shots.length - 1 ? shots[i + 1].t : duration;
  const k = ease((t - s.t) / Math.max(0.1, end - s.t));
  const pos = mix3(s.a, s.b, k), look = mix3(s.la, s.lb, k);
  const decay = s.shake ? Math.exp(-(t - s.t) * 0.9) * s.shake : 0;
  camera.position.set(pos[0] + Math.sin(t * 61) * decay, pos[1] + Math.sin(t * 47) * decay, pos[2]);
  camera.lookAt(look[0], look[1], look[2]);
  camera.updateMatrixWorld();
  const fogColor = new THREE.Color('#8fae8c').lerp(new THREE.Color('#1d3350'), night);
  scene.fog = new THREE.Fog(fogColor, 9, 46);
  return <primitive object={world.root} />;
};

// ---------------------------------------------------------------- 2D overlays
const FONT = "'Montserrat', 'Arial Black', 'DejaVu Sans', sans-serif";
const Card: React.FC<{top: string; big: string; small: string; fill: number; pop: number}> = ({top, big, small, fill, pop}) => (
  <div style={{position: 'absolute', top: 150, left: 140, width: 800, padding: '26px 30px', borderRadius: 34, border: '8px solid #241a1c',
    background: '#fff8e8', textAlign: 'center', fontFamily: FONT, fontWeight: 900, color: '#241a1c',
    transform: `scale(${0.7 + 0.3 * ease(pop * 4)})`, opacity: clamp(pop * 6)}}>
    <div style={{fontSize: 36, color: '#b3372f'}}>{top}</div>
    <div style={{fontSize: 78, lineHeight: 1.15}}>{big}</div>
    <div style={{height: 24, borderRadius: 12, background: '#e3d6bb', margin: '14px 40px'}}>
      <div style={{height: 24, borderRadius: 12, width: `${clamp(fill) * 100}%`, background: '#e2453c'}} />
    </div>
    <div style={{fontSize: 34}}>{small}</div>
  </div>
);

const Overlay: React.FC<{t: number; B: Beats; words: Word[]}> = ({t, B, words}) => {
  let idx = -1;
  for (let i = 0; i < words.length && words[i].s <= t; i++) idx = i;
  const word = idx >= 0 && t < words[idx].e + 0.35 ? words[idx] : null;
  const age = word ? t - word.s : 0;
  const thump = word && norm(word.w) === 'thump';
  const text = word ? word.w.replace(/[“”"]/g, '') : '';
  const danger = t > B.sudden && t < B.air ? 1 : 0;
  const beat = t > B.against && t < B.choice ? Math.pow(Math.max(0, Math.sin((t - B.against) * Math.PI * 2.66)), 6) : 0;
  const flash = t > B.teeth && t < B.teeth + 0.18 ? 0.7 * (1 - (t - B.teeth) / 0.18) : 0;
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{background: 'radial-gradient(ellipse at 50% 42%, rgba(0,0,0,0) 48%, rgba(5,10,14,0.62) 100%)'}} />
      {danger ? <AbsoluteFill style={{boxShadow: `inset 0 0 ${120 + beat * 160}px rgba(200,20,30,${0.18 + beat * 0.35})`}} /> : null}
      <AbsoluteFill style={{background: '#fff', opacity: flash}} />
      {t > B.size && t < B.branch ? <Card top="SIZE CHECK" big="≈ 6 m python" small="Longer than a family car" fill={(t - B.size) / 1.2} pop={t - B.size} /> : null}
      {t > B.tests && t < B.blur ? <Card top="BOA TEST • RATS" big="Blood pressure ½" small="Rat’s leg, in about 6 seconds" fill={(t - B.tests - 0.8) / 6} pop={t - B.tests} /> : null}
      {t > B.study && t < B.choice ? <Card top="BOA TEST • FAKE HEARTBEAT" big="20+ minutes" small="The squeeze kept going" fill={(t - B.study) / 5} pop={t - B.study} /> : null}
      {t > B.against && t < B.feel ? (
        <svg width={1080} height={260} style={{position: 'absolute', top: 180}}>
          <polyline fill="none" stroke="#ff5560" strokeWidth={10} strokeLinejoin="round"
            points={Array.from({length: 181}, (_, i) => {
              const p = (((i * 6 + t * 420) % 360) / 360);
              const y = p > 0.4 && p < 0.46 ? -100 : p >= 0.46 && p < 0.52 ? 60 : 0;
              return `${i * 6},${140 + y}`;
            }).join(' ')} />
        </svg>
      ) : null}
      {word ? (
        <div style={{position: 'absolute', top: thump ? 1390 : 1420, width: '100%', textAlign: 'center', fontFamily: FONT, fontWeight: 900,
          fontSize: thump ? 160 : text.length > 11 ? 92 : 118, color: thump ? '#ff5560' : '#fff',
          WebkitTextStroke: '20px #111', paintOrder: 'stroke fill', textShadow: '0 12px 18px rgba(0,0,0,0.65)',
          transform: `scale(${0.82 + 0.18 * ease(age / 0.1)})`}}>
          {text}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

const Main: React.FC<Props> = (props) => {
  const {words, duration, sfx} = props;
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const B = useMemo(() => beats(words, duration), [words, duration]);
  const t = frame / fps;
  const blur = t > B.blur && t < B.froze + 0.8 ? Math.abs(Math.sin((t - B.blur) * 2.2)) * 7 : 0;
  return (
    <AbsoluteFill style={{background: '#10221f'}}>
      <AbsoluteFill style={{filter: blur ? `blur(${blur}px)` : 'none'}}>
        <ThreeCanvas width={width} height={height} shadows flat camera={{fov: 45, near: 0.1, far: 200, position: [0, 2, 6]}}>
          <Scene {...props} B={B} />
        </ThreeCanvas>
      </AbsoluteFill>
      <Overlay t={t} B={B} words={words} />
      <Audio src={staticFile('voice.wav')} />
      {sfx ? <Audio src={staticFile('sfx.wav')} /> : null}
    </AbsoluteFill>
  );
};

export const VideoRoot: React.FC = () => (
  <Composition
    id="Wildodepth3D"
    component={Main}
    width={1080}
    height={1920}
    fps={30}
    durationInFrames={2700}
    defaultProps={{words: [] as Word[], duration: 90, sfx: false}}
    calculateMetadata={async () => {
      const res = await fetch(staticFile('words.json'));
      if (!res.ok) throw new Error('public/words.json is missing: run voice.py first');
      const data = (await res.json()) as Props;
      return {durationInFrames: Math.ceil(data.duration * 30), props: data};
    }}
  />
);
