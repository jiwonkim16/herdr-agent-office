# Herdr Agent Office

- 대상 독자: Herdr.app 사용자(설치·제거·고지 확인), 저장소를 공유받는 팀원
- 용도: 무엇을 하는 모드인지, 설치·제거 방법, 모드가 하는 일 고지, 출처와 라이선스
- 처음부터 다시 만드는 설명은 [RECIPE.md](RECIPE.md)에 있다.

> **비공식 팬 모드입니다.** Pokémon 및 관련 이름·캐릭터는 Nintendo, Creatures Inc., GAME FREAK inc.의 상표·저작물이며, 이 저장소는 그 회사들과 관계가 없습니다.

## 무엇인가

Herdr.app 사이드바 아래에 작은 2D 사무실 방(`Office` 블록)을 띄우고, Herdr 안에서 실행 중인 Claude Code·Codex 에이전트를 포켓몬 캐릭터(도감 1~151)로 보여 줍니다. 에이전트 하나가 캐릭터 하나입니다. 캐릭터는 pane마다 정해져 재시작 후에도 같은 포켓몬이 나옵니다.

- 위치: 사이드바 `Spaces`·`Agents` 목록 아래, 높이 220px 고정 블록.
- 배경: 위에서 내려다본 픽셀아트 사무실을 직접 그린 것입니다. 위쪽 벽(창문·시계·책장), 체크무늬 바닥, 창문 아래 PC 책상과 의자, 왼쪽 가장자리 러너 깔개, 아래쪽 발매트, 오른쪽 아래 화분이 있습니다. 색은 테마와 상관없이 고정입니다.
- 크기: 캐릭터는 원본 그림 크기(1배)로 그리고, 걷기 프레임 높이가 64px보다 큰 큰 포켓몬만 0.5배로 줄입니다. 이름표·말풍선·상태 표시는 배율과 상관없이 같은 크기입니다.
- 표시 대상: `app`이 `claude-code` 또는 `codex`인 에이전트만. 다른 에이전트는 그리지 않습니다.
- 캐릭터 발밑에 종류 아이콘(Claude·Codex)과 이름표를 붙입니다. 이름은 pane 이름 → (사람이 이름 붙인) 탭 이름 → 공간 이름 순이고, 모두 없으면 터미널 주소입니다. 방을 에이전트 수만큼 칸으로 나눕니다(칸 경계선은 그리지 않음). 한 칸에는 위에서부터 말풍선 자리, 캐릭터, 이름표가 들어가고, 캐릭터는 이 셋과 상태 표시가 모두 칸 안에 남는 범위에서만 걸으므로 캐릭터·말풍선·이름표가 서로 겹치지 않습니다. 격자는 말풍선·이름표가 모두 들어가는 것을 먼저 고르고, 그다음 이름표가 들어가는 것, 그다음 그림과 상태 표시만 들어가는 것을 고릅니다. 칸이 좁으면 이름표를 상태 표시 옆에 들어가는 폭으로 줄여 `…`로 자르고, 그 폭이 40px 미만이거나 높이가 모자라면 숨기며 마우스를 올리면 보입니다. 에이전트가 아주 많아 어떤 격자로도 그림과 상태 표시조차 칸에 들어가지 않을 때만 캐릭터가 칸 가운데에 서서 이웃 칸에 걸칠 수 있습니다(268px 사이드바에서 보통 크기 그림은 14명까지 해당 없음, 키 56px 그림은 9~11명부터).
- 에이전트가 없으면 방 가운데에 "실행 중인 Claude Code·Codex가 없습니다"를 표시합니다.
- 그림을 받는 중이거나 받지 못했으면 원형 자리표시를 그리고 1분 뒤 다시 시도합니다.

### 상태 6가지

한 에이전트가 여러 상태에 해당하면 위에서부터 하나만 보여 줍니다.

