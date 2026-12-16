// 버블파이터 카탈로그 로더(three.js, ES module).
//
//   import { openCatalog } from './catalog.js';
//   const cat = await openCatalog('./');
//   const me = await cat.actor('Bazzi__Default');          // 캐릭터
//   await me.hold('Pistol1');                              // 무기를 손에
//   await me.wear('100300_100398');                        // 장신구를 제자리에
//   scene.add(me.root); me.play('run_forward');            // 동작 이름은 characters.json 의 animations
//   me.update(deltaSeconds);                               // 프레임마다
//
// 'three' 를 import map 으로 이어 두어야 한다(starter.html 참고). 필요한 파일은 vendor/three 에 들어 있다.
import * as THREE from 'three';
import { GLTFLoader } from './vendor/three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from './vendor/three/addons/libs/meshopt_decoder.module.js';
import { clone } from './vendor/three/addons/utils/SkeletonUtils.js';

const KINDS = ['characters', 'weapons', 'accessories', 'npcs', 'props', 'maps'];
const nameOf = (o) => o.userData.name ?? o.name; // three 는 겹치는 이름에 번호를 붙인다. 원래 이름은 userData 에 있다
export const findNode = (root, name) => { let hit = null; root.traverse((o) => { if (!hit && nameOf(o) === name) hit = o; }); return hit; };

