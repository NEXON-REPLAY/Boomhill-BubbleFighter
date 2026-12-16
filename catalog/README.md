# 버블파이터 카탈로그

버블파이터 3D 모델로 게임을 만들 때 필요한 정보를 표로 정리한 것입니다. 어떤 모델이 누구인지, 어떤 동작이 있는지, 무기를 손에 어떻게 쥐이고 장신구를 어디에 붙이는지, 맵의 출발 지점과 보이지 않는 벽이 어디인지를 담았습니다.

> **경고: Lab Track 참가 승인을 받은 창작자만 이용할 수 있습니다.** 승인받지 않은 사내 제작, 학습, 연구, 개인 공부, 상업 등 목적과 관계없이 모든 이용을 제한합니다.

이용 조건은 [LICENSE](https://github.com/NEXON-REPLAY/Boomhill/blob/main/LICENSE) 와 [NOTICE](https://github.com/NEXON-REPLAY/Boomhill/blob/main/NOTICE) 를 따릅니다.

## 파일

| 파일 | 내용 |
|---|---|
| `catalog.json` | 크기와 방향, 맵 부품의 구분, 낱말 뜻. 먼저 읽습니다 |
| `characters.json` | 캐릭터, 펫, 변신, 좀비의 이름, 크기, 동작, 장신구 자리 |
| `weapons.json` | 무기의 이름, 종류, 크기, 손에 쥐는 뼈, 총구 위치 |
| `accessories.json` | 장신구의 이름, 붙는 자리, 캐릭터마다의 보정값 |
| `maps.json` | 맵의 테마, 크기, 출발 지점, 부품 |
| `npcs.json`, `props.json` | 몬스터와 물건의 크기와 동작 |
| `tables/*.tsv` | 같은 내용을 줄여 표로 만든 것. 엑셀에서 열어 훑어볼 때 씁니다 |
| `catalog.js` | three.js 용 로더 |
| `starter.html` | 이 카탈로그만으로 만든 작은 3인칭 슈팅 게임 |
| `vendor/three/` | 로더와 예제가 쓰는 three.js(MIT, `LICENSE` 포함) |

JSON 은 모두 `{ "items": [ ... ] }` 꼴이고 한 줄에 하나씩 들어 있습니다. `file`, `thumb`, `face`, `markers` 는 모델 폴더(`catalog.json` 의 `models_base`)에서 본 경로입니다.

## 웹에서 쓰기

```html
<script type="importmap">{ "imports": { "three": "./vendor/three/three.module.js" } }</script>
<script type="module">
import { openCatalog } from './catalog.js';

const cat = await openCatalog('./');
const me = await cat.actor('Bazzi__Default');   // 배찌
await me.hold('Pistol1');                       // 손에 쥐이기
await me.wear('100000_100032');                 // 코주부 안경
me.play('run_forward');
scene.add(me.root);

const map = await cat.map('rel_Village05_Playground');
scene.add(map.root);
me.root.position.copy(map.spawns[0]);
// 프레임마다: me.update(지난 시간(초))
</script>
```

| 호출 | 하는 일 |
|---|---|
| `cat.find('weapons', { class: 'rifle' })` | 조건에 맞는 항목 찾기 |
| `me.play(이름, { fade, loop, speed, restart })` | 동작 바꾸기. 그 동작이 없으면 `null` |
| `me.muzzle()` | 총구의 좌표 |
| `me.remove('weapon')`, `me.remove('kEye')` | 무기나 장신구 벗기기 |
| `map.solid`, `map.seen` | 부딪히는 것(보이지 않는 벽 포함), 눈에 보이는 것 |

내 컴퓨터에서 열 때는 파일을 바로 열지 말고 저장소 폴더에서 `python -m http.server` 같은 웹 서버로 여세요.

## 크기와 방향

- 위는 +Y, 캐릭터의 정면은 -Z 입니다. 플레이어 캐릭터의 키는 15쯤입니다.
- **맵 파일만 100배 작습니다.** 맵을 100배 키우거나 나머지를 0.01배로 줄이세요. `maps.json` 의 좌표도 맵 파일과 같은 크기입니다. `catalog.js` 는 맵을 키워서 돌려줍니다.

## 동작

`animations` 의 열쇠는 쓰임을 알 수 있는 이름이고 `clip` 이 모델 안의 동작 이름입니다. 이름의 뜻은 `catalog.json` 의 `words.actions` 에 있습니다.

| 항목 | 뜻 |
|---|---|
| `seconds`, `loop` | 길이(초), 되풀이하는 동작인지. `loop` 는 권하는 값입니다 |
| `moves` | 동작이 끝났을 때 몸이 옮겨 간 거리. 없으면 제자리에서 움직입니다 |
| `turned` | 이 동작만 몸이 그만큼(도) 돌아가 있습니다. 모델을 반대로 돌려 쓰세요. `catalog.js` 는 알아서 돌립니다 |
| `reset_nodes` | 캐릭터 항목에 있으면, 적힌 뼈의 위치와 회전을 0으로 되돌린 뒤 동작을 트세요 |
| `gun_meshes` | 의상에 함께 붙어 있는 총. 다른 무기를 들 때 감추세요 |
| `release_clips` | 원본 모델(Releases 의 zip)에 든 무기별 동작 수. 앞 글자의 뜻은 `words.clip_sets` 에 있습니다 |

이 폴더의 모델에는 기본 동작만 있습니다. 라이플을 겨누거나 망치를 휘두르는 것처럼 무기마다 다른 동작은 저장소 Releases 의 원본 모델에 있습니다. 무기의 `clip_set` 이 그 무기에 맞는 동작 묶음입니다.

## 무기 쥐이기

무기 파일에도 손뼈가 들어 있습니다. 그 손뼈를 캐릭터의 손뼈에 겹치면 됩니다.

1. 무기 모델의 첫 동작을 0초에 맞춥니다. 그래야 부품이 제자리에 놓입니다.
2. 무기 안에서 `hold.node` 뼈의 변환 W 를 구합니다. 무기에 `Bip01_R_Hand_<base>` 뼈가 있으면 A, `Bip01_R_Hand_Default` 뼈는 D 입니다. `<base>` 는 캐릭터의 `base` 값입니다.
3. 무기를 캐릭터의 `hold.hand` 뼈 아래에 넣고 변환을 `W⁻¹ × A × D⁻¹` 로 둡니다. A 나 D 가 없으면 `W⁻¹` 만 씁니다.

`size` 와 `muzzle` 은 손뼈를 기준으로 잰 크기와 총구 위치입니다. `hold` 가 `null` 이면 손에 쥐지 않고 세워 두거나 던져진 모습의 모델입니다.

## 장신구 붙이기

장신구의 자리는 캐릭터의 `sockets` 와 장신구의 `fits` 로 정해집니다.

1. 장신구의 `slots` 중 하나를 골라 캐릭터의 `sockets` 에서 찾습니다. 자리 이름의 뜻은 `words.slots` 에 있습니다.
2. 장신구를 그 자리의 `bone` 아래에 넣고 변환을 `자리 × 보정 × R⁻¹` 로 둡니다. 자리는 `sockets` 의 위치, 회전, 크기이고 R 은 장신구 모델 안 `Slot_Root` 뼈의 변환입니다.
3. 보정은 `fits` 에서 캐릭터의 `base` 로 찾습니다. 위치 3개, 회전(쿼터니언 x, y, z, w) 4개, 크기 3개 순서입니다. 없으면 보정하지 않습니다.

`common` 이 붙은 자리는 그 의상의 값이 따로 없어 같은 캐릭터의 다른 의상에서 가져온 값입니다. 모자처럼 큰 장신구는 의상의 머리 모양과 겹칠 수 있으니 눈으로 확인하고 고르세요.

`kind` 가 `costume_part` 인 것은 붙이는 물건이 아니라 몸의 한 부분을 바꾸는 의상 조각입니다.

## 맵

| 항목 | 뜻 |
|---|---|
| `theme`, `mode` | 테마와 원래 쓰이던 방식. 파일 이름에서 나눈 것입니다 |
| `bounds`, `play_area` | 맵 전체와 실제로 노는 구역의 범위 |
| `spawns` | 출발 지점. 맵 파일과 같은 크기의 좌표입니다 |
| `markers`, `marker_counts` | 아이템 자리, 저격 자리 같은 표시가 든 파일과 개수. 파일 안 좌표는 100배 크고 z 부호가 반대입니다 |
| `parts` | 맵에 든 특별한 부품 |

부품은 이름으로 가려냅니다. 규칙은 `catalog.json` 의 `map_parts` 에 있고, `node` 는 노드 이름, `material` 은 재질 이름입니다.

- `sky` 는 하늘, `zombie_sky` 는 좀비 모드의 하늘입니다. 둘이 함께 들어 있으니 하나만 보이게 하세요.
- `start_gate` 는 시작 전에 출발 지점을 막는 READY 울타리입니다. 놀이가 시작되면 치우세요.
- `invisible_wall` 은 그림 없이 막기만 하는 벽입니다. 화면에는 그리지 말고 충돌에만 쓰세요. 빼면 캐릭터가 맵 밖으로 나갑니다.

## 표정

캐릭터의 `face` 파일에 표정 그림 목록(`frames`)과 동작마다의 순서(`timelines`)가 있습니다. 순서는 `[초, 표정 이름]` 목록이고, 얼굴 재질의 그림만 바꾸면 됩니다.

## 다른 엔진에서 쓰기

- 이 폴더의 모델은 정점을 meshopt 로 압축한 GLB 이고 그림은 WebP 입니다. 엔진이 두 확장(`EXT_meshopt_compression`, `EXT_texture_webp`)을 읽지 못하면 Releases 의 원본 모델을 쓰세요. 모델 이름과 뼈 이름은 같습니다.
- 유니티처럼 왼손 좌표를 쓰는 엔진은 GLB 를 읽을 때 축 하나를 뒤집습니다. 카탈로그의 위치와 회전도 같은 축으로 뒤집어야 맞습니다.

## 알아 둘 것

- 이름에 `name_source` 가 `given` 이면 알아보기 쉽게 붙인 이름입니다. 나머지는 원래 이름입니다.
- 무기의 위력이나 속도 같은 수치는 들어 있지 않습니다. 게임에 맞게 정하세요.
- `starter.html` 의 이동 속도, 뛰는 높이, 좀비 규칙은 예제를 위해 정한 값입니다.