| 상태 | 판단 기준 | 모습 |
|---|---|---|
| 실패 | Claude만. 마지막 턴이 API 오류·거절·중단(Esc)으로 끝남 | 정지 자세, 빨간 `✗`. 다음 작업이 시작되면 사라짐 |
| 확인 필요 | Herdr 상태 `blocked`(사람 입력·승인 필요) | 정지 자세, 금색 `!` |
| 작업 중 | Herdr 상태 `working` | 걷기 프레임을 넘기며 자기 칸 안을 돌아다님. 머리 위에 터미널 제목 말풍선 |
| 완료 | Herdr 상태 `done`(응답을 마쳤고 사람이 아직 안 봄) | 정지 자세, `✓` |
| 입력 대기 | Herdr 상태 `idle`(응답을 마치고 사람이 본 상태 = 대개 다음 지시를 기다림)이 30분 미만. 모드가 켜질 때 이미 `idle`이던 에이전트는 처음 본 때부터 셈 | 정지 자세, 하늘색 `…` |
| 휴면 | `idle`이 30분(1800000ms) 이상 지속 | 잠자는 자세와 `zZ` |

사람이 탭을 보면 Herdr가 `done`을 `idle`로 바꾸므로 `✓`는 곧 `…`(입력 대기)로 바뀝니다. 실패 확인은 휴면이 아닌 에이전트(입력 대기 포함)만 주기적으로 합니다.

- 말풍선은 작업 중일 때만 보이며, 내용은 에이전트 터미널 제목(`AgentInfo.title`)에서 앞의 상태 기호를 지운 것입니다. 말풍선 폭은 칸 폭을 넘지 않고(넘치는 글자는 `…`), 걷는 동안에도 자기 칸 밖으로 나가지 않습니다. 칸 폭이 40px 미만이거나 말풍선·그림·이름표를 함께 담을 높이가 없으면 말풍선을 숨깁니다(높이가 모자라면 이름표가 우선).
- 상태 표시(`!` `✗` `✓` `…` `zZ`)는 작은 글자(9.5px)로 그림 오른쪽 위 모서리 바깥에 붙어, 작은 캐릭터의 얼굴을 가리지 않습니다. 이 표시도 칸 안에 들어가도록 자리를 잡습니다.
- 왼쪽 클릭: 그 에이전트의 pane으로 이동합니다(pane이 없으면 터미널 주소로 이동).
- 오른쪽 클릭 포켓몬 바꾸기: **2단계 예정**(이 버전에는 없음).
- Codex는 실패(`✗`)를 판단하지 않습니다. Codex 대화 기록은 터미널 pane과 정확히 짝지을 방법이 없기 때문입니다(기록 파일을 TUI가 아니라 공용 데몬이 엽니다).
- Codex 말풍선 제목은 실제 Codex로 확인하지 못했습니다(미확인). 제목이 비었거나 프로그램 이름·경로처럼 보이면 말풍선을 숨깁니다.
- Codex 이름표 아이콘·말풍선은 아직 실제로 확인하지 않았습니다(Codex 로그인 필요).

미리보기 이미지는 준비 중입니다(포켓몬 없는 화면으로 다시 찍을 예정).

## 설치

### 에이전트에게 맡기기

Herdr 안의 에이전트에게 요청합니다.

```
add the Herdr layout at <저장소 주소>
```

에이전트는 `~/.config/herdr-app/AGENTS.md`의 "Layouts and mods other people made" 절차(파일을 읽고, 네트워크·프로그램 실행·앱 폴더 밖 읽기를 알리고, 복사한 뒤 `herdr-app check`)를 따릅니다. `<저장소 주소>`는 저장소를 공개할 때 정해집니다.

### 직접 설치

1. 이 저장소의 `layouts/agent-office.json`을 `~/.config/herdr-app/layouts/`에, `mods/agent-office/` 폴더를 `~/.config/herdr-app/mods/`에 복사합니다. 이름이 이미 있으면 덮어쓰지 말고 이름을 바꿉니다(레이아웃 파일의 `mod` 이름도 함께).
   - 자기 `main`을 쓰고 싶으면 `layout.clone`으로 복제한 뒤 RECIPE의 `office` 블록 JSON을 `sidebar-lists` 끝에 넣습니다.
   - 모드 폴더를 만들 때는 `mod.json`을 먼저 복사하고 나머지를 복사합니다. Herdr는 처음 보는 모드 폴더를 보이는 레이아웃에 붙이는데, `mod.json`(`{ "place": "none" }`)이 있어야 붙지 않습니다.
   ```bash
   mkdir -p ~/.config/herdr-app/mods/agent-office
   cp mods/agent-office/mod.json ~/.config/herdr-app/mods/agent-office/mod.json
   rsync -a mods/agent-office/ ~/.config/herdr-app/mods/agent-office/
   cp layouts/agent-office.json ~/.config/herdr-app/layouts/agent-office.json
   ```