export async function openCatalog(base = './', options = {}) {
  const at = (p, b) => new URL(p, b).href;
  const root = at(base, location.href);
  const json = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); return r.json(); };
  const info = await json(at('catalog.json', root));
  const models = options.models ? at(options.models, location.href) : at(info.models_base, root);
  const url = (p) => at(p.split('/').map(encodeURIComponent).join('/'), models);
  const cat = { info, url };
  await Promise.all((options.kinds ?? KINDS).map(async (k) => {
    cat[k] = new Map((await json(at(k + '.json', root))).items.map((r) => [r.id, r]));
  }));
  cat.find = (kind, where) => [...cat[kind].values()].filter((r) => Object.entries(where).every(([k, v]) => r[k] === v));

  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const files = new Map();
  // 같은 파일은 한 번만 읽는다. 돌려주는 scene 은 매번 새 사본이다(그림과 정점은 함께 쓴다).
  cat.load = async (file) => {
    if (!files.has(file)) files.set(file, loader.loadAsync(url(file)));
    const gltf = await files.get(file);
    const scene = clone(gltf.scene);
    scene.traverse((o) => { if (o.isSkinnedMesh) o.frustumCulled = false; }); // 뼈대 모델은 원래 상자 밖에서 움직인다
    return { scene, clips: gltf.animations };
  };

  const row = (kind, id) => { const r = cat[kind].get(id); if (!r) throw new Error(`${kind} 에 없는 id: ${id}`); return r; };
  const posed = async (file) => { // 무기와 장신구는 첫 동작을 틀어야 제 모양이 된다
    const { scene, clips } = await cat.load(file);
    const mixer = new THREE.AnimationMixer(scene);
    for (const c of clips) mixer.clipAction(c).play();
    mixer.update(0);
    scene.updateMatrixWorld(true);
    const group = new THREE.Group();
    group.add(scene);
    group.matrixAutoUpdate = false;
    return { scene, mixer, group };
  };

  // 캐릭터, NPC, 물건. 돌려주는 것: root, play, update, hold, wear, muzzle
  cat.actor = async (id) => {
    const info = ['characters', 'npcs', 'props'].map((k) => cat[k]?.get(id)).find(Boolean);
    if (!info) throw new Error('없는 id: ' + id);
    const { scene, clips } = await cat.load(info.file);
    for (const n of info.reset_nodes ?? []) { const o = findNode(scene, n); o.position.set(0, 0, 0); o.quaternion.identity(); }
    const mixer = new THREE.AnimationMixer(scene);
    const parts = new Map();
    const me = { info, root: new THREE.Group(), model: scene, mixer, weapon: null, action: null };
    me.root.add(scene);
    let ticket = 0;
    const inWeapon = (o) => { for (let q = o; q; q = q.parent) if ([...parts.values()].some((p) => p.group === q)) return true; return false; };

    me.play = (name, { fade = 0.12, loop, speed = 1, restart = false } = {}) => {
      const a = info.animations?.[name];
      if (!a) return null;
      const next = mixer.clipAction(clips.find((c) => c.name === a.clip));
      next.timeScale = speed;
      if (next === me.action && !restart) return next;
      next.reset();
      next.setLoop(loop ?? a.loop ? THREE.LoopRepeat : THREE.LoopOnce, Infinity);
      next.clampWhenFinished = true;
      const turn = -(a.turned ?? 0) * Math.PI / 180; // 옆이나 뒤를 보고 만들어진 동작을 앞으로 돌린다
      if (turn !== scene.rotation.y) fade = 0;       // 방향이 바뀔 때는 섞지 않는다
      if (me.action && me.action !== next && fade) next.crossFadeFrom(me.action, fade, false);
      else if (me.action && me.action !== next) me.action.stop();
      me.action = next.play();
      scene.rotation.y = turn;
      return next;
    };
    me.update = (dt) => { mixer.update(dt); for (const p of parts.values()) p.mixer.update(dt); me.face?.(); };
    me.remove = (key) => { parts.get(key)?.group.removeFromParent(); parts.delete(key); if (key === 'weapon') me.weapon = null; };

    // 무기: 무기 파일 안의 오른손 뼈를 캐릭터의 오른손 뼈에 겹친다. 캐릭터마다 쥐는 자리가 다르면 그만큼 옮긴다.
    me.hold = async (weaponId) => {
      const mine = ++ticket;
      const w = weaponId && row('weapons', weaponId);
      const p = w?.hold ? await posed(w.file) : null;
      if (mine !== ticket) return; // 그사이 다른 무기로 바꿨다
      me.remove('weapon');
      // 의상에 총이 함께 붙어 있으면 다른 무기를 드는 동안 감춘다
      scene.traverse((o) => { if (o.isMesh && info.gun_meshes?.includes(nameOf(o)) && !inWeapon(o)) o.visible = !p; });
      if (!p) return;
      const m = new THREE.Matrix4().copy(findNode(p.scene, w.hold.node).matrixWorld).invert();
      const own = findNode(p.scene, 'Bip01_R_Hand_' + info.base);
      const common = findNode(p.scene, 'Bip01_R_Hand_Default');
      if (own && common) m.multiply(own.matrixWorld).multiply(common.matrixWorld.clone().invert());
      p.group.matrix.copy(m);
      findNode(scene, w.hold.hand).add(p.group);
      parts.set('weapon', p);
      me.weapon = w;
    };
    // 총구의 월드 좌표
    me.muzzle = (out = new THREE.Vector3()) => {
      const p = parts.get('weapon');
      const point = p && (findNode(p.scene, 'Gun_Wp01_FirePoint') ?? findNode(p.scene, 'muzzle'));
      return point ? point.getWorldPosition(out) : me.root.getWorldPosition(out);
    };

    // 장신구: 뼈 * 캐릭터의 자리(sockets) * 장신구의 보정(fits). 장신구 뿌리 뼈(Slot_Root) 자신의 변환은 쓰지 않으므로 되돌린다.
    me.wear = async (accessoryId) => {
      const a = row('accessories', accessoryId);
      const slot = a.slots?.find((s) => info.sockets?.[s]);
      if (!slot) return false;
      const p = await posed(a.file);
      const s = info.sockets[slot];
      const f = a.fits?.[info.base] ?? [0, 0, 0, 0, 0, 0, 1, 1, 1, 1];
      const trs = (t, q, k) => new THREE.Matrix4().compose(new THREE.Vector3(...t), new THREE.Quaternion(...q), new THREE.Vector3(...k));
      p.group.matrix.copy(trs(s.position, s.rotation, s.scale)).multiply(trs(f.slice(0, 3), f.slice(3, 7), f.slice(7)))
        .multiply(findNode(p.scene, 'Slot_Root').matrixWorld.clone().invert());
      me.remove(slot);
      findNode(scene, s.bone).add(p.group);
      parts.set(slot, p);
      return true;
    };

    if (info.face && options.faces !== false) me.face = await faces(info, scene, me);
    me.play('idle', { fade: 0 }) ?? me.play(Object.keys(info.animations ?? {})[0], { fade: 0 });
    mixer.update(0);
    return me;
  };

  // 표정: 동작마다 [초, 표정 이름] 목록이 있다. 얼굴 재질의 그림만 바꾼다.
  const faceTextures = new Map();
  async function faces(info, scene, me) {
    const { face } = await json(url(info.face));
    const mats = [];
    scene.traverse((o) => {
      if (o.isMesh && (/^face$/i.test(nameOf(o)) || /^face$/i.test(nameOf(o.parent)))) { o.material = o.material.clone(); mats.push(o.material); }
    });
    if (!mats.length) return null;
    let shown = null;
    return () => {
      const line = face.timelines?.[me.action?.getClip().name];
      if (!line?.length) return;
      const t = me.action.time + 1e-4;
      const frame = (line.filter(([s]) => s <= t).at(-1) ?? line[0])[1];
      const path = face.frames[frame];
      if (frame === shown || !path) return;
      shown = frame;
      if (!faceTextures.has(path)) {
        const tex = new THREE.TextureLoader().load(url(path));
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.flipY = false;
        faceTextures.set(path, tex);
      }
      for (const m of mats) m.map = faceTextures.get(path);
    };
  }

  // 맵: 캐릭터와 크기가 맞게 100배 키워 돌려준다. spawns 와 area 도 같은 크기다.
  // solid 는 사람이 부딪히는 것(보이지 않는 벽 포함), seen 은 눈에 보이는 것(카메라와 물방울에 쓴다)
  cat.map = async (id, { gate = false, zombieSky = false } = {}) => {
    const info = row('maps', id);
    const { scene } = await cat.load(info.file);
    const k = cat.info.units.map_scale;
    const rule = Object.entries(cat.info.map_parts).map(([part, r]) => [part, r.node ? 'node' : 'material', new RegExp(r.node ?? r.material, 'i')]);
    const partOf = (o) => {
      const names = [];
      for (let p = o; p && p !== scene; p = p.parent) names.push(nameOf(p));
      return rule.find(([, by, re]) => (by === 'node' ? names.some((n) => re.test(n)) : re.test(o.material.name)))?.[0];
    };
    const solid = [], seen = [], drop = [];
    scene.scale.setScalar(k);
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (!o.isMesh) return;
      const part = partOf(o);
      if (part === 'sky') o.visible = !(zombieSky && info.parts.includes('zombie_sky'));
      else if (part === 'zombie_sky') o.visible = zombieSky;
      else if (part === 'start_gate' && !gate) drop.push(o);
      else if (part === 'invisible_wall') { o.visible = false; solid.push(o); }
      else { solid.push(o); seen.push(o); }
    });
    for (const o of drop) o.removeFromParent();
    const v = (a) => new THREE.Vector3(...a).multiplyScalar(k);
    const b = info.play_area ?? info.bounds;
    return { info, root: scene, solid, seen, spawns: info.spawns.map(v), area: new THREE.Box3(v(b.min), v(b.max)) };
  };
  return cat;
}