2. 모드를 검사합니다.
   ```bash
   herdr-app check ~/.config/herdr-app/mods/agent-office
   ```
3. 레이아웃을 켭니다.
   ```bash
   herdr-app do layout.switch '{"name":"agent-office"}'
   ```

### 원래대로 돌아가기

```bash
herdr-app do layout.switch '{"name":"main"}'
```

`cmd-shift-l`은 "원래 레이아웃으로 돌아가기"가 아니라 레이아웃을 차례로 바꾸는 키입니다. 레이아웃이 여러 개면 여러 번 눌러야 `main`으로 돌아옵니다.

## Agent Party 레이아웃

`layouts/agent-party.json`은 사이드바를 게임 메뉴 화면처럼 바꾼 두 번째 레이아웃입니다. `agent-office`와 같은 밤의 마을 색·글꼴·별 배경·금색 pane 테두리를 쓰며 `agent-office` 레이아웃은 그대로 둡니다.

### 화면 구성

| 위치 | 내용 |
|---|---|
| 사이드바 위 | `MENU` 상자(150px): 공간 이름 목록. 현재 공간 앞에 `▶`, 이름 앞에 그 공간 에이전트 중 가장 급한 하나의 상태 표시(확인 필요 금색 `!` > 실패 빨강 `✗` > 작업 중 보라 점 > 입력 대기 하늘 점 > 완료 초록 점 > 휴면 회색 점, 에이전트가 없으면 흐린 빈 원; 색은 파티와 같음). 공간 색(`space.colors`)은 이 레이아웃에서 쓰지 않습니다. 제목줄 오른쪽 `+`는 새 공간. 5줄을 넘으면 세로로 스크롤 |
| 사이드바 가운데 | `PARTY <n>`: 에이전트마다 슬롯 하나(이중 테두리, 작은 방 안에서 걷는 캐릭터, 프로그램 아이콘과 이름, 상태 글, 상태 막대). 키보드가 있는 슬롯은 `▶`와 밝은 금색 테두리. 하위 에이전트는 부모 슬롯 아래 들여쓴 낮은 칸(42px, 배경 없이 큰 얼굴·아이콘·이름·상태 점). 창에 다 안 들어가면 스크롤. 없으면 "파티가 비어 있어요" |
| 작업 영역 아래 | 대사 창(72px, 금색 바깥 테두리·어두운 안쪽 테두리): 왼쪽에 화자 얼굴(파티 슬롯과 같은 캐릭터, Claude Code·Codex가 아니면 프로그램 아이콘), 그 옆 첫 줄에 화자 이름(공간 이름)을 금색으로, 아래에 대사를 두 줄까지. 화자나 상태가 바뀔 때만 1초 이내로 한 글자씩 나오고 그 뒤 멈춤(같은 화자·같은 상태에서 제목만 바뀌면 바로 바뀜). 오른쪽 아래 `▼`는 장식 |
| 그대로 | 브랜드·하단 버튼, 탭 바, pane 머리줄, Files/Changes, 상태 줄(기본 mod) |

- 클릭: 메뉴 행 = 그 공간으로 이동, 오른쪽 클릭 = 기본 공간 메뉴(이름 바꾸기·닫기 등), 파티 슬롯·대사 창 = 그 에이전트의 pane으로 이동.
- 대사 대상: 키보드가 있는 pane의 에이전트, 없으면 가장 최근에 상태가 바뀐 에이전트. 에이전트가 없으면 빈 얼굴 칸과 `▼`만 나옵니다.
- 상태 막대는 실제 수치가 아니라 상태를 색과 모양으로 보여 주는 **장식**입니다. 색: 작업 중 보라(`#9d8cff`), 입력 대기 하늘색, 완료 초록, 확인 필요 금색, 실패 빨강, 휴면 회색(슬롯의 상태 글·하위 에이전트 상태 점도 같은 색). 초록은 완료로 읽히므로 작업 중은 보라로 둡니다(Office의 상태 표시도 같은 색표 `moodColor`를 씁니다: `✓` 초록, `!` 금색, `✗` 빨강, `…` 하늘색, `zZ` 회색).
- 사이드바를 접으면(폭 120px 미만) 파티는 캐릭터 얼굴과 상태 점만, 메뉴는 현재 공간 첫 글자만 보이고 `»`로 다시 펼칩니다.
- Claude Code·Codex가 아닌 에이전트는 캐릭터 대신 프로그램 아이콘을 쓰고, 다른 머신의 에이전트는 머신 이름이 붙습니다.
- 슬롯의 작은 방 배경은 포켓몬의 첫 번째 타입에 맞는 배틀 장소입니다(PokeRogue 배경 그림을 방 크기에 맞게 잘라 깔고, 아래 가운데에 발판 그림). 캐릭터는 방 안에 다 보이는 범위에서 발판 위에 서고 걷습니다. 장소는 타입마다 1~2곳(23곳)이고 두 곳이면 pane(없으면 터미널 주소)으로 하나를 고정합니다. 휴면 중인 방은 조금 어둡게 그립니다.
- 그림을 받기 전·받지 못했을 때·Claude Code·Codex가 아닌 에이전트는 기존 타일 방(벽과 체크무늬 바닥)을 그립니다. 받지 못한 장소는 1분 뒤 다음 화면 갱신 때 다시 받습니다.

### 줄어드는 기능

`agent-office`(기본 `spaces`·`agents` 목록 사용)와 달리 이 레이아웃에서는 아래가 없습니다.

- 에이전트 고정(pin), "Needs you" 구역, 경과 시간 표시
- 공간 끌어서 순서 바꾸기
- 공간 이름 옆 git 브랜치·ahead/behind 표시, worktree 공간 자동 묶음·정렬
- 머신별 공간 묶음, 머신 연결 상태·재연결·머신별 `+`
- 에이전트 정렬 메뉴(priority), 하위 에이전트 접기
- 새 공간 색 자동 배정(새 공간은 기본 청록 점, `spaces` mod가 있는 레이아웃으로 가면 색이 배정됨)
- pane 없이 백그라운드로만 도는 하위 에이전트는 파티에 나오지 않음

### 설치와 전환

`layouts/agent-party.json`을 `~/.config/herdr-app/layouts/`에 추가하고 mod 폴더는 위 설치 절차대로 복사합니다(레이아웃 파일만 늘어납니다). 전환은 명령 팔레트의 `Agent Party로`·`Agent Office로` 항목, `cmd-shift-l`(레이아웃 순환), 또는 `herdr-app do layout.switch '{"name":"agent-party"}'`입니다. 제거는 `main`으로 돌아간 뒤 `layouts/agent-party.json`을 지웁니다.

### 터미널 면적과 CPU

같은 창에서 `agent-office`보다 터미널이 4줄 줄었습니다(대사 창 72px, 2026-11-30 확인). CPU는 에이전트 2명 작업 중 `top -l 31 -s 1`(첫 표본 제외 30개 평균) 기준 `main` 5.6%, `agent-party` 7.8%, `agent-office` 11.8%였습니다(2026-11-30, 99bdc52 기준, 최종 커밋 재측정 필요(미확인)). 측정마다 편차가 큽니다.

## 제거

`main` 레이아웃으로 돌아간 뒤 아래 항목을 지웁니다.

| 지울 것 | 내용 |
|---|---|
| `~/.config/herdr-app/layouts/agent-office.json` | 레이아웃 |
| `~/.config/herdr-app/mods/agent-office/` | 모드 코드·글꼴·배경 그림 |
| `~/.config/herdr-app/shared.json`의 `agent-office` 항목 | 포켓몬 배정(지우지 않아도 동작에 영향 없음) |
| `~/.config/herdr-app/layouts/agent-party.json` | Agent Party를 설치했다면 이 레이아웃(남기면 깨진 레이아웃이 `cmd-shift-l` 순환에 남음) |
| `~/.config/herdr-app/shared.json`의 `agent-office.moods` | Agent Party의 상태 기록(`agent-office` 항목 안) |
| `~/.config/herdr-app/data/agent-office/` | 내려받은 그림 캐시(포켓몬 `sprites/`, 배틀 장소 `arenas/`)와 모드 저장소(`store.json`: 크기·타이머 기록) |

배틀 장소 그림만 지우려면 `~/.config/herdr-app/data/agent-office/arenas/`를 지웁니다(다시 필요하면 또 내려받습니다). 이 모드의 그림 캐시는 `data/agent-office/` 아래에 있고 `mods/agent-office/.cache`는 쓰지 않습니다. 그래도 `mods/agent-office/` 폴더를 지우면 함께 사라집니다.

## 이 모드가 하는 일 (설치 전 확인)

| 항목 | 내용 |
|---|---|
| 네트워크 | `raw.githubusercontent.com`에서 두 곳만 접속합니다. ① PMD SpriteCollab(`PMDCollab/SpriteCollab`)의 포켓몬 그림(`AnimData.xml`, `Walk/Idle/Sleep-Anim.png`), ② Agent Party 레이아웃에서 PokeRogue 그림 저장소(`pagefaultgames/pokerogue-assets`, 고정 커밋)의 배틀 장소 그림(`images/arenas/<장소>_bg.png`·`<장소>_b.png`, 장소당 2장). 둘 다 처음 필요할 때 내려받아 캐시합니다 |
| 실행하는 프로그램 | `curl`(그림 다운로드), `sips`(그림 크기 측정, macOS 기본), `find`·`tail`(Claude 대화 기록 찾기·끝부분 읽기), `hc`(herdr-core, Claude 프로세스 번호 조회) |
| 앱 폴더 밖 읽기 | `~/.claude/sessions/<pid>.json`(세션 ID), `~/.claude/projects/` 아래 `<세션ID>.jsonl`의 끝 40줄. 실패 판단에 필요한 필드(오류 표시 여부, 중단 표시, 거절 사유)만 보며 대화 내용은 화면에 쓰거나 외부로 보내지 않습니다 |
| 앱 폴더 안 쓰기 | `~/.config/herdr-app/data/agent-office/`(그림 캐시 `sprites/`·`arenas/`), Herdr 모드 저장소(`store.json`) |

- Claude 실패 확인은 에이전트가 작업 중이 아닐 때만, 에이전트당 20초 이상 간격으로 한 번에 하나씩 합니다.
- Herdr 기본 모드·`AGENTS.md`·`*.d.ts`, 사용자의 `layouts/main.json`·`keys.json`은 고치지 않습니다.

### 밤의 마을 테마

레이아웃 파일(색: 레이아웃 `colors`, 터미널 16색 포함)과 mod 폴더(글꼴·배경 그림)에 들어 있어 `themes/` 폴더는 필요 없습니다. Herdr의 테마 선택기로 기반 테마를 바꿔도 이 레이아웃의 `colors`는 남아 두 테마가 섞인 화면이 될 수 있습니다(확인하지 않음, 미확인). 원래 모습으로 돌아가려면 `main` 레이아웃으로 바꾸세요.

- 색: 남색 바탕(`#1f2742`·`#161c30`·`#141a2c`)에 금색 강조(`#f2c75c`). 시스템이 라이트 모드여도 레이아웃이 고정 다크 테마(`graphite` 기반)를 씁니다.
- 글꼴: UI 글꼴은 DotGothic16(SIL OFL 1.1, `mods/agent-office/fonts/`에 라이선스와 함께 포함). 터미널 글꼴은 바꾸지 않습니다.
- 배경: 사이드바와 작업 영역에 직접 만든 별 무늬 이미지(`mods/agent-office/art/stars*.png`). 목록 블록이 칠하는 `chrome`·`canvas` 색을 반투명(알파 `a0`)으로 두어 별이 은은하게 비칩니다(`window_blur`는 꺼 두어 바탕화면은 비치지 않습니다). 터미널 바탕은 불투명입니다. 이미지는 `cover`로 늘어나므로 해상도를 크게(사이드바용 540×1800, 작업 영역용 3200×1800) 만들었습니다.
- pane 테두리: 금색 2px(`#e0b44c`), 선택된 pane은 밝은 금색(`#ffe08a`), 둥글기 6px, pane 사이 10px.

### 성능 비용

작업 중인 캐릭터가 있고 창과 Office 블록이 실제로 보일 때만 걷기 프레임 타이머(400ms)가 돕니다. 이 타이머가 돌 때 Herdr CPU는 `main` 레이아웃보다 약 12%p 높았습니다(에이전트 작업 중 8% → 20%, 2026-11-27 측정, 사용자가 감수하기로 결정). 2026-11-30 밤의 마을 배경 추가 후 별이 비치도록 바꾼 뒤(에이전트 3명 작업 중) `main` 7.8%, `agent-office` 15.2%였습니다(+7.4%p). 같은 날 다른 측정(에이전트 2명)은 5.8% → 21.4%(+15.6%p)였고 앞선 측정은 +11.6%p였습니다. 측정마다 편차가 큽니다. 모든 에이전트가 쉬는 동안의 비용은 0에 가까울 것으로 예상하지만 **측정하지 못했습니다**(미확인).

## 출처와 라이선스

- 코드: MIT ([LICENSE](LICENSE)). 아래 글꼴(`mods/agent-office/fonts/`)에는 적용되지 않습니다. 일부 함수는 `mathieucroset/herdr-pokemon-agents`(MIT)에서 옮겼고 해당 함수에 출처 주석이 있습니다.
- 그림: **PMD SpriteCollab**(`PMDCollab/SpriteCollab`)의 팬 제작물이며 CC BY-NC 4.0(비상업, 출처 표시) 조건입니다. 그림별 제작자는 그 저장소에서 확인합니다. 이 저장소에는 포켓몬 그림(PNG·GIF)을 넣지 않고, 모드가 실행될 때 내려받습니다. 이 방식은 그림 배포 위험을 줄일 뿐 없애지 못합니다. `preview.png`를 넣는다면 포켓몬 없는 화면만 넣습니다.
- 배틀 장소 그림: **PokeRogue**(`pagefaultgames/pokerogue-assets`) 고정 커밋 `b7ce1013491141864da412fa733d5ac585b5d453`의 `images/arenas/`. 배경 저작자 Squip(유료 의뢰)·Someonealive-QN·redactedinlight(PokeRogue `CREDITS.md`의 "Backgrounds"), `rockycoast`(배경·발판)는 Vari(pokerogue-assets `images/REUSE.toml`). 라이선스 **CC BY-NC-SA 4.0**(비상업, 출처 표시, 동일 조건 변경 허락). 이 저장소에 넣지 않고 실행할 때 `~/.config/herdr-app/data/agent-office/arenas/`로 내려받으며, 파일은 고치지 않고 화면에서 잘라 보여 주기만 합니다. 회사 업무 사용이 비상업 조건에 맞는지는 아래 SpriteCollab과 같이 판단하지 않았습니다.
- 타입 데이터(`mods/agent-office/types.js`, 도감 1~151번의 첫 번째 타입): PokeAPI(`PokeAPI/pokeapi`) `data/v2/csv/pokemon_types.csv`(slot 1)·`types.csv`, 커밋 `de6760be38b60a3024f1d9054330ff265f0dc619`(2026-11-30). 현재 PokeAPI 기준이라 삐삐·픽시는 페어리 타입입니다. 사실 데이터이며 게임 자산에 대한 권리를 보증하지 않습니다.
- 글꼴: DotGothic16, SIL OFL 1.1. `Copyright 2020 The DotGothic16 Project Authors (https://github.com/fontworks-fonts/DotGothic16)` (`mods/agent-office/fonts/OFL.txt`). MIT 적용 대상이 아닙니다.
- 별 배경 그림(`mods/agent-office/art/stars*.png`): 직접 제작, MIT.
- Pokémon 이름·캐릭터는 Nintendo·Creatures Inc.·GAME FREAK inc.의 상표·저작물입니다. 이 모드는 비공식 팬 작품입니다.
- **회사 업무에서 쓰는 것이 CC BY-NC 4.0·CC BY-NC-SA 4.0의 비상업 조건에 맞는지는 판단하지 않았습니다. 팀에 공유하기 전에 저장소 소유자가 직접 판단해야 합니다.**

## 제한

- macOS의 Herdr.app 0.1.18에서 확인했습니다. `sips`·`find`·`tail`에 의존하므로 Windows·Linux는 지원하지 않습니다.
- 도감 1~151번만 씁니다. 에이전트가 151마리를 넘으면 152번째부터는 같은 포켓몬이 겹칩니다.
- 사용자가 직접 확인해야 하는 항목과 미확인 항목은 [RECIPE.md](RECIPE.md)의 "Watch out"에 있습니다.
