const korean = {
  // A typed watch (WATCH-1 to WATCH-12).
  "{name} came to the front, so Aether stopped watching. It never looks at {name}.":
    "{name}이(가) 앞으로 나와서 Aether가 보기를 멈췄습니다. Aether는 {name}을(를) 절대 보지 않습니다.",
  "Nothing was sent. Your request is still in the field.":
    "아무것도 보내지 않았습니다. 요청은 입력란에 그대로 있습니다.",
  "You stopped it. Nothing was sent.":
    "중지했습니다. 아무것도 보내지 않았습니다.",
  "Aether couldn’t keep its own bar out of the pictures, so it stopped watching. Nothing was sent.":
    "Aether가 자신의 막대를 화면 사진에서 뺄 수 없어 보기를 멈췄습니다. 아무것도 보내지 않았습니다.",
  "Aether can watch for {least} to {most} seconds.":
    "Aether는 {least}초에서 {most}초까지 볼 수 있습니다.",
  "Watching the screen works on Windows only.":
    "화면 보기는 Windows에서만 됩니다.",
  "Only Claude can watch the screen. Choose it in Settings.":
    "Claude만 화면을 볼 수 있습니다. 설정에서 Claude를 선택하세요.",
  "Watching, {now} of {total} s. Goes to Claude":
    "보는 중, {now}/{total}초. Claude에게 보냄",
  "Claude saw a few moments, not the whole video, and heard nothing. It can miss fast action and small text.":
    "Claude는 영상 전체가 아니라 몇 순간만 보았고 소리는 듣지 못했습니다. 빠른 움직임과 작은 글자는 놓칠 수 있습니다.",
  "Watching is off": "보기가 꺼져 있습니다",
  "To use this, turn on {name} in Settings, More.":
    "사용하려면 설정, 더 보기에서 {name}을(를) 켜세요.",
  "Open Settings": "설정 열기",
  "Let Claude watch video": "Claude가 영상 보기 허용",
  "Each time you type “watch”, a few moments of your whole screen go to Claude. That includes anything on top, like a message that pops up.":
    "“watch”를 입력할 때마다 전체 화면의 몇 순간이 Claude에게 갑니다. 갑자기 뜨는 메시지처럼 위에 있는 것도 모두 포함됩니다.",
  "Claude can’t see your screen yet": "Claude가 아직 화면을 볼 수 없습니다",
  "Turn on pictures for Claude first. You do that by running the picture check on this PC.":
    "먼저 Claude의 사진 보기를 켜세요. 이 PC에서 사진 확인을 실행하면 됩니다.",
  // Routing and sorting what you say (ROUTE, SORT).
  "These are built-in commands. Send them one at a time to run them here, or start with “use Claude for this:” to ask Claude for all of it.":
    "내장 명령입니다. 여기서 실행하려면 하나씩 보내고, Claude에게 모두 맡기려면 “Claude로:”로 시작하세요.",
  "Go on. Send it when the instruction is finished.":
    "계속 말씀하세요. 지시가 끝나면 보내세요.",
  "More than one task fits. Start with “new task:” to keep it separate, or stop the other task first.":
    "맞는 작업이 둘 이상입니다. 따로 하려면 “새 작업:”으로 시작하거나 다른 작업을 먼저 중지하세요.",
  "Add this to the last task, or start a new one? Start with “also” to add it, or “new task:” for a new one.":
    "마지막 작업에 추가할까요, 새로 시작할까요? 추가하려면 “그리고”, 새 작업은 “새 작업:”으로 시작하세요.",
  "Adding to: {task} · type “new task” to undo":
    "추가 중: {task} · 되돌리려면 “새 작업” 입력",
  "Adding to: {task}": "추가 중: {task}",
  "Nothing to separate.": "따로 할 작업이 없습니다.",
  "Kept as a new task.": "새 작업으로 두었습니다.",
  "Aether has already acted on it. Stop it, then ask again.":
    "Aether가 이미 작업을 시작했습니다. 중지한 다음 다시 요청하세요.",
  "Nothing of yours is running.": "실행 중인 내 작업이 없습니다.",
  // The working indicator (WORK-1 to WORK-8).
  "{keys} stops": "{keys}로 중지",
  // Autonomous mode (AUTO-1 to AUTO-9).
  "Autonomous mode ended: time is up.":
    "자율 모드가 끝났습니다: 시간이 다 됐습니다.",
  "Autonomous mode ended: you stopped it.":
    "자율 모드가 끝났습니다: 직접 중지했습니다.",
  "Autonomous mode ended: you took over.":
    "자율 모드가 끝났습니다: 직접 조작했습니다.",
  "Autonomous mode ended: the computer slept.":
    "자율 모드가 끝났습니다: 컴퓨터가 절전 상태가 됐습니다.",
  "Autonomous mode ended: a step failed.":
    "자율 모드가 끝났습니다: 한 단계가 실패했습니다.",
  "{steps} steps, {sends} sent.": "{steps}단계, {sends}건 보냄.",
  "Aether doesn’t click its own windows.":
    "Aether는 자신의 창을 클릭하지 않습니다.",
  "Not while Aether is working. Stop first.":
    "Aether가 작업하는 동안에는 안 됩니다. 먼저 중지하세요.",
  "Autonomous mode lasts 1 minute to 4 hours.":
    "자율 모드는 1분에서 4시간까지 켤 수 있습니다.",
  "Autonomous for {minutes} min. Risky steps still ask.":
    "{minutes}분 동안 자율 모드. 위험한 단계는 계속 묻습니다.",
  "Autonomous · this task · Stop": "자율 · 이 작업 · 중지",
  "Autonomous · {minutes} min · Stop": "자율 · {minutes}분 · 중지",
  "Stop autonomous mode": "자율 모드 중지",
  "Procedure versions": "절차 버전",
  // Learned procedures: run, blanks, editor, dry run, versions (8C, 8D).
  "Run a procedure": "절차 실행",
  Run: "실행",
  "Edit procedure": "절차 편집",
  "Always asks first": "항상 먼저 묻습니다",
  "Ask as usual": "평소처럼 묻기",
  "Always ask": "항상 묻기",
  "Dry run": "시험 실행",
  "No earlier versions.": "이전 버전이 없습니다.",
  Restore: "복원",
  Edit: "편집",
  Try: "시험",
  Versions: "버전",
  "Run {name}": "{name} 실행",
  "Aether is busy. Try again when it has finished.":
    "Aether가 작업 중입니다. 끝나면 다시 시도하세요.",
  "Bring {app} to the front, then press Try.":
    "{app}을(를) 앞으로 가져온 다음 시험을 누르세요.",
  "Type “run {name}” in the bar, or press Run beside it. Nothing ran.":
    "막대에 “{name} 실행”을 입력하거나 옆의 실행을 누르세요. 아무것도 실행하지 않았습니다.",
  "That procedure no longer exists. Nothing ran.":
    "그 절차는 더 이상 없습니다. 아무것도 실행하지 않았습니다.",
  "The procedure changed. Nothing ran.":
    "절차가 바뀌었습니다. 아무것도 실행하지 않았습니다.",
  "Cancelled. Nothing ran.": "취소했습니다. 아무것도 실행하지 않았습니다.",
  "Type blank {n} of {count} in the bar.":
    "막대에 빈칸 {n}/{count}을(를) 입력하세요.",
  "Every blank is filled. Press Run in Tasks.":
    "모든 빈칸을 채웠습니다. 작업에서 실행을 누르세요.",
  "Renamed. Press Save to keep it.":
    "이름을 바꿨습니다. 유지하려면 저장을 누르세요.",
  "Saved. The earlier version is kept.":
    "저장했습니다. 이전 버전도 보관됩니다.",
  "Restored. The version it replaced is kept.":
    "복원했습니다. 대체된 버전도 보관됩니다.",
  "Aether couldn’t restore that version.":
    "Aether가 그 버전을 복원하지 못했습니다.",
  "Blank {n} of {count}: what goes in “{field}”. Type it in the bar.":
    "빈칸 {n}/{count}: “{field}”에 들어갈 내용입니다. 막대에 입력하세요.",
  "Blank {n} of {count}. Type it in the bar.":
    "빈칸 {n}/{count}. 막대에 입력하세요.",
  "Every blank is filled. Each step still asks you first.":
    "모든 빈칸을 채웠습니다. 단계마다 여전히 먼저 묻습니다.",
  "Editing {name}": "{name} 편집 중",
  "Type “rename to” and a name to rename it.":
    "이름을 바꾸려면 “이름을 … 로 바꾸기”를 입력하세요.",
  "Dry run of {name}": "{name} 시험 실행",
  "Nothing was clicked or typed.": "아무것도 클릭하거나 입력하지 않았습니다.",
  "Looking for each step’s target…": "각 단계의 대상을 찾는 중…",
  "Versions of {name}": "{name}의 버전",
  "Version {rev} · {count} steps": "버전 {rev} · {count}단계",
  "Step {step} can only be found by where it was, and Aether never guesses a position. Delete it in Edit, then run again. Nothing ran.":
    "{step}단계는 있던 위치로만 찾을 수 있고, Aether는 위치를 추측하지 않습니다. 편집에서 삭제한 다음 다시 실행하세요. 아무것도 실행하지 않았습니다.",
  "Step {step} has no name Aether can find it by. Delete it in Edit, then run again. Nothing ran.":
    "{step}단계에는 Aether가 찾을 수 있는 이름이 없습니다. 편집에서 삭제한 다음 다시 실행하세요. 아무것도 실행하지 않았습니다.",
  "This procedure is too long to run. Nothing ran.":
    "이 절차는 너무 길어 실행할 수 없습니다. 아무것도 실행하지 않았습니다.",
  "Aether can’t run a step of this procedure. Nothing ran.":
    "Aether가 이 절차의 단계를 실행할 수 없습니다. 아무것도 실행하지 않았습니다.",
  "This procedure can’t be run. Nothing ran.":
    "이 절차는 실행할 수 없습니다. 아무것도 실행하지 않았습니다.",
  "Found here and outlined.": "여기서 찾아 표시했습니다.",
  "Not in this window now. It may appear after an earlier step.":
    "지금 이 창에는 없습니다. 앞 단계 후에 나타날 수 있습니다.",
  "More than one control fits. A run would stop here.":
    "맞는 컨트롤이 둘 이상입니다. 실행하면 여기서 멈춥니다.",
  "Found, but it can’t be used now.": "찾았지만 지금은 사용할 수 없습니다.",
  "Not sure enough to use it. A run would stop here.":
    "사용할 만큼 확실하지 않습니다. 실행하면 여기서 멈춥니다.",
  "Types the blank into the field that has the keyboard.":
    "키보드가 있는 필드에 빈칸 내용을 입력합니다.",
  "Paused · The program in front isn’t the one this procedure runs in. Nothing more was done.":
    "일시 중지 · 앞에 있는 프로그램이 이 절차가 실행되는 프로그램이 아닙니다. 더 이상 아무것도 하지 않았습니다.",
  "Paused · The field that has the keyboard isn’t the kind this procedure types into. Nothing more was done.":
    "일시 중지 · 키보드가 있는 필드가 이 절차가 입력하는 종류가 아닙니다. 더 이상 아무것도 하지 않았습니다.",
  "Paused · The window this procedure waits for didn’t appear. Nothing more was done.":
    "일시 중지 · 이 절차가 기다리는 창이 나타나지 않았습니다. 더 이상 아무것도 하지 않았습니다.",
  "Paused · The procedure changed. Nothing more was done.":
    "일시 중지 · 절차가 바뀌었습니다. 더 이상 아무것도 하지 않았습니다.",
  "A procedure needs at least one step.":
    "절차에는 단계가 하나 이상 있어야 합니다.",
  "The procedure changed. Open it again.": "절차가 바뀌었습니다. 다시 여세요.",
  "This step always asks first.": "이 단계는 항상 먼저 묻습니다.",
  "Procedure complete": "절차 완료",
  "Paused · No visible change. Procedure paused.":
    "일시 중지 · 눈에 띄는 변화가 없습니다. 절차를 일시 중지했습니다.",
  // Proactive suggestions (Phase 9).
  Suggestions: "제안",
  "Do it": "실행",
  Never: "다시 안 함",
  "{count} kinds on": "{count}가지 켜짐",
  Off: "끔",
  On: "켬",
  Done: "완료",
  Choose: "선택",
  "Suggestions use only Aether’s own task history and procedures, never your screen or files. At most {count} a day.":
    "제안은 Aether 자체의 작업 기록과 절차만 사용하며, 화면이나 파일은 절대 사용하지 않습니다. 하루에 최대 {count}개입니다.",
  "Suggestion history": "제안 기록",
  Notes: "메모",
  "Aether has a suggestion. Open Tasks to see it.":
    "Aether에 제안이 있습니다. 작업을 열어 확인하세요.",
  "Comes when Aether can run learned procedures":
    "Aether가 학습한 절차를 실행할 수 있게 되면 제공됩니다",
  "That task can no longer be carried on. Nothing ran.":
    "그 작업은 더 이상 이어서 할 수 없습니다. 아무것도 실행하지 않았습니다.",
  "Next time, ask Aether to run {name}.":
    "다음에는 Aether에 {name} 실행을 요청하세요.",
  "Type “watch how I do this” in the bar, then do it once. Aether shows the steps before anything is kept.":
    "막대에 “내가 하는 걸 봐”를 입력한 다음 한 번 해 보세요. Aether는 저장하기 전에 단계를 보여 줍니다.",
  "You’ve done the same {steps} steps {count} times. Show Aether once and keep them as a procedure?":
    "같은 {steps}단계를 {count}번 했습니다. Aether에 한 번 보여 주고 절차로 저장할까요?",
  "Why: your task history has them {count} times in the last 30 days.":
    "이유: 최근 30일 작업 기록에 {count}번 있습니다.",
  "Show how": "방법 보기",
  "Carry on the task you paused?": "일시 중지한 작업을 이어서 할까요?",
  "Why: it has been paused for {hours} h and can still be carried on.":
    "이유: {hours}시간 동안 일시 중지되어 있었고 아직 이어서 할 수 있습니다.",
  "You usually run {name} about now. Run it?":
    "보통 이맘때 {name}을(를) 실행합니다. 실행할까요?",
  "Why: it ran around this time on {days} different days.":
    "이유: 서로 다른 {days}일 동안 이 시간쯤 실행했습니다.",
  "Run it": "실행",
  "{name} does these same steps. Use it next time?":
    "{name}이(가) 같은 단계를 수행합니다. 다음에는 그것을 사용할까요?",
  "Why: your last task did the same {steps} steps as {name}.":
    "이유: 마지막 작업이 {name}과(와) 같은 {steps}단계를 했습니다.",
  "Got it": "알겠습니다",
  "Repeated steps": "반복된 단계",
  "Paused tasks": "일시 중지된 작업",
  "Usual times": "평소 시간",
  "A simpler way": "더 간단한 방법",
  "You chose it": "선택함",
  "Never again": "다시 안 함",
  Dismissed: "닫음",
  Tasks: "작업",
  Running: "실행 중",
  Waiting: "대기 중",
  Scheduled: "예약됨",
  Finished: "완료됨",
  Up: "위로",
  Down: "아래로",
  Pause: "일시 중지",
  "No tasks.": "작업이 없습니다.",
  "A task from before Aether restarted": "Aether를 다시 시작하기 전의 작업",
  "{count} queued": "{count}개 대기 중",
  "That task never began, so there is nothing to carry on. Ask again.":
    "그 작업은 시작되지 않아 이어서 할 것이 없습니다. 다시 요청하세요.",
  "Too many tasks are waiting. Ask again when one has finished.":
    "대기 중인 작업이 너무 많습니다. 하나가 끝나면 다시 요청하세요.",
  "Carried on.": "이어서 진행했습니다.",
  "Aether can carry on only the last task you paused.":
    "Aether는 마지막으로 일시 중지한 작업만 이어서 할 수 있습니다.",
  "Paused · You paused this task.": "일시 중지 · 이 작업을 일시 중지했습니다.",
  "Paused · Enough requests to Claude are in flight. Try again in a moment.":
    "일시 중지 · Claude에 보낸 요청이 이미 충분히 진행 중입니다. 잠시 후 다시 시도하세요.",
  "Paused · Aether restarted.": "일시 중지 · Aether가 다시 시작되었습니다.",
  "Waiting for you · This needs the mouse and keyboard.":
    "기다리는 중 · 이 작업에는 마우스와 키보드가 필요합니다.",
  "Done.": "완료했습니다.",
  "The task failed.": "작업에 실패했습니다.",
  "Replaced by a new request.": "새 요청으로 바뀌었습니다.",
  "Paused · You took control": "일시 중지 · 직접 조작하셨습니다",
  "Save or discard your changes first.":
    "먼저 변경 사항을 저장하거나 취소하세요.",
  "Waiting until you stop typing…": "입력을 멈출 때까지 기다리는 중…",
  "Waiting until you let go of the mouse…":
    "마우스 버튼을 놓을 때까지 기다리는 중…",
  "Waiting until you stop moving the mouse…":
    "마우스를 멈출 때까지 기다리는 중…",
  "Waiting until the full-screen app is closed…":
    "전체 화면 앱이 닫힐 때까지 기다리는 중…",
  "Paused · You were using the computer, so Aether did nothing. Ask again.":
    "일시 중지 · 컴퓨터를 사용 중이어서 Aether가 아무것도 하지 않았습니다. 다시 요청하세요.",
  "Finished, but Aether couldn’t confirm the result.":
    "끝났지만 Aether가 결과를 확인하지 못했습니다.",
  "Voice that speaks": "말하는 음성",
  "Windows, on this computer": "이 컴퓨터의 Windows",
  "Test voice": "음성 테스트",
  "This is how Aether sounds.": "Aether는 이런 소리로 말합니다.",
  "No voice on this computer can say this. Add one in Windows Settings under Time & language.":
    "이 컴퓨터에는 이 말을 할 수 있는 음성이 없습니다. Windows 설정의 시간 및 언어에서 추가하세요.",
  "Windows lists no voice on this computer yet. Replies stay on screen.":
    "Windows가 아직 이 컴퓨터의 음성을 알려주지 않았습니다. 답변은 화면에만 표시됩니다.",
  "No Hindi voice is installed, so Hindi replies stay on screen. Add Hindi with speech in Windows Settings under Time & language.":
    "힌디어 음성이 설치되어 있지 않아 힌디어 답변은 화면에만 표시됩니다. Windows 설정의 시간 및 언어에서 음성이 포함된 힌디어를 추가하세요.",
  "Some languages have no voice on this computer, so those replies stay on screen. Add one in Windows Settings under Time & language.":
    "일부 언어는 이 컴퓨터에 음성이 없어 해당 답변은 화면에만 표시됩니다. Windows 설정의 시간 및 언어에서 추가하세요.",
  Speaking: "말하는 중",
  "Speak replies": "답변 말하기",
  "When I spoke the request": "내가 말로 요청했을 때",
  "Typed requests stay silent.": "입력한 요청에는 말하지 않습니다.",
  Always: "항상",
  "Aether says its reply with Windows’ own voice on {computer}. Nothing is sent or saved.":
    "Aether는 {computer}의 Windows 자체 음성으로 답변을 말합니다. 아무것도 전송되거나 저장되지 않습니다.",
  "The rest is on screen.": "나머지는 화면에 있습니다.",
  Reply: "답변",
  "Aether doesn’t look at or control {name}.":
    "Aether는 {name}을(를) 보거나 제어하지 않습니다.",
  "This app is protected": "이 앱은 보호됩니다",
  "Aether did the first part, but can’t tell if it’s finished. Check the screen, then ask for the next step.":
    "Aether가 첫 부분을 했지만 끝났는지 알 수 없습니다. 화면을 확인한 뒤 다음 단계를 요청하세요.",
  "Your voice and screen go to {service} until you stop. This can cost money.":
    "중지할 때까지 음성과 화면이 {service}(으)로 전송됩니다. 요금이 발생할 수 있습니다.",
  "Encrypted on {computer}. Only ever sent to Google. On its free plan, Google may use what you send to improve its products.":
    "{computer}에 암호화되어 저장됩니다. Google로만 전송됩니다. 무료 요금제에서는 Google이 전송된 내용을 제품 개선에 사용할 수 있습니다.",
  "Checking for updates…": "업데이트 확인 중…",
  "Aether is up to date": "Aether가 최신 버전입니다",
  "You’re running {version}. No newer compatible download is available.":
    "현재 버전은 {version}입니다. 호환되는 새 버전이 없습니다.",
  "Aether {version} is available": "Aether {version}을(를) 사용할 수 있습니다",
  "Current version {version}. Download the update now? You’ll choose when to restart.":
    "현재 버전은 {version}입니다. 지금 업데이트를 다운로드할까요? 다시 시작할 시점은 직접 정할 수 있습니다.",
  "Current version {version}. Open the release page to update this installation manually.":
    "현재 버전은 {version}입니다. 릴리스 페이지를 열어 직접 업데이트하세요.",
  "Update downloaded": "업데이트 다운로드 완료",
  "Stop what Aether is doing, then check for updates again to restart.":
    "Aether의 작업을 중지한 뒤 업데이트를 다시 확인하여 재시작하세요.",
  "Aether {version} is ready": "Aether {version}이(가) 준비되었습니다",
  "A session is active": "작업이 진행 중입니다",
  "Stop the session before restarting.":
    "다시 시작하기 전에 작업을 중지하세요.",
  "Couldn’t complete the update": "업데이트를 완료할 수 없습니다",
  "Check your connection or download a release from GitHub.":
    "인터넷 연결을 확인하거나 GitHub에서 릴리스를 다운로드하세요.",
  "Download update": "업데이트 다운로드",
  "View release": "릴리스 보기",
  "View releases": "릴리스 보기",
  "ChatGPT isn’t connected yet": "ChatGPT가 아직 연결되지 않았습니다",
  "Nothing has changed. You can try again or choose another way.":
    "변경된 것은 없습니다. 다시 시도하거나 다른 방법을 선택하세요.",
  "Sign in": "로그인",
  "Choose another way": "다른 방법 선택",
  "Add the ChatGPT connector": "ChatGPT 연결 프로그램 추가",
  "A small helper from OpenAI": "OpenAI에서 제공하는 작은 도우미",
  "Opens in your browser": "브라우저에서 열립니다",
  "Pick the best model on your plan": "요금제에서 가장 좋은 모델 선택",
  "Needs to see the screen and answer quickly":
    "화면을 보고 빠르게 답할 수 있어야 합니다",
  "Connecting ChatGPT": "ChatGPT 연결 중",
  "Aether handles each of these for you.": "Aether가 모두 알아서 처리합니다.",
  "{done} of {total} MB": "{done} / {total}MB",
  "{done} of {total} GB": "{done} / {total}GB",
  Added: "추가됨",
  "ChatGPT is connected": "ChatGPT가 연결되었습니다",
  "Aether picked {model}. You can change it in Settings.":
    "Aether가 {model}을(를) 선택했습니다. 설정에서 바꿀 수 있습니다.",
  "Enough memory": "메모리 충분",
  "Enough storage": "저장 공간 충분",
  "Good at questions and simple steps. ChatGPT does better at longer tasks.":
    "질문과 간단한 작업에 적합합니다. 긴 작업은 ChatGPT가 더 잘합니다.",
  Download: "다운로드",
  "Private on {computer}": "{computer}에서 비공개로",
  "Your screen and voice stay here. Works offline once downloaded.":
    "화면과 음성이 외부로 나가지 않습니다. 다운로드한 뒤에는 오프라인에서도 작동합니다.",
  "Needs {size} GB": "{size}GB 필요",
  "Needs {size} GB free": "여유 공간 {size}GB 필요",
  "Free {size} GB, then check again": "{size}GB를 비운 뒤 다시 확인하세요",
  "{size} GB free": "{size}GB 사용 가능",
  "Continue while it downloads": "다운로드하는 동안 계속",
  Checking: "확인 중",
  "The download stopped. What’s here is kept. Check your internet connection, then carry on.":
    "다운로드가 중단되었습니다. 받은 내용은 보관됩니다. 인터넷 연결을 확인한 뒤 계속하세요.",
  "Check again": "다시 확인",
  Resume: "이어받기",
  "This needs the Aether app for macOS or Windows. Connect Ollama or another server instead.":
    "macOS 또는 Windows용 Aether 앱이 필요합니다. 대신 Ollama나 다른 서버를 연결하세요.",
  "This model needs more memory than {computer} has. ChatGPT or an API key works well here.":
    "이 모델에는 {computer}보다 많은 메모리가 필요합니다. ChatGPT나 API 키를 사용하면 잘 작동합니다.",
  "Paste a key": "키 붙여넣기",
  "Checking…": "확인 중…",
  "Not accepted": "승인되지 않음",
  "Encrypted on {computer}. Only ever sent to {service}, never to Aether.":
    "{computer}에 암호화되어 저장됩니다. {service}(으)로만 전송되며 Aether로는 전송되지 않습니다.",
  "Encrypted on {computer}. Only ever sent to the service it belongs to.":
    "{computer}에 암호화되어 저장됩니다. 키를 발급한 서비스로만 전송됩니다.",
  "A few services use keys like this. Which one is yours from?":
    "이런 형식의 키를 쓰는 서비스가 여러 곳 있습니다. 어디에서 발급받으셨나요?",
  "Aether doesn’t recognize this key. It works with keys from":
    "Aether에서 인식할 수 없는 키입니다. 다음 서비스의 키를 지원합니다",
  "Works with keys from these. Choose one to get a key.":
    "다음 서비스의 키를 지원합니다. 선택하면 키를 발급받을 수 있습니다.",
  "Paste your API key": "API 키를 붙여넣으세요",
  "Aether works out who it’s from and suggests a model. You’ll find more in Settings.":
    "Aether가 발급처를 확인하고 모델을 추천합니다. 설정에서 더 많은 모델을 볼 수 있습니다.",
  "Server address": "서버 주소",
  "Key, only if your server needs one": "키(서버에서 요구하는 경우에만)",
  Connect: "연결",
  "This address isn’t encrypted. Fine at home, but others on a shared network could see what’s sent.":
    "암호화되지 않은 주소입니다. 집에서는 괜찮지만 공용 네트워크에서는 다른 사람이 전송 내용을 볼 수 있습니다.",
  "Your screen and requests go only to this address. Voice stays on {computer}.":
    "화면과 요청은 이 주소로만 전송됩니다. 음성은 {computer}에만 남습니다.",
  Testing: "테스트 중",
  Connected: "연결됨",
  "Can see your screen. Passed a quick test.":
    "화면을 볼 수 있습니다. 간단한 테스트를 통과했습니다.",
  "Can’t see pictures, so it can’t help on screen.":
    "이미지를 볼 수 없어 화면 작업을 도울 수 없습니다.",
  "Not tested yet.": "아직 테스트하지 않았습니다.",
  "No answer from this address.": "이 주소에서 응답이 없습니다.",
  "No answer": "응답 없음",
  "Not connected": "연결되지 않음",
  "Nothing answered there. Check that the server is on, allows connections from other computers, and is on the same network.":
    "응답이 없습니다. 서버가 켜져 있고 다른 컴퓨터의 연결을 허용하며 같은 네트워크에 있는지 확인하세요.",
  "Anything that speaks the OpenAI API works, like Ollama, LM Studio or vLLM.":
    "Ollama, LM Studio, vLLM처럼 OpenAI API를 지원하는 서버라면 모두 사용할 수 있습니다.",
  "Off. Aether can explain and point, but can’t click.":
    "꺼짐. Aether가 설명하고 가리킬 수는 있지만 클릭할 수는 없습니다.",
  "Off. Aether can’t find things on your screen.":
    "꺼짐. Aether가 화면에서 항목을 찾을 수 없습니다.",
  "Continue for now": "일단 계속",
  "Open System Settings": "시스템 설정 열기",
  "Choose a screen": "화면 선택",
  "Open it from the tray": "트레이에서 열기",
  "Other apps already use the usual shortcuts. You can choose your own keys in Settings.":
    "일반적인 단축키는 다른 앱에서 이미 사용 중입니다. 설정에서 원하는 키를 선택할 수 있습니다.",
  "Call it from anywhere": "어디서든 불러오세요",
  "Press {keys} together.": "{keys}를 함께 누르세요.",
  "Try it for real": "직접 해 보세요",
  "Follow the panel on your desktop.": "바탕 화면의 안내 패널을 따라 하세요.",
  "Voice through {service}": "{service} 음성",
  "Voice on {computer}": "{computer}에서 음성 처리",
  "Voice is off.": "음성이 꺼져 있습니다.",
  "No AI yet.": "아직 AI가 없습니다.",
  "Screen access": "화면 접근",
  "Screen access is off.": "화면 접근이 꺼져 있습니다.",
  "Aether is ready": "Aether가 준비되었습니다",
  "Press {keys} whenever you need it. It’s also in your menu bar and Dock.":
    "필요할 때 {keys}를 누르세요. 메뉴 막대와 Dock에도 있습니다.",
  "Press {keys} whenever you need it. It’s also in your tray and taskbar.":
    "필요할 때 {keys}를 누르세요. 트레이와 작업 표시줄에도 있습니다.",
  "Open it from the tray whenever you need it.": "필요할 때 트레이에서 여세요.",
  "Start using Aether": "Aether 시작하기",
  "Voice couldn’t start. You can skip this and type, then try again later.":
    "음성을 시작할 수 없습니다. 건너뛰고 입력한 뒤 나중에 다시 시도할 수 있습니다.",
  "Heard {words}. Now try {phrase}.":
    "{words}(이)라고 들었습니다. 이제 {phrase}(이)라고 말해 보세요.",
  "It heard you": "잘 들었습니다",
  "That happened on {computer}. The sound was never saved or sent.":
    "모두 {computer}에서 처리되었습니다. 소리는 저장하거나 전송하지 않았습니다.",
  "There it is": "바로 이것입니다",
  "Same keys to hide it. You can pick a different shortcut in Settings.":
    "같은 키를 누르면 숨겨집니다. 설정에서 다른 단축키를 선택할 수 있습니다.",
  "No answer, so Aether stopped": "응답이 없어 Aether가 중지했습니다",
  Stopped: "중지됨",
  "Aether waits 24 seconds, then cancels to be safe.":
    "Aether는 24초 동안 기다린 뒤 안전을 위해 취소합니다.",
  "Everything is still as it was, in case you cancelled by accident.":
    "모든 것이 그대로입니다. 실수로 취소했다면 다시 시도하세요.",
  Discard: "그만두기",
  "Ask me again": "다시 물어보기",
  "Did that work?": "제대로 되었나요?",
  "Aether clicked, but nothing on screen changed. It stopped so it doesn’t click twice.":
    "Aether가 클릭했지만 화면이 바뀌지 않았습니다. 두 번 클릭하지 않도록 멈췄습니다.",
  "Look again": "다시 보기",
  "Getting Aether {version}": "Aether {version} 받는 중",
  "It restarts in a few seconds and keeps your settings.":
    "몇 초 안에 다시 시작되며 설정은 유지됩니다.",
  Restart: "다시 시작",
  "Setup isn’t finished": "설정이 끝나지 않았습니다",
  "Some access is off": "일부 권한이 꺼져 있습니다",
  "Moving the mouse": "마우스 이동 중",
  Clicking: "클릭 중",
  Typing: "입력 중",
  "Pressing keys": "키 누르는 중",
  Scrolling: "스크롤 중",
  "Taking a screenshot": "스크린샷 찍는 중",
  Recording: "녹화 중",
  Thinking: "생각 중",
  "Checking the result": "결과 확인 중",
  "Connecting to ChatGPT": "ChatGPT에 연결 중",
  "There isn’t enough free space for the ChatGPT connector.":
    "ChatGPT 연결 프로그램을 설치할 공간이 부족합니다.",
  "The ChatGPT connector didn’t arrive intact, so Aether threw it away. Try again.":
    "ChatGPT 연결 프로그램이 온전하게 다운로드되지 않아 삭제했습니다. 다시 시도하세요.",
  "The ChatGPT connector couldn’t be downloaded. Check your internet connection.":
    "ChatGPT 연결 프로그램을 다운로드할 수 없습니다. 인터넷 연결을 확인하세요.",
  "Sign-in timed out. Try again.":
    "로그인 시간이 초과되었습니다. 다시 시도하세요.",
  "Sign-in was cancelled.": "로그인이 취소되었습니다.",
  "Sign-in cancelled.": "로그인이 취소되었습니다.",
  "Turn on Voice first.": "먼저 음성을 켜세요.",
  "That setting couldn’t be changed.": "이 설정을 변경할 수 없습니다.",
  "Aether couldn’t see the screen.": "Aether가 화면을 볼 수 없습니다.",
  "Aether can’t turn this language into text on this computer yet. Type instead, or choose another language.":
    "아직 이 컴퓨터에서 이 언어를 텍스트로 변환할 수 없습니다. 대신 입력하거나 다른 언어를 선택하세요.",
  "Your plan has no model that can see the screen yet.":
    "현재 요금제에는 화면을 볼 수 있는 모델이 없습니다.",
  "None of its models can see pictures. Load one that can, or type its name.":
    "이미지를 볼 수 있는 모델이 없습니다. 볼 수 있는 모델을 불러오거나 이름을 입력하세요.",
  "Couldn’t reach {service}. Check your internet connection, then try again.":
    "{service}에 연결할 수 없습니다. 인터넷 연결을 확인한 뒤 다시 시도하세요.",
  "This key can’t use that model. Choose another one.":
    "이 키로는 해당 모델을 사용할 수 없습니다. 다른 모델을 선택하세요.",
  "This server needs a key, or didn’t accept the one you entered.":
    "이 서버에는 키가 필요하거나 입력한 키가 승인되지 않았습니다.",
  "This server didn’t list any models. Load one, or type its name.":
    "이 서버에 표시할 모델이 없습니다. 모델을 불러오거나 이름을 입력하세요.",
  "Model name, if it isn’t listed": "목록에 없다면 모델 이름 입력",
  "The server didn’t accept “{name}”. Check the name.":
    "서버가 “{name}”을(를) 받아들이지 않았습니다. 이름을 확인하세요.",
  "“{name}” didn’t give a usable answer. Check the name, or try another model.":
    "“{name}”에서 쓸 수 있는 답을 받지 못했습니다. 이름을 확인하거나 다른 모델을 선택하세요.",
  "That model name can’t be used.": "사용할 수 없는 모델 이름입니다.",
  "It answers, but may not see pictures.":
    "응답하지만 이미지를 보지 못할 수 있습니다.",
  "Sees your screen well, and answers quickly.":
    "화면을 잘 보고 빠르게 답합니다.",
  "Sees your screen well. Billed separately from ChatGPT.":
    "화면을 잘 봅니다. ChatGPT와 별도로 요금이 청구됩니다.",
  "Better at long tasks. Costs more.":
    "긴 작업에 더 적합합니다. 비용이 더 듭니다.",
  "Hears you directly, so your voice goes to OpenAI.":
    "음성을 직접 듣기 때문에 음성이 OpenAI로 전송됩니다.",
  "Follows along live. Your voice and screen go to Google.":
    "실시간으로 따라갑니다. 음성과 화면이 Google로 전송됩니다.",
  "The earlier version. Also hears you directly.":
    "이전 버전입니다. 마찬가지로 음성을 직접 듣습니다.",
  "Your voice stays on this computer.": "음성은 이 컴퓨터에만 남습니다.",
  "Anthropic’s small, quick model.": "Anthropic의 작고 빠른 모델입니다.",
  "Google’s quick model.": "Google의 빠른 모델입니다.",
  "Your voice and screen go to OpenRouter and Google.":
    "음성과 화면이 OpenRouter와 Google로 전송됩니다.",
  "Quick, and sees your screen well.": "빠르고 화면을 잘 봅니다.",
  "Better at long tasks. Uses more of your plan.":
    "긴 작업에 더 적합합니다. 요금제 사용량이 더 많습니다.",
  "The most capable. Uses the most of your plan.":
    "가장 뛰어납니다. 요금제 사용량이 가장 많습니다.",
  "Your server": "내 서버",
  "On-device AI": "기기 내 AI",
  "Use another AI": "다른 AI 사용",
  "Aether can’t hear you": "Aether가 들을 수 없습니다",
  "Check that the microphone is on and that Aether may use it. You can still type.":
    "마이크가 켜져 있고 Aether가 사용할 수 있는지 확인하세요. 계속 입력할 수 있습니다.",
  "Aether isn’t allowed to click": "Aether에 클릭 권한이 없습니다",
  "Turn on “Click and type” and Aether will finish this for you.":
    "“클릭 및 입력”을 켜면 Aether가 마무리합니다.",
  "Windows protects this window": "Windows에서 이 창을 보호합니다",
  "It’s running as administrator, so Aether can’t click here. You can do this step, then carry on.":
    "관리자 권한으로 실행 중이라 Aether가 클릭할 수 없습니다. 이 단계만 직접 하신 뒤 계속하세요.",
  "ChatGPT needs you to sign in": "ChatGPT에 로그인해야 합니다",
  "Sign in to carry on. Your settings are still here.":
    "계속하려면 로그인하세요. 설정은 그대로 있습니다.",
  "You’ve reached your {service} limit": "{service} 한도에 도달했습니다",
  "It comes back when your plan resets. Quick commands still work.":
    "요금제가 초기화되면 다시 사용할 수 있습니다. 빠른 명령은 계속 작동합니다.",
  "Check your credit with {service}, or try again soon. Quick commands still work.":
    "{service}의 크레딧을 확인하거나 잠시 후 다시 시도하세요. 빠른 명령은 계속 작동합니다.",
  "{service} didn’t accept your key": "{service}에서 키를 승인하지 않았습니다",
  "It may have been deleted or replaced. Paste a new one to carry on.":
    "키가 삭제되거나 교체되었을 수 있습니다. 계속하려면 새 키를 붙여넣으세요.",
  "Paste a new key": "새 키 붙여넣기",
  "Can’t reach {service}": "{service}에 연결할 수 없습니다",
  "Check your internet connection. Quick commands like “Scroll down” still work.":
    "인터넷 연결을 확인하세요. “아래로 스크롤” 같은 빠른 명령은 계속 작동합니다.",
  "Your server isn’t answering": "서버가 응답하지 않습니다",
  "Check that {service} is open on {computer}.":
    "{computer}에서 {service}이(가) 열려 있는지 확인하세요.",
  "Check that it’s on and on the same network as {computer}.":
    "켜져 있고 {computer}와 같은 네트워크에 있는지 확인하세요.",
  "The model isn’t here yet": "아직 모델이 없습니다",
  "The download needs to finish first. Quick commands already work.":
    "먼저 다운로드가 끝나야 합니다. 빠른 명령은 이미 작동합니다.",
  "Open the download": "다운로드 열기",
  "The model on {computer} stopped": "{computer}의 모델이 중지되었습니다",
  "Closing other large apps can help. Quick commands still work.":
    "다른 큰 앱을 닫으면 도움이 될 수 있습니다. 빠른 명령은 계속 작동합니다.",
  "Not sent": "보내지 않음",
  "Not paid": "결제하지 않음",
  "Nothing deleted": "삭제하지 않음",
  "Nothing moved": "이동하지 않음",
  "Not recorded": "녹화하지 않음",
  "Not run": "실행하지 않음",
  "“Turn on dark mode”": "“다크 모드 켜 줘”",
  "Turn on dark mode": "다크 모드 켜 줘",
  "Dark mode is on": "다크 모드가 켜졌습니다",
  "Changes a setting without the hunt.":
    "설정을 찾아다닐 필요 없이 바꿔 줍니다.",
  "“Where do I turn on captions?”": "“자막은 어디서 켜?”",
  "Points to it on your screen.": "화면에서 위치를 가리켜 줍니다.",
  "“Where did I go over budget?”": "“예산을 어디서 초과했어?”",
  "Where did I go over budget?": "예산을 어디서 초과했어?",
  "Groceries and eating out": "식료품과 외식",
  "Reads the sheet in front of you and explains it.":
    "보고 있는 시트를 읽고 설명해 줍니다.",
  "“Put my screenshots in a folder”": "“스크린샷을 폴더에 넣어 줘”",
  "Put my screenshots in a folder": "스크린샷을 폴더에 넣어 줘",
  "Moved 9 screenshots": "스크린샷 9개를 옮겼습니다",
  "Tidies up, and checks before it moves anything.":
    "정리해 주고, 옮기기 전에 먼저 확인합니다.",
  "“Fill in this form from the PDF”": "“PDF를 보고 이 양식을 채워 줘”",
  "Copies details from one window to another.":
    "한 창의 내용을 다른 창으로 옮겨 적습니다.",
  "“What does this error mean?”": "“이 오류는 무슨 뜻이야?”",
  "Tells you in plain words, and what to do next.":
    "쉬운 말로 설명하고 다음에 할 일을 알려 줍니다.",
  "You’re in control": "언제나 직접 제어합니다",
  "Say or press Stop at any time to end what Aether is doing.":
    "언제든지 ‘중지’라고 말하거나 눌러 Aether의 작업을 끝낼 수 있습니다.",
  "Some access is still off": "일부 권한이 아직 꺼져 있습니다",
  "You can turn it on now, or carry on and do it later.":
    "지금 켜거나 일단 계속하고 나중에 켤 수 있습니다.",
  "Let Aether help on screen": "Aether가 화면에서 도울 수 있게 해 주세요",
  "macOS asks you to allow two things. Drag Aether into each list and you’re done.":
    "macOS에서 두 가지를 허용해야 합니다. 각 목록에 Aether를 끌어다 놓으면 끝입니다.",
  "Your desktop asks once. Pick a screen, turn on remote interaction, then press Share.":
    "데스크톱에서 한 번 묻습니다. 화면을 선택하고 원격 상호작용을 켠 뒤 공유를 누르세요.",
  "This one happens on your real computer, and it’s easy to undo.":
    "실제 컴퓨터에서 실행되며 쉽게 되돌릴 수 있습니다.",
  "Ask to switch it back whenever you like.":
    "언제든지 다시 바꿔 달라고 하세요.",
  "How do I make text bigger?": "글자를 크게 하려면 어떻게 해?",
  "Ask how, and it shows you where to click.":
    "방법을 물으면 클릭할 곳을 보여 줍니다.",
  "Click it yourself, or ask Aether to do it.":
    "직접 클릭하거나 Aether에게 부탁하세요.",
  "Before it moves, sends or buys anything, it checks with you.":
    "무언가를 옮기거나 보내거나 구매하기 전에 먼저 확인합니다.",
  "That’s all it takes": "이게 전부입니다",
  "Aether always asks before a step like that.":
    "Aether는 이런 단계 전에 항상 확인합니다.",
  "Menu bar": "메뉴 막대",
  Dock: "Dock",
  Tray: "트레이",
  Taskbar: "작업 표시줄",
  "Any page": "모든 페이지",
  "Any app": "모든 앱",
  "Any keys": "모든 키",
  "Where you’re typing": "입력 중인 곳",
  "Then “Click 6”": "그런 다음 “Click 6”",
  "To the clipboard": "클립보드로",
  "Seconds of video": "초 길이의 영상",
  "The local model isn’t part of this version of Aether.":
    "이 버전의 Aether에는 로컬 모델이 포함되어 있지 않습니다.",
  "I couldn’t locate that control.": "해당 항목을 찾을 수 없습니다.",
  "Ask a follow-up…": "이어서 질문하기…",
  Send: "보내기",
  "That didn’t work": "잘되지 않았습니다",
  OK: "확인",
  "Recording, {now} of {total}": "녹화 중, {now} / {total}",
  "Click the window to watch": "볼 창을 클릭하세요",
  "Recording {app}, {now} of {total}": "{app} 녹화 중, {now} / {total}",
  "Recording paused": "녹화 일시 중지됨",
  "Recording paused while {name} is in front":
    "{name}이(가) 앞에 있는 동안 녹화를 일시 중지했습니다",
  "Recording paused for a Windows prompt":
    "Windows 확인 창 때문에 녹화를 일시 중지했습니다",
  "Recording paused in a password field":
    "암호 입력란에서는 녹화를 일시 중지합니다",
  "Recording stopped. Nothing was saved.":
    "녹화를 멈췄습니다. 아무것도 저장하지 않았습니다.",
  "Recording stopped at the time limit. Nothing was saved.":
    "시간 제한에 도달해 녹화를 멈췄습니다. 아무것도 저장하지 않았습니다.",
  "Recording what you do works on Windows only.":
    "작업 녹화는 Windows에서만 됩니다.",
  "Finish or stop the current task first.":
    "먼저 현재 작업을 끝내거나 멈추세요.",
  "Aether doesn’t record {name}.": "Aether는 {name}을(를) 녹화하지 않습니다.",
  "No window was chosen. Nothing was recorded.":
    "창을 고르지 않았습니다. 아무것도 녹화하지 않았습니다.",
  "Recording isn’t available right now.": "지금은 녹화할 수 없습니다.",
  Answering: "답변 중",
  "Press + below the list, then choose Aether. Finder shows where it is.":
    "목록 아래의 +를 누르고 Aether를 선택하세요. Finder에서 위치를 보여 줍니다.",
  "Drag Aether into the list": "Aether를 목록으로 끌어다 놓으세요",
  "This turns on “Click and type”. Your Mac may ask for Touch ID.":
    "“클릭 및 입력”이 켜집니다. Mac에서 Touch ID를 요청할 수 있습니다.",
  "This turns on “See your screen”. If your Mac offers “Quit & Reopen”, choose it.":
    "“화면 보기”가 켜집니다. Mac에 “종료 후 다시 열기”가 나오면 선택하세요.",
  "Not now": "나중에",
  "Add Aether to the list": "Aether를 목록에 추가",
  "Paused. You took over.": "일시 정지됨. 직접 조작하셨습니다.",
  Paused: "일시 정지됨",
  "Carry on": "계속하기",
  Later: "나중에",
  "You can keep working.": "계속 작업하셔도 됩니다.",
  "Aether asks again": "Aether가 다시 확인을 요청합니다",
  "Aether asks less now": "Aether가 이제 덜 묻습니다",
  "It checks with you only when it matters, like before paying or deleting. You can go back to approving every step.":
    "결제나 삭제처럼 중요한 작업 전에만 확인합니다. 모든 단계를 승인하는 방식으로 되돌릴 수 있습니다.",
  "You switched AI, so it checks with you before anything that matters.":
    "AI를 바꾸셨으므로 중요한 작업 전에 먼저 확인합니다.",
  Change: "변경",
  Ready: "준비됨",
  "Finish setup": "설정 마치기",
  "Turn on microphone": "마이크 켜기",
  "Turn on access": "접근 권한 켜기",
  "Updates are off": "업데이트 꺼짐",
  "Aether doesn’t check for updates yet. It will once it has its own releases.":
    "Aether는 아직 업데이트를 확인하지 않습니다. 자체 릴리스가 생기면 확인합니다.",
  "Stopped.": "중지했습니다.",
  "Stopped. Press Esc again to hide.":
    "중지했습니다. 숨기려면 Esc를 다시 누르세요.",
  "Opening {name}": "{name} 여는 중",
  "Saved to Movies": "‘동영상’ 폴더에 저장됨",
  "Saved to Videos": "‘비디오’ 폴더에 저장됨",
  "Choose a connection in Settings and save before sharing your screen.":
    "화면을 공유하기 전에 설정에서 AI를 선택하세요.",
  "Didn’t catch that. Try again?":
    "잘 듣지 못했습니다. 다시 말씀해 주시겠어요?",
  "Connecting to {service}": "{service}에 연결 중",
  "Voice couldn’t start": "음성을 시작할 수 없습니다",
  "Type instead": "대신 입력하기",
  "Try again": "다시 시도",
  "Looking at your screen": "화면을 보는 중",
  "Couldn’t find that on your screen.": "화면에서 찾을 수 없습니다.",
  "Ask Aether": "Aether에게 요청",
  "Stop listening": "듣기 중지",
  "Settings…": "설정…",
  "Check for updates": "업데이트 확인",
  "this Mac": "이 Mac",
  "this PC": "이 PC",
  "this computer": "이 컴퓨터",
  Automatic: "자동",
  "Turned off by whoever manages this computer":
    "이 컴퓨터의 관리자가 꺼 두었습니다",
  Help: "도움말",
  "Turn on": "켜기",
  On: "켜짐",
  Off: "꺼짐",
  "To hear you": "사용자의 말을 듣기 위해",
  "Click and type": "클릭 및 입력",
  "Only when you ask for something": "요청하실 때만",
  "See your screen": "화면 보기",
  "To find the right button": "알맞은 버튼을 찾기 위해",
  "To find the right button, and to check its work":
    "알맞은 버튼을 찾고 결과를 확인하기 위해",
  "Not set up yet": "아직 설정되지 않음",
  "Signed in": "로그인됨",
  "On {computer}": "{computer}에서 실행",
  "Key from {variable}": "{variable}의 키 사용",
  "Key saved on {computer}": "{computer}에 키 저장됨",
  "Your AI": "사용할 AI",
  Voice: "음성",
  "Heard by {service}": "{service}에서 음성 인식",
  "Turned into text on {computer}": "{computer}에서 텍스트로 변환",
  "Ask before": "먼저 확인할 작업",
  Access: "접근 권한",
  "Something is off": "꺼진 항목이 있습니다",
  "Everything is on": "모두 켜져 있습니다",
  Shortcut: "단축키",
  "Not set": "설정되지 않음",
  "Push to talk": "누르고 말하기",
  "Another app already uses these keys. Pick another.":
    "다른 앱이 이미 이 키를 사용하고 있습니다. 다른 키를 선택하세요.",
  "Press to start talking and press again to send. On the bar, hold the microphone button and let go to send.":
    "누르면 말하기를 시작하고, 다시 누르면 전송합니다. 바에서는 마이크 버튼을 누른 채 말하고 손을 떼면 전송합니다.",
  "The shortcut that opens Aether": "Aether를 여는 단축키",
  "The emergency stop": "긴급 중지",
  "Show Aether in": "Aether 표시 위치",
  Both: "둘 다",
  "Open at login": "로그인할 때 열기",
  More: "더 보기",
  "Version {version}": "버전 {version}",
  "The one you chose": "직접 선택한 모델",
  Switch: "바꾸기",
  "Switch AI": "AI 바꾸기",
  Suggested: "추천",
  "More models": "다른 모델",
  Speed: "속도",
  "Fast uses more of your plan": "빠름은 요금제 사용량이 더 많습니다",
  Normal: "보통",
  Fast: "빠름",
  "Live conversation": "실시간 대화",
  "Your voice and screen go to {service} while you talk":
    "말하는 동안 음성과 화면이 {service}(으)로 전송됩니다",
  "Follows along as you talk. Costs more.":
    "말하는 동안 계속 따라갑니다. 비용이 더 듭니다.",
  "Looking…": "찾는 중…",
  "Search models": "모델 검색",
  "Nothing found. Only models that can see are listed.":
    "찾을 수 없습니다. 이미지를 볼 수 있는 모델만 표시됩니다.",
  "Uses the plan you already have": "이미 사용 중인 요금제를 사용합니다",
  "Private and free. One 3.3 GB download.":
    "비공개이며 무료입니다. 3.3GB를 한 번 다운로드합니다.",
  "API key": "API 키",
  "OpenAI, Google, OpenRouter, Vercel and more":
    "OpenAI, Google, OpenRouter, Vercel 등",
  "OpenAI, Google, OpenRouter, Vercel and more.":
    "OpenAI, Google, OpenRouter, Vercel 등을 지원합니다.",
  "Your own server": "직접 운영하는 서버",
  "On your network or online": "내부 네트워크 또는 온라인",
  "Your current AI stays connected until the new one works.":
    "새 AI가 작동할 때까지 현재 AI가 유지됩니다.",
  "Say it instead of typing": "입력하는 대신 말하세요",
  "You can still type": "계속 입력할 수 있습니다",
  "Start listening when Aether opens": "Aether를 열 때 듣기 시작",
  "{service} hears you directly while you talk.":
    "말하는 동안 {service}에서 음성을 직접 듣습니다.",
  "Turn speech into text on {computer}": "{computer}에서 음성을 텍스트로 변환",
  "The sound is never saved or sent": "소리는 저장하거나 전송하지 않습니다",
  "Off. ChatGPT hears you directly.": "꺼짐. ChatGPT에서 음성을 직접 듣습니다.",
  "This ChatGPT model can’t hear you. Open Settings → Voice and turn speech into text on this computer.":
    "이 ChatGPT 모델은 음성을 들을 수 없습니다. 설정 → 음성을 열고 이 컴퓨터에서 음성을 텍스트로 변환하도록 켜세요.",
  "Speech is turned into text on {computer}. The sound is never saved or sent.":
    "음성은 {computer}에서 텍스트로 변환됩니다. 소리는 저장하거나 전송하지 않습니다.",
  "Search {count} languages": "언어 {count}개 검색",
  "Search languages": "언어 검색",
  "Switches as you do": "말하는 언어에 맞춰 바뀝니다",
  "Typing only": "입력만 가능",
  "No language with that name.": "해당 이름의 언어가 없습니다.",
  "Moving, sending, buying, deleting or recording.":
    "이동, 전송, 구매, 삭제 또는 녹화할 때.",
  "Moving, sending, buying, deleting": "이동, 전송, 구매, 삭제",
  "Every click and keystroke": "모든 클릭과 키 입력",
  "Slower. You approve each step.": "더 느립니다. 단계마다 승인합니다.",
  Never: "안 함",
  "Never asks": "확인하지 않음",
  "Aether acts without checking with you.": "Aether가 확인 없이 작업합니다.",
  "A wrong click could send, buy or delete something. Stop still works at any time.":
    "잘못 클릭하면 전송, 구매 또는 삭제될 수 있습니다. 언제든지 중지할 수 있습니다.",
  "You can always say or press Stop.":
    "언제든지 ‘중지’라고 말하거나 누를 수 있습니다.",
  "The test stays on {computer}.": "테스트는 {computer}에서만 이루어집니다.",
  "Test everything": "모두 테스트",
  "Testing…": "테스트 중…",
  "Tested just now. Everything works.": "방금 테스트했습니다. 모두 정상입니다.",
  "Your desktop doesn’t let apps set this. Add a shortcut in its keyboard settings that opens Aether.":
    "이 데스크톱에서는 앱이 단축키를 설정할 수 없습니다. 키보드 설정에서 Aether를 여는 단축키를 추가하세요.",
  "Opens and hides Aether from any app.":
    "어떤 앱에서든 Aether를 열고 숨깁니다.",
  "What you can say": "말할 수 있는 명령",
  "Quick commands that skip your AI": "AI를 거치지 않는 빠른 명령",
  Instructions: "지침",
  "How Aether should work with you": "Aether가 작업하는 방식",
  "Pause when I move the mouse": "마우스를 움직이면 일시 정지",
  Easily: "민감하게",
  Less: "둔감하게",
  "Slower mouse": "느린 마우스",
  "So you can follow along": "움직임을 따라 볼 수 있게",
  "Share button names": "버튼 이름 공유",
  "Helps your AI find things. Names can include private text.":
    "AI가 항목을 찾는 데 도움이 됩니다. 이름에 개인 정보가 포함될 수 있습니다.",
  Updates: "업데이트",
  "Set up again": "다시 설정하기",
  "These happen right away, without your AI.": "AI 없이 바로 실행됩니다.",
  "For example: use metric units, and keep emails short.":
    "예: 미터법을 사용하고 이메일은 짧게 써 주세요.",
  "Sent to {service} with your requests. Don’t put passwords here.":
    "요청과 함께 {service}(으)로 전송됩니다. 비밀번호는 입력하지 마세요.",
  Save: "저장",
  "Check every day": "매일 확인",
  "Aether keeps itself up to date": "Aether가 스스로 최신 상태를 유지합니다",
  "Once a day, it gets new versions from GitHub and installs them when you quit. GitHub sees your internet address, but nothing you say or do.":
    "하루에 한 번 GitHub에서 새 버전을 받아 종료할 때 설치합니다. GitHub에는 인터넷 주소만 보이고, 말하거나 하는 일은 전달되지 않습니다.",
  "This copy can’t update itself. Download the new one.":
    "이 앱은 스스로 업데이트할 수 없습니다. 새 버전을 다운로드하세요.",
  "Update automatically": "자동으로 업데이트",
  "Restart to update": "다시 시작하여 업데이트",
  "Aether checks for updates": "Aether가 업데이트를 확인합니다",
  "Once a day, it asks GitHub if there’s a new version. GitHub sees your internet address, but nothing you say or do.":
    "하루에 한 번 GitHub에 새 버전이 있는지 확인합니다. GitHub에는 인터넷 주소만 보이고, 말하거나 하는 일은 전달되지 않습니다.",
  "Keep on": "계속 켜 두기",
  "Turn off": "끄기",
  "Check now": "지금 확인",
  "switching keyboards": "키보드 전환",
  "Hold Control, Option or Command and press another key with it.":
    "Control, Option 또는 Command를 누른 채 다른 키를 함께 누르세요.",
  "{app} already uses this one. Pick another.":
    "{app}에서 이미 사용 중입니다. 다른 키를 선택하세요.",
  "Another app already uses this one. Pick another.":
    "다른 앱에서 이미 사용 중입니다. 다른 키를 선택하세요.",
  "Keep {keys}": "{keys} 유지",
  "Press the keys you want": "원하는 키를 누르세요",
  "Use Control, Option or Command with another key.":
    "Control, Option 또는 Command를 다른 키와 함께 사용하세요.",
  "Use Ctrl or Alt with another key.":
    "Ctrl 또는 Alt를 다른 키와 함께 사용하세요.",
  Back: "뒤로",
  "Step {now} of {total}": "{total}단계 중 {now}단계",
  "Your computer, by voice": "목소리로 쓰는 컴퓨터",
  "Say what you want, or type it. Aether sees your screen and does the clicking.":
    "원하는 것을 말하거나 입력하세요. Aether가 화면을 보고 대신 클릭합니다.",
  "Set up Aether": "Aether 설정하기",
  "Voice needs one more step": "음성을 쓰려면 한 단계가 더 필요합니다",
  "The built-in voice isn’t in the Linux app yet. You can add it with a short guide, or type for now.":
    "Linux 앱에는 아직 내장 음성 기능이 없습니다. 짧은 안내를 따라 추가하거나 지금은 입력하세요.",
  "Open the guide": "안내 열기",
  "Type for now": "지금은 입력하기",
  "The microphone is off": "마이크가 꺼져 있습니다",
  "Microphone is off": "마이크 꺼짐",
  "Wrong button? Easy to fix. macOS only asks once, so the switch is now in System Settings. Aether takes you straight to it.":
    "잘못 누르셨나요? 쉽게 고칠 수 있습니다. macOS는 한 번만 묻기 때문에 이제 시스템 설정에서 켜야 합니다. Aether가 바로 열어 드립니다.",
  "Windows keeps the switch in Settings. Aether takes you straight to it.":
    "Windows에서는 설정에서 켤 수 있습니다. Aether가 바로 열어 드립니다.",
  "Let Aether hear you": "Aether가 들을 수 있게 해 주세요",
  "Press the button, then choose Allow when your Mac asks. Your speech turns into text right on this Mac.":
    "버튼을 누르고 Mac에서 물으면 ‘허용’을 선택하세요. 음성은 이 Mac에서 바로 텍스트로 변환됩니다.",
  "Press the button and start talking. Your speech turns into text right on this computer.":
    "버튼을 누르고 말해 보세요. 음성은 이 컴퓨터에서 바로 텍스트로 변환됩니다.",
  "Continue without voice": "음성 없이 계속",
  "Open Microphone Settings": "마이크 설정 열기",
  "Things you can say": "이렇게 말해 보세요",
  "Say {phrase}": "{phrase}(이)라고 말해 보세요",
  "Type {phrase}": "{phrase}(이)라고 입력해 보세요",
  "Go ahead. It’s listening.": "말씀하세요. 듣고 있습니다.",
  Skip: "건너뛰기",
  "Nothing yet. Check that the right microphone is selected, or skip this.":
    "아직 들리지 않습니다. 올바른 마이크가 선택되었는지 확인하거나 건너뛰세요.",
  "Choose your AI": "AI 선택",
  "It reads your screen and works out the steps. You can switch any time.":
    "AI가 화면을 읽고 필요한 단계를 정합니다. 언제든지 바꿀 수 있습니다.",
  "Use ChatGPT": "ChatGPT 사용",
  "Sign in with the account you have. Requests count toward your plan.":
    "기존 계정으로 로그인하세요. 요청은 요금제 사용량에 포함됩니다.",
  "Best for most people": "대부분의 사용자에게 추천",
  "Keep it on {computer}": "{computer}에서만 사용",
  "Use an API key": "API 키 사용",
  "Connect your own server": "내 서버 연결",
  "On your network or online, if it’s OpenAI compatible.":
    "OpenAI 호환 서버라면 내부 네트워크와 온라인 모두 가능합니다.",
  "Keep {service}": "{service} 유지",
  "Decide later": "나중에 결정",
  "Only when it matters": "중요할 때만",
  "Click “{name}”?": "“{name}”을(를) 클릭할까요?",
  "Double-click “{name}”?": "“{name}”을(를) 두 번 클릭할까요?",
  "Right-click “{name}”?": "“{name}”을(를) 마우스 오른쪽 버튼으로 클릭할까요?",
  "Aether will press {keys} in {app}.":
    "Aether가 {app}에서 {keys} 키를 누릅니다.",
  "Aether will press {keys}.": "Aether가 {keys} 키를 누릅니다.",
  "Aether will click “{name}” in {app}.":
    "Aether가 {app}에서 “{name}”을(를) 클릭합니다.",
  "Aether will click “{name}”.": "Aether가 “{name}”을(를) 클릭합니다.",
  "Aether can’t read what this button does. Check the picture first.":
    "Aether가 이 버튼의 기능을 읽을 수 없습니다. 먼저 그림을 확인하세요.",
  "Pay for this?": "결제할까요?",
  "Don’t pay": "결제 안 함",
  "Delete this?": "삭제할까요?",
  "Keep it": "유지",
  "Send this?": "보낼까요?",
  "Don’t send": "보내지 않음",
  "Run this command?": "이 명령을 실행할까요?",
  "Don’t run": "실행 안 함",
  "Move or rename this?": "이동하거나 이름을 바꿀까요?",
  "Record your screen for {seconds} seconds?":
    "화면을 {seconds}초 동안 녹화할까요?",
  "Video only, no sound. It saves to your Movies folder.":
    "소리 없이 영상만 녹화해 ‘동영상’ 폴더에 저장합니다.",
  "Video only, no sound. It saves to your Videos folder.":
    "소리 없이 영상만 녹화해 ‘비디오’ 폴더에 저장합니다.",
  "Copy a picture of your screen?": "화면 사진을 복사할까요?",
  "It replaces what’s on your clipboard.": "클립보드에 있던 내용을 대체합니다.",
  "Type this?": "입력할까요?",
  "Press {keys}?": "{keys} 키를 누를까요?",
  "In {app}.": "{app}에서 실행됩니다.",
  "This can give access or accept terms.":
    "권한을 주거나 약관에 동의하게 될 수 있습니다.",
  "Click here?": "여기를 클릭할까요?",
  Allow: "허용",
  "Click Allow or press {keys}. Voice can’t approve this.":
    "‘허용’을 클릭하거나 {keys} 키를 누르세요. 이 작업은 음성으로 승인할 수 없습니다.",
  "Click Allow to continue. Voice can’t approve this.":
    "계속하려면 ‘허용’을 클릭하세요. 이 작업은 음성으로 승인할 수 없습니다.",
  "Say “Allow” or “{no}”": "“허용” 또는 “{no}”이라고 말하세요",
  "{keys} allows. Esc cancels.": "{keys} 키로 허용하고 Esc 키로 취소합니다.",
  "Waiting for you": "응답을 기다리는 중",
  "Scroll to the end first": "먼저 끝까지 스크롤하세요",
  "Starting voice…": "음성 인식 시작 중…",

  "Part of Aether’s voice is missing. Install Aether again to use it. You can still type.":
    "Aether의 음성 인식 구성 요소가 일부 없습니다. 사용하려면 Aether를 다시 설치하세요. 텍스트 입력은 계속 사용할 수 있습니다.",
  "Voice couldn’t start. Try again, or reopen Aether. You can still type.":
    "음성 인식을 시작하지 못했습니다. 다시 시도하거나 Aether를 다시 여세요. 텍스트 입력은 계속 사용할 수 있습니다.",
  "Voice stopped unexpectedly. Try again.":
    "음성 인식이 예기치 않게 중단되었습니다. 다시 시도하세요.",
  "Choose TrustedRouter for this key.":
    "이 키를 사용하려면 TrustedRouter를 선택하세요.",

  "Try scroll, screenshot, open or label.":
    "scroll, screenshot, open 또는 label을 사용하세요.",
  "That isn’t available on this computer yet.":
    "이 컴퓨터에서는 아직 사용할 수 없습니다.",
  "Paused · The target changed. Ask again.":
    "일시 중지 · 대상이 변경되었습니다. 다시 요청하세요.",

  "Focus a window before opening Aether.":
    "Aether를 열기 전에 대상 창을 선택하세요.",

  "Use one active display on niri or Sway.":
    "niri 또는 Sway에서는 디스플레이 하나만 활성화하세요.",
  "Check your niri or Sway session.": "niri 또는 Sway 세션을 확인하세요.",
  "Cannot read the Wayland session.": "Wayland 세션을 읽을 수 없습니다.",

  "Display changed. Ask again.":
    "디스플레이가 변경되었습니다. 다시 요청해 주세요.",
  "Pointer outside the display Aether is working on.":
    "포인터가 Aether가 작업 중인 디스플레이 밖에 있습니다.",
  Marked: "표시됨",
  "Say or type “click 1” or “hide numbers”.":
    "“click 1” 또는 “hide numbers”라고 말하거나 입력하세요.",
  "Numbers hidden.": "번호를 숨겼습니다.",
  "No matching number. Try “show numbers”.":
    "일치하는 번호가 없습니다. “show numbers”를 사용하세요.",
  "No supported controls found in the active window.":
    "활성 창에서 지원되는 컨트롤을 찾지 못했습니다.",
  "Stop live sharing before showing numbers.":
    "번호를 표시하려면 먼저 실시간 공유를 중지하세요.",

  Language: "언어",

  "OpenAI-compatible API": "OpenAI 호환 API",

  "These steps came back as text and didn’t run. Choose a model that supports native tool calls.":
    "이 단계는 텍스트로 반환되어 실행되지 않았습니다. 도구 호출을 기본 지원하는 모델을 선택하세요.",

  "Allow Accessibility to click and type.":
    "클릭과 입력을 사용하려면 손쉬운 사용 권한을 허용하세요.",
  "Standard apps only. Windows protects elevated windows.":
    "일반 앱만 제어할 수 있습니다. 관리자 권한으로 실행되는 창은 Windows가 보호합니다.",
  "Use GNOME, Hyprland or an X11 session.":
    "GNOME, Hyprland 또는 X11 세션을 사용하세요.",
  "Choose a display and turn on “Allow Remote Interaction”.":
    "디스플레이를 선택하고 원격 상호작용을 허용하세요.",
  "Uses the same GNOME permission as desktop control.":
    "데스크톱 제어와 같은 GNOME 권한을 사용합니다.",
  "Hyprland tools found. Use one display.":
    "Hyprland 도구가 준비됐습니다. 디스플레이를 하나만 사용하세요.",
  "X11 input via xdotool.": "xdotool을 통해 X11 입력을 제어합니다.",
  "Install grim to capture your display.":
    "화면을 캡처하려면 grim을 설치하세요.",
  "Drag to move Aether": "드래그하여 Aether 이동",
  "Ask Aether…": "Aether에 요청하세요…",
  Command: "명령",
  Settings: "설정",
  Close: "닫기",
  Stop: "중지",

  Model: "모델",

  Microphone: "마이크",

  Continue: "계속",

  "Start listening": "듣기 시작",

  Cancel: "취소",

  "whisper-server at {url} timed out. Wait for the model to load, then refresh.":
    "{url}의 whisper-server 응답 시간이 초과되었습니다. 모델이 로드되면 새로고침하세요.",
  "Cannot reach whisper-server at {url}. Start it on this computer. You can still type.":
    "{url}의 whisper-server에 연결할 수 없습니다. 이 컴퓨터에서 서버를 시작하세요. 텍스트 입력은 계속 사용할 수 있습니다.",
  "The service at {url} did not report ready. Check the whisper-server port and model.":
    "{url}의 서비스가 준비 상태를 보고하지 않았습니다. whisper-server 포트와 모델을 확인하세요.",

  "Choose a model first.": "먼저 모델을 선택하세요.",

  Listening: "듣는 중",
  Working: "작업 중",

  "Quit Aether": "Aether 종료",
  "Aether · Sharing screen and microphone": "Aether · 화면 및 마이크 공유 중",
  "Aether · Listening": "Aether · 듣는 중",
  "Aether · Working": "Aether · 작업 중",
  "Listening…": "듣는 중…",

  "Whisper didn’t recognize a command. Try again or type it.":
    "Whisper가 명령을 인식하지 못했습니다. 다시 말하거나 직접 입력해 주세요.",
  Done: "완료",
  "Screenshot copied": "화면 캡처를 복사했습니다",
  "Connecting to ChatGPT…": "ChatGPT 연결 중…",

  "The Gemini Live connection was refused. Check your network or proxy settings.":
    "Gemini Live 연결이 거부되었습니다. 네트워크 또는 프록시 설정을 확인하세요.",
  "Could not reach Gemini Live. Check your network or proxy settings.":
    "Gemini Live에 연결할 수 없습니다. 네트워크 또는 프록시 설정을 확인하세요.",
  "Could not verify the Gemini Live server certificate. Check your device clock or contact your network administrator.":
    "Gemini Live 서버 인증서를 확인할 수 없습니다. 기기의 날짜와 시간을 확인하거나 네트워크 관리자에게 문의하세요.",
  "Gemini Live connection failed. Try again.":
    "Gemini Live 연결에 실패했습니다. 다시 시도하세요.",
  "{provider} timed out. Try again.":
    "{provider} 응답 시간이 초과되었습니다. 다시 시도하세요.",
  "The response from {provider} ended early. Check your connection.":
    "{provider} 응답이 중간에 끊겼습니다. 네트워크 연결을 확인하세요.",
  "Could not resolve {provider}. Check your network and DNS.":
    "{provider} 서버 주소를 찾을 수 없습니다. 네트워크와 DNS를 확인하세요.",
  "The {provider} connection was refused. Check your network or proxy settings.":
    "{provider} 연결이 거부되었습니다. 네트워크 또는 프록시 설정을 확인하세요.",
  "Could not reach {provider}. Check your network or proxy settings.":
    "{provider}에 연결할 수 없습니다. 네트워크 또는 프록시 설정을 확인하세요.",
  "Could not verify the {provider} server certificate. Check your device clock or contact your network administrator.":
    "{provider} 서버 인증서를 확인할 수 없습니다. 기기의 날짜와 시간을 확인하거나 네트워크 관리자에게 문의하세요.",
  "{provider} request failed. Check your network and API key.":
    "{provider} 요청에 실패했습니다. 네트워크와 API 키를 확인하세요.",
  "OpenAI Realtime connection timed out. Try again.":
    "OpenAI Realtime 연결 시간이 초과되었습니다. 다시 시도하세요.",
  "Could not resolve OpenAI Realtime. Check your network and DNS.":
    "OpenAI Realtime 서버 주소를 찾을 수 없습니다. 네트워크와 DNS를 확인하세요.",
  "Could not reach OpenAI Realtime. Check your network or proxy settings.":
    "OpenAI Realtime에 연결할 수 없습니다. 네트워크 또는 프록시 설정을 확인하세요.",
  "Could not verify the OpenAI Realtime server certificate. Check your device clock or contact your network administrator.":
    "OpenAI Realtime 서버 인증서를 확인할 수 없습니다. 기기의 날짜와 시간을 확인하거나 네트워크 관리자에게 문의하세요.",
  "OpenAI Realtime connection failed. Try again.":
    "OpenAI Realtime 연결에 실패했습니다. 다시 시도하세요.",
  "OpenAI Realtime is temporarily unavailable. Try again shortly.":
    "OpenAI Realtime을 일시적으로 사용할 수 없습니다. 잠시 후 다시 시도하세요.",
  "Check your OpenAI API key.": "OpenAI API 키를 확인하세요.",
  "Check your OpenAI API key and access to this Realtime model.":
    "OpenAI API 키와 이 Realtime 모델에 대한 접근 권한을 확인하세요.",
  "OpenAI rate limit or quota reached. Check your usage and try again.":
    "OpenAI 사용량 한도 또는 할당량에 도달했습니다. 사용량을 확인한 뒤 다시 시도하세요.",
  "OpenAI Realtime refused the connection.":
    "OpenAI Realtime이 연결을 거부했습니다.",

  "Local Whisper took more than {seconds} seconds. Try a shorter command or a smaller Whisper model.":
    "로컬 Whisper가 {seconds}초 안에 응답하지 않았습니다. 더 짧은 명령이나 더 작은 Whisper 모델을 사용하세요.",
  "The local model took more than {seconds} seconds to reply. Try a smaller model or a shorter request.":
    "로컬 모델이 {seconds}초 안에 응답하지 않았습니다. 더 작은 모델을 사용하거나 요청을 줄여 보세요.",
  "No stop shortcut": "중지 단축키 없음",
  "Every stop shortcut Aether tried is in use. Esc and the Stop button still work.":
    "Aether가 시도한 중지 단축키가 모두 사용 중입니다. Esc와 중지 버튼은 계속 작동합니다.",
  "Stop shortcut changed": "중지 단축키가 바뀌었습니다",
  "{wanted} is in use, so {keys} stops Aether from any app now. Esc and the Stop button still work.":
    "{wanted}이(가) 사용 중이어서 이제 어느 앱에서든 {keys}로 Aether를 중지합니다. Esc와 중지 버튼은 계속 작동합니다.",
  "Claude Code is signed in another way, not with your Claude subscription, so Aether didn’t use it.":
    "Claude Code가 Claude 구독이 아닌 다른 방식으로 로그인되어 있어 Aether가 사용하지 않았습니다.",
  "Claude Code isn’t installed on this computer. Install it, then choose Claude again. Quick commands still work.":
    "이 컴퓨터에 Claude Code가 설치되어 있지 않습니다. 설치한 뒤 Claude를 다시 선택하세요. 빠른 명령은 계속 작동합니다.",
  "Claude Code isn’t signed in. Connect Claude in Settings. Quick commands still work.":
    "Claude Code에 로그인되어 있지 않습니다. 설정에서 Claude를 연결하세요. 빠른 명령은 계속 작동합니다.",
  "Claude Code started in a way Aether doesn’t allow, so Aether stopped it.":
    "Claude Code가 Aether가 허용하지 않는 방식으로 시작되어 Aether가 중지했습니다.",
  "Claude Code stopped unexpectedly. Nothing was done.":
    "Claude Code가 예기치 않게 멈췄습니다. 아무 작업도 하지 않았습니다.",
  "Claude can’t be reached. Check your network connection.":
    "Claude에 연결할 수 없습니다. 네트워크 연결을 확인하세요.",
  "Claude can’t see your screen yet. It can answer and open apps or folders, nothing else.":
    "Claude는 아직 화면을 볼 수 없습니다. 답하기와 앱이나 폴더 열기만 할 수 있습니다.",
  "Claude can’t act on the screen until it can see it. It can answer and open apps or folders. Nothing was done.":
    "Claude는 화면을 볼 수 있어야 화면에서 작업할 수 있습니다. 답하기와 앱이나 폴더 열기는 할 수 있습니다. 아무 작업도 하지 않았습니다.",
  "Claude couldn’t answer. Nothing was done.":
    "Claude가 답하지 못했습니다. 아무 작업도 하지 않았습니다.",
  "Claude didn’t answer in time. Nothing was done.":
    "Claude가 제시간에 답하지 않았습니다. 아무 작업도 하지 않았습니다.",
  "Claude is busy or having a problem right now. Try later.":
    "Claude가 지금 바쁘거나 문제가 있습니다. 나중에 다시 시도하세요.",
  "Claude’s answer couldn’t be used, so Aether ignored it. Nothing was done.":
    "Claude의 답을 사용할 수 없어 Aether가 무시했습니다. 아무 작업도 하지 않았습니다.",
  "Missing screen image.": "화면 이미지가 없습니다.",
  "Paused · Claude took 20 rounds without finishing. Ask to carry on.":
    "일시 중지 · Claude가 20번 시도했지만 끝내지 못했습니다. 계속하려면 요청하세요.",
  "Paused · Aether didn’t repeat a step it couldn’t confirm.":
    "일시 중지 · Aether는 결과를 확인할 수 없었던 단계를 반복하지 않았습니다.",
  "Paused · Aether carried on, but it can’t ask you about that step, so it didn’t run it. Do it yourself or ask again.":
    "일시 중지 · Aether가 이어서 진행했지만 그 단계는 물어볼 수 없어 실행하지 않았습니다. 직접 하거나 다시 요청하세요.",
  "Paused · The app in front changed since the task was paused. Ask again.":
    "일시 중지 · 작업이 일시 중지된 뒤 앞에 있는 앱이 바뀌었습니다. 다시 요청하세요.",
  "Paused · Aether started again with a task paused after step {count}. Carry on? Aether looks first and asks before it changes anything.":
    "일시 중지 · Aether가 다시 시작되었고, 작업이 {count}단계 뒤에 일시 중지되어 있습니다. 계속할까요? Aether는 먼저 화면을 보고, 무엇이든 바꾸기 전에 물어봅니다.",
  "Type what you were doing, and Aether will carry on from where it stopped. It looks first and asks before it changes anything.":
    "하던 일을 입력하면 Aether가 멈춘 곳부터 이어서 합니다. 먼저 화면을 보고, 무엇이든 바꾸기 전에 물어봅니다.",
  "That task was paused too long ago, so Aether won’t carry it on. Ask again.":
    "그 작업은 너무 오래전에 일시 중지되어 Aether가 이어서 하지 않습니다. 다시 요청하세요.",
  "Aether couldn’t tell where that task stopped, so it won’t carry it on. Ask again.":
    "Aether가 그 작업이 어디서 멈췄는지 알 수 없어 이어서 하지 않습니다. 다시 요청하세요.",
  "Paused · Aether didn’t run that step. Ask again.":
    "일시 중지 · Aether가 그 단계를 실행하지 않았습니다. 다시 요청하세요.",
  "Aether tried other ways and stopped.":
    "Aether가 다른 방법도 시도해 본 뒤 멈췄습니다.",
  "Aether isn’t using Claude. Connect it again in Settings.":
    "Aether가 Claude를 사용하고 있지 않습니다. 설정에서 다시 연결하세요.",
  "That request is too long to send to Claude. Nothing was sent.":
    "요청이 너무 길어 Claude에 보낼 수 없습니다. 아무것도 보내지 않았습니다.",
  "You’ve reached your Claude plan’s limit for now. Quick commands still work.":
    "지금은 Claude 요금제 한도에 도달했습니다. 빠른 명령은 계속 작동합니다.",
  "You’ve reached your Claude plan’s limit until {time}. Quick commands still work.":
    "{time}까지 Claude 요금제 한도에 도달했습니다. 빠른 명령은 계속 작동합니다.",
  "Claude Code signs you in on its own page in your browser. Aether never sees your password.":
    "Claude Code가 브라우저에서 자체 페이지로 로그인합니다. Aether는 비밀번호를 볼 수 없습니다.",
  "Connect Claude": "Claude 연결",
  "Claude isn’t ready yet, so your current AI stays connected.":
    "Claude가 아직 준비되지 않아 현재 AI가 계속 연결되어 있습니다.",
  "Use Claude": "Claude 사용",
  Disconnect: "연결 해제",
  "In use": "사용 중",
  "Install Claude Code": "Claude Code 설치",
  "Opens the official page": "공식 페이지가 열립니다",
  "Through Claude Code on {computer}, with your Claude plan":
    "{computer}의 Claude Code를 통해 Claude 요금제로 사용",
  "Waiting for sign-in…": "로그인 기다리는 중…",
  Connected: "연결됨",
  "Through Claude Code on {computer}": "{computer}의 Claude Code를 통해 사용",
  "Not signed in": "로그인 안 됨",
  "Sign in to Claude Code to use your plan":
    "요금제를 사용하려면 Claude Code에 로그인하세요",
  "Not installed": "설치 안 됨",
  "Claude Code isn’t on {computer} yet":
    "{computer}에 아직 Claude Code가 없습니다",
  "Signed in another way": "다른 방식으로 로그인됨",
  "Aether only uses your Claude subscription sign-in":
    "Aether는 Claude 구독 로그인만 사용합니다",
  "Limit reached": "한도 도달",
  "It comes back when your plan resets":
    "요금제가 초기화되면 다시 사용할 수 있습니다",
  "Aether isn’t using Claude": "Aether가 Claude를 사용하고 있지 않습니다",
  "Can’t tell": "알 수 없음",
  "Claude Code didn’t give a clear answer":
    "Claude Code가 분명한 답을 주지 않았습니다",
  "Aether couldn’t read that from Windows. Try again in a moment.":
    "Aether가 Windows에서 그 정보를 읽지 못했습니다. 잠시 후 다시 시도하세요.",
  "Aether reads device facts on Windows only.":
    "Aether는 Windows에서만 기기 정보를 읽습니다.",
  "{days} d {hours} h": "{days}일 {hours}시간",
  "{hours} h {minutes} min": "{hours}시간 {minutes}분",
  "{minutes} min": "{minutes}분",
  "Windows doesn’t report how busy the processor is.":
    "Windows가 프로세서 사용량을 알려주지 않습니다.",
  "Your processor is mostly idle, {percent}% busy.":
    "프로세서가 거의 쉬고 있습니다. 사용률 {percent}%.",
  "Your processor is moderately busy, {percent}%.":
    "프로세서가 적당히 바쁩니다. {percent}%.",
  "Your processor is very busy, {percent}%.":
    "프로세서가 매우 바쁩니다. {percent}%.",
  "{app} is using the most, {percent}%.":
    "{app}이(가) 가장 많이 사용 중입니다. {percent}%.",
  "Windows doesn’t report memory use.":
    "Windows가 메모리 사용량을 알려주지 않습니다.",
  "Your memory is nearly full.": "메모리가 거의 가득 찼습니다.",
  "{app} is using most of your memory, {amount}.":
    "{app}이(가) 메모리의 대부분을 사용 중입니다. {amount}.",
  "{app} is using the most memory, {amount}.":
    "{app}이(가) 메모리를 가장 많이 사용 중입니다. {amount}.",
  "{used} of {total} is in use ({percent}%).":
    "{total} 중 {used} 사용 중 ({percent}%).",
  "Windows doesn’t report graphics use.":
    "Windows가 그래픽 사용량을 알려주지 않습니다.",
  "Your graphics processor is mostly idle, {percent}% busy.":
    "그래픽 프로세서가 거의 쉬고 있습니다. 사용률 {percent}%.",
  "Your graphics processor is moderately busy, {percent}%.":
    "그래픽 프로세서가 적당히 바쁩니다. {percent}%.",
  "Your graphics processor is very busy, {percent}%.":
    "그래픽 프로세서가 매우 바쁩니다. {percent}%.",
  "{amount} of graphics memory is in use.":
    "그래픽 메모리 {amount} 사용 중입니다.",
  "Windows doesn’t report any drives.":
    "Windows가 드라이브를 알려주지 않습니다.",
  "Drive {drive} is nearly full, {free} free of {total}.":
    "{drive} 드라이브가 거의 가득 찼습니다. {total} 중 {free} 남음.",
  "Drive {drive} is getting full, {free} free of {total}.":
    "{drive} 드라이브가 차 가고 있습니다. {total} 중 {free} 남음.",
  "Drive {drive} has {free} free of {total}.":
    "{drive} 드라이브: {total} 중 {free} 남음.",
  "This computer has no battery.": "이 컴퓨터에는 배터리가 없습니다.",
  "Windows doesn’t report the battery level.":
    "Windows가 배터리 잔량을 알려주지 않습니다.",
  "Your battery is low.": "배터리가 부족합니다.",
  "Battery is at {percent}% and charging.": "배터리 {percent}%, 충전 중입니다.",
  "Battery is at {percent}% and plugged in.":
    "배터리 {percent}%, 전원에 연결되어 있습니다.",
  "Battery is at {percent}%, about {time} left.":
    "배터리 {percent}%, 약 {time} 남았습니다.",
  "Battery is at {percent}%, on battery power.":
    "배터리 {percent}%, 배터리로 작동 중입니다.",
  "Windows doesn’t report battery health here.":
    "Windows가 여기서는 배터리 상태를 알려주지 않습니다.",
  "Battery health is good: it holds {percent}% of its original charge.":
    "배터리 상태가 좋습니다. 원래 용량의 {percent}%를 유지합니다.",
  "The battery has worn: it holds {percent}% of its original charge.":
    "배터리가 닳았습니다. 원래 용량의 {percent}%를 유지합니다.",
  "The battery has worn a lot: it holds {percent}% of its original charge.":
    "배터리가 많이 닳았습니다. 원래 용량의 {percent}%를 유지합니다.",
  "Windows has been running for {time} since it last started.":
    "Windows가 마지막으로 시작된 후 {time} 동안 실행 중입니다.",
  "Aether changes device settings on Windows only.":
    "Aether는 Windows에서만 기기 설정을 바꿉니다.",
  "Aether is running as administrator, so it changes nothing on this computer. Start it normally and ask again.":
    "Aether가 관리자 권한으로 실행 중이라 이 컴퓨터에서 아무것도 바꾸지 않습니다. 일반 방식으로 시작한 뒤 다시 요청하세요.",
  "Your computer is locked.": "컴퓨터를 잠갔습니다.",
  "Windows didn’t lock the computer.": "Windows가 컴퓨터를 잠그지 않았습니다.",
  "Windows doesn’t report a sound device to change.":
    "Windows가 바꿀 수 있는 사운드 장치를 알려 주지 않습니다.",
  "Windows doesn’t report a microphone to change.":
    "Windows가 바꿀 수 있는 마이크를 알려 주지 않습니다.",
  "Windows doesn’t let Aether change this screen’s brightness. Use the screen’s own buttons or Settings › System › Display.":
    "Windows가 Aether가 이 화면의 밝기를 바꾸도록 허용하지 않습니다. 화면의 버튼이나 설정 › 시스템 › 디스플레이를 사용하세요.",
  "Windows didn’t make that change. Aether didn’t try again.":
    "Windows가 그 변경을 하지 않았습니다. Aether는 다시 시도하지 않았습니다.",
  "The volume is already {after}%.": "볼륨이 이미 {after}%입니다.",
  "The volume is now {after}%. It was {before}%.":
    "볼륨이 이제 {after}%입니다. 이전에는 {before}%였습니다.",
  "The screen brightness is already {after}%.":
    "화면 밝기가 이미 {after}%입니다.",
  "The screen brightness is now {after}%. It was {before}%.":
    "화면 밝기가 이제 {after}%입니다. 이전에는 {before}%였습니다.",
  "The sound is already muted.": "소리가 이미 음소거되어 있습니다.",
  "The sound is muted.": "소리를 음소거했습니다.",
  "The sound is already on.": "소리가 이미 켜져 있습니다.",
  "The sound is on again.": "소리를 다시 켰습니다.",
  "Your microphone is already muted.": "마이크가 이미 음소거되어 있습니다.",
  "Your microphone is muted.": "마이크를 음소거했습니다.",
  "Your microphone is already on.": "마이크가 이미 켜져 있습니다.",
  "Your microphone is on again.": "마이크를 다시 켰습니다.",
  "Aether can’t open that page.": "Aether는 그 페이지를 열 수 없습니다.",
  "Windows didn’t open Settings. Aether didn’t try again.":
    "Windows가 설정을 열지 않았습니다. Aether는 다시 시도하지 않았습니다.",
  "Settings is open at {place}.": "설정에서 {place}을(를) 열었습니다.",
  "Aether doesn’t see an app called that with a window open.":
    "Aether가 그 이름으로 창이 열린 앱을 찾지 못했습니다.",
  "That’s more windows than Aether closes at once.":
    "Aether가 한 번에 닫는 것보다 창이 많습니다.",
  "{app} ({count} windows)": "{app}(창 {count}개)",
  "Close {app}?": "{app}을(를) 닫을까요?",
  "Aether asks it to close, as its close button does. It may ask you to save first.":
    "닫기 단추처럼 Aether가 닫기를 요청합니다. 먼저 저장할지 물을 수 있습니다.",
  "End {app}?": "{app}을(를) 종료할까요?",
  "Its unsaved work is lost. This can’t be undone.":
    "저장하지 않은 작업은 사라집니다. 되돌릴 수 없습니다.",
  "The Recycle Bin is already empty.": "휴지통이 이미 비어 있습니다.",
  "Empty the Recycle Bin?": "휴지통을 비울까요?",
  "{items} items, {size}. They’re deleted for good. This can’t be undone.":
    "항목 {items}개, {size}. 완전히 삭제되며 되돌릴 수 없습니다.",
  "There are no temporary files older than a day to clean.":
    "하루보다 오래된 임시 파일이 없습니다.",
  "Clean temporary files?": "임시 파일을 정리할까요?",
  "{items} files older than a day, {size}, go to the Recycle Bin. Files in use are left.":
    "하루보다 오래된 파일 {items}개({size})가 휴지통으로 갑니다. 사용 중인 파일은 그대로 둡니다.",
  "Forget the saved Wi-Fi network “{name}”?":
    "저장된 Wi-Fi 네트워크 “{name}”을(를) 삭제할까요?",
  "Windows forgets its password too, and you’d need it to connect again. This can’t be undone.":
    "Windows가 암호도 잊어버리므로 다시 연결하려면 암호가 필요합니다. 되돌릴 수 없습니다.",
  "Put your computer to sleep?": "컴퓨터를 절전 모드로 전환할까요?",
  "Your apps stay open.": "앱은 열린 채로 유지됩니다.",
  "Restart your computer in 1 minute?": "1분 후에 컴퓨터를 다시 시작할까요?",
  "Save your work first. Say “cancel the restart” to stop it.":
    "먼저 작업을 저장하세요. 멈추려면 “cancel the restart”라고 말하세요.",
  "Shut down your computer in 1 minute?": "1분 후에 컴퓨터를 끌까요?",
  "Save your work first. Say “cancel the shutdown” to stop it.":
    "먼저 작업을 저장하세요. 멈추려면 “cancel the shutdown”이라고 말하세요.",
  "Sign out now?": "지금 로그아웃할까요?",
  "Your apps close and unsaved work may be lost.":
    "앱이 닫히고 저장하지 않은 작업이 사라질 수 있습니다.",
  "Cancel the restart or shut down?":
    "다시 시작 또는 시스템 종료를 취소할까요?",
  "{app} changed since you saw it, so Aether left it.":
    "확인하신 뒤 {app}이(가) 바뀌어서 Aether가 그대로 두었습니다.",
  "{app} had already closed.": "{app}은(는) 이미 닫혀 있었습니다.",
  "{done} files went to the Recycle Bin. Aether left {skipped} that were in use or had changed.":
    "파일 {done}개를 휴지통으로 옮겼습니다. 사용 중이거나 바뀐 {skipped}개는 Aether가 그대로 두었습니다.",
  "{done} files went to the Recycle Bin.":
    "파일 {done}개를 휴지통으로 옮겼습니다.",
  "Aether cleans only your own Windows temp folder, and it couldn’t confirm that folder safely, so it changed nothing.":
    "Aether는 사용자 본인의 Windows 임시 폴더만 정리하는데, 그 폴더를 안전하게 확인하지 못해 아무것도 바꾸지 않았습니다.",
  "The Recycle Bin is off for that drive, so the files would be deleted for good. Aether changed nothing.":
    "그 드라이브의 휴지통이 꺼져 있어 파일이 영구 삭제됩니다. Aether는 아무것도 바꾸지 않았습니다.",
  "{items} files older than a day, {size}, in {folder}, go to the Recycle Bin. Files in use are left.":
    "{folder}에 있는 하루 지난 파일 {items}개({size})를 휴지통으로 옮깁니다. 사용 중인 파일은 그대로 둡니다.",
  "Aether removed {done} files, but Windows didn’t put all of them in the Recycle Bin. Some may be deleted for good.":
    "Aether가 파일 {done}개를 지웠지만 Windows가 모두 휴지통에 넣지는 않았습니다. 일부는 영구 삭제되었을 수 있습니다.",
  "That changed since you saw it, so Aether left it. Ask again to see it as it is now.":
    "확인하신 뒤 바뀌어서 Aether가 그대로 두었습니다. 지금 상태를 보려면 다시 요청하세요.",
  "Windows has no saved network with exactly that name.":
    "Windows에 정확히 그 이름으로 저장된 네트워크가 없습니다.",
  "Asked {app} to close.": "{app}에 닫기를 요청했습니다.",
  "{app} ended.": "{app}을(를) 종료했습니다.",
  "The Recycle Bin is empty.": "휴지통을 비웠습니다.",
  "Your computer is going to sleep.": "컴퓨터가 절전 모드로 전환됩니다.",
  "Your computer restarts in 1 minute. Say “cancel the restart” to stop it.":
    "1분 후에 컴퓨터가 다시 시작됩니다. 멈추려면 “cancel the restart”라고 말하세요.",
  "Your computer shuts down in 1 minute. Say “cancel the shutdown” to stop it.":
    "1분 후에 컴퓨터가 꺼집니다. 멈추려면 “cancel the shutdown”이라고 말하세요.",
  "Signing out.": "로그아웃하는 중입니다.",
  "Cancelled. Your computer stays on.":
    "취소했습니다. 컴퓨터가 계속 켜져 있습니다.",
  "Windows forgot that network.": "Windows가 그 네트워크를 삭제했습니다.",
  "That question expired, so nothing changed. Ask again.":
    "질문 시간이 지나 아무것도 바뀌지 않았습니다. 다시 요청하세요.",
  "Nothing changed: that wasn’t approved.":
    "허용되지 않아 아무것도 바뀌지 않았습니다.",
  "Your AI asked for this change. Nothing changes unless you allow it.":
    "AI가 이 변경을 요청했습니다. 허용하지 않으면 아무것도 바뀌지 않습니다.",
  "Don’t change": "바꾸지 않기",
  "Not changed.": "바꾸지 않았습니다.",
  "Windows is connecting to that saved network.":
    "Windows가 저장된 그 네트워크에 연결하는 중입니다.",
  "Windows has no saved network with exactly that name. Settings › Network & internet › Wi-Fi lists them.":
    "Windows에 정확히 그 이름으로 저장된 네트워크가 없습니다. 설정 › 네트워크 및 인터넷 › Wi-Fi에서 목록을 볼 수 있습니다.",
  "Windows doesn’t offer that display setting for this screen.":
    "Windows가 이 화면에 그 디스플레이 설정을 제공하지 않습니다.",
  "Windows doesn’t report this screen’s display settings.":
    "Windows가 이 화면의 디스플레이 설정을 알려 주지 않습니다.",
  "Wi-Fi is already on.": "Wi-Fi가 이미 켜져 있습니다.",
  "Wi-Fi is on.": "Wi-Fi를 켰습니다.",
  "Wi-Fi is already off.": "Wi-Fi가 이미 꺼져 있습니다.",
  "Wi-Fi is off.": "Wi-Fi를 껐습니다.",
  "Bluetooth is already on.": "Bluetooth가 이미 켜져 있습니다.",
  "Bluetooth is on.": "Bluetooth를 켰습니다.",
  "Bluetooth is already off.": "Bluetooth가 이미 꺼져 있습니다.",
  "Bluetooth is off.": "Bluetooth를 껐습니다.",
  "Your mobile hotspot is already on.": "모바일 핫스폿이 이미 켜져 있습니다.",
  "Your mobile hotspot is on.": "모바일 핫스폿을 켰습니다.",
  "Your mobile hotspot is already off.": "모바일 핫스폿이 이미 꺼져 있습니다.",
  "Your mobile hotspot is off.": "모바일 핫스폿을 껐습니다.",
  "The power plan is already {after}.": "전원 관리 옵션이 이미 {after}입니다.",
  "The power plan is now {after}. It was {before}.":
    "전원 관리 옵션이 이제 {after}입니다. 이전에는 {before}였습니다.",
  "Your screens already use {after}.":
    "화면이 이미 {after}(으)로 설정되어 있습니다.",
  "Your screens now use {after}. It was {before}.":
    "화면이 이제 {after}(으)로 설정되었습니다. 이전에는 {before}였습니다.",
  "The display is already {after}.": "디스플레이가 이미 {after}입니다.",
  "The display is now {after}. It was {before}.":
    "디스플레이가 이제 {after}입니다. 이전에는 {before}였습니다.",
  "The refresh rate is already {after} Hz.":
    "새로 고침 빈도가 이미 {after}Hz입니다.",
  "The refresh rate is now {after} Hz. It was {before} Hz.":
    "새로 고침 빈도가 이제 {after}Hz입니다. 이전에는 {before}Hz였습니다.",
  "{hz} Hz": "{hz}Hz",
  "Windows doesn’t let Aether switch {what} here.":
    "Windows가 Aether가 여기서 {what}을(를) 전환하도록 허용하지 않습니다.",
  "Keep this display setting?": "이 디스플레이 설정을 유지할까요?",
  "{after} now. Aether puts back {before} in {seconds} seconds unless you keep it.":
    "지금은 {after}입니다. 유지하지 않으면 Aether가 {seconds}초 후에 {before}(으)로 되돌립니다.",
  Keep: "유지",
  "Put back": "되돌리기",
  "Windows didn’t keep it for after a restart.":
    "Windows가 다시 시작한 뒤에도 유지되도록 저장하지 않았습니다.",
  "The display is {before} again.": "디스플레이가 다시 {before}입니다.",
  "Windows didn’t put the display back.":
    "Windows가 디스플레이를 되돌리지 않았습니다.",
  "Use Settings › System › Display.":
    "설정 › 시스템 › 디스플레이를 사용하세요.",
  "Aether couldn’t note this change in its journal, so it changed nothing.":
    "Aether가 이 변경을 기록에 남기지 못해 아무것도 바꾸지 않았습니다.",
  "Turn on Wi-Fi?": "Wi-Fi를 켤까요?",
  "Turn off Wi-Fi?": "Wi-Fi를 끌까요?",
  "Turn on Bluetooth?": "Bluetooth를 켤까요?",
  "Turn off Bluetooth?": "Bluetooth를 끌까요?",
  "Turn on your mobile hotspot?": "모바일 핫스폿을 켤까요?",
  "Turn off your mobile hotspot?": "모바일 핫스폿을 끌까요?",
  "Switch to the {plan} power plan?": "{plan} 전원 관리 옵션으로 바꿀까요?",
  "Set your screens to {mode}?": "화면을 {mode}(으)로 설정할까요?",
  "Set the display to {size}?": "디스플레이를 {size}(으)로 설정할까요?",
  "Set the refresh rate to {hz} Hz?": "새로 고침 빈도를 {hz}Hz로 설정할까요?",
  "Connect to the saved Wi-Fi network “{name}”?":
    "저장된 Wi-Fi 네트워크 “{name}”에 연결할까요?",
  Balanced: "균형 조정",
  "High performance": "고성능",
  "Power saver": "절전",
  "PC screen only": "PC 화면만",
  Duplicate: "복제",
  Extend: "확장",
  "Second screen only": "두 번째 화면만",
  "the mobile hotspot": "모바일 핫스폿",
  "the power plan": "전원 관리 옵션",
  "how your screens are used": "화면 사용 방식",
  "Connecting a Bluetooth device": "Bluetooth 장치 연결",
  "Wi-Fi": "Wi-Fi",
  Bluetooth: "Bluetooth",
  "That is not a change Aether can make.":
    "Aether가 할 수 있는 변경이 아닙니다.",
  "{what} has no supported way for Aether to change it.":
    "{what}은(는) Aether가 바꿀 수 있는 지원되는 방법이 없습니다.",
  "Change it there.": "거기에서 바꾸세요.",
  "There’s no change of Aether’s to undo.": "되돌릴 Aether의 변경이 없습니다.",
  "That was changed again since, so Aether left it as it is.":
    "그 뒤에 다시 바뀌었기 때문에 Aether는 그대로 두었습니다.",
  "Put back.": "되돌렸습니다.",
  "Set the volume to {level}%?": "볼륨을 {level}%로 설정할까요?",
  "Set the screen brightness to {level}%?":
    "화면 밝기를 {level}%로 설정할까요?",
  "Mute the sound?": "소리를 음소거할까요?",
  "Turn the sound on?": "소리를 켤까요?",
  "Mute your microphone?": "마이크를 음소거할까요?",
  "Turn your microphone on?": "마이크를 켤까요?",
  "Lock your computer?": "컴퓨터를 잠글까요?",
  "Undo Aether’s last change?": "Aether의 마지막 변경을 되돌릴까요?",
  "Open {place}?": "{place}을(를) 열까요?",
  // Schedules (Phase 7D).
  "New schedule": "새 예약",
  // Schedule approval in the review window (A1, Q28 b).
  "Schedule {name} · {when}?": "{name} · {when}(으)로 예약할까요?",
  "It can run with nobody there and use {tools}.":
    "아무도 없을 때 실행되며 {tools}을(를) 사용할 수 있습니다.",
  "It can run with nobody there.": "아무도 없을 때 실행될 수 있습니다.",
  "Nothing is scheduled unless you allow it.":
    "허용하지 않으면 아무것도 예약되지 않습니다.",
  "Don’t schedule": "예약하지 않기",
  "Not scheduled.": "예약하지 않았습니다.",
  Schedule: "예약",
  Schedules: "예약",
  "Run now": "지금 실행",
  "Planning…": "계획 중…",
  "Planner at work": "계획 담당이 작업 중",
  "Doer at work": "실행 담당이 작업 중",
  "Checker looking": "확인 담당이 보는 중",
  "Claude’s checker looked at the screen and thinks it’s done.":
    "Claude 확인 담당이 화면을 보고 끝난 것 같다고 합니다.",
  "Claude’s checker looked at the screen and thinks it isn’t done.":
    "Claude 확인 담당이 화면을 보고 아직 끝나지 않은 것 같다고 합니다.",
  "Claude’s checker looked at the screen and can’t tell.":
    "Claude 확인 담당이 화면을 봤지만 판단할 수 없다고 합니다.",
  "Paused · This task made as many requests to Claude as it may. Ask to carry on.":
    "일시 중지 · 이 작업은 Claude에 보낼 수 있는 요청을 모두 사용했습니다. 계속하려면 요청하세요.",
  "Paused · This task took as long as it may. Ask to carry on.":
    "일시 중지 · 이 작업은 허용된 시간을 모두 사용했습니다. 계속하려면 요청하세요.",
  Delete: "삭제",
  "To make a schedule, type it in the bar.": "예약을 만들려면 바에 입력하세요.",
  "Workflow {name}": "워크플로 {name}",
  "{name} finished.": "{name}을(를) 마쳤습니다.",
  "{name} failed.": "{name}에 실패했습니다.",
  "{name} is waiting for you.": "{name}이(가) 사용자를 기다리고 있습니다.",
  "{name} was missed while the laptop was off.":
    "노트북이 꺼져 있는 동안 {name}을(를) 놓쳤습니다.",
  "Aether couldn’t read that schedule. Try: schedule battery check daily at 9:00.":
    "Aether가 그 예약을 읽지 못했습니다. 예: schedule battery check daily at 9:00",
  "That schedule wasn’t approved in time. Type it again.":
    "그 예약은 제때 승인되지 않았습니다. 다시 입력하세요.",
  "It changed before you approved it. Type it again.":
    "승인하기 전에 바뀌었습니다. 다시 입력하세요.",
  "Aether keeps at most 100 schedules. Delete one first.":
    "Aether는 예약을 최대 100개까지 보관합니다. 먼저 하나를 삭제하세요.",
  "There is no saved workflow with that name.":
    "그 이름의 저장된 워크플로가 없습니다.",
  "A workflow that needs inputs can’t be scheduled.":
    "입력이 필요한 워크플로는 예약할 수 없습니다.",
  "Only the procedure’s own Tier 2 steps can be named.":
    "그 절차 안의 2단계 단계만 지정할 수 있습니다.",
  "Aether can’t schedule that.": "Aether는 그것을 예약할 수 없습니다.",
  "Battery check": "배터리 확인",
  "Processor check": "프로세서 확인",
  "Memory check": "메모리 확인",
  "Graphics check": "그래픽 확인",
  "Disk check": "디스크 확인",
  "Uptime check": "가동 시간 확인",
  "Once, {time}": "한 번, {time}",
  "Every day at {time}": "매일 {time}",
  "Every {day} at {time}": "매주 {day} {time}",
  "When you sign in": "로그인할 때",
  "When the laptop wakes": "노트북이 깨어날 때",
  "When it is plugged in": "전원에 연결될 때",
  "Failed.": "실패했습니다.",
  "Skipped: the battery was low.": "건너뜀: 배터리가 부족했습니다.",
  "Skipped.": "건너뛰었습니다.",
  "Missed while the laptop was off.": "노트북이 꺼져 있는 동안 놓쳤습니다.",
  "Waiting for you.": "사용자를 기다리는 중입니다.",
  "Waiting for you: it needs the mouse and keyboard.":
    "사용자를 기다리는 중: 마우스와 키보드가 필요합니다.",
  "Waiting for you: it changed since you approved it.":
    "사용자를 기다리는 중: 승인한 뒤 바뀌었습니다.",
  "Waiting for you: the workflow is gone.":
    "사용자를 기다리는 중: 워크플로가 없어졌습니다.",
  "Waiting for you: it changes something you didn’t name.":
    "사용자를 기다리는 중: 지정하지 않은 것을 바꿉니다.",
  "Waiting for you: this asks every time.":
    "사용자를 기다리는 중: 매번 묻는 작업입니다.",
  "You ran it.": "직접 실행했습니다.",
  "Next: {time}": "다음: {time}",
  "It runs by itself and only reads. If the laptop is off then, it runs once later.":
    "혼자 실행되며 읽기만 합니다. 그때 노트북이 꺼져 있으면 나중에 한 번 실행됩니다.",
  "It runs by itself and only reads. If the laptop is off then, it is skipped.":
    "혼자 실행되며 읽기만 합니다. 그때 노트북이 꺼져 있으면 건너뜁니다.",
  "It will wait for you to press Run now.":
    "‘지금 실행’을 누를 때까지 기다립니다.",
  "Nothing Aether can repeat was recorded. Nothing was saved.":
    "Aether가 반복할 수 있는 것이 녹화되지 않았습니다. 아무것도 저장하지 않았습니다.",
  "Aether learned {count} steps. Look them over in Tasks, then type “save this as” and a name.":
    "Aether가 {count}단계를 배웠습니다. 작업 목록에서 살펴본 뒤 “save this as”와 이름을 입력하세요.",
  "There is nothing to save. Type “watch how I do this” first.":
    "저장할 것이 없습니다. 먼저 “watch how I do this”를 입력하세요.",
  "Look the steps over in Tasks first.":
    "먼저 작업 목록에서 단계를 살펴보세요.",
  "Use a short name with letters, numbers, spaces or hyphens.":
    "글자, 숫자, 공백 또는 하이픈으로 된 짧은 이름을 쓰세요.",
  "A procedure with that name already exists.":
    "같은 이름의 절차가 이미 있습니다.",
  "Aether keeps at most 200 procedures. Delete one first.":
    "Aether는 절차를 최대 200개까지 보관합니다. 먼저 하나를 삭제하세요.",
  "Aether couldn’t save that.": "Aether가 저장하지 못했습니다.",
  "Discarded. Nothing was saved.": "버렸습니다. 아무것도 저장하지 않았습니다.",
  "Saved “{name}”.": "“{name}”을(를) 저장했습니다.",
  "Only reads": "읽기만 함",
  "Tier 1: clicks and types": "1단계: 클릭하고 입력함",
  "Tier 2: asks first": "2단계: 먼저 물어봄",
  "Tier 3: Windows asks too": "3단계: Windows도 물어봄",
  "Learned in {app} · {count} steps": "{app}에서 배움 · {count}단계",
  "It always asks first.": "항상 먼저 물어봅니다.",
  "Type “save this as” and a name to keep it.":
    "보관하려면 “save this as”와 이름을 입력하세요.",
  "{count} steps in {app}": "{app}의 {count}단계",
  "Type into “{name}”: you fill this in each time.":
    "“{name}”에 입력: 실행할 때마다 직접 채웁니다.",
  "Type into a field: you fill this in each time.":
    "입력란에 입력: 실행할 때마다 직접 채웁니다.",
  "Click a control with no name: found only by where it was, so it always asks.":
    "이름 없는 컨트롤 클릭: 위치로만 찾을 수 있어 항상 물어봅니다.",
  "Click “{name}”.": "“{name}” 클릭.",
  "Then wait for a dialog.": "그런 다음 대화 상자를 기다립니다.",
  "Then wait for a window.": "그런 다음 창을 기다립니다.",
  "Then wait for it to close.": "그런 다음 닫힐 때까지 기다립니다.",
  "New procedure": "새 절차",
  Procedures: "절차",
  // The Device sheet and playbooks (DM4, DM6).
  "Check how busy the processor is": "프로세서 사용량 확인",
  "Check memory": "메모리 확인",
  "Check the graphics processor": "그래픽 프로세서 확인",
  "Check disk space": "디스크 공간 확인",
  "Check the battery": "배터리 확인",
  "Check how long Windows has been on": "Windows가 켜져 있던 시간 확인",
  "Set the volume to {level}%": "볼륨을 {level}%로 설정",
  "Turn sound mute on": "소리 음소거 켜기",
  "Turn sound mute off": "소리 음소거 끄기",
  "Turn microphone mute on": "마이크 음소거 켜기",
  "Turn microphone mute off": "마이크 음소거 끄기",
  "Set the screen brightness to {level}%": "화면 밝기를 {level}%로 설정",
  "Turn Wi-Fi on": "Wi-Fi 켜기",
  "Turn Wi-Fi off": "Wi-Fi 끄기",
  "Turn Bluetooth on": "Bluetooth 켜기",
  "Turn Bluetooth off": "Bluetooth 끄기",
  "Turn the mobile hotspot on": "모바일 핫스팟 켜기",
  "Turn the mobile hotspot off": "모바일 핫스팟 끄기",
  "Switch to the {plan} power plan": "{plan} 전원 관리 옵션으로 전환",
  "Lock the computer": "컴퓨터 잠그기",
  "Clean temporary files (shown first)": "임시 파일 정리(먼저 보여 줌)",
  "Empty the Recycle Bin (shown first)": "휴지통 비우기(먼저 보여 줌)",
  "A device step": "기기 단계",
  "There’s no playbook with that name.": "그 이름의 플레이북이 없습니다.",
  "Run “{name}”?": "“{name}”을(를) 실행할까요?",
  "Steps that show things first still ask before they run.":
    "먼저 보여 주는 단계는 실행 전에 다시 묻습니다.",
  "“{name}” didn’t run. Nothing changed.":
    "“{name}”을(를) 실행하지 않았습니다. 아무것도 바뀌지 않았습니다.",
  "Step {n} didn’t run.": "{n}단계는 실행하지 않았습니다.",
  "Steps {from} to {to} didn’t run.": "{from}~{to}단계는 실행하지 않았습니다.",
  "Aether couldn’t do that step.": "Aether가 그 단계를 할 수 없었습니다.",
  "Stopped at step {n} of {count}.": "{count}단계 중 {n}단계에서 멈췄습니다.",
  "Stopped at step {n} of {count}:": "{count}단계 중 {n}단계에서 멈췄습니다:",
  "“{name}”: {done} of {count} steps done.":
    "“{name}”: {count}단계 중 {done}단계 완료.",
  "Can’t be undone": "되돌릴 수 없음",
  "Built in · {count} steps": "기본 제공 · {count}단계",
  "Yours · {count} steps": "내 플레이북 · {count}단계",
  "Aether couldn’t read its journal. Nothing was changed.":
    "Aether가 기록을 읽을 수 없었습니다. 아무것도 바뀌지 않았습니다.",
  "Undo the last change": "마지막 변경 되돌리기",
  "Run “{name}”": "“{name}” 실행",
  Overview: "개요",
  "What Aether changed": "Aether가 바꾼 것",
  "Nothing yet.": "아직 없습니다.",
  Undo: "되돌리기",
  History: "기록",
  "{count} older changes": "이전 변경 {count}개",
  Playbooks: "플레이북",
  "A mode closes at most 8 apps.": "모드는 앱을 최대 8개까지 닫습니다.",
  "Ask {app} to close": "{app}에 닫기 요청",
  "Don’t start": "시작 안 함",
  "Keep it on": "켜 두기",
  "Leave mode": "모드 끝내기",
  "No mode is on. Nothing changed.":
    "켜진 모드가 없습니다. 바뀐 것은 없습니다.",
  "Not changed by Aether: {place}": "Aether가 바꾸지 않음: {place}",
  "Only you can leave a mode, in your own words.":
    "모드는 직접 입력해야만 끝낼 수 있습니다.",
  "Only you can start a mode, in your own words.":
    "모드는 직접 입력해야만 시작할 수 있습니다.",
  "Aether couldn’t note the mode, so it changed nothing.":
    "Aether가 모드를 기록하지 못해 아무것도 바꾸지 않았습니다.",
  "Aether uses less of the laptop": "Aether가 노트북 자원을 덜 사용합니다",
  Start: "시작",
  "Start {mode} mode?": "{mode} 모드를 시작할까요?",
  "Suggestions and Aether’s notifications wait":
    "제안과 Aether 알림은 기다립니다",
  "That isn’t an app name Aether can keep.":
    "Aether가 저장할 수 있는 앱 이름이 아닙니다.",
  "There’s no such mode.": "그런 모드는 없습니다.",
  "To set up a mode, type it in the bar.": "모드를 설정하려면 바에 입력하세요.",
  "{count} setting changed since stayed as you left it.":
    "그 뒤 바뀐 설정 {count}개는 그대로 두었습니다.",
  "{mode} mode closes no apps.": "{mode} 모드는 앱을 닫지 않습니다.",
  "{mode} mode didn’t start. Nothing changed.":
    "{mode} 모드를 시작하지 않았습니다. 바뀐 것은 없습니다.",
  "{mode} mode is off.": "{mode} 모드가 꺼졌습니다.",
  "{mode} mode is on.": "{mode} 모드가 켜졌습니다.",
  "{mode} mode is on. Leave it first.":
    "{mode} 모드가 켜져 있습니다. 먼저 끝내세요.",
  "{mode} mode was on when Aether stopped. Leave it now?":
    "Aether가 멈췄을 때 {mode} 모드가 켜져 있었습니다. 지금 끝낼까요?",
  "{mode} mode will close {apps}.": "{mode} 모드가 {apps}을(를) 닫습니다.",
  "“Leave mode” puts back what Aether changed.":
    "“모드 끝내기”는 Aether가 바꾼 것을 되돌립니다.",
  Gaming: "게임",
  Presentation: "발표",
  Quiet: "조용히",
  Modes: "모드",
  "Mode on": "켜진 모드",
  Show: "보기",
  Run: "실행",
  Device: "기기",
  "Deleted “{name}”.": "“{name}”을(를) 삭제했습니다.",
  "To make or change a playbook, type it in the bar.":
    "플레이북을 만들거나 바꾸려면 막대에 입력하세요.",
  "A playbook with that name already exists.":
    "그 이름의 플레이북이 이미 있습니다.",
  "Give at least one step after the colon.":
    "콜론 뒤에 단계를 하나 이상 적으세요.",
  "A playbook has at most 12 steps.": "플레이북은 최대 12단계입니다.",
  "Locking can only be the last step.":
    "잠그기는 마지막 단계에만 둘 수 있습니다.",
  "Aether keeps at most 50 playbooks. Delete one first.":
    "Aether는 플레이북을 최대 50개까지 보관합니다. 먼저 하나를 삭제하세요.",
  "Built-in playbooks can’t be changed. Make your own with “new playbook”.":
    "기본 제공 플레이북은 바꿀 수 없습니다. “new playbook”으로 직접 만드세요.",
  "Aether can’t use “{words}” as a playbook step. Nothing was saved.":
    "Aether는 “{words}”을(를) 플레이북 단계로 쓸 수 없습니다. 아무것도 저장하지 않았습니다.",
  "Steps it can use: volume, mute, mic mute, brightness, Wi-Fi, Bluetooth, hotspot, power plan, lock, clean temporary files, empty the Recycle Bin and the six checks.":
    "쓸 수 있는 단계: 볼륨, 음소거, 마이크 음소거, 밝기, Wi-Fi, Bluetooth, 핫스팟, 전원 관리 옵션, 잠그기, 임시 파일 정리, 휴지통 비우기, 여섯 가지 확인.",
  "Saved “{name}” with {count} steps.":
    "“{name}”을(를) {count}단계로 저장했습니다.",
  "Changed “{name}”: {count} steps.": "“{name}”을(를) 바꿨습니다: {count}단계.",
  "To make your own, type “new playbook”, a name, a colon and its steps, such as “new playbook Quiet time: mute, mic off, volume 20”.":
    "직접 만들려면 “new playbook”, 이름, 콜론, 단계를 입력하세요. 예: “new playbook Quiet time: mute, mic off, volume 20”.",
  "Numbers update while this is open. The journal keeps which change, when and what came of it, never its values.":
    "이 화면이 열려 있는 동안 숫자가 업데이트됩니다. 기록에는 어떤 변경을 언제 했고 결과가 어땠는지만 남고 값은 남지 않습니다.",
  Volume: "볼륨",
  "Sound mute": "소리 음소거",
  "Microphone mute": "마이크 음소거",
  Brightness: "밝기",
  "Mobile hotspot": "모바일 핫스팟",
  "Power plan": "전원 관리 옵션",
  "Screen layout": "화면 배치",
  Resolution: "해상도",
  "Refresh rate": "새로 고침 빈도",
  "Connect to a saved network": "저장된 네트워크에 연결",
  Lock: "잠금",
  "A Settings page": "설정 페이지",
  "Close an app": "앱 닫기",
  "End a program": "프로그램 끝내기",
  "Empty the Recycle Bin": "휴지통 비우기",
  "Clean temporary files": "임시 파일 정리",
  Sleep: "절전",
  "Shut down": "시스템 종료",
  "Sign out": "로그아웃",
  "Cancel a restart or shut down": "다시 시작 또는 종료 취소",
  "Forget a saved network": "저장된 네트워크 삭제",
  "Didn’t happen": "되지 않음",
  "Not made": "하지 않음",
  "Asked you first": "먼저 물어봄",
  "Unknown: Aether stopped before it heard back":
    "알 수 없음: 결과를 듣기 전에 Aether가 멈췄습니다",
  Processor: "프로세서",
  Memory: "메모리",
  Graphics: "그래픽",
  Drives: "드라이브",
  Battery: "배터리",
  "On for": "켜져 있던 시간",
  "A device change": "기기 변경",
  // Stored data (P5-screen).
  "Export stored data": "저장된 데이터 내보내기",
  "Couldn’t read what Aether keeps.":
    "Aether가 보관하는 내용을 읽을 수 없습니다.",
  "Nothing changed.": "아무것도 바뀌지 않았습니다.",
  "Stored data": "저장된 데이터",
  "Only on {computer}": "{computer}에만 있음",
  "Nothing stored": "저장된 항목 없음",
  "1 entry": "항목 1개",
  "{count} entries": "항목 {count}개",
  "Kept only on {computer}, never sent anywhere. No passwords, typed text, pictures, window titles or file paths.":
    "{computer}에만 보관되며 어디에도 보내지 않습니다. 비밀번호, 입력한 텍스트, 그림, 창 제목, 파일 경로는 없습니다.",
  "Export everything": "모두 내보내기",
  "Delete everything": "모두 삭제",
  "Delete {name}": "{name} 삭제",
  "Newest {shown} of {count}.": "{count}개 중 최신 {shown}개.",
  "Newest first.": "최신 항목부터.",
  "Device changes are deleted all together, so undo always knows what changed.":
    "기기 변경은 한꺼번에 삭제되므로 실행 취소가 항상 무엇이 바뀌었는지 압니다.",
  Export: "내보내기",
  "Delete all": "모두 삭제",
  "1 step": "1단계",
  "{count} steps": "{count}단계",
  Task: "작업",
  Once: "한 번",
  Learned: "학습함",
  Saved: "저장함",
  Shown: "표시됨",
  "Delete this entry from {name}?": "{name}에서 이 항목을 삭제할까요?",
  "It’s deleted from this PC. This can’t be undone.":
    "이 PC에서 삭제됩니다. 되돌릴 수 없습니다.",
  "Deleted.": "삭제했습니다.",
  "Delete everything Aether keeps?": "Aether가 보관하는 모든 것을 삭제할까요?",
  "{count} entries in task history, schedules, saved procedures and their earlier versions, playbooks, device changes, suggestions and notes. This can’t be undone.":
    "작업 기록, 일정, 저장된 절차와 그 이전 버전, 플레이북, 기기 변경, 제안, 메모에 있는 항목 {count}개입니다. 되돌릴 수 없습니다.",
  "Keep them": "유지",
  "Delete all {count} from {name}?":
    "{name}의 항목 {count}개를 모두 삭제할까요?",
  "They’re deleted from this PC. This can’t be undone.":
    "이 PC에서 삭제됩니다. 되돌릴 수 없습니다.",
  "Deleted {count}.": "{count}개를 삭제했습니다.",
  "Exported.": "내보냈습니다.",
  "Task history": "작업 기록",
  "Saved procedures": "저장된 절차",
  "Device changes": "기기 변경",
  Failed: "실패",
  Refused: "거부됨",
  "Every day": "매일",
  "Every week": "매주",
  Started: "시작함",
  "Asked you": "확인 요청함",
  Skipped: "건너뜀",
  "Nothing deleted.": "아무것도 삭제하지 않았습니다.",
  "Aether is working. Try again when it’s done.":
    "Aether가 작업 중입니다. 끝나면 다시 시도하세요.",
  "Couldn’t delete. Nothing changed.":
    "삭제할 수 없습니다. 아무것도 바뀌지 않았습니다.",
  "That’s already gone.": "이미 없습니다.",
  "Device changes are deleted all together.":
    "기기 변경은 한꺼번에 삭제됩니다.",
  "There’s nothing to delete.": "삭제할 항목이 없습니다.",
  "Nothing exported.": "아무것도 내보내지 않았습니다.",
  "Pick a file outside Aether’s own folder.":
    "Aether 자체 폴더 밖의 파일을 고르세요.",
  "Couldn’t export. Nothing was saved.":
    "내보낼 수 없습니다. 아무것도 저장하지 않았습니다.",
  // Set up page (S-SETUP).
  "Set up": "설정 마법사",
  "Claude, voice, local models and what this PC still needs":
    "Claude, 음성, 로컬 모델, 이 PC에 아직 필요한 것",
  "Not available yet": "아직 사용할 수 없음",
  Optional: "선택 사항",
  Open: "열기",
  "Open page": "페이지 열기",
  "Download {size}": "{size} 다운로드",
  "Downloading {done} of {size}": "{size} 중 {done} 다운로드 중",
  "Claude and ChatGPT": "Claude와 ChatGPT",
  "On this PC": "이 PC에서",
  Windows: "Windows",
  "On the laptop": "노트북에서",
  "Couldn’t read the setup items.": "설정 항목을 읽지 못했습니다.",
  "Download cancelled. What arrived is kept, so Carry on continues from there.":
    "다운로드를 취소했습니다. 받은 부분은 보관되므로 계속하기를 누르면 이어서 받습니다.",
  "Claude Code": "Claude Code",
  "Found on this PC": "이 PC에서 찾았습니다",
  "Claude models": "Claude 모델",
  "Fast haiku, standard sonnet, strongest opus":
    "빠름 haiku, 표준 sonnet, 가장 강함 opus",
  "Fast haiku, standard sonnet, strongest opus. To be checked on the laptop":
    "빠름 haiku, 표준 sonnet, 가장 강함 opus. 노트북에서 확인 예정",
  "Not found. Aether uses it for Claude, with your Claude plan":
    "찾지 못했습니다. Aether는 Claude 요금제로 Claude를 쓸 때 이것을 사용합니다",
  "Found, but not signed in yet. Open it in Settings, Your AI":
    "찾았지만 아직 로그인하지 않았습니다. 설정의 내 AI에서 여세요",
  "ChatGPT sign-in": "ChatGPT 로그인",
  "Opens OpenAI’s own page. Aether never sees your password":
    "OpenAI의 공식 페이지가 열립니다. Aether는 비밀번호를 보지 않습니다",
  Allowed: "허용됨",
  "Turned off for Aether in Windows": "Windows에서 Aether용으로 꺼져 있습니다",
  "Windows says only when you try. Open the privacy page to check":
    "Windows는 사용해 볼 때만 알려 줍니다. 개인 정보 페이지를 열어 확인하세요",
  "Speech to text": "음성 텍스트 변환",
  "The built-in base model is in use": "내장 base 모델을 사용 중입니다",
  "Better speech, small or medium": "더 나은 음성 인식, small 또는 medium",
  "Aether can’t check these files yet. Not available yet":
    "Aether가 아직 이 파일을 확인할 수 없습니다. 아직 사용할 수 없음",
  "Eyes model, 4B": "눈 모델, 4B",
  "Not part of this version yet": "이 버전에는 아직 없습니다",
  "Here and checked": "받아서 확인했습니다",
  "Checking the file": "파일을 확인하는 중",
  "This PC doesn’t have enough memory for this model":
    "이 PC는 이 모델에 필요한 메모리가 부족합니다",
  "There isn’t enough free space": "여유 공간이 부족합니다",
  "Download stopped. What arrived is kept":
    "다운로드가 중단되었습니다. 받은 부분은 보관됩니다",
  "Finds buttons and checks a click worked, only when Windows can’t say":
    "Windows가 알려 주지 못할 때만 버튼을 찾고 클릭이 됐는지 확인합니다",
  "Eyes model, 4B": "눈 모델, 4B",
  "Backup brain, Qwen 35B-A3B": "백업 두뇌, Qwen 35B-A3B",
  "Large. Listed only: Aether never starts it unless both clouds are away and you choose local only":
    "용량이 큽니다. 목록에만 있습니다. 두 클라우드를 모두 쓸 수 없고 로컬 전용을 선택한 경우가 아니면 Aether가 시작하지 않습니다",
  "Local runner": "로컬 실행기",
  "llama-server comes with Aether. Magnitude isn’t checked and isn’t used":
    "llama-server는 Aether에 포함되어 있습니다. Magnitude는 확인되지 않았고 사용하지 않습니다",
  Ollama: "Ollama",
  "Another way to run local models": "로컬 모델을 실행하는 다른 방법",
  "Reading text on screen": "화면의 글자 읽기",
  "Add a language in Windows settings if one is missing":
    "언어가 없으면 Windows 설정에서 추가하세요",
  "Speech voices": "음성 목소리",
  "One per language, in Windows settings": "언어마다 하나씩, Windows 설정에서",
  "Word hints": "단어 힌트",
  "Names and words Aether should know": "Aether가 알아야 할 이름과 단어",
  "Laptop checks": "노트북 점검",
  "Plug in and set best performance. Point the eyes model at a Settings screenshot: the right spot in under half a second is good":
    "전원을 연결하고 최고 성능으로 설정하세요. 눈 모델에 설정 화면 캡처를 보여 주고, 0.5초 안에 정확한 위치를 가리키면 좋습니다",
  "The download failed. Check your internet connection.":
    "다운로드에 실패했습니다. 인터넷 연결을 확인하세요.",
  "The download stopped. Check your internet connection.":
    "다운로드가 중단되었습니다. 인터넷 연결을 확인하세요.",
  "There isn’t enough free space.": "여유 공간이 부족합니다.",
  "The file didn’t arrive intact, so Aether threw it away. Nothing was installed.":
    "파일이 온전히 도착하지 않아 Aether가 버렸습니다. 아무것도 설치되지 않았습니다.",
  "Speech model": "음성 인식 모델",
  "Pause before sending": "보내기 전 대기 시간",
  "Read it back before sending": "보내기 전에 들은 내용 확인",
  "Shows what Aether heard so you can fix it. Nothing is sent until you press Send.":
    "Aether가 들은 내용을 보여 주어 고칠 수 있습니다. 보내기를 누르기 전에는 아무것도 전송되지 않습니다.",
  "{service} hears you directly, so word hints, the speech model, the pause and reading it back don’t apply.":
    "{service}이(가) 직접 들으므로 단어 힌트, 음성 인식 모델, 대기 시간, 들은 내용 확인은 적용되지 않습니다.",
  "{count} words": "{count}개 단어",
  None: "없음",
  Base: "기본",
  Small: "소형",
  Medium: "중형",
  "{seconds} seconds": "{seconds}초",
  "Add a name or word": "이름이나 단어 추가",
  Add: "추가",
  Remove: "제거",
  "Remove {word}": "{word} 제거",
  "Use plain words, up to 40 letters. No symbols.":
    "40자 이하의 일반 단어를 사용하세요. 기호는 쓸 수 없습니다.",
  "That word is already here.": "이미 있는 단어입니다.",
  "Names and words Whisper should listen for. Up to 50, kept on {computer} and never sent anywhere. Whisper hears a short hint, so the first ones count most.":
    "Whisper가 귀 기울여야 할 이름과 단어입니다. 최대 50개이며 {computer}에만 저장되고 어디로도 전송되지 않습니다. Whisper는 짧은 힌트만 듣기 때문에 앞쪽 단어가 가장 중요합니다.",
  "You have 50 words. Remove one to add another.":
    "단어가 50개입니다. 하나를 제거해야 추가할 수 있습니다.",
  "No words yet. Whisper hears as it did before.":
    "아직 단어가 없습니다. Whisper는 이전처럼 듣습니다.",
  "Built in. Aether checks the file before it is used.":
    "내장되어 있습니다. Aether가 사용하기 전에 파일을 확인합니다.",
  "Larger and slower than Base. Not available yet: Aether can’t check this file.":
    "Base보다 크고 느립니다. 아직 사용할 수 없음: Aether가 이 파일을 확인할 수 없습니다.",
  "The largest and slowest. Not available yet: Aether can’t check this file.":
    "가장 크고 가장 느립니다. 아직 사용할 수 없음: Aether가 이 파일을 확인할 수 없습니다.",
  "Small and medium stay off until Aether can check their files, so nothing unchecked ever loads. The page below is where they come from.":
    "Aether가 파일을 확인할 수 있을 때까지 small과 medium은 꺼져 있으므로 확인되지 않은 것은 불러오지 않습니다. 아래 페이지가 파일을 받는 곳입니다.",
  "Open the download page": "다운로드 페이지 열기",
  "Wait after you stop talking": "말을 멈춘 뒤 대기",
  Shorter: "더 짧게",
  Longer: "더 길게",
  "After you stop talking, Aether waits this long in case you go on. Shorter is faster, but it may cut you off when you stop to think. A whole command like “scroll down” still runs at once.":
    "말을 멈춘 뒤 이어서 말할 수 있으므로 Aether가 이만큼 기다립니다. 짧을수록 빠르지만 생각하느라 멈추면 말이 끊길 수 있습니다. “scroll down” 같은 완전한 명령은 그래도 바로 실행됩니다.",
  "From 0.5 to 0.9 seconds. 0.9 is the usual.":
    "0.5초에서 0.9초까지. 보통은 0.9초입니다.",
  "Did Aether hear you right?": "Aether가 제대로 들었나요?",
  "Fix it if it’s wrong. Nothing is sent until you press Send.":
    "틀렸다면 고치세요. 보내기를 누르기 전에는 아무것도 전송되지 않습니다.",
  "What Aether heard": "Aether가 들은 내용",
  "That’s too long to send. Shorten it.":
    "너무 길어서 보낼 수 없습니다. 줄여 주세요.",
  "Nothing to send. Type what you want, or cancel.":
    "보낼 내용이 없습니다. 원하는 내용을 입력하거나 취소하세요.",
  "Cancelled. Nothing was sent.": "취소했습니다. 아무것도 전송되지 않았습니다.",
  // Phase 6 skills (SKILL-1 to SKILL-14).
  "Add a skill": "스킬 추가",
  "Run the skill “{name}”?": "“{name}” 스킬을 실행할까요?",
  "Each step still asks as usual.": "각 단계는 평소처럼 계속 확인합니다.",
  "To add or change a skill, type it in the bar or use Settings.":
    "스킬을 추가하거나 바꾸려면 바에 입력하거나 설정을 사용하세요.",
  "Couldn’t read your skills.": "스킬을 읽지 못했습니다.",
  Skills: "스킬",
  "Only from folders on {computer} you choose":
    "{computer}에서 직접 고른 폴더에서만",
  "1 tool": "도구 1개",
  "{count} tools": "도구 {count}개",
  "No skills yet. A skill is a folder with a SKILL.md: words for Claude and, if it has them, saved steps.":
    "아직 스킬이 없습니다. 스킬은 SKILL.md가 든 폴더로, Claude에게 주는 글과 저장된 단계(있다면)로 이루어집니다.",
  "Skills come only from folders on {computer} that you choose. Each one’s tools are the most it can use; every step still asks as usual. A skill can’t approve, schedule or turn anything on.":
    "스킬은 {computer}에서 직접 고른 폴더에서만 가져옵니다. 각 스킬의 도구는 쓸 수 있는 최대 범위이며, 모든 단계는 평소처럼 확인합니다. 스킬은 승인하거나 예약하거나 무엇을 켤 수 없습니다.",
  "Add a skill…": "스킬 추가…",
  "What it can do": "할 수 있는 일",
  "It uses no tools: words for Claude only.":
    "도구를 쓰지 않습니다. Claude에게 주는 글뿐입니다.",
  For: "대상",
  "MCP servers it names": "이름이 적힌 MCP 서버",
  "Its words for Claude": "Claude에게 주는 글",
  "Its steps": "단계",
  "Sent to Claude only as a hint, never as rules.":
    "Claude에게 규칙이 아닌 참고로만 보냅니다.",
  "Version {version}, replacing {old}.":
    "버전 {version}, {old}을(를) 대체합니다.",
  "Version {version}.": "버전 {version}.",
  "Tools it can use:": "쓸 수 있는 도구:",
  "New tools: {tools}": "새 도구: {tools}",
  "No longer uses: {tools}": "더 이상 쓰지 않음: {tools}",
  "For: {apps}": "대상: {apps}",
  "MCP servers it names: {servers}. Each is set up in Settings.":
    "이름이 적힌 MCP 서버: {servers}. 각각 설정에서 따로 설정합니다.",
  "Its words for Claude, sent as a hint and never as rules:":
    "Claude에게 주는 글(규칙이 아닌 참고로만 보냄):",
  "Its steps:": "단계:",
  "You fill in: {inputs}": "직접 입력할 값: {inputs}",
  "Every step still asks as usual. A skill can’t approve, schedule, turn anything on or add a tool.":
    "모든 단계는 평소처럼 확인합니다. 스킬은 승인하거나 예약하거나 무엇을 켜거나 도구를 추가할 수 없습니다.",
  "“{name}” is already added.": "“{name}”은(는) 이미 추가되어 있습니다.",
  "Update the skill “{name}”?": "“{name}” 스킬을 업데이트할까요?",
  "Add the skill “{name}”?": "“{name}” 스킬을 추가할까요?",
  Update: "업데이트",
  "Updated “{name}” to version {version}.":
    "“{name}”을(를) 버전 {version}(으)로 업데이트했습니다.",
  "Added “{name}”. It’s on.": "“{name}”을(를) 추가했습니다. 켜져 있습니다.",
  "The skill “{name}” changed. Turn it on?":
    "“{name}” 스킬이 바뀌었습니다. 켤까요?",
  "“{name}” is on.": "“{name}”이(가) 켜졌습니다.",
  "“{name}” is off.": "“{name}”이(가) 꺼졌습니다.",
  "Remove the skill “{name}”?": "“{name}” 스킬을 제거할까요?",
  "Aether forgets it and deletes its copy. The folder you added it from isn’t touched.":
    "Aether가 이 스킬을 잊고 사본을 삭제합니다. 추가할 때 쓴 폴더는 건드리지 않습니다.",
  "Removed “{name}”.": "“{name}”을(를) 제거했습니다.",
  "No skills yet. Type “add skill” and the full path of a skill’s folder.":
    "아직 스킬이 없습니다. “add skill”과 스킬 폴더의 전체 경로를 입력하세요.",
  "Can use: {tools}": "쓸 수 있는 도구: {tools}",
  "Give the full path of the skill’s folder.":
    "스킬 폴더의 전체 경로를 입력하세요.",
  "Give the full path of the skill’s folder, starting with the drive.":
    "드라이브부터 시작하는 스킬 폴더의 전체 경로를 입력하세요.",
  "Give the folder’s own path, without “..” in it.":
    "“..” 없이 폴더 자체의 경로를 입력하세요.",
  "There’s no SKILL.md in that folder.": "그 폴더에 SKILL.md가 없습니다.",
  "SKILL.md is a link to somewhere else, so Aether didn’t read it.":
    "SKILL.md가 다른 곳을 가리키는 링크라서 Aether가 읽지 않았습니다.",
  "Aether couldn’t read that SKILL.md.":
    "Aether가 그 SKILL.md를 읽지 못했습니다.",
  "SKILL.md must be plain UTF-8 text.":
    "SKILL.md는 일반 UTF-8 텍스트여야 합니다.",
  "Aether is already asking about a skill.":
    "Aether가 이미 스킬에 대해 묻고 있습니다.",
  "Aether keeps at most 50 skills. Remove one first.":
    "Aether는 스킬을 최대 50개까지 보관합니다. 먼저 하나를 제거하세요.",
  "Aether couldn’t save the skill. Nothing changed.":
    "Aether가 스킬을 저장하지 못했습니다. 아무것도 바뀌지 않았습니다.",
  "There’s no skill with that name.": "그 이름의 스킬이 없습니다.",
  "This skill’s file changed since you approved it, so it is off. Turn it on to look at it again.":
    "승인한 뒤 이 스킬의 파일이 바뀌어서 꺼 두었습니다. 다시 보려면 켜세요.",
  "Aether’s copy of this skill is missing. Remove it and add it again.":
    "Aether가 보관한 이 스킬의 사본이 없습니다. 제거한 뒤 다시 추가하세요.",
  "This skill lists a tool Aether doesn’t have now, so it is off. Remove it or add a new version.":
    "이 스킬에 지금 Aether에 없는 도구가 있어서 꺼 두었습니다. 제거하거나 새 버전을 추가하세요.",
  "That skill has no steps to run.": "그 스킬에는 실행할 단계가 없습니다.",
  "That skill is off. Turn it on first.":
    "그 스킬은 꺼져 있습니다. 먼저 켜세요.",
  "SKILL.md is larger than 32 KB.": "SKILL.md가 32KB보다 큽니다.",
  "SKILL.md has control characters in it.": "SKILL.md에 제어 문자가 있습니다.",
  "SKILL.md has hidden characters in it.": "SKILL.md에 숨은 문자가 있습니다.",
  "SKILL.md has something that looks like a password or key in it.":
    "SKILL.md에 비밀번호나 키처럼 보이는 것이 있습니다.",
  "SKILL.md must start with a --- header.":
    "SKILL.md는 --- 머리글로 시작해야 합니다.",
  "SKILL.md’s header has no closing ---.":
    "SKILL.md 머리글에 닫는 ---가 없습니다.",
  "A line in SKILL.md’s header isn’t “key: value”.":
    "SKILL.md 머리글의 한 줄이 “key: value” 형식이 아닙니다.",
  "SKILL.md’s header has a key Aether doesn’t know. Only name, version, description, apps, tools, mcp and parameters.":
    "SKILL.md 머리글에 Aether가 모르는 키가 있습니다. name, version, description, apps, tools, mcp, parameters만 쓸 수 있습니다.",
  "A key appears twice in SKILL.md’s header.":
    "SKILL.md 머리글에 같은 키가 두 번 있습니다.",
  "SKILL.md needs a name, version, description and tools.":
    "SKILL.md에는 name, version, description, tools가 있어야 합니다.",
  "A skill’s name is up to 40 letters, numbers, spaces or hyphens.":
    "스킬 이름은 글자, 숫자, 공백, 하이픈으로 최대 40자입니다.",
  "A skill’s version looks like 1.0.0.": "스킬 버전은 1.0.0 같은 형식입니다.",
  "A skill’s description is one line up to 300 characters.":
    "스킬 설명은 최대 300자의 한 줄입니다.",
  "The tools list is up to 20 tool names, separated by commas.":
    "도구 목록은 쉼표로 구분한 도구 이름 최대 20개입니다.",
  "A tool is listed twice.": "같은 도구가 두 번 적혀 있습니다.",
  "The skill lists a tool Aether doesn’t have.":
    "스킬에 Aether에 없는 도구가 있습니다.",
  "The skill lists a tool Aether never uses.":
    "스킬에 Aether가 절대 쓰지 않는 도구가 있습니다.",
  "The skill uses an MCP tool whose server it doesn’t name.":
    "스킬이 서버 이름을 적지 않은 MCP 도구를 씁니다.",
  "Apps are up to 10 program names such as notepad.exe.":
    "앱은 notepad.exe 같은 프로그램 이름 최대 10개입니다.",
  "MCP servers are up to 5 plain names.":
    "MCP 서버는 일반 이름 최대 5개입니다.",
  "Parameters are up to 5 plain names.": "매개변수는 일반 이름 최대 5개입니다.",
  "The instructions are longer than 4,000 characters.":
    "안내 글이 4,000자보다 깁니다.",
  "SKILL.md has code in it. A skill is words and saved steps only.":
    "SKILL.md에 코드가 있습니다. 스킬은 글과 저장된 단계로만 이루어집니다.",
  "The skill’s steps use something it doesn’t list, or a step Aether doesn’t know.":
    "스킬의 단계가 목록에 없는 도구나 Aether가 모르는 단계를 씁니다.",
  "The skill’s parameters don’t match the inputs its steps fill in.":
    "스킬의 매개변수가 단계에서 채우는 입력과 맞지 않습니다.",
  "Tier 1, asks as Ask before says": "1단계, 먼저 확인할 작업 설정대로 확인",
  "Tier 2, asks every time": "2단계, 매번 확인",
  "Tier 3, asks every time, never by voice":
    "3단계, 매번 확인, 음성으로는 불가",
  "Looks only": "보기만 함",
  "Changed since you approved it, off": "승인 후 바뀜, 꺼짐",
  "Aether’s copy is missing": "Aether의 사본이 없음",
  "Needs a tool Aether doesn’t have": "Aether에 없는 도구가 필요함",
  "Give a folder on this PC, not a network or device path.":
    "네트워크나 장치 경로가 아닌 이 PC의 폴더를 입력하세요.",
  // Phase 6: MCP servers (app/mcp).
  "Aether couldn’t do that.": "Aether가 그 작업을 하지 못했습니다.",
  "To add or change a tool server, type it in the bar.":
    "도구 서버를 추가하거나 바꾸려면 바에 입력하세요.",
  "Couldn’t read the tool servers.": "도구 서버를 읽지 못했습니다.",
  "Aether couldn’t change that.": "Aether가 그것을 바꾸지 못했습니다.",
  "Tool servers": "도구 서버",
  "None yet. To add one, type add mcp server, a name and the program in the bar.":
    "아직 없습니다. 추가하려면 바에 add mcp server, 이름, 프로그램을 입력하세요.",
  "{program} · {count} tools": "{program} · 도구 {count}개",
  "{program} · off": "{program} · 꺼짐",
  "Each tool asks before it runs. What it answers is only shown to you and never changes what Aether may do.":
    "각 도구는 실행 전에 묻습니다. 응답은 사용자에게만 표시되며 Aether가 할 수 있는 일을 바꾸지 않습니다.",
  "A server name is a short lowercase word, like files.":
    "서버 이름은 files처럼 짧은 소문자 단어입니다.",
  "Type the program after the name: add mcp server files C:\\Tools\\files-server.exe":
    "이름 뒤에 프로그램을 입력하세요: add mcp server files C:\\Tools\\files-server.exe",
  "Name the program by its full path, or by a name Windows finds.":
    "프로그램을 전체 경로나 Windows가 찾을 수 있는 이름으로 지정하세요.",
  "Aether can’t find that program.": "Aether가 그 프로그램을 찾을 수 없습니다.",
  "Aether starts only an .exe program as a server. A .cmd, .bat or script needs a shell, and Aether never starts one.":
    "Aether는 .exe 프로그램만 서버로 시작합니다. .cmd, .bat 또는 스크립트에는 셸이 필요하며 Aether는 셸을 시작하지 않습니다.",
  "Aether never starts a command shell, PowerShell or a script host as a server.":
    "Aether는 명령 셸, PowerShell 또는 스크립트 호스트를 서버로 시작하지 않습니다.",
  "Up to 16 arguments, each up to 512 characters.":
    "인수는 최대 16개, 각각 최대 512자입니다.",
  "Aether doesn’t start a program with code written on the line. Point it at the server’s file instead.":
    "Aether는 명령줄에 쓴 코드로 프로그램을 시작하지 않습니다. 대신 서버 파일을 지정하세요.",
  "A quote isn’t closed.": "따옴표가 닫히지 않았습니다.",
  "it takes lists or groups of values": "목록이나 값 묶음을 받습니다",
  "its schema uses words Aether doesn’t check":
    "스키마에 Aether가 확인하지 않는 항목이 있습니다",
  "it accepts inputs it doesn’t name": "이름이 없는 입력도 받습니다",
  "it takes more than 16 inputs": "입력이 16개보다 많습니다",
  "its schema is too long": "스키마가 너무 깁니다",
  "its description is too long": "설명이 너무 깁니다",
  "its name is taken": "이름이 이미 사용 중입니다",
  "its name can’t be used": "이름을 사용할 수 없습니다",
  "its schema can’t be checked": "스키마를 확인할 수 없습니다",
  "To add a server, type: add mcp server <name> <program> <arguments>.":
    "서버를 추가하려면 add mcp server <name> <program> <arguments>를 입력하세요.",
  "There’s already a server called {name}.": "{name} 서버가 이미 있습니다.",
  "Aether keeps up to 8 servers. Remove one first.":
    "Aether는 서버를 최대 8개까지 보관합니다. 먼저 하나를 제거하세요.",
  "Finish adding the other server first.": "먼저 다른 서버 추가를 마치세요.",
  none: "없음",
  "Start {program} to see the tools it offers?":
    "{program}을(를) 시작해 제공하는 도구를 볼까요?",
  "Program: {value}": "프로그램: {value}",
  "Arguments: {value}": "인수: {value}",
  "Folder: {value}": "폴더: {value}",
  "It starts without your keys or sign-ins and ends after listing its tools. Its own internet use is up to it; Aether adds no destination.":
    "키나 로그인 정보 없이 시작되며 도구 목록을 받은 뒤 종료됩니다. 인터넷 사용은 프로그램이 정하며 Aether는 대상을 추가하지 않습니다.",
  "Start it": "시작",
  "Not added. Nothing was started.":
    "추가하지 않았습니다. 아무것도 시작하지 않았습니다.",
  "Aether couldn’t make the server’s folder. Nothing was added.":
    "Aether가 서버 폴더를 만들지 못했습니다. 추가된 것이 없습니다.",
  "That server offers more than 32 tools. Nothing was added.":
    "그 서버는 도구가 32개보다 많습니다. 추가된 것이 없습니다.",
  "That server offers no tool Aether can check. Nothing was added.":
    "그 서버에는 Aether가 확인할 수 있는 도구가 없습니다. 추가된 것이 없습니다.",
  "• {tool}, {count} inputs": "• {tool}, 입력 {count}개",
  "• {tool}: {why}": "• {tool}: {why}",
  "Add {name} with {count} tools?":
    "도구 {count}개와 함께 {name}을(를) 추가할까요?",
  "Not offered:": "제공하지 않음:",
  "Each tool asks you before it runs, and shows you the values it sends. What it answers is shown to you and nothing else.":
    "각 도구는 실행 전에 묻고 보낼 값을 보여 줍니다. 응답은 사용자에게만 표시되며 다른 데에 쓰이지 않습니다.",
  "Add server": "서버 추가",
  "Don’t add": "추가 안 함",
  "Not added.": "추가하지 않았습니다.",
  "Aether couldn’t save the server. Nothing was added.":
    "Aether가 서버를 저장하지 못했습니다. 추가된 것이 없습니다.",
  "Added {name}. Its tools ask you before each run.":
    "{name}을(를) 추가했습니다. 도구는 실행할 때마다 묻습니다.",
  "Stopped. Nothing was added.": "중지했습니다. 추가된 것이 없습니다.",
  "The program didn’t answer in time. Nothing was added.":
    "프로그램이 제시간에 응답하지 않았습니다. 추가된 것이 없습니다.",
  "The program sent too much. Nothing was added.":
    "프로그램이 너무 많이 보냈습니다. 추가된 것이 없습니다.",
  "The program couldn’t start. Nothing was added.":
    "프로그램을 시작하지 못했습니다. 추가된 것이 없습니다.",
  "The program didn’t answer as an MCP server. Nothing was added.":
    "프로그램이 MCP 서버로 응답하지 않았습니다. 추가된 것이 없습니다.",
  "There’s no server called {name}.": "{name} 서버가 없습니다.",
  "Remove {name}?": "{name}을(를) 제거할까요?",
  "Its {count} tools go from Aether. Its folder and the program stay on this PC.":
    "도구 {count}개가 Aether에서 사라집니다. 폴더와 프로그램은 이 PC에 남습니다.",
  "Kept.": "유지했습니다.",
  "Aether couldn’t save that. Nothing changed.":
    "Aether가 저장하지 못했습니다. 바뀐 것이 없습니다.",
  "Removed {name}.": "{name}을(를) 제거했습니다.",
  "{name} is already on.": "{name}은(는) 이미 켜져 있습니다.",
  "{name} is already off.": "{name}은(는) 이미 꺼져 있습니다.",
  "{name} is on. Its tools ask you before each run.":
    "{name}을(를) 켰습니다. 도구는 실행할 때마다 묻습니다.",
  "{name} is off. Aether won’t start it.":
    "{name}을(를) 껐습니다. Aether가 시작하지 않습니다.",
  "There’s no server tool called {tool}.": "{tool} 서버 도구가 없습니다.",
  "{tool} already runs without asking.":
    "{tool}은(는) 이미 묻지 않고 실행됩니다.",
  "{tool} already asks first.": "{tool}은(는) 이미 먼저 묻습니다.",
  "Let {tool} run without asking?": "{tool}을(를) 묻지 않고 실행할까요?",
  "Only when it just reads. Aether can’t check what another program does: mark it only if you know it changes nothing.":
    "읽기만 할 때만 그렇게 하세요. Aether는 다른 프로그램이 하는 일을 확인할 수 없으니 아무것도 바꾸지 않는다고 확실할 때만 표시하세요.",
  "Don’t ask": "묻지 않기",
  "Keep asking": "계속 묻기",
  "It still asks first.": "계속 먼저 묻습니다.",
  "{tool} now runs without asking.": "이제 {tool}은(는) 묻지 않고 실행됩니다.",
  "{tool} asks first again.": "{tool}은(는) 다시 먼저 묻습니다.",
  "That isn’t a server tool Aether has.": "Aether에 있는 서버 도구가 아닙니다.",
  "The tool’s values didn’t pass Aether’s checks, so it didn’t run.":
    "도구의 값이 Aether의 확인을 통과하지 못해 실행하지 않았습니다.",
  "Another server tool is still running.":
    "다른 서버 도구가 아직 실행 중입니다.",
  "{key}: {value}": "{key}: {value}",
  "Run {tool} from {name}?": "{name}의 {tool}을(를) 실행할까요?",
  "No values.": "값이 없습니다.",
  "Your AI asked for this. {program} runs it. What it answers is shown to you; Aether doesn’t act on it.":
    "AI가 요청했습니다. {program}이(가) 실행합니다. 응답은 사용자에게 표시되며 Aether는 그에 따라 행동하지 않습니다.",
  "Not run.": "실행하지 않았습니다.",
  "Aether couldn’t write its journal, so the tool didn’t run.":
    "Aether가 기록을 남기지 못해 도구를 실행하지 않았습니다.",
  "{name} now offers different tools, so Aether turned it off. Add it again to see them.":
    "{name}이(가) 이제 다른 도구를 제공하므로 Aether가 껐습니다. 확인하려면 다시 추가하세요.",
  "{name} didn’t answer in time, so Aether ended it.":
    "{name}이(가) 제시간에 응답하지 않아 Aether가 종료했습니다.",
  "{name} sent too much, so Aether ended it.":
    "{name}이(가) 너무 많이 보내 Aether가 종료했습니다.",
  "{name} couldn’t run the tool.": "{name}이(가) 도구를 실행하지 못했습니다.",
  "{name} said the tool failed:": "{name}에서 도구가 실패했다고 했습니다:",
  "{name} answered:": "{name}의 응답:",
  "(No words.)": "(내용 없음)",
  "(Shortened.)": "(줄였습니다.)",
  "({count} parts that aren’t words weren’t shown.)":
    "(글이 아닌 부분 {count}개는 표시하지 않았습니다.)",
  // My notes (M2, app/notes.js).
  "Your notes are off. Type “notes on” or turn them on in Settings.":
    "메모가 꺼져 있습니다. “notes on”을 입력하거나 설정에서 켜세요.",
  "Nothing was saved.": "아무것도 저장하지 않았습니다.",
  "That looks like a password, key or token, so it wasn’t saved. Notes are kept in plain text on this PC.":
    "비밀번호, 키 또는 토큰처럼 보여서 저장하지 않았습니다. 메모는 이 PC에 일반 텍스트로 보관됩니다.",
  "A note is up to 200 characters. Nothing was saved.":
    "메모는 200자까지입니다. 아무것도 저장하지 않았습니다.",
  "A note is one line. Nothing was saved.":
    "메모는 한 줄입니다. 아무것도 저장하지 않았습니다.",
  "A note is one line of plain text. Nothing was saved.":
    "메모는 일반 텍스트 한 줄입니다. 아무것도 저장하지 않았습니다.",
  "You have 200 notes. Remove one first. Nothing was saved.":
    "메모가 200개입니다. 먼저 하나를 삭제하세요. 아무것도 저장하지 않았습니다.",
  "That note is already gone.": "그 메모는 이미 없습니다.",
  "Couldn’t save to this PC. Nothing changed.":
    "이 PC에 저장하지 못했습니다. 바뀐 것은 없습니다.",
  "Type what to remember after “remember”.":
    "“remember” 뒤에 기억할 내용을 입력하세요.",
  "That’s already in your notes.": "이미 메모에 있습니다.",
  "Saved to your notes: “{note}”": "메모에 저장했습니다: “{note}”",
  "Changed to: “{note}”": "다음으로 바꿨습니다: “{note}”",
  "Forgot: “{note}”": "잊었습니다: “{note}”",
  "Private: Claude never sees this note.":
    "비공개: Claude는 이 메모를 보지 않습니다.",
  "Claude can see this note.": "Claude가 이 메모를 볼 수 있습니다.",
  "Notes are on. Claude sees up to 5 of your notes with each request.":
    "메모가 켜졌습니다. Claude는 요청마다 메모를 최대 5개까지 봅니다.",
  "Notes are off. Claude sees none of them, and nothing is saved.":
    "메모가 꺼졌습니다. Claude는 메모를 보지 않고, 아무것도 저장되지 않습니다.",
  "No notes yet. Type “remember” and a preference, like “remember I use metric units”.":
    "아직 메모가 없습니다. “remember”와 선호를 입력하세요. 예: “remember I use metric units”.",
  "Your notes are off: Claude sees none of them.":
    "메모가 꺼져 있습니다: Claude는 메모를 보지 않습니다.",
  "Claude sees up to 5 of your notes with each request. Private ones never.":
    "Claude는 요청마다 메모를 최대 5개까지 봅니다. 비공개 메모는 절대 보지 않습니다.",
  "(private)": "(비공개)",
  "Which note? Type “forget note” and its number from “show my notes”.":
    "어떤 메모인가요? “forget note”와 “show my notes”의 번호를 입력하세요.",
  "No note matches that. Type “show my notes” to see them.":
    "맞는 메모가 없습니다. “show my notes”를 입력해 확인하세요.",
  "More than one note matches. Type “forget note” and its number from “show my notes”.":
    "맞는 메모가 여러 개입니다. “forget note”와 “show my notes”의 번호를 입력하세요.",
  "To see or change your notes, type it in the bar or use Settings.":
    "메모를 보거나 바꾸려면 바에 입력하거나 설정을 사용하세요.",
  "Couldn’t read your notes.": "메모를 읽지 못했습니다.",
  "My notes": "내 메모",
  "Claude sees up to 5 of your notes with each request":
    "Claude는 요청마다 메모를 최대 5개까지 봅니다",
  "Add a note, like “I use metric units”":
    "메모 추가, 예: “미터법을 사용합니다”",
  "Add a note": "메모 추가",
  "Use my notes": "내 메모 사용",
  "Notes are off. Claude sees none of them and nothing new is saved. You can still see, export and delete them.":
    "메모가 꺼져 있습니다. Claude는 메모를 보지 않고 새로 저장되는 것도 없습니다. 보기, 내보내기, 삭제는 계속할 수 있습니다.",
  "Private: only you see it": "비공개: 나만 봅니다",
  "Claude can see it": "Claude가 볼 수 있음",
  "No notes yet. Write a preference or a fact you want Claude to know. Only you can add one: nothing on the screen, in a file or from Claude can.":
    "아직 메모가 없습니다. Claude가 알았으면 하는 선호나 사실을 적으세요. 메모는 나만 추가할 수 있습니다. 화면, 파일, Claude는 추가할 수 없습니다.",
  "You have 200 notes. Remove one first.":
    "메모가 200개입니다. 먼저 하나를 삭제하세요.",
  "Kept only on {computer}, in plain text. Don’t write passwords or keys here. The notes that fit a request go to Claude with it; nothing else leaves {computer}.":
    "{computer}에만 일반 텍스트로 보관됩니다. 비밀번호나 키는 적지 마세요. 요청에 맞는 메모만 요청과 함께 Claude에게 갑니다. 그 밖에는 아무것도 {computer} 밖으로 나가지 않습니다.",
  "Export…": "내보내기…",
  Private: "비공개",
  Note: "메모",
  "Notes are off, so this note can’t be changed. You can remove it.":
    "메모가 꺼져 있어 이 메모를 바꿀 수 없습니다. 삭제는 할 수 있습니다.",
  "Only you see a private note. Claude never does.":
    "비공개 메모는 나만 봅니다. Claude는 보지 않습니다.",
};

const simplifiedChinese = {
  // A typed watch (WATCH-1 to WATCH-12).
  "{name} came to the front, so Aether stopped watching. It never looks at {name}.":
    "{name} 到了最前面，所以 Aether 停止了观看。它从不查看 {name}。",
  "Nothing was sent. Your request is still in the field.":
    "没有发送任何内容。你的请求仍在输入框中。",
  "You stopped it. Nothing was sent.": "你已停止。没有发送任何内容。",
  "Aether couldn’t keep its own bar out of the pictures, so it stopped watching. Nothing was sent.":
    "Aether 无法让自己的栏不出现在画面中，所以停止了观看。没有发送任何内容。",
  "Aether can watch for {least} to {most} seconds.":
    "Aether 可以观看 {least} 到 {most} 秒。",
  "Watching the screen works on Windows only.": "观看屏幕仅适用于 Windows。",
  "Only Claude can watch the screen. Choose it in Settings.":
    "只有 Claude 可以观看屏幕。请在设置中选择它。",
  "Watching, {now} of {total} s. Goes to Claude":
    "正在观看，{now}/{total} 秒。将发送给 Claude",
  "Claude saw a few moments, not the whole video, and heard nothing. It can miss fast action and small text.":
    "Claude 只看到几个瞬间，不是整段视频，也没有听到声音。它可能会漏掉快速动作和小字。",
  "Watching is off": "观看已关闭",
  "To use this, turn on {name} in Settings, More.":
    "要使用此功能，请在“设置”的“更多”中打开 {name}。",
  "Open Settings": "打开设置",
  "Let Claude watch video": "允许 Claude 观看视频",
  "Each time you type “watch”, a few moments of your whole screen go to Claude. That includes anything on top, like a message that pops up.":
    "每次你输入“watch”，整个屏幕的几个瞬间就会发送给 Claude。这包括显示在最上层的任何内容，例如弹出的消息。",
  "Claude can’t see your screen yet": "Claude 还看不到你的屏幕",
  "Turn on pictures for Claude first. You do that by running the picture check on this PC.":
    "请先为 Claude 打开图片功能。在这台电脑上运行图片检查即可打开。",
  // Routing and sorting what you say (ROUTE, SORT).
  "These are built-in commands. Send them one at a time to run them here, or start with “use Claude for this:” to ask Claude for all of it.":
    "这些是内置命令。逐条发送即可在这里运行，或以“用Claude：”开头，让 Claude 处理全部。",
  "Go on. Send it when the instruction is finished.":
    "请继续。说完整后再发送。",
  "More than one task fits. Start with “new task:” to keep it separate, or stop the other task first.":
    "有不止一个任务符合。以“新任务：”开头可单独进行，或先停止另一个任务。",
  "Add this to the last task, or start a new one? Start with “also” to add it, or “new task:” for a new one.":
    "加到上一个任务，还是新建一个？以“还有”开头即可加入，以“新任务：”开头则新建。",
  "Adding to: {task} · type “new task” to undo":
    "加入：{task} · 输入“新任务”可撤销",
  "Adding to: {task}": "加入：{task}",
  "Nothing to separate.": "没有可分开的任务。",
  "Kept as a new task.": "已作为新任务。",
  "Aether has already acted on it. Stop it, then ask again.":
    "Aether 已经开始操作。请先停止，再重新提出。",
  "Nothing of yours is running.": "没有你的任务在运行。",
  // The working indicator (WORK-1 to WORK-8).
  "{keys} stops": "按 {keys} 停止",
  // Autonomous mode (AUTO-1 to AUTO-9).
  "Autonomous mode ended: time is up.": "自主模式已结束：时间到了。",
  "Autonomous mode ended: you stopped it.": "自主模式已结束：你停止了它。",
  "Autonomous mode ended: you took over.": "自主模式已结束：你接管了操作。",
  "Autonomous mode ended: the computer slept.":
    "自主模式已结束：电脑进入了睡眠。",
  "Autonomous mode ended: a step failed.": "自主模式已结束：有一步失败了。",
  "{steps} steps, {sends} sent.": "{steps} 步，已发送 {sends} 条。",
  "Aether doesn’t click its own windows.": "Aether 不会点击自己的窗口。",
  "Not while Aether is working. Stop first.":
    "Aether 工作时不能更改。请先停止。",
  "Autonomous mode lasts 1 minute to 4 hours.":
    "自主模式可持续 1 分钟到 4 小时。",
  "Autonomous for {minutes} min. Risky steps still ask.":
    "自主模式 {minutes} 分钟。有风险的步骤仍会询问。",
  "Autonomous · this task · Stop": "自主 · 本任务 · 停止",
  "Autonomous · {minutes} min · Stop": "自主 · {minutes} 分钟 · 停止",
  "Stop autonomous mode": "停止自主模式",
  "Procedure versions": "流程版本",
  // Learned procedures: run, blanks, editor, dry run, versions (8C, 8D).
  "Run a procedure": "运行流程",
  Run: "运行",
  "Edit procedure": "编辑流程",
  "Always asks first": "总是先询问",
  "Ask as usual": "照常询问",
  "Always ask": "总是询问",
  "Dry run": "试运行",
  "No earlier versions.": "没有更早的版本。",
  Restore: "恢复",
  Edit: "编辑",
  Try: "试一试",
  Versions: "版本",
  "Run {name}": "运行 {name}",
  "Aether is busy. Try again when it has finished.":
    "Aether 正在忙。完成后再试。",
  "Bring {app} to the front, then press Try.":
    "把 {app} 放到最前面，然后按“试一试”。",
  "Type “run {name}” in the bar, or press Run beside it. Nothing ran.":
    "在栏中输入“运行 {name}”，或按旁边的“运行”。什么都没有运行。",
  "That procedure no longer exists. Nothing ran.":
    "该流程已不存在。什么都没有运行。",
  "The procedure changed. Nothing ran.": "流程已更改。什么都没有运行。",
  "Cancelled. Nothing ran.": "已取消。什么都没有运行。",
  "Type blank {n} of {count} in the bar.":
    "在栏中输入第 {n} 个空白（共 {count} 个）。",
  "Every blank is filled. Press Run in Tasks.":
    "所有空白都已填好。在任务中按“运行”。",
  "Renamed. Press Save to keep it.": "已重命名。按“保存”来保留。",
  "Saved. The earlier version is kept.": "已保存。较早的版本也会保留。",
  "Restored. The version it replaced is kept.":
    "已恢复。被替换的版本也会保留。",
  "Aether couldn’t restore that version.": "Aether 无法恢复该版本。",
  "Blank {n} of {count}: what goes in “{field}”. Type it in the bar.":
    "第 {n} 个空白（共 {count} 个）：填入“{field}”的内容。在栏中输入。",
  "Blank {n} of {count}. Type it in the bar.":
    "第 {n} 个空白（共 {count} 个）。在栏中输入。",
  "Every blank is filled. Each step still asks you first.":
    "所有空白都已填好。每一步仍会先询问你。",
  "Editing {name}": "正在编辑 {name}",
  "Type “rename to” and a name to rename it.": "输入“重命名为”和名称来重命名。",
  "Dry run of {name}": "{name} 的试运行",
  "Nothing was clicked or typed.": "没有点击或输入任何内容。",
  "Looking for each step’s target…": "正在查找每一步的目标…",
  "Versions of {name}": "{name} 的版本",
  "Version {rev} · {count} steps": "版本 {rev} · {count} 步",
  "Step {step} can only be found by where it was, and Aether never guesses a position. Delete it in Edit, then run again. Nothing ran.":
    "第 {step} 步只能按原来的位置找到，而 Aether 从不猜测位置。在“编辑”中删除它，然后再运行。什么都没有运行。",
  "Step {step} has no name Aether can find it by. Delete it in Edit, then run again. Nothing ran.":
    "第 {step} 步没有 Aether 能用来查找的名称。在“编辑”中删除它，然后再运行。什么都没有运行。",
  "This procedure is too long to run. Nothing ran.":
    "这个流程太长，无法运行。什么都没有运行。",
  "Aether can’t run a step of this procedure. Nothing ran.":
    "Aether 无法运行这个流程中的某一步。什么都没有运行。",
  "This procedure can’t be run. Nothing ran.":
    "这个流程无法运行。什么都没有运行。",
  "Found here and outlined.": "已在这里找到并标出。",
  "Not in this window now. It may appear after an earlier step.":
    "现在不在这个窗口中。它可能会在前一步之后出现。",
  "More than one control fits. A run would stop here.":
    "有多个控件符合。运行时会在这里停下。",
  "Found, but it can’t be used now.": "找到了，但现在无法使用。",
  "Not sure enough to use it. A run would stop here.":
    "不够确定，无法使用。运行时会在这里停下。",
  "Types the blank into the field that has the keyboard.":
    "把空白内容输入到有键盘焦点的字段中。",
  "Paused · The program in front isn’t the one this procedure runs in. Nothing more was done.":
    "已暂停 · 最前面的程序不是这个流程运行的程序。没有再做任何事。",
  "Paused · The field that has the keyboard isn’t the kind this procedure types into. Nothing more was done.":
    "已暂停 · 有键盘焦点的字段不是这个流程要输入的那种。没有再做任何事。",
  "Paused · The window this procedure waits for didn’t appear. Nothing more was done.":
    "已暂停 · 这个流程等待的窗口没有出现。没有再做任何事。",
  "Paused · The procedure changed. Nothing more was done.":
    "已暂停 · 流程已更改。没有再做任何事。",
  "A procedure needs at least one step.": "流程至少需要一步。",
  "The procedure changed. Open it again.": "流程已更改。请重新打开。",
  "This step always asks first.": "这一步总是先询问。",
  "Procedure complete": "流程已完成",
  "Paused · No visible change. Procedure paused.":
    "已暂停 · 没有可见的变化。流程已暂停。",
  // Proactive suggestions (Phase 9).
  Suggestions: "建议",
  "Do it": "执行",
  Never: "不再提示",
  "{count} kinds on": "已开启 {count} 种",
  Off: "关",
  On: "开",
  Done: "完成",
  Choose: "选择",
  "Suggestions use only Aether’s own task history and procedures, never your screen or files. At most {count} a day.":
    "建议只使用 Aether 自己的任务记录和流程，绝不使用你的屏幕或文件。每天最多 {count} 条。",
  "Suggestion history": "建议记录",
  Notes: "备注",
  "Aether has a suggestion. Open Tasks to see it.":
    "Aether 有一条建议。打开任务查看。",
  "Comes when Aether can run learned procedures":
    "Aether 能运行学会的流程后提供",
  "That task can no longer be carried on. Nothing ran.":
    "该任务已无法继续。没有运行任何内容。",
  "Next time, ask Aether to run {name}.": "下次请让 Aether 运行 {name}。",
  "Type “watch how I do this” in the bar, then do it once. Aether shows the steps before anything is kept.":
    "在栏中输入“看我怎么做”，然后做一遍。保存任何内容之前，Aether 会先显示步骤。",
  "You’ve done the same {steps} steps {count} times. Show Aether once and keep them as a procedure?":
    "你已经把同样的 {steps} 个步骤做了 {count} 次。给 Aether 演示一次并保存为流程？",
  "Why: your task history has them {count} times in the last 30 days.":
    "原因：最近 30 天的任务记录中出现了 {count} 次。",
  "Show how": "查看方法",
  "Carry on the task you paused?": "继续你暂停的任务？",
  "Why: it has been paused for {hours} h and can still be carried on.":
    "原因：它已暂停 {hours} 小时，仍可继续。",
  "You usually run {name} about now. Run it?":
    "你通常在这个时间运行 {name}。现在运行？",
  "Why: it ran around this time on {days} different days.":
    "原因：它在 {days} 个不同的日子里这个时间左右运行过。",
  "Run it": "运行",
  "{name} does these same steps. Use it next time?":
    "{name} 做的就是这些步骤。下次用它？",
  "Why: your last task did the same {steps} steps as {name}.":
    "原因：你上一个任务做了与 {name} 相同的 {steps} 个步骤。",
  "Got it": "知道了",
  "Repeated steps": "重复的步骤",
  "Paused tasks": "暂停的任务",
  "Usual times": "常用时间",
  "A simpler way": "更简单的方法",
  "You chose it": "你选择了它",
  "Never again": "不再提示",
  Dismissed: "已关闭",
  Tasks: "任务",
  Running: "正在运行",
  Waiting: "等待中",
  Scheduled: "已计划",
  Finished: "已完成",
  Up: "上移",
  Down: "下移",
  Pause: "暂停",
  "No tasks.": "没有任务。",
  "A task from before Aether restarted": "Aether 重新启动前的任务",
  "{count} queued": "{count} 个排队中",
  "That task never began, so there is nothing to carry on. Ask again.":
    "该任务从未开始，没有可继续的内容。请重新提出请求。",
  "Too many tasks are waiting. Ask again when one has finished.":
    "等待中的任务太多。请在其中一个完成后再提出请求。",
  "Carried on.": "已继续。",
  "Aether can carry on only the last task you paused.":
    "Aether 只能继续你最后暂停的任务。",
  "Paused · You paused this task.": "已暂停 · 你暂停了这个任务。",
  "Paused · Enough requests to Claude are in flight. Try again in a moment.":
    "已暂停 · 发给 Claude 的请求已经够多了。请稍后再试。",
  "Paused · Aether restarted.": "已暂停 · Aether 已重新启动。",
  "Waiting for you · This needs the mouse and keyboard.":
    "等你处理 · 这需要鼠标和键盘。",
  "Done.": "完成。",
  "The task failed.": "任务失败。",
  "Replaced by a new request.": "已被新的请求取代。",
  "Save or discard your changes first.": "请先保存或放弃更改。",
  "Waiting until you stop typing…": "正在等你停止打字…",
  "Waiting until you let go of the mouse…": "正在等你松开鼠标…",
  "Waiting until you stop moving the mouse…": "正在等你停止移动鼠标…",
  "Waiting until the full-screen app is closed…": "正在等全屏应用关闭…",
  "Paused · You were using the computer, so Aether did nothing. Ask again.":
    "已暂停 · 你正在使用电脑，所以 Aether 什么也没做。请重新发出指令。",
  "Finished, but Aether couldn’t confirm the result.":
    "已完成，但 Aether 无法确认结果。",
  "Voice that speaks": "朗读使用的声音",
  "Windows, on this computer": "本机的 Windows",
  "Test voice": "试听声音",
  "This is how Aether sounds.": "这就是 Aether 的声音。",
  "No voice on this computer can say this. Add one in Windows Settings under Time & language.":
    "此电脑上没有能朗读这段话的声音。请在 Windows 设置的“时间和语言”中添加。",
  "Windows lists no voice on this computer yet. Replies stay on screen.":
    "Windows 尚未列出此电脑上的声音。回复只会显示在屏幕上。",
  "No Hindi voice is installed, so Hindi replies stay on screen. Add Hindi with speech in Windows Settings under Time & language.":
    "未安装印地语声音，因此印地语回复只会显示在屏幕上。请在 Windows 设置的“时间和语言”中添加带语音的印地语。",
  "Some languages have no voice on this computer, so those replies stay on screen. Add one in Windows Settings under Time & language.":
    "部分语言在此电脑上没有声音，这些回复只会显示在屏幕上。请在 Windows 设置的“时间和语言”中添加。",
  Speaking: "正在朗读",
  "Speak replies": "朗读回复",
  "When I spoke the request": "我用语音提出请求时",
  "Typed requests stay silent.": "键入的请求不会朗读。",
  Always: "始终",
  "Aether says its reply with Windows’ own voice on {computer}. Nothing is sent or saved.":
    "Aether 使用 {computer} 上 Windows 自带的声音朗读回复。不会发送或保存任何内容。",
  "The rest is on screen.": "其余内容在屏幕上。",
  Reply: "回复",
  "Aether doesn’t look at or control {name}.": "Aether 不会查看或控制 {name}。",
  "This app is protected": "此应用受保护",
  "Aether did the first part, but can’t tell if it’s finished. Check the screen, then ask for the next step.":
    "Aether 已完成第一部分，但无法确定是否已全部完成。请查看屏幕，然后提出下一步。",
  "Your voice and screen go to {service} until you stop. This can cost money.":
    "在你停止之前，声音和屏幕会持续发送给 {service}。可能会产生费用。",
  "Encrypted on {computer}. Only ever sent to Google. On its free plan, Google may use what you send to improve its products.":
    "在{computer}上加密保存。只会发送给 Google。使用免费版时，Google 可能会用你发送的内容改进其产品。",
  "Stop what Aether is doing, then check for updates again to restart.":
    "请先停止 Aether 的操作，然后再次检查更新以重新启动。",
  "ChatGPT isn’t connected yet": "ChatGPT 尚未连接",
  "Nothing has changed. You can try again or choose another way.":
    "没有任何更改。你可以重试或选择其他方式。",
  "Sign in": "登录",
  "Choose another way": "选择其他方式",
  "Add the ChatGPT connector": "添加 ChatGPT 连接器",
  "A small helper from OpenAI": "OpenAI 提供的小助手程序",
  "Opens in your browser": "在浏览器中打开",
  "Pick the best model on your plan": "选择你套餐中最合适的模型",
  "Needs to see the screen and answer quickly": "需要能看屏幕并快速回答",
  "Connecting ChatGPT": "正在连接 ChatGPT",
  "Aether handles each of these for you.": "Aether 会替你完成每一步。",
  "{done} of {total} MB": "{done} / {total} MB",
  "{done} of {total} GB": "{done} / {total} GB",
  Added: "已添加",
  "ChatGPT is connected": "ChatGPT 已连接",
  "Aether picked {model}. You can change it in Settings.":
    "Aether 选择了 {model}。你可以在设置中更改。",
  "Enough memory": "内存充足",
  "Enough storage": "存储空间充足",
  "Good at questions and simple steps. ChatGPT does better at longer tasks.":
    "擅长回答问题和简单操作。较长的任务更适合 ChatGPT。",
  Download: "下载",
  "Private on {computer}": "在{computer}上保持私密",
  "Your screen and voice stay here. Works offline once downloaded.":
    "你的屏幕和声音不会离开这里。下载后可离线使用。",
  "Needs {size} GB": "需要 {size} GB",
  "Needs {size} GB free": "需要 {size} GB 可用空间",
  "Free {size} GB, then check again": "请腾出 {size} GB，然后重新检查",
  "{size} GB free": "可用 {size} GB",
  "Continue while it downloads": "下载时继续",
  Checking: "正在检查",
  "The download stopped. What’s here is kept. Check your internet connection, then carry on.":
    "下载已停止。已下载的部分会保留。请检查网络连接，然后继续。",
  "Check again": "重新检查",
  Resume: "继续下载",
  "This needs the Aether app for macOS or Windows. Connect Ollama or another server instead.":
    "这需要 macOS 或 Windows 版 Aether 应用。你可以改为连接 Ollama 或其他服务器。",
  "This model needs more memory than {computer} has. ChatGPT or an API key works well here.":
    "这个模型需要的内存超过了{computer}。使用 ChatGPT 或 API 密钥效果会很好。",
  "Paste a key": "粘贴密钥",
  "Checking…": "正在检查…",
  "Not accepted": "未被接受",
  "Encrypted on {computer}. Only ever sent to {service}, never to Aether.":
    "在{computer}上加密保存。只会发送给 {service}，绝不会发送给 Aether。",
  "Encrypted on {computer}. Only ever sent to the service it belongs to.":
    "在{computer}上加密保存。只会发送给它所属的服务。",
  "A few services use keys like this. Which one is yours from?":
    "有几个服务使用这种密钥。你的来自哪一个？",
  "Aether doesn’t recognize this key. It works with keys from":
    "Aether 无法识别这个密钥。它支持以下服务的密钥",
  "Works with keys from these. Choose one to get a key.":
    "支持以下服务的密钥。选择一个即可获取密钥。",
  "Paste your API key": "粘贴你的 API 密钥",
  "Aether works out who it’s from and suggests a model. You’ll find more in Settings.":
    "Aether 会识别它的来源并推荐模型。设置中还有更多选择。",
  "Server address": "服务器地址",
  "Key, only if your server needs one": "密钥（仅当服务器需要时）",
  Connect: "连接",
  "This address isn’t encrypted. Fine at home, but others on a shared network could see what’s sent.":
    "此地址未加密。在家使用没有问题，但在共享网络中，他人可能看到发送的内容。",
  "Your screen and requests go only to this address. Voice stays on {computer}.":
    "你的屏幕和请求只会发送到此地址。语音保留在{computer}上。",
  Testing: "正在测试",
  Connected: "已连接",
  "Can see your screen. Passed a quick test.":
    "能看到你的屏幕。已通过快速测试。",
  "Can’t see pictures, so it can’t help on screen.":
    "无法查看图片，因此不能协助屏幕操作。",
  "Not tested yet.": "尚未测试。",
  "No answer from this address.": "此地址没有响应。",
  "No answer": "没有响应",
  "Not connected": "未连接",
  "Nothing answered there. Check that the server is on, allows connections from other computers, and is on the same network.":
    "那里没有响应。请检查服务器是否已开启、是否允许其他电脑连接，以及是否在同一网络中。",
  "Anything that speaks the OpenAI API works, like Ollama, LM Studio or vLLM.":
    "任何支持 OpenAI API 的服务器都可以，例如 Ollama、LM Studio 或 vLLM。",
  "Off. Aether can explain and point, but can’t click.":
    "已关闭。Aether 可以讲解和指示，但无法点按。",
  "Off. Aether can’t find things on your screen.":
    "已关闭。Aether 无法在屏幕上查找内容。",
  "Continue for now": "暂时继续",
  "Open System Settings": "打开系统设置",
  "Choose a screen": "选择屏幕",
  "Open it from the tray": "从托盘打开",
  "Other apps already use the usual shortcuts. You can choose your own keys in Settings.":
    "常用的快捷键已被其他应用占用。你可以在设置中自选按键。",
  "Call it from anywhere": "随时随地唤出",
  "Press {keys} together.": "同时按下 {keys}。",
  "Try it for real": "实际试一试",
  "Follow the panel on your desktop.": "请按照桌面上的面板操作。",
  "Voice through {service}": "通过 {service} 使用语音",
  "Voice on {computer}": "语音在{computer}上处理",
  "Voice is off.": "语音已关闭。",
  "No AI yet.": "尚未选择 AI。",
  "Screen access": "屏幕权限",
  "Screen access is off.": "屏幕权限已关闭。",
  "Aether is ready": "Aether 已准备就绪",
  "Press {keys} whenever you need it. It’s also in your menu bar and Dock.":
    "需要时按 {keys}。它也在菜单栏和程序坞中。",
  "Press {keys} whenever you need it. It’s also in your tray and taskbar.":
    "需要时按 {keys}。它也在托盘和任务栏中。",
  "Open it from the tray whenever you need it.": "需要时从托盘打开。",
  "Start using Aether": "开始使用 Aether",
  "Voice couldn’t start. You can skip this and type, then try again later.":
    "无法启动语音。你可以跳过并打字，稍后再试。",
  "Heard {words}. Now try {phrase}.": "听到了{words}。现在试试{phrase}。",
  "It heard you": "它听到了",
  "That happened on {computer}. The sound was never saved or sent.":
    "这一切都在{computer}上完成。声音从未被保存或发送。",
  "There it is": "就是它",
  "Same keys to hide it. You can pick a different shortcut in Settings.":
    "按相同的键即可隐藏。你可以在设置中更换快捷键。",
  "No answer, so Aether stopped": "没有回应，Aether 已停止",
  Stopped: "已停止",
  "Aether waits 24 seconds, then cancels to be safe.":
    "Aether 会等待 24 秒，然后为安全起见取消。",
  "Everything is still as it was, in case you cancelled by accident.":
    "一切保持原样，如果你是误取消，可以重试。",
  Discard: "放弃",
  "Ask me again": "再问我一次",
  "Did that work?": "成功了吗？",
  "Aether clicked, but nothing on screen changed. It stopped so it doesn’t click twice.":
    "Aether 已点按，但屏幕没有变化。为避免重复点按，它已停止。",
  "Look again": "再看一次",
  "Getting Aether {version}": "正在下载 Aether {version}",
  "It restarts in a few seconds and keeps your settings.":
    "几秒内会重新启动，并保留你的设置。",
  Restart: "重新启动",
  "Setup isn’t finished": "设置尚未完成",
  "Some access is off": "部分权限未打开",
  "Moving the mouse": "正在移动鼠标",
  Clicking: "正在点按",
  Typing: "正在输入",
  "Pressing keys": "正在按键",
  Scrolling: "正在滚动",
  "Taking a screenshot": "正在截屏",
  Recording: "正在录制",
  Thinking: "正在思考",
  "Checking the result": "正在检查结果",
  "Connecting to ChatGPT": "正在连接到 ChatGPT",
  "There isn’t enough free space for the ChatGPT connector.":
    "可用空间不足，无法安装 ChatGPT 连接器。",
  "The ChatGPT connector didn’t arrive intact, so Aether threw it away. Try again.":
    "ChatGPT 连接器下载不完整，Aether 已将其删除。请重试。",
  "The ChatGPT connector couldn’t be downloaded. Check your internet connection.":
    "无法下载 ChatGPT 连接器。请检查网络连接。",
  "Turn on Voice first.": "请先打开语音。",
  "That setting couldn’t be changed.": "无法更改此设置。",
  "Aether couldn’t see the screen.": "Aether 无法看到屏幕。",
  "Aether can’t turn this language into text on this computer yet. Type instead, or choose another language.":
    "Aether 目前无法在这台电脑上将此语言转成文字。请改用打字，或选择其他语言。",
  "Your plan has no model that can see the screen yet.":
    "你的套餐中还没有能查看屏幕的模型。",
  "None of its models can see pictures. Load one that can, or type its name.":
    "它的模型都看不了图片。请加载一个能看图片的，或输入模型名称。",
  "Couldn’t reach {service}. Check your internet connection, then try again.":
    "无法连接到 {service}。请检查网络连接，然后重试。",
  "This key can’t use that model. Choose another one.":
    "此密钥无法使用该模型。请选择其他模型。",
  "This server needs a key, or didn’t accept the one you entered.":
    "此服务器需要密钥，或未接受你输入的密钥。",
  "This server didn’t list any models. Load one, or type its name.":
    "这台服务器没有列出任何模型。请加载一个，或输入模型名称。",
  "Model name, if it isn’t listed": "没有列出时，输入模型名称",
  "The server didn’t accept “{name}”. Check the name.":
    "服务器不接受“{name}”。请检查名称。",
  "“{name}” didn’t give a usable answer. Check the name, or try another model.":
    "“{name}”没有给出可用的回答。请检查名称，或换一个模型。",
  "That model name can’t be used.": "这个模型名称不能使用。",
  "It answers, but may not see pictures.": "它能回应，但可能看不了图片。",
  "Sees your screen well, and answers quickly.": "能很好地查看屏幕，回答迅速。",
  "Sees your screen well. Billed separately from ChatGPT.":
    "能很好地查看屏幕。与 ChatGPT 分开计费。",
  "Better at long tasks. Costs more.": "更擅长长任务。费用更高。",
  "Hears you directly, so your voice goes to OpenAI.":
    "直接聆听，因此你的声音会发送给 OpenAI。",
  "Follows along live. Your voice and screen go to Google.":
    "实时跟进。你的声音和屏幕会发送给 Google。",
  "The earlier version. Also hears you directly.":
    "较早的版本。同样会直接聆听。",
  "Your voice stays on this computer.": "你的声音保留在这台电脑上。",
  "Anthropic’s small, quick model.": "Anthropic 的小型快速模型。",
  "Google’s quick model.": "Google 的快速模型。",
  "Your voice and screen go to OpenRouter and Google.":
    "你的声音和屏幕会发送给 OpenRouter 和 Google。",
  "Quick, and sees your screen well.": "速度快，能很好地查看屏幕。",
  "Better at long tasks. Uses more of your plan.":
    "更擅长长任务。会消耗更多套餐用量。",
  "The most capable. Uses the most of your plan.":
    "能力最强。消耗的套餐用量最多。",
  "Your server": "你的服务器",
  "On-device AI": "本机 AI",
  "Use another AI": "使用其他 AI",
  "Aether can’t hear you": "Aether 听不到你",
  "Check that the microphone is on and that Aether may use it. You can still type.":
    "请检查麦克风是否已打开，以及 Aether 是否可以使用它。你仍可以打字。",
  "Aether isn’t allowed to click": "Aether 没有点按权限",
  "Turn on “Click and type” and Aether will finish this for you.":
    "打开“点按和输入”，Aether 就会替你完成。",
  "Windows protects this window": "Windows 保护了此窗口",
  "It’s running as administrator, so Aether can’t click here. You can do this step, then carry on.":
    "它以管理员身份运行，因此 Aether 无法在此点按。你可以自己完成这一步，然后继续。",
  "ChatGPT needs you to sign in": "ChatGPT 需要你登录",
  "Sign in to carry on. Your settings are still here.":
    "登录后即可继续。你的设置仍在。",
  "You’ve reached your {service} limit": "你已达到 {service} 的使用上限",
  "It comes back when your plan resets. Quick commands still work.":
    "套餐重置后即可恢复。快捷指令仍然可用。",
  "Check your credit with {service}, or try again soon. Quick commands still work.":
    "请检查你在 {service} 的余额，或稍后重试。快捷指令仍然可用。",
  "{service} didn’t accept your key": "{service} 未接受你的密钥",
  "It may have been deleted or replaced. Paste a new one to carry on.":
    "它可能已被删除或替换。请粘贴新密钥以继续。",
  "Paste a new key": "粘贴新密钥",
  "Can’t reach {service}": "无法连接 {service}",
  "Check your internet connection. Quick commands like “Scroll down” still work.":
    "请检查网络连接。“向下滚动”等快捷指令仍然可用。",
  "Your server isn’t answering": "你的服务器没有响应",
  "Check that {service} is open on {computer}.":
    "请检查 {service} 是否已在{computer}上打开。",
  "Check that it’s on and on the same network as {computer}.":
    "请检查它是否已开启，并与{computer}在同一网络中。",
  "The model isn’t here yet": "模型尚未就绪",
  "The download needs to finish first. Quick commands already work.":
    "需要先完成下载。快捷指令已可使用。",
  "Open the download": "查看下载",
  "The model on {computer} stopped": "{computer}上的模型已停止",
  "Closing other large apps can help. Quick commands still work.":
    "关闭其他大型应用可能有帮助。快捷指令仍然可用。",
  "Not sent": "未发送",
  "Not paid": "未付款",
  "Nothing deleted": "未删除任何内容",
  "Nothing moved": "未移动任何内容",
  "Not recorded": "未录制",
  "Not run": "未运行",
  "“Turn on dark mode”": "“打开深色模式”",
  "Turn on dark mode": "打开深色模式",
  "Dark mode is on": "深色模式已打开",
  "Changes a setting without the hunt.": "无需到处找设置。",
  "“Where do I turn on captions?”": "“在哪里打开字幕？”",
  "Points to it on your screen.": "在屏幕上为你指出来。",
  "“Where did I go over budget?”": "“我哪里超预算了？”",
  "Where did I go over budget?": "我哪里超预算了？",
  "Groceries and eating out": "食品杂货和外出就餐",
  "Reads the sheet in front of you and explains it.":
    "读取眼前的表格并为你讲解。",
  "“Put my screenshots in a folder”": "“把我的截图放进文件夹”",
  "Put my screenshots in a folder": "把我的截图放进文件夹",
  "Moved 9 screenshots": "已移动 9 张截图",
  "Tidies up, and checks before it moves anything.":
    "帮你整理，移动前会先确认。",
  "“Fill in this form from the PDF”": "“根据 PDF 填写这个表单”",
  "Copies details from one window to another.":
    "把信息从一个窗口复制到另一个。",
  "“What does this error mean?”": "“这个错误是什么意思？”",
  "Tells you in plain words, and what to do next.":
    "用简单的话解释，并告诉你下一步。",
  "You’re in control": "一切由你掌控",
  "Say or press Stop at any time to end what Aether is doing.":
    "随时说“停止”或按停止，即可结束 Aether 的操作。",
  "Some access is still off": "部分权限仍未打开",
  "You can turn it on now, or carry on and do it later.":
    "你可以现在打开，也可以继续，稍后再设置。",
  "Let Aether help on screen": "让 Aether 在屏幕上协助你",
  "macOS asks you to allow two things. Drag Aether into each list and you’re done.":
    "macOS 需要你允许两项权限。将 Aether 拖入每个列表即可。",
  "Your desktop asks once. Pick a screen, turn on remote interaction, then press Share.":
    "桌面只会询问一次。选择屏幕，打开远程交互，然后按“共享”。",
  "This one happens on your real computer, and it’s easy to undo.":
    "这会在你的电脑上真实执行，也很容易撤销。",
  "Ask to switch it back whenever you like.": "随时可以让它切换回来。",
  "How do I make text bigger?": "怎么把文字放大？",
  "Ask how, and it shows you where to click.": "问它怎么做，它会告诉你点哪里。",
  "Click it yourself, or ask Aether to do it.":
    "你可以自己点按，或让 Aether 来做。",
  "Before it moves, sends or buys anything, it checks with you.":
    "在移动、发送或购买任何内容之前，它会先询问你。",
  "That’s all it takes": "就这么简单",
  "Aether always asks before a step like that.":
    "执行这类步骤前，Aether 总会先询问。",
  "Menu bar": "菜单栏",
  Dock: "程序坞",
  Tray: "托盘",
  Taskbar: "任务栏",
  "Any page": "任意页面",
  "Any app": "任意应用",
  "Any keys": "任意按键",
  "Where you’re typing": "你正在输入的位置",
  "Then “Click 6”": "然后说“Click 6”",
  "To the clipboard": "复制到剪贴板",
  "Seconds of video": "秒视频",
  "The local model isn’t part of this version of Aether.":
    "此版本的 Aether 不包含本地模型。",
  "I couldn’t locate that control.": "找不到该控件。",
  "Ask a follow-up…": "继续提问…",
  Send: "发送",
  "That didn’t work": "没有成功",
  "Recording, {now} of {total}": "正在录制，{now} / {total}",
  "Click the window to watch": "点击要观察的窗口",
  "Recording {app}, {now} of {total}": "正在录制 {app}，{now} / {total}",
  "Recording paused": "录制已暂停",
  "Recording paused while {name} is in front": "{name} 在前台时暂停录制",
  "Recording paused for a Windows prompt": "因 Windows 提示而暂停录制",
  "Recording paused in a password field": "在密码框中暂停录制",
  "Recording stopped. Nothing was saved.": "录制已停止。没有保存任何内容。",
  "Recording stopped at the time limit. Nothing was saved.":
    "已到时间上限，录制已停止。没有保存任何内容。",
  "Recording what you do works on Windows only.":
    "录制你的操作只适用于 Windows。",
  "Finish or stop the current task first.": "请先完成或停止当前任务。",
  "Aether doesn’t record {name}.": "Aether 不会录制 {name}。",
  "No window was chosen. Nothing was recorded.":
    "没有选择窗口。没有录制任何内容。",
  "Recording isn’t available right now.": "现在无法录制。",
  Answering: "正在回答",
  "Press + below the list, then choose Aether. Finder shows where it is.":
    "点按列表下方的 +，然后选择 Aether。访达会显示它的位置。",
  "Drag Aether into the list": "将 Aether 拖到列表中",
  "This turns on “Click and type”. Your Mac may ask for Touch ID.":
    "这会打开“点按和输入”。Mac 可能会要求使用触控 ID。",
  "This turns on “See your screen”. If your Mac offers “Quit & Reopen”, choose it.":
    "这会打开“查看屏幕”。如果 Mac 显示“退出并重新打开”，请选择它。",
  "Not now": "暂时不要",
  "Add Aether to the list": "将 Aether 添加到列表",
  "Paused. You took over.": "已暂停。你接管了操作。",
  Paused: "已暂停",
  "Carry on": "继续",
  "You can keep working.": "你可以继续工作。",
  "Aether asks again": "Aether 会重新询问",
  "Aether asks less now": "Aether 现在会少问一些",
  "It checks with you only when it matters, like before paying or deleting. You can go back to approving every step.":
    "只在重要操作前询问你，例如付款或删除。你可以改回逐步批准。",
  "You switched AI, so it checks with you before anything that matters.":
    "你更换了 AI，因此在执行重要操作前会先询问你。",
  Change: "更改",
  Ready: "就绪",
  "Finish setup": "完成设置",
  "Turn on microphone": "打开麦克风",
  "Turn on access": "打开权限",
  "Updates are off": "更新已关闭",
  "Aether doesn’t check for updates yet. It will once it has its own releases.":
    "Aether 目前还不检查更新。有了自己的版本发布后才会检查。",
  "Stopped.": "已停止。",
  "Stopped. Press Esc again to hide.": "已停止。再按一次 Esc 可隐藏。",
  "Opening {name}": "正在打开 {name}",
  "Saved to Movies": "已存储到“影片”文件夹",
  "Saved to Videos": "已保存到“视频”文件夹",
  "Didn’t catch that. Try again?": "没有听清。再说一次？",
  "Connecting to {service}": "正在连接 {service}",
  "Voice couldn’t start": "无法启动语音",
  "Type instead": "改用键盘输入",
  "Try again": "重试",
  "Looking at your screen": "正在查看你的屏幕",
  "Couldn’t find that on your screen.": "在屏幕上找不到它。",
  "Ask Aether": "询问 Aether",
  "Stop listening": "停止聆听",
  "Settings…": "设置…",
  "Check for updates": "检查更新",
  "this Mac": "这台 Mac",
  "this PC": "这台电脑",
  "this computer": "这台电脑",
  Automatic: "自动",
  "Turned off by whoever manages this computer": "已被这台电脑的管理员关闭",
  Help: "帮助",
  "Turn on": "打开",
  On: "已打开",
  Off: "已关闭",
  "To hear you": "用于听你说话",
  "Click and type": "点按和输入",
  "Only when you ask for something": "仅在你提出请求时",
  "See your screen": "查看屏幕",
  "To find the right button": "用于找到正确的按钮",
  "To find the right button, and to check its work":
    "用于找到正确的按钮并检查结果",
  "Not set up yet": "尚未设置",
  "Signed in": "已登录",
  "On {computer}": "在{computer}上运行",
  "Key from {variable}": "使用 {variable} 中的密钥",
  "Key saved on {computer}": "密钥已保存在{computer}上",
  "Your AI": "你的 AI",
  Voice: "语音",
  "Heard by {service}": "由 {service} 聆听",
  "Turned into text on {computer}": "在{computer}上转成文字",
  "Ask before": "操作前询问",
  Access: "权限",
  "Something is off": "有项目未打开",
  "Everything is on": "全部已打开",
  Shortcut: "快捷键",
  "Not set": "未设置",
  "Push to talk": "按键通话",
  "Another app already uses these keys. Pick another.":
    "其他应用已在使用这些键。请选择其他键。",
  "Press to start talking and press again to send. On the bar, hold the microphone button and let go to send.":
    "按一下开始说话，再按一下发送。在栏上按住麦克风按钮，松开即发送。",
  "The shortcut that opens Aether": "打开 Aether 的快捷键",
  "The emergency stop": "紧急停止",
  "Show Aether in": "Aether 显示在",
  Both: "两者",
  "Open at login": "登录时打开",
  More: "更多",
  "Version {version}": "版本 {version}",
  "The one you chose": "你选择的模型",
  Switch: "切换",
  "Switch AI": "切换 AI",
  Suggested: "推荐",
  "More models": "更多模型",
  Speed: "速度",
  "Fast uses more of your plan": "“快速”会消耗更多套餐用量",
  Normal: "标准",
  Fast: "快速",
  "Live conversation": "实时对话",
  "Your voice and screen go to {service} while you talk":
    "说话时，你的声音和屏幕会发送给 {service}",
  "Follows along as you talk. Costs more.": "在你说话时实时跟进。费用更高。",
  "Search models": "搜索模型",
  "Nothing found. Only models that can see are listed.":
    "未找到。仅列出能看图的模型。",
  "Uses the plan you already have": "使用你已有的套餐",
  "Private and free. One 3.3 GB download.": "私密且免费。只需下载一次 3.3 GB。",
  "API key": "API 密钥",
  "OpenAI, Google, OpenRouter, Vercel and more":
    "OpenAI、Google、OpenRouter、Vercel 等",
  "OpenAI, Google, OpenRouter, Vercel and more.":
    "支持 OpenAI、Google、OpenRouter、Vercel 等。",
  "Your own server": "你自己的服务器",
  "On your network or online": "在你的网络中或在线",
  "Your current AI stays connected until the new one works.":
    "新 AI 可用之前，当前的 AI 会保持连接。",
  "Say it instead of typing": "用说话代替打字",
  "You can still type": "你仍可以打字",
  "Start listening when Aether opens": "打开 Aether 时开始聆听",
  "{service} hears you directly while you talk.":
    "说话时，{service} 会直接听到你的声音。",
  "Turn speech into text on {computer}": "在{computer}上把语音转成文字",
  "The sound is never saved or sent": "声音绝不会被保存或发送",
  "Off. ChatGPT hears you directly.": "已关闭。ChatGPT 会直接听到你的声音。",
  "This ChatGPT model can’t hear you. Open Settings → Voice and turn speech into text on this computer.":
    "这个 ChatGPT 模型听不到声音。请打开“设置 → 语音”，选择在这台电脑上把语音转成文字。",
  "Speech is turned into text on {computer}. The sound is never saved or sent.":
    "语音在{computer}上转成文字。声音绝不会被保存或发送。",
  "Search {count} languages": "搜索 {count} 种语言",
  "Search languages": "搜索语言",
  "Switches as you do": "随你使用的语言切换",
  "Typing only": "仅支持打字",
  "No language with that name.": "没有这个名称的语言。",
  "Moving, sending, buying, deleting or recording.":
    "移动、发送、购买、删除或录制时。",
  "Moving, sending, buying, deleting": "移动、发送、购买、删除",
  "Every click and keystroke": "每次点按和按键",
  "Slower. You approve each step.": "较慢。每一步都由你批准。",
  Never: "从不",
  "Never asks": "从不询问",
  "Aether acts without checking with you.": "Aether 会直接操作，不再询问。",
  "A wrong click could send, buy or delete something. Stop still works at any time.":
    "误点可能会发送、购买或删除内容。你仍可随时停止。",
  "You can always say or press Stop.": "你随时可以说“停止”或按停止。",
  "The test stays on {computer}.": "测试只在{computer}上进行。",
  "Test everything": "全部测试",
  "Testing…": "正在测试…",
  "Tested just now. Everything works.": "刚刚测试过。一切正常。",
  "Your desktop doesn’t let apps set this. Add a shortcut in its keyboard settings that opens Aether.":
    "你的桌面不允许应用设置快捷键。请在键盘设置中添加打开 Aether 的快捷键。",
  "Opens and hides Aether from any app.": "在任何应用中打开或隐藏 Aether。",
  "What you can say": "你可以说什么",
  "Quick commands that skip your AI": "无需 AI 的快捷指令",
  Instructions: "指令",
  "How Aether should work with you": "Aether 应如何配合你",
  "Pause when I move the mouse": "移动鼠标时暂停",
  Easily: "灵敏",
  Less: "迟缓",
  "Slower mouse": "放慢鼠标",
  "So you can follow along": "方便你看清操作",
  "Share button names": "共享按钮名称",
  "Helps your AI find things. Names can include private text.":
    "帮助 AI 找到内容。名称可能包含私人文字。",
  Updates: "更新",
  "Set up again": "重新设置",
  "These happen right away, without your AI.": "这些会立即执行，无需 AI。",
  "For example: use metric units, and keep emails short.":
    "例如：使用公制单位，邮件尽量简短。",
  "Sent to {service} with your requests. Don’t put passwords here.":
    "会随你的请求发送给 {service}。请勿填写密码。",
  Save: "保存",
  "Check every day": "每天检查",
  "Aether keeps itself up to date": "Aether 会自动保持最新",
  "Once a day, it gets new versions from GitHub and installs them when you quit. GitHub sees your internet address, but nothing you say or do.":
    "每天从 GitHub 获取一次新版本，并在你退出时安装。GitHub 能看到你的网络地址，但看不到你说了什么或做了什么。",
  "This copy can’t update itself. Download the new one.":
    "这个副本无法自行更新。请下载新版本。",
  "Update automatically": "自动更新",
  "Restart to update": "重新启动以更新",
  "Aether checks for updates": "Aether 会检查更新",
  "Once a day, it asks GitHub if there’s a new version. GitHub sees your internet address, but nothing you say or do.":
    "每天向 GitHub 询问一次是否有新版本。GitHub 能看到你的网络地址，但看不到你说了什么或做了什么。",
  "Keep on": "保持开启",
  "Turn off": "关闭",
  "Check now": "立即检查",
  "switching keyboards": "切换输入法",
  "Hold Control, Option or Command and press another key with it.":
    "按住 Control、Option 或 Command，再按另一个键。",
  "{app} already uses this one. Pick another.":
    "{app}已在使用这个快捷键。请换一个。",
  "Another app already uses this one. Pick another.":
    "其他应用已在使用这个快捷键。请换一个。",
  "Keep {keys}": "保留 {keys}",
  "Press the keys you want": "按下你想用的按键",
  "Use Control, Option or Command with another key.":
    "将 Control、Option 或 Command 与另一个键组合使用。",
  "Use Ctrl or Alt with another key.": "将 Ctrl 或 Alt 与另一个键组合使用。",
  Back: "返回",
  "Step {now} of {total}": "第 {now} 步，共 {total} 步",
  "Your computer, by voice": "用声音操作电脑",
  "Say what you want, or type it. Aether sees your screen and does the clicking.":
    "说出或输入你的需求。Aether 会查看屏幕并替你点按。",
  "Set up Aether": "设置 Aether",
  "Voice needs one more step": "语音还需要一步",
  "The built-in voice isn’t in the Linux app yet. You can add it with a short guide, or type for now.":
    "Linux 应用尚未内置语音。你可以按简短指南添加，或者先用打字。",
  "Open the guide": "打开指南",
  "Type for now": "先用打字",
  "The microphone is off": "麦克风已关闭",
  "Microphone is off": "麦克风已关闭",
  "Wrong button? Easy to fix. macOS only asks once, so the switch is now in System Settings. Aether takes you straight to it.":
    "按错了？很容易解决。macOS 只询问一次，开关现在在“系统设置”中。Aether 会直接带你过去。",
  "Windows keeps the switch in Settings. Aether takes you straight to it.":
    "Windows 的开关在“设置”中。Aether 会直接带你过去。",
  "Let Aether hear you": "让 Aether 听到你",
  "Press the button, then choose Allow when your Mac asks. Your speech turns into text right on this Mac.":
    "按下按钮，当 Mac 询问时选择“允许”。你的语音会直接在这台 Mac 上转成文字。",
  "Press the button and start talking. Your speech turns into text right on this computer.":
    "按下按钮并开始说话。你的语音会直接在这台电脑上转成文字。",
  "Continue without voice": "不使用语音继续",
  "Open Microphone Settings": "打开麦克风设置",
  "Things you can say": "你可以这样说",
  "Say {phrase}": "说{phrase}",
  "Type {phrase}": "输入{phrase}",
  "Go ahead. It’s listening.": "请说吧，它正在听。",
  Skip: "跳过",
  "Nothing yet. Check that the right microphone is selected, or skip this.":
    "还没有听到声音。请检查是否选择了正确的麦克风，或跳过此步。",
  "Choose your AI": "选择你的 AI",
  "It reads your screen and works out the steps. You can switch any time.":
    "它会读取屏幕并规划步骤。你可以随时更换。",
  "Use ChatGPT": "使用 ChatGPT",
  "Sign in with the account you have. Requests count toward your plan.":
    "使用你现有的账户登录。请求会计入你的套餐。",
  "Best for most people": "适合大多数人",
  "Keep it on {computer}": "保留在{computer}上",
  "Use an API key": "使用 API 密钥",
  "Connect your own server": "连接你自己的服务器",
  "On your network or online, if it’s OpenAI compatible.":
    "只要兼容 OpenAI，本地网络或在线均可。",
  "Keep {service}": "继续使用 {service}",
  "Decide later": "稍后决定",
  "Only when it matters": "仅在重要时",
  "Click “{name}”?": "点按“{name}”？",
  "Double-click “{name}”?": "双击“{name}”？",
  "Right-click “{name}”?": "右键点按“{name}”？",
  "Aether will press {keys} in {app}.": "Aether 将在 {app} 中按下 {keys}。",
  "Aether will press {keys}.": "Aether 将按下 {keys}。",
  "Aether will click “{name}” in {app}.": "Aether 将在 {app} 中点按“{name}”。",
  "Aether will click “{name}”.": "Aether 将点按“{name}”。",
  "Aether can’t read what this button does. Check the picture first.":
    "Aether 无法识别这个按钮的作用。请先查看图片。",
  "Pay for this?": "要付款吗？",
  "Don’t pay": "不付款",
  "Delete this?": "要删除吗？",
  "Keep it": "保留",
  "Send this?": "要发送吗？",
  "Don’t send": "不发送",
  "Run this command?": "要运行此指令吗？",
  "Don’t run": "不运行",
  "Move or rename this?": "要移动或重命名吗？",
  "Record your screen for {seconds} seconds?": "要录制屏幕 {seconds} 秒吗？",
  "Video only, no sound. It saves to your Movies folder.":
    "仅录制画面，没有声音。视频会保存到“影片”文件夹。",
  "Video only, no sound. It saves to your Videos folder.":
    "仅录制画面，没有声音。视频会保存到“视频”文件夹。",
  "Copy a picture of your screen?": "要复制屏幕截图吗？",
  "It replaces what’s on your clipboard.": "它会替换剪贴板中的内容。",
  "Type this?": "要输入吗？",
  "Press {keys}?": "按下 {keys}？",
  "In {app}.": "在 {app} 中。",
  "This can give access or accept terms.": "这可能会授予权限或接受条款。",
  "Click here?": "点按这里？",
  Allow: "允许",
  "Click Allow or press {keys}. Voice can’t approve this.":
    "点按“允许”或按下 {keys}。此操作无法用语音批准。",
  "Click Allow to continue. Voice can’t approve this.":
    "点按“允许”以继续。此操作无法用语音批准。",
  "Say “Allow” or “{no}”": "说“允许”或“{no}”",
  "{keys} allows. Esc cancels.": "按 {keys} 允许，按 Esc 取消。",
  "Waiting for you": "等待你的回应",
  "Scroll to the end first": "请先滚动到末尾",
  "Starting voice…": "正在启动语音识别…",

  "Part of Aether’s voice is missing. Install Aether again to use it. You can still type.":
    "Aether 的语音识别组件不完整。要使用语音，请重新安装 Aether。仍可输入文字。",
  "Voice couldn’t start. Try again, or reopen Aether. You can still type.":
    "无法启动语音识别。请重试或重新打开 Aether。仍可输入文字。",
  "Voice stopped unexpectedly. Try again.": "语音识别意外停止。请重试。",
  "Choose TrustedRouter for this key.": "要使用此密钥，请选择 TrustedRouter。",

  "Try scroll, screenshot, open or label.":
    "请使用 scroll、screenshot、open 或 label。",
  "That isn’t available on this computer yet.":
    "这台电脑暂时还不能使用此功能。",
  "Paused · The target changed. Ask again.":
    "已暂停 · 目标已改变，请重新发出指令。",

  "Focus a window before opening Aether.": "打开 Aether 前，请先选中目标窗口。",

  "Use one active display on niri or Sway.":
    "在 niri 或 Sway 中，请只启用一台显示器。",
  "Check your niri or Sway session.": "请检查 niri 或 Sway 会话。",
  "Cannot read the Wayland session.": "无法读取 Wayland 会话。",

  "Display changed. Ask again.": "显示设置已更改。请重新发出指令。",
  "Pointer outside the display Aether is working on.":
    "指针不在 Aether 正在使用的显示器上。",
  Marked: "已标记",
  "Say or type “click 1” or “hide numbers”.":
    "请说出或输入“click 1”或“hide numbers”。",
  "Numbers hidden.": "已隐藏编号。",
  "No matching number. Try “show numbers”.":
    "找不到匹配的编号。请尝试“show numbers”。",
  "No supported controls found in the active window.":
    "当前窗口中没有找到支持的控件。",
  "Stop live sharing before showing numbers.": "请先停止实时共享，再显示编号。",

  Language: "语言",

  "OpenAI-compatible API": "兼容 OpenAI 的 API",

  "These steps came back as text and didn’t run. Choose a model that supports native tool calls.":
    "模型以文本形式返回了这些步骤，因此未执行。请选择原生支持工具调用的模型。",

  "Allow Accessibility to click and type.":
    "请授予“辅助功能”权限，以便点击和输入。",
  "Standard apps only. Windows protects elevated windows.":
    "Windows 会保护管理员窗口，仅可控制普通应用。",

  "Hyprland tools found. Use one display.":
    "已找到 Hyprland 工具。请仅使用一台显示器。",
  "X11 input via xdotool.": "通过 xdotool 在 X11 中输入。",
  "Install grim to capture your display.": "请安装 grim 以截取屏幕画面。",
  "Drag to move Aether": "拖动以移动 Aether",
  "Ask Aether…": "问问 Aether…",
  Command: "指令",
  Settings: "设置",
  Close: "关闭",
  Stop: "停止",

  Model: "模型",

  Microphone: "麦克风",

  Continue: "继续",

  "Start listening": "开始聆听",

  Cancel: "取消",

  "whisper-server at {url} timed out. Wait for the model to load, then refresh.":
    "本机 whisper-server（{url}）响应超时。请等待模型加载完成后再刷新。",
  "Cannot reach whisper-server at {url}. Start it on this computer. You can still type.":
    "无法连接本机的 whisper-server（{url}）。请先在这台电脑上启动服务。仍可输入文字。",
  "The service at {url} did not report ready. Check the whisper-server port and model.":
    "本机服务（{url}）未报告就绪状态。请检查 whisper-server 的端口和模型。",

  "Choose a model first.": "请先选择模型。",

  Listening: "正在聆听",
  Working: "正在处理",

  "Quit Aether": "退出 Aether",
  "Aether · Sharing screen and microphone": "Aether · 正在共享屏幕和麦克风",
  "Aether · Listening": "Aether · 正在聆听",
  "Aether · Working": "Aether · 正在处理",
  "Listening…": "正在聆听…",

  "Whisper didn’t recognize a command. Try again or type it.":
    "Whisper 未能识别指令。请再说一次或输入指令。",
  Done: "已完成",
  "Screenshot copied": "已复制截图",
  "Connecting to ChatGPT…": "正在连接 ChatGPT…",

  "The Gemini Live connection was refused. Check your network or proxy settings.":
    "连接 Gemini Live 的请求被拒绝。请检查网络或代理设置。",
  "Could not reach Gemini Live. Check your network or proxy settings.":
    "无法连接到 Gemini Live。请检查网络或代理设置。",
  "Could not verify the Gemini Live server certificate. Check your device clock or contact your network administrator.":
    "无法验证 Gemini Live 服务器证书。请检查设备的日期和时间，或联系网络管理员。",
  "Gemini Live connection failed. Try again.":
    "连接 Gemini Live 失败。请重试。",
  "{provider} timed out. Try again.": "{provider} 响应超时。请重试。",
  "The response from {provider} ended early. Check your connection.":
    "{provider} 的回复中断了。请检查网络连接。",
  "Could not resolve {provider}. Check your network and DNS.":
    "无法解析 {provider} 的服务器地址。请检查网络和 DNS。",
  "The {provider} connection was refused. Check your network or proxy settings.":
    "连接 {provider} 的请求被拒绝。请检查网络或代理设置。",
  "Could not reach {provider}. Check your network or proxy settings.":
    "无法连接到 {provider}。请检查网络或代理设置。",
  "Could not verify the {provider} server certificate. Check your device clock or contact your network administrator.":
    "无法验证 {provider} 服务器证书。请检查设备的日期和时间，或联系网络管理员。",
  "{provider} request failed. Check your network and API key.":
    "{provider} 请求失败。请检查网络和 API 密钥。",
  "OpenAI Realtime connection timed out. Try again.":
    "连接 OpenAI Realtime 超时。请重试。",
  "Could not resolve OpenAI Realtime. Check your network and DNS.":
    "无法解析 OpenAI Realtime 的服务器地址。请检查网络和 DNS。",
  "Could not reach OpenAI Realtime. Check your network or proxy settings.":
    "无法连接到 OpenAI Realtime。请检查网络或代理设置。",
  "Could not verify the OpenAI Realtime server certificate. Check your device clock or contact your network administrator.":
    "无法验证 OpenAI Realtime 服务器证书。请检查设备的日期和时间，或联系网络管理员。",
  "OpenAI Realtime connection failed. Try again.":
    "连接 OpenAI Realtime 失败。请重试。",
  "OpenAI Realtime is temporarily unavailable. Try again shortly.":
    "OpenAI Realtime 暂时不可用。请稍后重试。",
  "Check your OpenAI API key.": "请检查你的 OpenAI API 密钥。",
  "Check your OpenAI API key and access to this Realtime model.":
    "请检查你的 OpenAI API 密钥以及对此 Realtime 模型的访问权限。",
  "OpenAI rate limit or quota reached. Check your usage and try again.":
    "已达到 OpenAI 的速率限制或额度上限。请检查用量后重试。",
  "OpenAI Realtime refused the connection.": "OpenAI Realtime 拒绝了连接。",

  "Enter a base URL like https://gateway.example.com/v1 without credentials, a query or a fragment.":
    "请输入类似 https://gateway.example.com/v1 的基础 URL，不要包含凭据、查询参数或片段。",

  "Enter the base URL without repeated /chat/completions paths.":
    "请输入基础 URL，避免重复添加 /chat/completions 路径。",
  "Install a local vision model in Ollama.": "请在 Ollama 中安装本地视觉模型。",
  "Start Ollama to list installed models.":
    "请启动 Ollama 以查看已安装的模型。",
  "This Studio model can’t see the screen. For Qwen4, choose 10 GB Memory Saver or turn it off.":
    "此 Studio 模型无法查看屏幕。使用 Qwen4 时，请将 Memory Saver 设为 10 GB 或将其关闭。",
  "Looking…": "正在查找…",

  "Paused · You took control": "已暂停 · 你已接管操作",

  Later: "稍后",
  OK: "确定",
  "Checking for updates…": "正在检查更新…",
  "Aether is up to date": "Aether 已是最新版本",
  "You’re running {version}. No newer compatible download is available.":
    "当前版本为 {version}，没有可用的兼容更新。",
  "Aether {version} is available": "Aether {version} 已发布",
  "Current version {version}. Download the update now? You’ll choose when to restart.":
    "当前版本为 {version}。现在下载更新吗？你可以自行选择重启时间。",
  "Current version {version}. Open the release page to update this installation manually.":
    "当前版本为 {version}。请打开发行页面手动更新。",
  "Download update": "下载更新",
  "View release": "查看版本",
  "Update downloaded": "更新已下载",

  "Aether {version} is ready": "Aether {version} 已准备就绪",

  "A session is active": "会话正在进行中",
  "Stop the session before restarting.": "请先停止会话，再重启。",
  "Couldn’t complete the update": "无法完成更新",
  "Check your connection or download a release from GitHub.":
    "请检查网络连接，或从 GitHub 下载发布版本。",
  "View releases": "查看所有版本",

  "Unknown connection.": "未知的连接方式。",
  "Use a locally installed model.": "请使用本机已安装的模型。",
  "Select a supported Gemini Live model.": "请选择受支持的 Gemini Live 模型。",
  "The environment key is active.": "正在使用环境变量中的密钥。",
  "Choose Vercel AI Gateway for this key.":
    "要使用此密钥，请选择 Vercel AI Gateway。",

  "Use a Vercel AI Gateway API key.": "请使用 Vercel AI Gateway 的 API 密钥。",
  "Choose OpenRouter for this key.": "要使用此密钥，请选择 OpenRouter。",
  "Use an OpenRouter key beginning with sk-or-.":
    "请使用以 sk-or- 开头的 OpenRouter 密钥。",
  "Use a Gemini API key from Google AI Studio.":
    "请使用在 Google AI Studio 获取的 Gemini API 密钥。",

  "Unlock the system key store or set both OPENSKY_CUSTOM_BASE_URL and OPENSKY_CUSTOM_API_KEY.":
    "请解锁系统密钥库，或同时设置 OPENSKY_CUSTOM_BASE_URL 和 OPENSKY_CUSTOM_API_KEY。",
  "Unexpected sign-in location.": "登录地址异常。",
  "Sign-in timed out. Try again.": "登录超时，请重试。",
  "Sign-in was cancelled.": "登录已取消。",
  "Sign-in cancelled.": "登录已取消。",
  "Microphone access is restricted by this Mac’s policy.":
    "这台 Mac 的策略限制了麦克风访问。",
  "Turn on Aether in System Settings → Privacy & Security → Microphone. Then quit and reopen Aether.":
    "请在“系统设置 → 隐私与安全性 → 麦克风”中启用 Aether，然后退出并重新打开 Aether。",

  "Choose a connection in Settings and save before sharing your screen.":
    "请先在设置中选择连接方式并保存，再共享屏幕。",

  "Local Whisper took more than {seconds} seconds. Try a shorter command or a smaller Whisper model.":
    "本地 Whisper 超过 {seconds} 秒未完成识别。请缩短指令或换用更小的 Whisper 模型。",
  "The local model took more than {seconds} seconds to reply. Try a smaller model or a shorter request.":
    "本地模型超过 {seconds} 秒未回复。请换用更小的模型或缩短请求。",
  "No stop shortcut": "没有停止快捷键",
  "Every stop shortcut Aether tried is in use. Esc and the Stop button still work.":
    "Aether 尝试的停止快捷键都已被占用。Esc 和“停止”按钮仍然可用。",
  "Stop shortcut changed": "停止快捷键已更改",
  "{wanted} is in use, so {keys} stops Aether from any app now. Esc and the Stop button still work.":
    "{wanted} 已被占用，现在在任何应用中按 {keys} 都能停止 Aether。Esc 和“停止”按钮仍然可用。",
  "Claude Code is signed in another way, not with your Claude subscription, so Aether didn’t use it.":
    "Claude Code 是用其他方式登录的，不是你的 Claude 订阅，因此 Aether 没有使用它。",
  "Claude Code isn’t installed on this computer. Install it, then choose Claude again. Quick commands still work.":
    "这台电脑上没有安装 Claude Code。安装后再选择 Claude。快捷指令仍然可用。",
  "Claude Code isn’t signed in. Connect Claude in Settings. Quick commands still work.":
    "Claude Code 尚未登录。请在设置中连接 Claude。快捷指令仍然可用。",
  "Claude Code started in a way Aether doesn’t allow, so Aether stopped it.":
    "Claude Code 以 Aether 不允许的方式启动，因此 Aether 已将其停止。",
  "Claude Code stopped unexpectedly. Nothing was done.":
    "Claude Code 意外停止。没有执行任何操作。",
  "Claude can’t be reached. Check your network connection.":
    "无法连接 Claude。请检查网络连接。",
  "Claude can’t see your screen yet. It can answer and open apps or folders, nothing else.":
    "Claude 暂时还看不到你的屏幕。它只能回答，以及打开应用或文件夹。",
  "Claude can’t act on the screen until it can see it. It can answer and open apps or folders. Nothing was done.":
    "Claude 要能看到屏幕才能在屏幕上操作。它可以回答，以及打开应用或文件夹。没有执行任何操作。",
  "Claude couldn’t answer. Nothing was done.":
    "Claude 无法回答。没有执行任何操作。",
  "Claude didn’t answer in time. Nothing was done.":
    "Claude 没有及时回答。没有执行任何操作。",
  "Claude is busy or having a problem right now. Try later.":
    "Claude 目前忙碌或出现问题。请稍后再试。",
  "Claude’s answer couldn’t be used, so Aether ignored it. Nothing was done.":
    "Claude 的回答无法使用，因此 Aether 忽略了它。没有执行任何操作。",
  "Missing screen image.": "缺少屏幕画面。",
  "Paused · Claude took 20 rounds without finishing. Ask to carry on.":
    "已暂停 · Claude 进行了 20 轮仍未完成。如需继续，请再次发出指令。",
  "Paused · Aether didn’t repeat a step it couldn’t confirm.":
    "已暂停 · Aether 没有重复一个无法确认结果的步骤。",
  "Paused · Aether carried on, but it can’t ask you about that step, so it didn’t run it. Do it yourself or ask again.":
    "已暂停 · Aether 继续了任务，但无法就这一步询问你，所以没有执行。请自己完成或重新提出请求。",
  "Paused · The app in front changed since the task was paused. Ask again.":
    "已暂停 · 任务暂停后，前台的应用已改变。请重新提出请求。",
  "Paused · Aether started again with a task paused after step {count}. Carry on? Aether looks first and asks before it changes anything.":
    "已暂停 · Aether 已重新启动，有一个任务在第 {count} 步后暂停。要继续吗？Aether 会先查看屏幕，并在更改任何内容前询问你。",
  "Type what you were doing, and Aether will carry on from where it stopped. It looks first and asks before it changes anything.":
    "输入你刚才在做的事，Aether 会从停下的地方继续。它会先查看屏幕，并在更改任何内容前询问你。",
  "That task was paused too long ago, so Aether won’t carry it on. Ask again.":
    "该任务暂停得太久了，Aether 不会继续它。请重新提出请求。",
  "Aether couldn’t tell where that task stopped, so it won’t carry it on. Ask again.":
    "Aether 无法确定该任务停在哪里，所以不会继续它。请重新提出请求。",
  "Paused · Aether didn’t run that step. Ask again.":
    "已暂停 · Aether 没有执行该步骤。请再次发出指令。",
  "Aether tried other ways and stopped.": "Aether 尝试了其他方法，然后停止了。",
  "Aether isn’t using Claude. Connect it again in Settings.":
    "Aether 目前没有使用 Claude。请在设置中重新连接。",
  "That request is too long to send to Claude. Nothing was sent.":
    "这个请求太长，无法发送给 Claude。没有发送任何内容。",
  "You’ve reached your Claude plan’s limit for now. Quick commands still work.":
    "你暂时已达到 Claude 套餐的用量上限。快捷指令仍然可用。",
  "You’ve reached your Claude plan’s limit until {time}. Quick commands still work.":
    "你已达到 Claude 套餐的用量上限，{time} 恢复。快捷指令仍然可用。",
  "Claude Code signs you in on its own page in your browser. Aether never sees your password.":
    "Claude Code 会在浏览器中用它自己的页面让你登录。Aether 永远看不到你的密码。",
  "Connect Claude": "连接 Claude",
  "Claude isn’t ready yet, so your current AI stays connected.":
    "Claude 还没准备好，所以当前的 AI 保持连接。",
  "Use Claude": "使用 Claude",
  Disconnect: "断开连接",
  "In use": "正在使用",
  "Install Claude Code": "安装 Claude Code",
  "Opens the official page": "打开官方页面",
  "Through Claude Code on {computer}, with your Claude plan":
    "通过{computer}上的 Claude Code，使用你的 Claude 套餐",
  "Waiting for sign-in…": "正在等待登录…",
  Connected: "已连接",
  "Through Claude Code on {computer}": "通过{computer}上的 Claude Code",
  "Not signed in": "未登录",
  "Sign in to Claude Code to use your plan":
    "登录 Claude Code 即可使用你的套餐",
  "Not installed": "未安装",
  "Claude Code isn’t on {computer} yet": "{computer}上还没有 Claude Code",
  "Signed in another way": "以其他方式登录",
  "Aether only uses your Claude subscription sign-in":
    "Aether 只使用你的 Claude 订阅登录",
  "Limit reached": "已达上限",
  "It comes back when your plan resets": "套餐重置后即可恢复",
  "Aether isn’t using Claude": "Aether 目前没有使用 Claude",
  "Can’t tell": "无法确定",
  "Claude Code didn’t give a clear answer": "Claude Code 没有给出明确的回答",
  "Aether couldn’t read that from Windows. Try again in a moment.":
    "Aether 无法从 Windows 读取该信息。请稍后再试。",
  "Aether reads device facts on Windows only.":
    "Aether 仅在 Windows 上读取设备信息。",
  "{days} d {hours} h": "{days} 天 {hours} 小时",
  "{hours} h {minutes} min": "{hours} 小时 {minutes} 分钟",
  "{minutes} min": "{minutes} 分钟",
  "Windows doesn’t report how busy the processor is.":
    "Windows 没有报告处理器的繁忙程度。",
  "Your processor is mostly idle, {percent}% busy.":
    "处理器基本空闲，占用 {percent}%。",
  "Your processor is moderately busy, {percent}%.":
    "处理器中等繁忙，{percent}%。",
  "Your processor is very busy, {percent}%.": "处理器非常繁忙，{percent}%。",
  "{app} is using the most, {percent}%.": "{app} 占用最多，{percent}%。",
  "Windows doesn’t report memory use.": "Windows 没有报告内存使用情况。",
  "Your memory is nearly full.": "内存快满了。",
  "{app} is using most of your memory, {amount}.":
    "{app} 占用了大部分内存，{amount}。",
  "{app} is using the most memory, {amount}.":
    "{app} 占用的内存最多，{amount}。",
  "{used} of {total} is in use ({percent}%).":
    "已使用 {used}，共 {total}（{percent}%）。",
  "Windows doesn’t report graphics use.": "Windows 没有报告显卡使用情况。",
  "Your graphics processor is mostly idle, {percent}% busy.":
    "显卡基本空闲，占用 {percent}%。",
  "Your graphics processor is moderately busy, {percent}%.":
    "显卡中等繁忙，{percent}%。",
  "Your graphics processor is very busy, {percent}%.":
    "显卡非常繁忙，{percent}%。",
  "{amount} of graphics memory is in use.": "已使用 {amount} 显存。",
  "Windows doesn’t report any drives.": "Windows 没有报告任何驱动器。",
  "Drive {drive} is nearly full, {free} free of {total}.":
    "{drive} 盘快满了，共 {total}，剩余 {free}。",
  "Drive {drive} is getting full, {free} free of {total}.":
    "{drive} 盘空间渐少，共 {total}，剩余 {free}。",
  "Drive {drive} has {free} free of {total}.":
    "{drive} 盘共 {total}，剩余 {free}。",
  "This computer has no battery.": "这台电脑没有电池。",
  "Windows doesn’t report the battery level.": "Windows 没有报告电池电量。",
  "Your battery is low.": "电池电量低。",
  "Battery is at {percent}% and charging.": "电池电量 {percent}%，正在充电。",
  "Battery is at {percent}% and plugged in.":
    "电池电量 {percent}%，已接通电源。",
  "Battery is at {percent}%, about {time} left.":
    "电池电量 {percent}%，大约还能用 {time}。",
  "Battery is at {percent}%, on battery power.":
    "电池电量 {percent}%，正在使用电池供电。",
  "Windows doesn’t report battery health here.":
    "Windows 在这里没有报告电池健康状况。",
  "Battery health is good: it holds {percent}% of its original charge.":
    "电池状况良好：容量为原始容量的 {percent}%。",
  "The battery has worn: it holds {percent}% of its original charge.":
    "电池已有损耗：容量为原始容量的 {percent}%。",
  "The battery has worn a lot: it holds {percent}% of its original charge.":
    "电池损耗严重：容量为原始容量的 {percent}%。",
  "Windows has been running for {time} since it last started.":
    "Windows 自上次启动以来已运行 {time}。",
  "Aether changes device settings on Windows only.":
    "Aether 只在 Windows 上更改设备设置。",
  "Aether is running as administrator, so it changes nothing on this computer. Start it normally and ask again.":
    "Aether 正以管理员身份运行，因此不会更改这台电脑上的任何设置。请正常启动后再试一次。",
  "Your computer is locked.": "电脑已锁定。",
  "Windows didn’t lock the computer.": "Windows 没有锁定电脑。",
  "Windows doesn’t report a sound device to change.":
    "Windows 没有报告可更改的声音设备。",
  "Windows doesn’t report a microphone to change.":
    "Windows 没有报告可更改的麦克风。",
  "Windows doesn’t let Aether change this screen’s brightness. Use the screen’s own buttons or Settings › System › Display.":
    "Windows 不允许 Aether 更改此屏幕的亮度。请使用屏幕自带的按钮，或前往 设置 › 系统 › 屏幕。",
  "Windows didn’t make that change. Aether didn’t try again.":
    "Windows 没有完成这项更改。Aether 没有再试。",
  "The volume is already {after}%.": "音量已经是 {after}%。",
  "The volume is now {after}%. It was {before}%.":
    "音量现在是 {after}%，之前是 {before}%。",
  "The screen brightness is already {after}%.": "屏幕亮度已经是 {after}%。",
  "The screen brightness is now {after}%. It was {before}%.":
    "屏幕亮度现在是 {after}%，之前是 {before}%。",
  "The sound is already muted.": "声音已经静音。",
  "The sound is muted.": "声音已静音。",
  "The sound is already on.": "声音已经打开。",
  "The sound is on again.": "声音已重新打开。",
  "Your microphone is already muted.": "麦克风已经静音。",
  "Your microphone is muted.": "麦克风已静音。",
  "Your microphone is already on.": "麦克风已经打开。",
  "Your microphone is on again.": "麦克风已重新打开。",
  "Aether can’t open that page.": "Aether 无法打开该页面。",
  "Windows didn’t open Settings. Aether didn’t try again.":
    "Windows 没有打开设置。Aether 没有再试。",
  "Settings is open at {place}.": "已在设置中打开 {place}。",
  "Aether doesn’t see an app called that with a window open.":
    "Aether 没有看到打开着窗口、名为这个的应用。",
  "That’s more windows than Aether closes at once.":
    "窗口太多，Aether 不会一次全部关闭。",
  "{app} ({count} windows)": "{app}（{count} 个窗口）",
  "Close {app}?": "关闭 {app} 吗？",
  "Aether asks it to close, as its close button does. It may ask you to save first.":
    "Aether 会像点它的关闭按钮一样请求它关闭。它可能会先问你是否保存。",
  "End {app}?": "结束 {app} 吗？",
  "Its unsaved work is lost. This can’t be undone.":
    "未保存的工作会丢失。此操作无法撤销。",
  "The Recycle Bin is already empty.": "回收站已经是空的。",
  "Empty the Recycle Bin?": "清空回收站吗？",
  "{items} items, {size}. They’re deleted for good. This can’t be undone.":
    "{items} 个项目，{size}。它们会被永久删除。此操作无法撤销。",
  "There are no temporary files older than a day to clean.":
    "没有超过一天的临时文件可清理。",
  "Clean temporary files?": "清理临时文件吗？",
  "{items} files older than a day, {size}, go to the Recycle Bin. Files in use are left.":
    "{items} 个超过一天的文件（{size}）会移到回收站。正在使用的文件会保留。",
  "Forget the saved Wi-Fi network “{name}”?":
    "忘记已保存的 WLAN 网络“{name}”吗？",
  "Windows forgets its password too, and you’d need it to connect again. This can’t be undone.":
    "Windows 也会忘记它的密码，再次连接时需要密码。此操作无法撤销。",
  "Put your computer to sleep?": "让电脑进入睡眠吗？",
  "Your apps stay open.": "你的应用会保持打开。",
  "Restart your computer in 1 minute?": "1 分钟后重启电脑吗？",
  "Save your work first. Say “cancel the restart” to stop it.":
    "请先保存工作。要停止，请说“cancel the restart”。",
  "Shut down your computer in 1 minute?": "1 分钟后关闭电脑吗？",
  "Save your work first. Say “cancel the shutdown” to stop it.":
    "请先保存工作。要停止，请说“cancel the shutdown”。",
  "Sign out now?": "现在注销吗？",
  "Your apps close and unsaved work may be lost.":
    "你的应用会关闭，未保存的工作可能会丢失。",
  "Cancel the restart or shut down?": "取消重启或关机吗？",
  "{app} changed since you saw it, so Aether left it.":
    "{app} 在你看过之后有变化，所以 Aether 没有动它。",
  "{app} had already closed.": "{app} 已经关闭了。",
  "{done} files went to the Recycle Bin. Aether left {skipped} that were in use or had changed.":
    "{done} 个文件已移到回收站。Aether 保留了 {skipped} 个正在使用或已更改的文件。",
  "{done} files went to the Recycle Bin.": "{done} 个文件已移到回收站。",
  "Aether cleans only your own Windows temp folder, and it couldn’t confirm that folder safely, so it changed nothing.":
    "Aether 只清理你自己的 Windows 临时文件夹，但无法安全确认该文件夹，所以没有做任何更改。",
  "The Recycle Bin is off for that drive, so the files would be deleted for good. Aether changed nothing.":
    "该驱动器的回收站已关闭，文件会被永久删除。Aether 没有做任何更改。",
  "{items} files older than a day, {size}, in {folder}, go to the Recycle Bin. Files in use are left.":
    "{folder} 中超过一天的 {items} 个文件（{size}）将移到回收站。正在使用的文件会保留。",
  "Aether removed {done} files, but Windows didn’t put all of them in the Recycle Bin. Some may be deleted for good.":
    "Aether 删除了 {done} 个文件，但 Windows 没有把它们全部放进回收站。有些可能已被永久删除。",
  "That changed since you saw it, so Aether left it. Ask again to see it as it is now.":
    "它在你看过之后有变化，所以 Aether 没有动它。再问一次即可查看现在的情况。",
  "Windows has no saved network with exactly that name.":
    "Windows 没有名称完全相同的已保存网络。",
  "Asked {app} to close.": "已请求 {app} 关闭。",
  "{app} ended.": "{app} 已结束。",
  "The Recycle Bin is empty.": "回收站已清空。",
  "Your computer is going to sleep.": "电脑即将进入睡眠。",
  "Your computer restarts in 1 minute. Say “cancel the restart” to stop it.":
    "电脑将在 1 分钟后重启。要停止，请说“cancel the restart”。",
  "Your computer shuts down in 1 minute. Say “cancel the shutdown” to stop it.":
    "电脑将在 1 分钟后关机。要停止，请说“cancel the shutdown”。",
  "Signing out.": "正在注销。",
  "Cancelled. Your computer stays on.": "已取消。电脑会保持开启。",
  "Windows forgot that network.": "Windows 已忘记该网络。",
  "That question expired, so nothing changed. Ask again.":
    "这个问题已过期，所以没有任何更改。请再问一次。",
  "Nothing changed: that wasn’t approved.": "没有任何更改：未获批准。",
  "Your AI asked for this change. Nothing changes unless you allow it.":
    "你的 AI 请求了这项更改。除非你允许，否则不会有任何更改。",
  "Don’t change": "不更改",
  "Not changed.": "未更改。",
  "Windows is connecting to that saved network.":
    "Windows 正在连接到该已保存的网络。",
  "Windows has no saved network with exactly that name. Settings › Network & internet › Wi-Fi lists them.":
    "Windows 没有名称完全相同的已保存网络。可在“设置 › 网络和 Internet › WLAN”中查看列表。",
  "Windows doesn’t offer that display setting for this screen.":
    "Windows 不为此屏幕提供该显示设置。",
  "Windows doesn’t report this screen’s display settings.":
    "Windows 不报告此屏幕的显示设置。",
  "Wi-Fi is already on.": "WLAN 已经打开。",
  "Wi-Fi is on.": "WLAN 已打开。",
  "Wi-Fi is already off.": "WLAN 已经关闭。",
  "Wi-Fi is off.": "WLAN 已关闭。",
  "Bluetooth is already on.": "蓝牙已经打开。",
  "Bluetooth is on.": "蓝牙已打开。",
  "Bluetooth is already off.": "蓝牙已经关闭。",
  "Bluetooth is off.": "蓝牙已关闭。",
  "Your mobile hotspot is already on.": "移动热点已经打开。",
  "Your mobile hotspot is on.": "移动热点已打开。",
  "Your mobile hotspot is already off.": "移动热点已经关闭。",
  "Your mobile hotspot is off.": "移动热点已关闭。",
  "The power plan is already {after}.": "电源计划已经是“{after}”。",
  "The power plan is now {after}. It was {before}.":
    "电源计划现在是“{after}”。之前是“{before}”。",
  "Your screens already use {after}.": "你的屏幕已经设为“{after}”。",
  "Your screens now use {after}. It was {before}.":
    "你的屏幕现在设为“{after}”。之前是“{before}”。",
  "The display is already {after}.": "显示器已经是 {after}。",
  "The display is now {after}. It was {before}.":
    "显示器现在是 {after}。之前是 {before}。",
  "The refresh rate is already {after} Hz.": "刷新率已经是 {after} Hz。",
  "The refresh rate is now {after} Hz. It was {before} Hz.":
    "刷新率现在是 {after} Hz。之前是 {before} Hz。",
  "{hz} Hz": "{hz} Hz",
  "Windows doesn’t let Aether switch {what} here.":
    "Windows 不允许 Aether 在这里切换{what}。",
  "Keep this display setting?": "保留此显示设置吗？",
  "{after} now. Aether puts back {before} in {seconds} seconds unless you keep it.":
    "现在是 {after}。除非你保留，否则 Aether 会在 {seconds} 秒后改回 {before}。",
  Keep: "保留",
  "Put back": "改回",
  "Windows didn’t keep it for after a restart.":
    "Windows 没有将其保存到重启之后。",
  "The display is {before} again.": "显示器已改回 {before}。",
  "Windows didn’t put the display back.": "Windows 没有改回显示设置。",
  "Use Settings › System › Display.": "请使用“设置 › 系统 › 屏幕”。",
  "Aether couldn’t note this change in its journal, so it changed nothing.":
    "Aether 无法在日志中记下这项更改，因此没有做任何更改。",
  "Turn on Wi-Fi?": "打开 WLAN 吗？",
  "Turn off Wi-Fi?": "关闭 WLAN 吗？",
  "Turn on Bluetooth?": "打开蓝牙吗？",
  "Turn off Bluetooth?": "关闭蓝牙吗？",
  "Turn on your mobile hotspot?": "打开移动热点吗？",
  "Turn off your mobile hotspot?": "关闭移动热点吗？",
  "Switch to the {plan} power plan?": "切换到“{plan}”电源计划吗？",
  "Set your screens to {mode}?": "将屏幕设为“{mode}”吗？",
  "Set the display to {size}?": "将显示器设为 {size} 吗？",
  "Set the refresh rate to {hz} Hz?": "将刷新率设为 {hz} Hz 吗？",
  "Connect to the saved Wi-Fi network “{name}”?":
    "连接到已保存的 WLAN 网络“{name}”吗？",
  Balanced: "平衡",
  "High performance": "高性能",
  "Power saver": "节能",
  "PC screen only": "仅电脑屏幕",
  Duplicate: "复制",
  Extend: "扩展",
  "Second screen only": "仅第二屏幕",
  "the mobile hotspot": "移动热点",
  "the power plan": "电源计划",
  "how your screens are used": "屏幕的使用方式",
  "Connecting a Bluetooth device": "连接蓝牙设备",
  "Wi-Fi": "WLAN",
  Bluetooth: "蓝牙",
  "That is not a change Aether can make.": "这不是 Aether 可以进行的更改。",
  "{what} has no supported way for Aether to change it.":
    "{what} 没有可供 Aether 更改的受支持方式。",
  "Change it there.": "请在那里更改。",
  "There’s no change of Aether’s to undo.": "没有可撤销的 Aether 更改。",
  "That was changed again since, so Aether left it as it is.":
    "之后它又被更改过，所以 Aether 保持原样。",
  "Put back.": "已恢复。",
  "Set the volume to {level}%?": "将音量设为 {level}%？",
  "Set the screen brightness to {level}%?": "将屏幕亮度设为 {level}%？",
  "Mute the sound?": "将声音静音？",
  "Turn the sound on?": "打开声音？",
  "Mute your microphone?": "将麦克风静音？",
  "Turn your microphone on?": "打开麦克风？",
  "Lock your computer?": "锁定电脑？",
  "Undo Aether’s last change?": "撤销 Aether 的上一次更改？",
  "Open {place}?": "打开 {place}？",
  // Schedules (Phase 7D).
  "New schedule": "新计划",
  Schedule: "计划",
  // Schedule approval in the review window (A1, Q28 b).
  "Schedule {name} · {when}?": "计划 {name} · {when}？",
  "It can run with nobody there and use {tools}.":
    "它可以在无人时运行，并使用 {tools}。",
  "It can run with nobody there.": "它可以在无人时运行。",
  "Nothing is scheduled unless you allow it.":
    "除非你允许，否则不会计划任何内容。",
  "Don’t schedule": "不计划",
  "Not scheduled.": "未计划。",
  Schedules: "计划",
  "Run now": "立即运行",
  "Planning…": "正在规划…",
  "Planner at work": "规划者正在工作",
  "Doer at work": "执行者正在工作",
  "Checker looking": "检查者正在查看",
  "Claude’s checker looked at the screen and thinks it’s done.":
    "Claude 的检查者看了屏幕，认为已经完成。",
  "Claude’s checker looked at the screen and thinks it isn’t done.":
    "Claude 的检查者看了屏幕，认为还没有完成。",
  "Claude’s checker looked at the screen and can’t tell.":
    "Claude 的检查者看了屏幕，但无法判断。",
  "Paused · This task made as many requests to Claude as it may. Ask to carry on.":
    "已暂停 · 此任务已用完可发给 Claude 的请求次数。如需继续，请再次发出指令。",
  "Paused · This task took as long as it may. Ask to carry on.":
    "已暂停 · 此任务已用完允许的时间。如需继续，请再次发出指令。",
  Delete: "删除",
  "To make a schedule, type it in the bar.": "要创建计划，请在栏中输入。",
  "Workflow {name}": "工作流 {name}",
  "{name} finished.": "{name} 已完成。",
  "{name} failed.": "{name} 失败了。",
  "{name} is waiting for you.": "{name} 正在等你。",
  "{name} was missed while the laptop was off.":
    "笔记本电脑关闭期间错过了 {name}。",
  "Aether couldn’t read that schedule. Try: schedule battery check daily at 9:00.":
    "Aether 无法读懂这个计划。试试：schedule battery check daily at 9:00",
  "That schedule wasn’t approved in time. Type it again.":
    "这个计划没有及时批准。请重新输入。",
  "It changed before you approved it. Type it again.":
    "在你批准之前它已更改。请重新输入。",
  "Aether keeps at most 100 schedules. Delete one first.":
    "Aether 最多保留 100 个计划。请先删除一个。",
  "There is no saved workflow with that name.": "没有这个名称的已保存工作流。",
  "A workflow that needs inputs can’t be scheduled.":
    "需要输入的工作流无法加入计划。",
  "Only the procedure’s own Tier 2 steps can be named.":
    "只能指定该流程自己的第 2 级步骤。",
  "Aether can’t schedule that.": "Aether 无法为此创建计划。",
  "Battery check": "电池检查",
  "Processor check": "处理器检查",
  "Memory check": "内存检查",
  "Graphics check": "显卡检查",
  "Disk check": "磁盘检查",
  "Uptime check": "运行时间检查",
  "Once, {time}": "一次，{time}",
  "Every day at {time}": "每天 {time}",
  "Every {day} at {time}": "每{day} {time}",
  "When you sign in": "登录时",
  "When the laptop wakes": "笔记本电脑唤醒时",
  "When it is plugged in": "接通电源时",
  "Failed.": "失败。",
  "Skipped: the battery was low.": "已跳过：电池电量低。",
  "Skipped.": "已跳过。",
  "Missed while the laptop was off.": "笔记本电脑关闭期间错过了。",
  "Waiting for you.": "正在等你。",
  "Waiting for you: it needs the mouse and keyboard.":
    "正在等你：它需要鼠标和键盘。",
  "Waiting for you: it changed since you approved it.":
    "正在等你：批准后它已更改。",
  "Waiting for you: the workflow is gone.": "正在等你：工作流已不存在。",
  "Waiting for you: it changes something you didn’t name.":
    "正在等你：它会更改你未指定的内容。",
  "Waiting for you: this asks every time.": "正在等你：这每次都要询问。",
  "You ran it.": "你已运行它。",
  "Next: {time}": "下次：{time}",
  "It runs by itself and only reads. If the laptop is off then, it runs once later.":
    "它会自动运行，只读取信息。如果那时笔记本电脑关闭，之后会运行一次。",
  "It runs by itself and only reads. If the laptop is off then, it is skipped.":
    "它会自动运行，只读取信息。如果那时笔记本电脑关闭，就会跳过。",
  "It will wait for you to press Run now.": "它会等你按“立即运行”。",
  "Nothing Aether can repeat was recorded. Nothing was saved.":
    "没有录到 Aether 能重复的操作。没有保存任何内容。",
  "Aether learned {count} steps. Look them over in Tasks, then type “save this as” and a name.":
    "Aether 学会了 {count} 个步骤。在任务列表中查看后，输入“save this as”和一个名称。",
  "There is nothing to save. Type “watch how I do this” first.":
    "没有可保存的内容。请先输入“watch how I do this”。",
  "Look the steps over in Tasks first.": "请先在任务列表中查看这些步骤。",
  "Use a short name with letters, numbers, spaces or hyphens.":
    "请使用由字母、数字、空格或连字符组成的简短名称。",
  "A procedure with that name already exists.": "已有同名的流程。",
  "Aether keeps at most 200 procedures. Delete one first.":
    "Aether 最多保存 200 个流程。请先删除一个。",
  "Aether couldn’t save that.": "Aether 无法保存。",
  "Discarded. Nothing was saved.": "已丢弃。没有保存任何内容。",
  "Saved “{name}”.": "已保存“{name}”。",
  "Only reads": "只读取",
  "Tier 1: clicks and types": "第 1 级：点击和输入",
  "Tier 2: asks first": "第 2 级：先询问",
  "Tier 3: Windows asks too": "第 3 级：Windows 也会询问",
  "Learned in {app} · {count} steps": "在 {app} 中学会 · {count} 个步骤",
  "It always asks first.": "它总是先询问。",
  "Type “save this as” and a name to keep it.":
    "输入“save this as”和一个名称即可保留。",
  "{count} steps in {app}": "{app} 中的 {count} 个步骤",
  "Type into “{name}”: you fill this in each time.":
    "在“{name}”中输入：每次运行时由你填写。",
  "Type into a field: you fill this in each time.":
    "在输入框中输入：每次运行时由你填写。",
  "Click a control with no name: found only by where it was, so it always asks.":
    "点击一个没有名称的控件：只能按位置找到，所以总是先询问。",
  "Click “{name}”.": "点击“{name}”。",
  "Then wait for a dialog.": "然后等待对话框出现。",
  "Then wait for a window.": "然后等待窗口出现。",
  "Then wait for it to close.": "然后等待它关闭。",
  "New procedure": "新流程",
  Procedures: "流程",
  // The Device sheet and playbooks (DM4, DM6).
  "Check how busy the processor is": "查看处理器有多忙",
  "Check memory": "查看内存",
  "Check the graphics processor": "查看图形处理器",
  "Check disk space": "查看磁盘空间",
  "Check the battery": "查看电池",
  "Check how long Windows has been on": "查看 Windows 已运行多久",
  "Set the volume to {level}%": "将音量设为 {level}%",
  "Turn sound mute on": "打开声音静音",
  "Turn sound mute off": "关闭声音静音",
  "Turn microphone mute on": "打开麦克风静音",
  "Turn microphone mute off": "关闭麦克风静音",
  "Set the screen brightness to {level}%": "将屏幕亮度设为 {level}%",
  "Turn Wi-Fi on": "打开 Wi-Fi",
  "Turn Wi-Fi off": "关闭 Wi-Fi",
  "Turn Bluetooth on": "打开蓝牙",
  "Turn Bluetooth off": "关闭蓝牙",
  "Turn the mobile hotspot on": "打开移动热点",
  "Turn the mobile hotspot off": "关闭移动热点",
  "Switch to the {plan} power plan": "切换到“{plan}”电源计划",
  "Lock the computer": "锁定电脑",
  "Clean temporary files (shown first)": "清理临时文件（先显示）",
  "Empty the Recycle Bin (shown first)": "清空回收站（先显示）",
  "A device step": "一个设备步骤",
  "There’s no playbook with that name.": "没有叫这个名字的操作手册。",
  "Run “{name}”?": "运行“{name}”？",
  "Steps that show things first still ask before they run.":
    "需要先显示内容的步骤在运行前仍会询问。",
  "“{name}” didn’t run. Nothing changed.": "“{name}”没有运行。没有任何更改。",
  "Step {n} didn’t run.": "第 {n} 步没有运行。",
  "Steps {from} to {to} didn’t run.": "第 {from} 到 {to} 步没有运行。",
  "Aether couldn’t do that step.": "Aether 无法完成这一步。",
  "Stopped at step {n} of {count}.": "在第 {n} 步（共 {count} 步）停止。",
  "Stopped at step {n} of {count}:": "在第 {n} 步（共 {count} 步）停止：",
  "“{name}”: {done} of {count} steps done.":
    "“{name}”：已完成 {done}/{count} 步。",
  "Can’t be undone": "无法撤销",
  "Built in · {count} steps": "内置 · {count} 步",
  "Yours · {count} steps": "你的 · {count} 步",
  "Aether couldn’t read its journal. Nothing was changed.":
    "Aether 无法读取它的日志。没有任何更改。",
  "Undo the last change": "撤销上一次更改",
  "Run “{name}”": "运行“{name}”",
  Overview: "概览",
  "What Aether changed": "Aether 更改了什么",
  "Nothing yet.": "暂时没有。",
  Undo: "撤销",
  History: "历史记录",
  "{count} older changes": "{count} 项更早的更改",
  Playbooks: "操作手册",
  "A mode closes at most 8 apps.": "一个模式最多关闭 8 个应用。",
  "Ask {app} to close": "请 {app} 关闭",
  "Don’t start": "不开始",
  "Keep it on": "保持开启",
  "Leave mode": "退出模式",
  "No mode is on. Nothing changed.": "没有开启的模式。没有任何更改。",
  "Not changed by Aether: {place}": "Aether 不更改：{place}",
  "Only you can leave a mode, in your own words.":
    "只有你本人用自己的话才能退出模式。",
  "Only you can start a mode, in your own words.":
    "只有你本人用自己的话才能开始模式。",
  "Aether couldn’t note the mode, so it changed nothing.":
    "Aether 无法记下该模式，因此没有做任何更改。",
  "Aether uses less of the laptop": "Aether 少占用电脑资源",
  Start: "开始",
  "Start {mode} mode?": "开始{mode}模式？",
  "Suggestions and Aether’s notifications wait": "建议和 Aether 的通知会暂缓",
  "That isn’t an app name Aether can keep.":
    "这不是 Aether 可以保存的应用名称。",
  "There’s no such mode.": "没有这个模式。",
  "To set up a mode, type it in the bar.": "要设置模式，请在栏中输入。",
  "{count} setting changed since stayed as you left it.":
    "之后更改过的 {count} 项设置保持原样。",
  "{mode} mode closes no apps.": "{mode}模式不关闭任何应用。",
  "{mode} mode didn’t start. Nothing changed.":
    "{mode}模式没有开始。没有任何更改。",
  "{mode} mode is off.": "{mode}模式已关闭。",
  "{mode} mode is on.": "{mode}模式已开启。",
  "{mode} mode is on. Leave it first.": "{mode}模式已开启。请先退出。",
  "{mode} mode was on when Aether stopped. Leave it now?":
    "Aether 停止时{mode}模式是开启的。现在退出吗？",
  "{mode} mode will close {apps}.": "{mode}模式将关闭 {apps}。",
  "“Leave mode” puts back what Aether changed.":
    "“退出模式”会恢复 Aether 更改的内容。",
  Gaming: "游戏",
  Presentation: "演示",
  Quiet: "安静",
  Modes: "模式",
  "Mode on": "开启的模式",
  Show: "显示",
  Run: "运行",
  Device: "设备",
  "Deleted “{name}”.": "已删除“{name}”。",
  "To make or change a playbook, type it in the bar.":
    "要创建或更改操作手册，请在栏中输入。",
  "A playbook with that name already exists.": "已有同名的操作手册。",
  "Give at least one step after the colon.": "请在冒号后至少写一个步骤。",
  "A playbook has at most 12 steps.": "一个操作手册最多 12 步。",
  "Locking can only be the last step.": "锁定只能是最后一步。",
  "Aether keeps at most 50 playbooks. Delete one first.":
    "Aether 最多保存 50 个操作手册。请先删除一个。",
  "Built-in playbooks can’t be changed. Make your own with “new playbook”.":
    "内置操作手册无法更改。用“new playbook”创建你自己的。",
  "Aether can’t use “{words}” as a playbook step. Nothing was saved.":
    "Aether 不能把“{words}”用作操作手册步骤。没有保存任何内容。",
  "Steps it can use: volume, mute, mic mute, brightness, Wi-Fi, Bluetooth, hotspot, power plan, lock, clean temporary files, empty the Recycle Bin and the six checks.":
    "可用的步骤：音量、静音、麦克风静音、亮度、Wi-Fi、蓝牙、热点、电源计划、锁定、清理临时文件、清空回收站和六项检查。",
  "Saved “{name}” with {count} steps.": "已保存“{name}”，共 {count} 步。",
  "Changed “{name}”: {count} steps.": "已更改“{name}”：{count} 步。",
  "To make your own, type “new playbook”, a name, a colon and its steps, such as “new playbook Quiet time: mute, mic off, volume 20”.":
    "要创建自己的，请输入“new playbook”、名称、冒号和步骤，例如“new playbook Quiet time: mute, mic off, volume 20”。",
  "Numbers update while this is open. The journal keeps which change, when and what came of it, never its values.":
    "此页面打开时数字会更新。日志只记录哪项更改、何时以及结果，从不记录数值。",
  Volume: "音量",
  "Sound mute": "声音静音",
  "Microphone mute": "麦克风静音",
  Brightness: "亮度",
  "Mobile hotspot": "移动热点",
  "Power plan": "电源计划",
  "Screen layout": "屏幕布局",
  Resolution: "分辨率",
  "Refresh rate": "刷新率",
  "Connect to a saved network": "连接到已保存的网络",
  Lock: "锁定",
  "A Settings page": "一个设置页面",
  "Close an app": "关闭应用",
  "End a program": "结束程序",
  "Empty the Recycle Bin": "清空回收站",
  "Clean temporary files": "清理临时文件",
  Sleep: "睡眠",
  "Shut down": "关机",
  "Sign out": "注销",
  "Cancel a restart or shut down": "取消重启或关机",
  "Forget a saved network": "忘记已保存的网络",
  "Didn’t happen": "没有发生",
  "Not made": "未进行",
  "Asked you first": "已先询问你",
  "Unknown: Aether stopped before it heard back":
    "未知：Aether 在收到结果前停止了",
  Processor: "处理器",
  Memory: "内存",
  Graphics: "图形",
  Drives: "驱动器",
  Battery: "电池",
  "On for": "已运行",
  "A device change": "一项设备更改",
  // Stored data (P5-screen).
  "Export stored data": "导出存储的数据",
  "Couldn’t read what Aether keeps.": "无法读取 Aether 保存的内容。",
  "Nothing changed.": "没有任何更改。",
  "Stored data": "存储的数据",
  "Only on {computer}": "仅在{computer}上",
  "Nothing stored": "没有存储任何内容",
  "1 entry": "1 条",
  "{count} entries": "{count} 条",
  "Kept only on {computer}, never sent anywhere. No passwords, typed text, pictures, window titles or file paths.":
    "仅保存在{computer}上，从不发送到任何地方。不含密码、输入的文字、图片、窗口标题或文件路径。",
  "Export everything": "全部导出",
  "Delete everything": "全部删除",
  "Delete {name}": "删除 {name}",
  "Newest {shown} of {count}.": "共 {count} 条中最新的 {shown} 条。",
  "Newest first.": "最新的在前。",
  "Device changes are deleted all together, so undo always knows what changed.":
    "设备更改只能全部一起删除，这样撤销始终知道更改了什么。",
  Export: "导出",
  "Delete all": "全部删除",
  "1 step": "1 步",
  "{count} steps": "{count} 步",
  Task: "任务",
  Once: "一次",
  Learned: "已学习",
  Saved: "已保存",
  Shown: "已显示",
  "Delete this entry from {name}?": "要从{name}中删除此条吗？",
  "It’s deleted from this PC. This can’t be undone.":
    "将从这台电脑中删除。此操作无法撤销。",
  "Deleted.": "已删除。",
  "Delete everything Aether keeps?": "要删除 Aether 保存的所有内容吗？",
  "{count} entries in task history, schedules, saved procedures and their earlier versions, playbooks, device changes, suggestions and notes. This can’t be undone.":
    "任务记录、计划、已保存的流程及其早期版本、操作手册、设备更改、建议和笔记中的 {count} 条。此操作无法撤销。",
  "Keep them": "保留",
  "Delete all {count} from {name}?": "要删除{name}中的全部 {count} 条吗？",
  "They’re deleted from this PC. This can’t be undone.":
    "将从这台电脑中删除。此操作无法撤销。",
  "Deleted {count}.": "已删除 {count} 条。",
  "Exported.": "已导出。",
  "Task history": "任务记录",
  "Saved procedures": "已保存的流程",
  "Device changes": "设备更改",
  Failed: "失败",
  Refused: "已拒绝",
  "Every day": "每天",
  "Every week": "每周",
  Started: "已开始",
  "Asked you": "已询问你",
  Skipped: "已跳过",
  "Nothing deleted.": "没有删除任何内容。",
  "Aether is working. Try again when it’s done.":
    "Aether 正在工作。完成后再试一次。",
  "Couldn’t delete. Nothing changed.": "无法删除。没有任何更改。",
  "That’s already gone.": "它已经不在了。",
  "Device changes are deleted all together.": "设备更改只能全部一起删除。",
  "There’s nothing to delete.": "没有可删除的内容。",
  "Nothing exported.": "没有导出任何内容。",
  "Pick a file outside Aether’s own folder.":
    "请选择 Aether 自己文件夹以外的文件。",
  "Couldn’t export. Nothing was saved.": "无法导出。没有保存任何内容。",
  // Set up page (S-SETUP).
  "Set up": "设置",
  "Claude, voice, local models and what this PC still needs":
    "Claude、语音、本地模型以及这台电脑还需要的东西",
  "Not available yet": "暂不可用",
  Optional: "可选",
  Open: "打开",
  "Open page": "打开页面",
  "Download {size}": "下载 {size}",
  "Downloading {done} of {size}": "正在下载 {done} / {size}",
  "Claude and ChatGPT": "Claude 和 ChatGPT",
  "On this PC": "在这台电脑上",
  Windows: "Windows",
  "On the laptop": "在笔记本电脑上",
  "Couldn’t read the setup items.": "无法读取设置项。",
  "Download cancelled. What arrived is kept, so Carry on continues from there.":
    "下载已取消。已收到的部分会保留，点“继续”即可接着下载。",
  "Claude Code": "Claude Code",
  "Found on this PC": "已在这台电脑上找到",
  "Claude models": "Claude 模型",
  "Fast haiku, standard sonnet, strongest opus":
    "快速 haiku，标准 sonnet，最强 opus",
  "Fast haiku, standard sonnet, strongest opus. To be checked on the laptop":
    "快速 haiku，标准 sonnet，最强 opus。待在笔记本电脑上检查",
  "Not found. Aether uses it for Claude, with your Claude plan":
    "未找到。Aether 通过它使用你的 Claude 套餐",
  "Found, but not signed in yet. Open it in Settings, Your AI":
    "已找到，但尚未登录。请在“设置”的“你的 AI”中打开",
  "ChatGPT sign-in": "ChatGPT 登录",
  "Opens OpenAI’s own page. Aether never sees your password":
    "打开 OpenAI 自己的页面。Aether 永远看不到你的密码",
  Allowed: "已允许",
  "Turned off for Aether in Windows": "在 Windows 中已对 Aether 关闭",
  "Windows says only when you try. Open the privacy page to check":
    "Windows 只有在你尝试时才会告知。请打开隐私页面查看",
  "Speech to text": "语音转文字",
  "The built-in base model is in use": "正在使用内置的 base 模型",
  "Better speech, small or medium": "更好的语音识别，small 或 medium",
  "Aether can’t check these files yet. Not available yet":
    "Aether 还无法校验这些文件。暂不可用",
  "Eyes model, 4B": "视觉模型，4B",
  "Not part of this version yet": "这个版本中还没有",
  "Here and checked": "已下载并校验",
  "Checking the file": "正在校验文件",
  "This PC doesn’t have enough memory for this model":
    "这台电脑的内存不足以运行这个模型",
  "There isn’t enough free space": "可用空间不足",
  "Download stopped. What arrived is kept": "下载已停止。已收到的部分会保留",
  "Finds buttons and checks a click worked, only when Windows can’t say":
    "仅在 Windows 无法告知时，查找按钮并确认点击是否生效",
  "Eyes model, 4B": "视觉模型，4B",
  "Backup brain, Qwen 35B-A3B": "备用大脑，Qwen 35B-A3B",
  "Large. Listed only: Aether never starts it unless both clouds are away and you choose local only":
    "体积很大。仅作列出：除非两个云端都不可用且你选择仅本地，否则 Aether 不会启动它",
  "Local runner": "本地运行程序",
  "llama-server comes with Aether. Magnitude isn’t checked and isn’t used":
    "llama-server 随 Aether 一起提供。Magnitude 未经检验，也不会被使用",
  Ollama: "Ollama",
  "Another way to run local models": "运行本地模型的另一种方式",
  "Reading text on screen": "读取屏幕文字",
  "Add a language in Windows settings if one is missing":
    "如果缺少语言，请在 Windows 设置中添加",
  "Speech voices": "语音",
  "One per language, in Windows settings": "每种语言一个，在 Windows 设置中",
  "Word hints": "词语提示",
  "Names and words Aether should know": "Aether 应该认识的名字和词语",
  "Laptop checks": "笔记本电脑检查",
  "Plug in and set best performance. Point the eyes model at a Settings screenshot: the right spot in under half a second is good":
    "接上电源并设为最佳性能。让视觉模型看一张“设置”截图：半秒内指对位置就算好",
  "The download failed. Check your internet connection.":
    "下载失败。请检查网络连接。",
  "The download stopped. Check your internet connection.":
    "下载已中断。请检查网络连接。",
  "There isn’t enough free space.": "可用空间不足。",
  "The file didn’t arrive intact, so Aether threw it away. Nothing was installed.":
    "文件没有完整到达，Aether 已将其丢弃。没有安装任何内容。",
  "Speech model": "语音识别模型",
  "Pause before sending": "发送前的停顿",
  "Read it back before sending": "发送前复述听到的内容",
  "Shows what Aether heard so you can fix it. Nothing is sent until you press Send.":
    "显示 Aether 听到的内容，方便你修改。在你按下“发送”之前不会发送任何内容。",
  "{service} hears you directly, so word hints, the speech model, the pause and reading it back don’t apply.":
    "{service} 会直接听取你的声音，因此词语提示、语音识别模型、停顿时间和复述确认都不适用。",
  "{count} words": "{count} 个词语",
  None: "无",
  Base: "基础",
  Small: "小型",
  Medium: "中型",
  "{seconds} seconds": "{seconds} 秒",
  "Add a name or word": "添加名称或词语",
  Add: "添加",
  Remove: "移除",
  "Remove {word}": "移除 {word}",
  "Use plain words, up to 40 letters. No symbols.":
    "请使用不超过 40 个字符的普通词语，不能含符号。",
  "That word is already here.": "该词语已在列表中。",
  "Names and words Whisper should listen for. Up to 50, kept on {computer} and never sent anywhere. Whisper hears a short hint, so the first ones count most.":
    "Whisper 应留意的名称和词语。最多 50 个，仅保存在{computer}上，绝不会发送到任何地方。Whisper 只听取一小段提示，因此靠前的词语最重要。",
  "You have 50 words. Remove one to add another.":
    "已有 50 个词语。先移除一个才能再添加。",
  "No words yet. Whisper hears as it did before.":
    "还没有词语。Whisper 的听取方式和以前一样。",
  "Built in. Aether checks the file before it is used.":
    "内置。Aether 会在使用前检查该文件。",
  "Larger and slower than Base. Not available yet: Aether can’t check this file.":
    "比 Base 更大、更慢。暂不可用：Aether 还无法检查此文件。",
  "The largest and slowest. Not available yet: Aether can’t check this file.":
    "最大也最慢。暂不可用：Aether 还无法检查此文件。",
  "Small and medium stay off until Aether can check their files, so nothing unchecked ever loads. The page below is where they come from.":
    "在 Aether 能检查其文件之前，small 和 medium 保持关闭，因此不会加载任何未经检查的文件。下方页面是它们的来源。",
  "Open the download page": "打开下载页面",
  "Wait after you stop talking": "停止说话后等待",
  Shorter: "缩短",
  Longer: "延长",
  "After you stop talking, Aether waits this long in case you go on. Shorter is faster, but it may cut you off when you stop to think. A whole command like “scroll down” still runs at once.":
    "你停止说话后，Aether 会等待这么久，以防你继续说。越短越快，但你停下来思考时可能会被打断。像“scroll down”这样的完整命令仍会立即执行。",
  "From 0.5 to 0.9 seconds. 0.9 is the usual.":
    "0.5 到 0.9 秒。通常为 0.9 秒。",
  "Did Aether hear you right?": "Aether 听对了吗？",
  "Fix it if it’s wrong. Nothing is sent until you press Send.":
    "如有错误请修改。在你按下“发送”之前不会发送任何内容。",
  "What Aether heard": "Aether 听到的内容",
  "That’s too long to send. Shorten it.": "内容太长，无法发送。请缩短。",
  "Nothing to send. Type what you want, or cancel.":
    "没有可发送的内容。请输入你想说的，或取消。",
  "Cancelled. Nothing was sent.": "已取消。没有发送任何内容。",
  // Phase 6 skills (SKILL-1 to SKILL-14).
  "Add a skill": "添加技能",
  "Run the skill “{name}”?": "运行技能“{name}”？",
  "Each step still asks as usual.": "每一步仍会像平常一样询问。",
  "To add or change a skill, type it in the bar or use Settings.":
    "要添加或更改技能，请在栏中输入或使用设置。",
  "Couldn’t read your skills.": "无法读取你的技能。",
  Skills: "技能",
  "Only from folders on {computer} you choose":
    "仅来自你在{computer}上选择的文件夹",
  "1 tool": "1 个工具",
  "{count} tools": "{count} 个工具",
  "No skills yet. A skill is a folder with a SKILL.md: words for Claude and, if it has them, saved steps.":
    "还没有技能。技能是一个包含 SKILL.md 的文件夹：给 Claude 的说明，以及（如果有的话）保存的步骤。",
  "Skills come only from folders on {computer} that you choose. Each one’s tools are the most it can use; every step still asks as usual. A skill can’t approve, schedule or turn anything on.":
    "技能只来自你在{computer}上选择的文件夹。每个技能列出的工具是它最多能用的；每一步仍会像平常一样询问。技能不能批准、安排或打开任何东西。",
  "Add a skill…": "添加技能…",
  "What it can do": "它能做什么",
  "It uses no tools: words for Claude only.":
    "它不使用任何工具：只是给 Claude 的说明。",
  For: "适用于",
  "MCP servers it names": "它提到的 MCP 服务器",
  "Its words for Claude": "给 Claude 的说明",
  "Its steps": "它的步骤",
  "Sent to Claude only as a hint, never as rules.":
    "只作为提示发送给 Claude，绝不作为规则。",
  "Version {version}, replacing {old}.": "版本 {version}，替换 {old}。",
  "Version {version}.": "版本 {version}。",
  "Tools it can use:": "它可以使用的工具：",
  "New tools: {tools}": "新工具：{tools}",
  "No longer uses: {tools}": "不再使用：{tools}",
  "For: {apps}": "适用于：{apps}",
  "MCP servers it names: {servers}. Each is set up in Settings.":
    "它提到的 MCP 服务器：{servers}。每个都在设置中单独设置。",
  "Its words for Claude, sent as a hint and never as rules:":
    "给 Claude 的说明（只作为提示发送，绝不作为规则）：",
  "Its steps:": "它的步骤：",
  "You fill in: {inputs}": "由你填写：{inputs}",
  "Every step still asks as usual. A skill can’t approve, schedule, turn anything on or add a tool.":
    "每一步仍会像平常一样询问。技能不能批准、安排、打开任何东西或添加工具。",
  "“{name}” is already added.": "“{name}”已经添加。",
  "Update the skill “{name}”?": "更新技能“{name}”？",
  "Add the skill “{name}”?": "添加技能“{name}”？",
  Update: "更新",
  "Updated “{name}” to version {version}.":
    "已将“{name}”更新到版本 {version}。",
  "Added “{name}”. It’s on.": "已添加“{name}”。它已打开。",
  "The skill “{name}” changed. Turn it on?": "技能“{name}”已更改。要打开吗？",
  "“{name}” is on.": "“{name}”已打开。",
  "“{name}” is off.": "“{name}”已关闭。",
  "Remove the skill “{name}”?": "移除技能“{name}”？",
  "Aether forgets it and deletes its copy. The folder you added it from isn’t touched.":
    "Aether 会忘记它并删除它的副本。你添加它时用的文件夹不会被改动。",
  "Removed “{name}”.": "已移除“{name}”。",
  "No skills yet. Type “add skill” and the full path of a skill’s folder.":
    "还没有技能。输入“add skill”和技能文件夹的完整路径。",
  "Can use: {tools}": "可以使用：{tools}",
  "Give the full path of the skill’s folder.": "请给出技能文件夹的完整路径。",
  "Give the full path of the skill’s folder, starting with the drive.":
    "请给出技能文件夹的完整路径，从驱动器开始。",
  "Give the folder’s own path, without “..” in it.":
    "请给出文件夹本身的路径，不要包含“..”。",
  "There’s no SKILL.md in that folder.": "该文件夹中没有 SKILL.md。",
  "SKILL.md is a link to somewhere else, so Aether didn’t read it.":
    "SKILL.md 是指向别处的链接，所以 Aether 没有读取它。",
  "Aether couldn’t read that SKILL.md.": "Aether 无法读取那个 SKILL.md。",
  "SKILL.md must be plain UTF-8 text.": "SKILL.md 必须是纯 UTF-8 文本。",
  "Aether is already asking about a skill.": "Aether 已经在询问一个技能。",
  "Aether keeps at most 50 skills. Remove one first.":
    "Aether 最多保留 50 个技能。请先移除一个。",
  "Aether couldn’t save the skill. Nothing changed.":
    "Aether 无法保存该技能。没有任何改变。",
  "There’s no skill with that name.": "没有这个名字的技能。",
  "This skill’s file changed since you approved it, so it is off. Turn it on to look at it again.":
    "自你批准后此技能的文件已更改，因此已关闭。打开它即可再次查看。",
  "Aether’s copy of this skill is missing. Remove it and add it again.":
    "Aether 保存的此技能副本不见了。请移除后重新添加。",
  "This skill lists a tool Aether doesn’t have now, so it is off. Remove it or add a new version.":
    "此技能列出了 Aether 现在没有的工具，因此已关闭。请移除它或添加新版本。",
  "That skill has no steps to run.": "该技能没有可运行的步骤。",
  "That skill is off. Turn it on first.": "该技能已关闭。请先打开它。",
  "SKILL.md is larger than 32 KB.": "SKILL.md 大于 32 KB。",
  "SKILL.md has control characters in it.": "SKILL.md 中含有控制字符。",
  "SKILL.md has hidden characters in it.": "SKILL.md 中含有隐藏字符。",
  "SKILL.md has something that looks like a password or key in it.":
    "SKILL.md 中有看起来像密码或密钥的内容。",
  "SKILL.md must start with a --- header.":
    "SKILL.md 必须以 --- 开头的标头开始。",
  "SKILL.md’s header has no closing ---.": "SKILL.md 的标头没有结尾的 ---。",
  "A line in SKILL.md’s header isn’t “key: value”.":
    "SKILL.md 标头中有一行不是“key: value”。",
  "SKILL.md’s header has a key Aether doesn’t know. Only name, version, description, apps, tools, mcp and parameters.":
    "SKILL.md 标头中有 Aether 不认识的键。只能用 name、version、description、apps、tools、mcp 和 parameters。",
  "A key appears twice in SKILL.md’s header.":
    "SKILL.md 标头中有一个键出现了两次。",
  "SKILL.md needs a name, version, description and tools.":
    "SKILL.md 需要 name、version、description 和 tools。",
  "A skill’s name is up to 40 letters, numbers, spaces or hyphens.":
    "技能名称最多 40 个字母、数字、空格或连字符。",
  "A skill’s version looks like 1.0.0.": "技能版本的格式类似 1.0.0。",
  "A skill’s description is one line up to 300 characters.":
    "技能描述是一行，最多 300 个字符。",
  "The tools list is up to 20 tool names, separated by commas.":
    "工具列表最多 20 个工具名称，用逗号分隔。",
  "A tool is listed twice.": "有一个工具列了两次。",
  "The skill lists a tool Aether doesn’t have.":
    "该技能列出了 Aether 没有的工具。",
  "The skill lists a tool Aether never uses.":
    "该技能列出了 Aether 从不使用的工具。",
  "The skill uses an MCP tool whose server it doesn’t name.":
    "该技能使用了一个未写明服务器的 MCP 工具。",
  "Apps are up to 10 program names such as notepad.exe.":
    "应用最多 10 个程序名称，例如 notepad.exe。",
  "MCP servers are up to 5 plain names.": "MCP 服务器最多 5 个普通名称。",
  "Parameters are up to 5 plain names.": "参数最多 5 个普通名称。",
  "The instructions are longer than 4,000 characters.":
    "说明超过 4,000 个字符。",
  "SKILL.md has code in it. A skill is words and saved steps only.":
    "SKILL.md 中含有代码。技能只能是文字和保存的步骤。",
  "The skill’s steps use something it doesn’t list, or a step Aether doesn’t know.":
    "该技能的步骤使用了它没有列出的东西，或 Aether 不认识的步骤。",
  "The skill’s parameters don’t match the inputs its steps fill in.":
    "该技能的参数与其步骤要填写的输入不一致。",
  "Tier 1, asks as Ask before says": "第 1 级，按“操作前询问”的设置询问",
  "Tier 2, asks every time": "第 2 级，每次都询问",
  "Tier 3, asks every time, never by voice": "第 3 级，每次都询问，不能用语音",
  "Looks only": "只查看",
  "Changed since you approved it, off": "批准后已更改，已关闭",
  "Aether’s copy is missing": "Aether 的副本不见了",
  "Needs a tool Aether doesn’t have": "需要 Aether 没有的工具",
  "Give a folder on this PC, not a network or device path.":
    "请给出此电脑上的文件夹，而不是网络或设备路径。",
  // Phase 6: MCP servers (app/mcp).
  "Aether couldn’t do that.": "Aether 无法完成此操作。",
  "To add or change a tool server, type it in the bar.":
    "要添加或更改工具服务器，请在栏中输入。",
  "Couldn’t read the tool servers.": "无法读取工具服务器。",
  "Aether couldn’t change that.": "Aether 无法更改此项。",
  "Tool servers": "工具服务器",
  "None yet. To add one, type add mcp server, a name and the program in the bar.":
    "还没有。要添加，请在栏中输入 add mcp server、名称和程序。",
  "{program} · {count} tools": "{program} · {count} 个工具",
  "{program} · off": "{program} · 已关闭",
  "Each tool asks before it runs. What it answers is only shown to you and never changes what Aether may do.":
    "每个工具运行前都会询问。它的回答只显示给你，绝不会改变 Aether 可以做的事。",
  "A server name is a short lowercase word, like files.":
    "服务器名称是一个简短的小写单词，例如 files。",
  "Type the program after the name: add mcp server files C:\\Tools\\files-server.exe":
    "在名称后输入程序：add mcp server files C:\\Tools\\files-server.exe",
  "Name the program by its full path, or by a name Windows finds.":
    "请用完整路径或 Windows 能找到的名称指定程序。",
  "Aether can’t find that program.": "Aether 找不到该程序。",
  "Aether starts only an .exe program as a server. A .cmd, .bat or script needs a shell, and Aether never starts one.":
    "Aether 只把 .exe 程序作为服务器启动。.cmd、.bat 或脚本需要命令行程序，而 Aether 从不启动它。",
  "Aether never starts a command shell, PowerShell or a script host as a server.":
    "Aether 从不把命令行、PowerShell 或脚本宿主作为服务器启动。",
  "Up to 16 arguments, each up to 512 characters.":
    "最多 16 个参数，每个最多 512 个字符。",
  "Aether doesn’t start a program with code written on the line. Point it at the server’s file instead.":
    "Aether 不会用写在命令行上的代码启动程序。请改为指向服务器的文件。",
  "A quote isn’t closed.": "有引号没有闭合。",
  "it takes lists or groups of values": "它接受列表或成组的值",
  "its schema uses words Aether doesn’t check":
    "其架构使用了 Aether 不检查的关键字",
  "it accepts inputs it doesn’t name": "它接受未命名的输入",
  "it takes more than 16 inputs": "它的输入超过 16 个",
  "its schema is too long": "其架构太长",
  "its description is too long": "其说明太长",
  "its name is taken": "其名称已被占用",
  "its name can’t be used": "其名称无法使用",
  "its schema can’t be checked": "无法检查其架构",
  "To add a server, type: add mcp server <name> <program> <arguments>.":
    "要添加服务器，请输入：add mcp server <name> <program> <arguments>。",
  "There’s already a server called {name}.": "已经有名为 {name} 的服务器。",
  "Aether keeps up to 8 servers. Remove one first.":
    "Aether 最多保留 8 个服务器。请先移除一个。",
  "Finish adding the other server first.": "请先完成添加另一个服务器。",
  none: "无",
  "Start {program} to see the tools it offers?":
    "启动 {program} 以查看它提供的工具？",
  "Program: {value}": "程序：{value}",
  "Arguments: {value}": "参数：{value}",
  "Folder: {value}": "文件夹：{value}",
  "It starts without your keys or sign-ins and ends after listing its tools. Its own internet use is up to it; Aether adds no destination.":
    "它启动时没有你的密钥或登录信息，列出工具后即结束。它自己如何使用互联网由它决定；Aether 不添加任何目标地址。",
  "Start it": "启动",
  "Not added. Nothing was started.": "未添加。没有启动任何程序。",
  "Aether couldn’t make the server’s folder. Nothing was added.":
    "Aether 无法创建服务器的文件夹。没有添加任何内容。",
  "That server offers more than 32 tools. Nothing was added.":
    "该服务器提供超过 32 个工具。没有添加任何内容。",
  "That server offers no tool Aether can check. Nothing was added.":
    "该服务器没有 Aether 能检查的工具。没有添加任何内容。",
  "• {tool}, {count} inputs": "• {tool}，{count} 个输入",
  "• {tool}: {why}": "• {tool}：{why}",
  "Add {name} with {count} tools?": "添加 {name} 及其 {count} 个工具？",
  "Not offered:": "不提供：",
  "Each tool asks you before it runs, and shows you the values it sends. What it answers is shown to you and nothing else.":
    "每个工具运行前都会询问你，并显示它要发送的值。它的回答只显示给你，不会用于其他任何事。",
  "Add server": "添加服务器",
  "Don’t add": "不添加",
  "Not added.": "未添加。",
  "Aether couldn’t save the server. Nothing was added.":
    "Aether 无法保存该服务器。没有添加任何内容。",
  "Added {name}. Its tools ask you before each run.":
    "已添加 {name}。它的工具每次运行前都会询问你。",
  "Stopped. Nothing was added.": "已停止。没有添加任何内容。",
  "The program didn’t answer in time. Nothing was added.":
    "程序没有及时回答。没有添加任何内容。",
  "The program sent too much. Nothing was added.":
    "程序发送的内容太多。没有添加任何内容。",
  "The program couldn’t start. Nothing was added.":
    "程序无法启动。没有添加任何内容。",
  "The program didn’t answer as an MCP server. Nothing was added.":
    "程序没有以 MCP 服务器的方式回答。没有添加任何内容。",
  "There’s no server called {name}.": "没有名为 {name} 的服务器。",
  "Remove {name}?": "移除 {name}？",
  "Its {count} tools go from Aether. Its folder and the program stay on this PC.":
    "它的 {count} 个工具将从 Aether 移除。它的文件夹和程序会留在这台电脑上。",
  "Kept.": "已保留。",
  "Aether couldn’t save that. Nothing changed.":
    "Aether 无法保存。没有任何更改。",
  "Removed {name}.": "已移除 {name}。",
  "{name} is already on.": "{name} 已经打开。",
  "{name} is already off.": "{name} 已经关闭。",
  "{name} is on. Its tools ask you before each run.":
    "{name} 已打开。它的工具每次运行前都会询问你。",
  "{name} is off. Aether won’t start it.": "{name} 已关闭。Aether 不会启动它。",
  "There’s no server tool called {tool}.": "没有名为 {tool} 的服务器工具。",
  "{tool} already runs without asking.": "{tool} 已经不询问就运行。",
  "{tool} already asks first.": "{tool} 已经会先询问。",
  "Let {tool} run without asking?": "让 {tool} 不询问就运行？",
  "Only when it just reads. Aether can’t check what another program does: mark it only if you know it changes nothing.":
    "仅当它只读取时。Aether 无法检查其他程序做了什么：只有在你确定它不更改任何内容时才这样标记。",
  "Don’t ask": "不询问",
  "Keep asking": "继续询问",
  "It still asks first.": "它仍会先询问。",
  "{tool} now runs without asking.": "{tool} 现在不询问就运行。",
  "{tool} asks first again.": "{tool} 又会先询问了。",
  "That isn’t a server tool Aether has.": "这不是 Aether 拥有的服务器工具。",
  "The tool’s values didn’t pass Aether’s checks, so it didn’t run.":
    "该工具的值未通过 Aether 的检查，因此没有运行。",
  "Another server tool is still running.": "另一个服务器工具仍在运行。",
  "{key}: {value}": "{key}：{value}",
  "Run {tool} from {name}?": "运行 {name} 的 {tool}？",
  "No values.": "没有值。",
  "Your AI asked for this. {program} runs it. What it answers is shown to you; Aether doesn’t act on it.":
    "这是你的 AI 请求的。由 {program} 运行。它的回答会显示给你；Aether 不会据此行动。",
  "Not run.": "未运行。",
  "Aether couldn’t write its journal, so the tool didn’t run.":
    "Aether 无法写入日志，因此该工具没有运行。",
  "{name} now offers different tools, so Aether turned it off. Add it again to see them.":
    "{name} 现在提供不同的工具，因此 Aether 关闭了它。重新添加即可查看。",
  "{name} didn’t answer in time, so Aether ended it.":
    "{name} 没有及时回答，因此 Aether 结束了它。",
  "{name} sent too much, so Aether ended it.":
    "{name} 发送的内容太多，因此 Aether 结束了它。",
  "{name} couldn’t run the tool.": "{name} 无法运行该工具。",
  "{name} said the tool failed:": "{name} 表示该工具失败了：",
  "{name} answered:": "{name} 的回答：",
  "(No words.)": "（没有文字。）",
  "(Shortened.)": "（已缩短。）",
  "({count} parts that aren’t words weren’t shown.)":
    "（有 {count} 个非文字部分没有显示。）",
  // My notes (M2, app/notes.js).
  "Your notes are off. Type “notes on” or turn them on in Settings.":
    "笔记已关闭。输入“notes on”或在设置中打开。",
  "Nothing was saved.": "没有保存任何内容。",
  "That looks like a password, key or token, so it wasn’t saved. Notes are kept in plain text on this PC.":
    "这看起来像密码、密钥或令牌，所以没有保存。笔记以纯文本形式保存在这台电脑上。",
  "A note is up to 200 characters. Nothing was saved.":
    "一条笔记最多 200 个字符。没有保存任何内容。",
  "A note is one line. Nothing was saved.":
    "一条笔记只能有一行。没有保存任何内容。",
  "A note is one line of plain text. Nothing was saved.":
    "一条笔记是一行纯文本。没有保存任何内容。",
  "You have 200 notes. Remove one first. Nothing was saved.":
    "你已有 200 条笔记。请先删除一条。没有保存任何内容。",
  "That note is already gone.": "那条笔记已经没有了。",
  "Couldn’t save to this PC. Nothing changed.":
    "无法保存到这台电脑。没有任何更改。",
  "Type what to remember after “remember”.": "在“remember”后输入要记住的内容。",
  "That’s already in your notes.": "笔记里已经有这条了。",
  "Saved to your notes: “{note}”": "已保存到你的笔记：“{note}”",
  "Changed to: “{note}”": "已改为：“{note}”",
  "Forgot: “{note}”": "已忘记：“{note}”",
  "Private: Claude never sees this note.": "私密：Claude 永远看不到这条笔记。",
  "Claude can see this note.": "Claude 可以看到这条笔记。",
  "Notes are on. Claude sees up to 5 of your notes with each request.":
    "笔记已打开。每次请求，Claude 最多看到你的 5 条笔记。",
  "Notes are off. Claude sees none of them, and nothing is saved.":
    "笔记已关闭。Claude 看不到任何笔记，也不会保存任何内容。",
  "No notes yet. Type “remember” and a preference, like “remember I use metric units”.":
    "还没有笔记。输入“remember”和一个偏好，例如“remember I use metric units”。",
  "Your notes are off: Claude sees none of them.":
    "你的笔记已关闭：Claude 看不到任何笔记。",
  "Claude sees up to 5 of your notes with each request. Private ones never.":
    "每次请求，Claude 最多看到你的 5 条笔记。私密笔记永远看不到。",
  "(private)": "（私密）",
  "Which note? Type “forget note” and its number from “show my notes”.":
    "哪一条？输入“forget note”和“show my notes”中的编号。",
  "No note matches that. Type “show my notes” to see them.":
    "没有匹配的笔记。输入“show my notes”查看。",
  "More than one note matches. Type “forget note” and its number from “show my notes”.":
    "有多条笔记匹配。输入“forget note”和“show my notes”中的编号。",
  "To see or change your notes, type it in the bar or use Settings.":
    "要查看或更改笔记，请在栏中输入，或使用设置。",
  "Couldn’t read your notes.": "无法读取你的笔记。",
  "My notes": "我的笔记",
  "Claude sees up to 5 of your notes with each request":
    "每次请求，Claude 最多看到你的 5 条笔记",
  "Add a note, like “I use metric units”": "添加笔记，例如“我使用公制单位”",
  "Add a note": "添加笔记",
  "Use my notes": "使用我的笔记",
  "Notes are off. Claude sees none of them and nothing new is saved. You can still see, export and delete them.":
    "笔记已关闭。Claude 看不到任何笔记，也不会保存新内容。你仍可以查看、导出和删除它们。",
  "Private: only you see it": "私密：只有你能看到",
  "Claude can see it": "Claude 可以看到",
  "No notes yet. Write a preference or a fact you want Claude to know. Only you can add one: nothing on the screen, in a file or from Claude can.":
    "还没有笔记。写下你希望 Claude 知道的偏好或事实。只有你能添加：屏幕、文件或 Claude 都不能。",
  "You have 200 notes. Remove one first.": "你已有 200 条笔记。请先删除一条。",
  "Kept only on {computer}, in plain text. Don’t write passwords or keys here. The notes that fit a request go to Claude with it; nothing else leaves {computer}.":
    "只以纯文本保存在 {computer} 上。不要在这里写密码或密钥。与请求相关的笔记会随请求发送给 Claude；其他内容都不会离开 {computer}。",
  "Export…": "导出…",
  Private: "私密",
  Note: "笔记",
  "Notes are off, so this note can’t be changed. You can remove it.":
    "笔记已关闭，所以这条笔记无法更改。你可以删除它。",
  "Only you see a private note. Claude never does.":
    "私密笔记只有你能看到，Claude 永远看不到。",
};

const traditionalChinese = {
  // A typed watch (WATCH-1 to WATCH-12).
  "{name} came to the front, so Aether stopped watching. It never looks at {name}.":
    "{name} 到了最前面，所以 Aether 停止了觀看。它從不查看 {name}。",
  "Nothing was sent. Your request is still in the field.":
    "沒有傳送任何內容。你的要求仍在輸入框中。",
  "You stopped it. Nothing was sent.": "你已停止。沒有傳送任何內容。",
  "Aether couldn’t keep its own bar out of the pictures, so it stopped watching. Nothing was sent.":
    "Aether 無法讓自己的列不出現在畫面中，所以停止了觀看。沒有傳送任何內容。",
  "Aether can watch for {least} to {most} seconds.":
    "Aether 可以觀看 {least} 到 {most} 秒。",
  "Watching the screen works on Windows only.": "觀看螢幕僅適用於 Windows。",
  "Only Claude can watch the screen. Choose it in Settings.":
    "只有 Claude 可以觀看螢幕。請在設定中選擇它。",
  "Watching, {now} of {total} s. Goes to Claude":
    "正在觀看，{now}/{total} 秒。將傳送給 Claude",
  "Claude saw a few moments, not the whole video, and heard nothing. It can miss fast action and small text.":
    "Claude 只看到幾個瞬間，不是整段影片，也沒有聽到聲音。它可能會漏掉快速動作和小字。",
  "Watching is off": "觀看已關閉",
  "To use this, turn on {name} in Settings, More.":
    "要使用此功能，請在「設定」的「更多」中開啟 {name}。",
  "Open Settings": "開啟設定",
  "Let Claude watch video": "允許 Claude 觀看影片",
  "Each time you type “watch”, a few moments of your whole screen go to Claude. That includes anything on top, like a message that pops up.":
    "每次你輸入「watch」，整個螢幕的幾個瞬間就會傳送給 Claude。這包括顯示在最上層的任何內容，例如彈出的訊息。",
  "Claude can’t see your screen yet": "Claude 還看不到你的螢幕",
  "Turn on pictures for Claude first. You do that by running the picture check on this PC.":
    "請先為 Claude 開啟圖片功能。在這台電腦上執行圖片檢查即可開啟。",
  // Routing and sorting what you say (ROUTE, SORT).
  "These are built-in commands. Send them one at a time to run them here, or start with “use Claude for this:” to ask Claude for all of it.":
    "這些是內建指令。逐條傳送即可在這裡執行，或以「用Claude：」開頭，讓 Claude 處理全部。",
  "Go on. Send it when the instruction is finished.":
    "請繼續。說完整後再傳送。",
  "More than one task fits. Start with “new task:” to keep it separate, or stop the other task first.":
    "有不只一個任務符合。以「新任務：」開頭可單獨進行，或先停止另一個任務。",
  "Add this to the last task, or start a new one? Start with “also” to add it, or “new task:” for a new one.":
    "加到上一個任務，還是新建一個？以「還有」開頭即可加入，以「新任務：」開頭則新建。",
  "Adding to: {task} · type “new task” to undo":
    "加入：{task} · 輸入「新任務」可復原",
  "Adding to: {task}": "加入：{task}",
  "Nothing to separate.": "沒有可分開的任務。",
  "Kept as a new task.": "已作為新任務。",
  "Aether has already acted on it. Stop it, then ask again.":
    "Aether 已經開始操作。請先停止，再重新提出。",
  "Nothing of yours is running.": "沒有你的任務在執行。",
  // The working indicator (WORK-1 to WORK-8).
  "{keys} stops": "按 {keys} 停止",
  // Autonomous mode (AUTO-1 to AUTO-9).
  "Autonomous mode ended: time is up.": "自主模式已結束：時間到了。",
  "Autonomous mode ended: you stopped it.": "自主模式已結束：你停止了它。",
  "Autonomous mode ended: you took over.": "自主模式已結束：你接管了操作。",
  "Autonomous mode ended: the computer slept.":
    "自主模式已結束：電腦進入了睡眠。",
  "Autonomous mode ended: a step failed.": "自主模式已結束：有一步失敗了。",
  "{steps} steps, {sends} sent.": "{steps} 步，已傳送 {sends} 則。",
  "Aether doesn’t click its own windows.": "Aether 不會點選自己的視窗。",
  "Not while Aether is working. Stop first.":
    "Aether 工作時不能更改。請先停止。",
  "Autonomous mode lasts 1 minute to 4 hours.":
    "自主模式可持續 1 分鐘到 4 小時。",
  "Autonomous for {minutes} min. Risky steps still ask.":
    "自主模式 {minutes} 分鐘。有風險的步驟仍會詢問。",
  "Autonomous · this task · Stop": "自主 · 本任務 · 停止",
  "Autonomous · {minutes} min · Stop": "自主 · {minutes} 分鐘 · 停止",
  "Stop autonomous mode": "停止自主模式",
  "Procedure versions": "流程版本",
  // Learned procedures: run, blanks, editor, dry run, versions (8C, 8D).
  "Run a procedure": "執行流程",
  Run: "執行",
  "Edit procedure": "編輯流程",
  "Always asks first": "總是先詢問",
  "Ask as usual": "照常詢問",
  "Always ask": "總是詢問",
  "Dry run": "試執行",
  "No earlier versions.": "沒有更早的版本。",
  Restore: "還原",
  Edit: "編輯",
  Try: "試試",
  Versions: "版本",
  "Run {name}": "執行 {name}",
  "Aether is busy. Try again when it has finished.":
    "Aether 正在忙。完成後再試。",
  "Bring {app} to the front, then press Try.":
    "把 {app} 放到最前面，然後按「試試」。",
  "Type “run {name}” in the bar, or press Run beside it. Nothing ran.":
    "在列中輸入「執行 {name}」，或按旁邊的「執行」。什麼都沒有執行。",
  "That procedure no longer exists. Nothing ran.":
    "該流程已不存在。什麼都沒有執行。",
  "The procedure changed. Nothing ran.": "流程已變更。什麼都沒有執行。",
  "Cancelled. Nothing ran.": "已取消。什麼都沒有執行。",
  "Type blank {n} of {count} in the bar.":
    "在列中輸入第 {n} 個空白（共 {count} 個）。",
  "Every blank is filled. Press Run in Tasks.":
    "所有空白都已填好。在工作中按「執行」。",
  "Renamed. Press Save to keep it.": "已重新命名。按「儲存」來保留。",
  "Saved. The earlier version is kept.": "已儲存。較早的版本也會保留。",
  "Restored. The version it replaced is kept.":
    "已還原。被取代的版本也會保留。",
  "Aether couldn’t restore that version.": "Aether 無法還原該版本。",
  "Blank {n} of {count}: what goes in “{field}”. Type it in the bar.":
    "第 {n} 個空白（共 {count} 個）：填入「{field}」的內容。在列中輸入。",
  "Blank {n} of {count}. Type it in the bar.":
    "第 {n} 個空白（共 {count} 個）。在列中輸入。",
  "Every blank is filled. Each step still asks you first.":
    "所有空白都已填好。每一步仍會先詢問你。",
  "Editing {name}": "正在編輯 {name}",
  "Type “rename to” and a name to rename it.":
    "輸入「重新命名為」和名稱來重新命名。",
  "Dry run of {name}": "{name} 的試執行",
  "Nothing was clicked or typed.": "沒有點按或輸入任何內容。",
  "Looking for each step’s target…": "正在尋找每一步的目標…",
  "Versions of {name}": "{name} 的版本",
  "Version {rev} · {count} steps": "版本 {rev} · {count} 步",
  "Step {step} can only be found by where it was, and Aether never guesses a position. Delete it in Edit, then run again. Nothing ran.":
    "第 {step} 步只能按原來的位置找到，而 Aether 從不猜測位置。在「編輯」中刪除它，然後再執行。什麼都沒有執行。",
  "Step {step} has no name Aether can find it by. Delete it in Edit, then run again. Nothing ran.":
    "第 {step} 步沒有 Aether 能用來尋找的名稱。在「編輯」中刪除它，然後再執行。什麼都沒有執行。",
  "This procedure is too long to run. Nothing ran.":
    "這個流程太長，無法執行。什麼都沒有執行。",
  "Aether can’t run a step of this procedure. Nothing ran.":
    "Aether 無法執行這個流程中的某一步。什麼都沒有執行。",
  "This procedure can’t be run. Nothing ran.":
    "這個流程無法執行。什麼都沒有執行。",
  "Found here and outlined.": "已在這裡找到並標出。",
  "Not in this window now. It may appear after an earlier step.":
    "現在不在這個視窗中。它可能會在前一步之後出現。",
  "More than one control fits. A run would stop here.":
    "有多個控制項符合。執行時會在這裡停下。",
  "Found, but it can’t be used now.": "找到了，但現在無法使用。",
  "Not sure enough to use it. A run would stop here.":
    "不夠確定，無法使用。執行時會在這裡停下。",
  "Types the blank into the field that has the keyboard.":
    "把空白內容輸入到有鍵盤焦點的欄位中。",
  "Paused · The program in front isn’t the one this procedure runs in. Nothing more was done.":
    "已暫停 · 最前面的程式不是這個流程執行的程式。沒有再做任何事。",
  "Paused · The field that has the keyboard isn’t the kind this procedure types into. Nothing more was done.":
    "已暫停 · 有鍵盤焦點的欄位不是這個流程要輸入的那種。沒有再做任何事。",
  "Paused · The window this procedure waits for didn’t appear. Nothing more was done.":
    "已暫停 · 這個流程等待的視窗沒有出現。沒有再做任何事。",
  "Paused · The procedure changed. Nothing more was done.":
    "已暫停 · 流程已變更。沒有再做任何事。",
  "A procedure needs at least one step.": "流程至少需要一步。",
  "The procedure changed. Open it again.": "流程已變更。請重新開啟。",
  "This step always asks first.": "這一步總是先詢問。",
  "Procedure complete": "流程已完成",
  "Paused · No visible change. Procedure paused.":
    "已暫停 · 沒有可見的變化。流程已暫停。",
  // Proactive suggestions (Phase 9).
  Suggestions: "建議",
  "Do it": "執行",
  Never: "不再提示",
  "{count} kinds on": "已開啟 {count} 種",
  Off: "關",
  On: "開",
  Done: "完成",
  Choose: "選擇",
  "Suggestions use only Aether’s own task history and procedures, never your screen or files. At most {count} a day.":
    "建議只使用 Aether 自己的任務記錄和流程，絕不使用你的螢幕或檔案。每天最多 {count} 則。",
  "Suggestion history": "建議記錄",
  Notes: "備註",
  "Aether has a suggestion. Open Tasks to see it.":
    "Aether 有一則建議。開啟工作查看。",
  "Comes when Aether can run learned procedures":
    "Aether 能執行學會的流程後提供",
  "That task can no longer be carried on. Nothing ran.":
    "該工作已無法繼續。沒有執行任何內容。",
  "Next time, ask Aether to run {name}.": "下次請讓 Aether 執行 {name}。",
  "Type “watch how I do this” in the bar, then do it once. Aether shows the steps before anything is kept.":
    "在列中輸入「看我怎麼做」，然後做一遍。儲存任何內容之前，Aether 會先顯示步驟。",
  "You’ve done the same {steps} steps {count} times. Show Aether once and keep them as a procedure?":
    "你已經把同樣的 {steps} 個步驟做了 {count} 次。給 Aether 示範一次並儲存為流程？",
  "Why: your task history has them {count} times in the last 30 days.":
    "原因：最近 30 天的工作記錄中出現了 {count} 次。",
  "Show how": "查看方法",
  "Carry on the task you paused?": "繼續你暫停的工作？",
  "Why: it has been paused for {hours} h and can still be carried on.":
    "原因：它已暫停 {hours} 小時，仍可繼續。",
  "You usually run {name} about now. Run it?":
    "你通常在這個時間執行 {name}。現在執行？",
  "Why: it ran around this time on {days} different days.":
    "原因：它在 {days} 個不同的日子裡這個時間左右執行過。",
  "Run it": "執行",
  "{name} does these same steps. Use it next time?":
    "{name} 做的就是這些步驟。下次用它？",
  "Why: your last task did the same {steps} steps as {name}.":
    "原因：你上一個工作做了與 {name} 相同的 {steps} 個步驟。",
  "Got it": "知道了",
  "Repeated steps": "重複的步驟",
  "Paused tasks": "暫停的工作",
  "Usual times": "常用時間",
  "A simpler way": "更簡單的方法",
  "You chose it": "你選擇了它",
  "Never again": "不再提示",
  Dismissed: "已關閉",
  Tasks: "任務",
  Running: "正在執行",
  Waiting: "等待中",
  Scheduled: "已排程",
  Finished: "已完成",
  Up: "上移",
  Down: "下移",
  Pause: "暫停",
  "No tasks.": "沒有任務。",
  "A task from before Aether restarted": "Aether 重新啟動前的任務",
  "{count} queued": "{count} 個排隊中",
  "That task never began, so there is nothing to carry on. Ask again.":
    "該任務從未開始，沒有可繼續的內容。請重新提出要求。",
  "Too many tasks are waiting. Ask again when one has finished.":
    "等待中的任務太多。請在其中一個完成後再提出要求。",
  "Carried on.": "已繼續。",
  "Aether can carry on only the last task you paused.":
    "Aether 只能繼續你最後暫停的任務。",
  "Paused · You paused this task.": "已暫停 · 你暫停了這個任務。",
  "Paused · Enough requests to Claude are in flight. Try again in a moment.":
    "已暫停 · 傳給 Claude 的請求已經夠多了。請稍後再試。",
  "Paused · Aether restarted.": "已暫停 · Aether 已重新啟動。",
  "Waiting for you · This needs the mouse and keyboard.":
    "等你處理 · 這需要滑鼠和鍵盤。",
  "Done.": "完成。",
  "The task failed.": "任務失敗。",
  "Replaced by a new request.": "已被新的請求取代。",
  "Save or discard your changes first.": "請先儲存或捨棄變更。",
  "Waiting until you stop typing…": "正在等你停止打字…",
  "Waiting until you let go of the mouse…": "正在等你放開滑鼠…",
  "Waiting until you stop moving the mouse…": "正在等你停止移動滑鼠…",
  "Waiting until the full-screen app is closed…": "正在等全螢幕應用程式關閉…",
  "Paused · You were using the computer, so Aether did nothing. Ask again.":
    "已暫停 · 你正在使用電腦，所以 Aether 什麼也沒做。請重新發出指令。",
  "Finished, but Aether couldn’t confirm the result.":
    "已完成，但 Aether 無法確認結果。",
  "Voice that speaks": "朗讀使用的聲音",
  "Windows, on this computer": "本機的 Windows",
  "Test voice": "試聽聲音",
  "This is how Aether sounds.": "這就是 Aether 的聲音。",
  "No voice on this computer can say this. Add one in Windows Settings under Time & language.":
    "此電腦上沒有能朗讀這段話的聲音。請在 Windows 設定的「時間與語言」中新增。",
  "Windows lists no voice on this computer yet. Replies stay on screen.":
    "Windows 尚未列出此電腦上的聲音。回覆只會顯示在螢幕上。",
  "No Hindi voice is installed, so Hindi replies stay on screen. Add Hindi with speech in Windows Settings under Time & language.":
    "未安裝印地語聲音，因此印地語回覆只會顯示在螢幕上。請在 Windows 設定的「時間與語言」中新增含語音的印地語。",
  "Some languages have no voice on this computer, so those replies stay on screen. Add one in Windows Settings under Time & language.":
    "部分語言在此電腦上沒有聲音，這些回覆只會顯示在螢幕上。請在 Windows 設定的「時間與語言」中新增。",
  Speaking: "正在朗讀",
  "Speak replies": "朗讀回覆",
  "When I spoke the request": "我用語音提出請求時",
  "Typed requests stay silent.": "輸入的請求不會朗讀。",
  Always: "一律",
  "Aether says its reply with Windows’ own voice on {computer}. Nothing is sent or saved.":
    "Aether 使用 {computer} 上 Windows 內建的聲音朗讀回覆。不會傳送或儲存任何內容。",
  "The rest is on screen.": "其餘內容在螢幕上。",
  Reply: "回覆",
  "Aether doesn’t look at or control {name}.": "Aether 不會查看或控制 {name}。",
  "This app is protected": "此應用程式受保護",
  "Aether did the first part, but can’t tell if it’s finished. Check the screen, then ask for the next step.":
    "Aether 已完成第一部分，但無法確定是否已全部完成。請查看螢幕，然後提出下一步。",
  "Your voice and screen go to {service} until you stop. This can cost money.":
    "在你停止之前，聲音和螢幕會持續傳送給 {service}。可能會產生費用。",
  "Encrypted on {computer}. Only ever sent to Google. On its free plan, Google may use what you send to improve its products.":
    "在{computer}上加密儲存。只會傳送給 Google。使用免費版時，Google 可能會用你傳送的內容改進其產品。",
  "Stop what Aether is doing, then check for updates again to restart.":
    "請先停止 Aether 的操作，然後再次檢查更新以重新啟動。",
  "ChatGPT isn’t connected yet": "ChatGPT 尚未連接",
  "Nothing has changed. You can try again or choose another way.":
    "沒有任何變更。你可以重試或選擇其他方式。",
  "Sign in": "登入",
  "Choose another way": "選擇其他方式",
  "Add the ChatGPT connector": "加入 ChatGPT 連接器",
  "A small helper from OpenAI": "OpenAI 提供的小型輔助程式",
  "Opens in your browser": "在瀏覽器中開啟",
  "Pick the best model on your plan": "選擇你方案中最合適的模型",
  "Needs to see the screen and answer quickly": "需要能看螢幕並快速回答",
  "Connecting ChatGPT": "正在連接 ChatGPT",
  "Aether handles each of these for you.": "Aether 會替你完成每一步。",
  "{done} of {total} MB": "{done} / {total} MB",
  "{done} of {total} GB": "{done} / {total} GB",
  Added: "已加入",
  "ChatGPT is connected": "ChatGPT 已連接",
  "Aether picked {model}. You can change it in Settings.":
    "Aether 選擇了 {model}。你可以在設定中更改。",
  "Enough memory": "記憶體充足",
  "Enough storage": "儲存空間充足",
  "Good at questions and simple steps. ChatGPT does better at longer tasks.":
    "擅長回答問題和簡單操作。較長的任務更適合 ChatGPT。",
  Download: "下載",
  "Private on {computer}": "在{computer}上保持私密",
  "Your screen and voice stay here. Works offline once downloaded.":
    "你的螢幕和聲音不會離開這裡。下載後可離線使用。",
  "Needs {size} GB": "需要 {size} GB",
  "Needs {size} GB free": "需要 {size} GB 可用空間",
  "Free {size} GB, then check again": "請騰出 {size} GB，然後重新檢查",
  "{size} GB free": "可用 {size} GB",
  "Continue while it downloads": "下載時繼續",
  Checking: "正在檢查",
  "The download stopped. What’s here is kept. Check your internet connection, then carry on.":
    "下載已停止。已下載的部分會保留。請檢查網路連線，然後繼續。",
  "Check again": "重新檢查",
  Resume: "繼續下載",
  "This needs the Aether app for macOS or Windows. Connect Ollama or another server instead.":
    "這需要 macOS 或 Windows 版 Aether 應用程式。你可以改為連接 Ollama 或其他伺服器。",
  "This model needs more memory than {computer} has. ChatGPT or an API key works well here.":
    "這個模型需要的記憶體超過了{computer}。使用 ChatGPT 或 API 金鑰效果會很好。",
  "Paste a key": "貼上金鑰",
  "Checking…": "正在檢查…",
  "Not accepted": "未被接受",
  "Encrypted on {computer}. Only ever sent to {service}, never to Aether.":
    "在{computer}上加密儲存。只會傳送給 {service}，絕不會傳送給 Aether。",
  "Encrypted on {computer}. Only ever sent to the service it belongs to.":
    "在{computer}上加密儲存。只會傳送給它所屬的服務。",
  "A few services use keys like this. Which one is yours from?":
    "有幾個服務使用這種金鑰。你的來自哪一個？",
  "Aether doesn’t recognize this key. It works with keys from":
    "Aether 無法辨識這個金鑰。它支援以下服務的金鑰",
  "Works with keys from these. Choose one to get a key.":
    "支援以下服務的金鑰。選擇一個即可取得金鑰。",
  "Paste your API key": "貼上你的 API 金鑰",
  "Aether works out who it’s from and suggests a model. You’ll find more in Settings.":
    "Aether 會辨識它的來源並建議模型。設定中還有更多選擇。",
  "Server address": "伺服器位址",
  "Key, only if your server needs one": "金鑰（僅當伺服器需要時）",
  Connect: "連接",
  "This address isn’t encrypted. Fine at home, but others on a shared network could see what’s sent.":
    "此位址未加密。在家使用沒有問題，但在共用網路中，他人可能看到傳送的內容。",
  "Your screen and requests go only to this address. Voice stays on {computer}.":
    "你的螢幕和請求只會傳送到此位址。語音保留在{computer}上。",
  Testing: "正在測試",
  Connected: "已連接",
  "Can see your screen. Passed a quick test.":
    "能看到你的螢幕。已通過快速測試。",
  "Can’t see pictures, so it can’t help on screen.":
    "無法查看圖片，因此不能協助螢幕操作。",
  "Not tested yet.": "尚未測試。",
  "No answer from this address.": "此位址沒有回應。",
  "No answer": "沒有回應",
  "Not connected": "未連接",
  "Nothing answered there. Check that the server is on, allows connections from other computers, and is on the same network.":
    "那裡沒有回應。請檢查伺服器是否已開啟、是否允許其他電腦連線，以及是否在同一網路中。",
  "Anything that speaks the OpenAI API works, like Ollama, LM Studio or vLLM.":
    "任何支援 OpenAI API 的伺服器都可以，例如 Ollama、LM Studio 或 vLLM。",
  "Off. Aether can explain and point, but can’t click.":
    "已關閉。Aether 可以說明和指示，但無法點按。",
  "Off. Aether can’t find things on your screen.":
    "已關閉。Aether 無法在螢幕上尋找內容。",
  "Continue for now": "暫時繼續",
  "Open System Settings": "開啟系統設定",
  "Choose a screen": "選擇螢幕",
  "Open it from the tray": "從系統匣開啟",
  "Other apps already use the usual shortcuts. You can choose your own keys in Settings.":
    "常用的快速鍵已被其他應用程式佔用。你可以在設定中自選按鍵。",
  "Call it from anywhere": "隨時隨地叫出",
  "Press {keys} together.": "同時按下 {keys}。",
  "Try it for real": "實際試一試",
  "Follow the panel on your desktop.": "請依照桌面上的面板操作。",
  "Voice through {service}": "透過 {service} 使用語音",
  "Voice on {computer}": "語音在{computer}上處理",
  "Voice is off.": "語音已關閉。",
  "No AI yet.": "尚未選擇 AI。",
  "Screen access": "螢幕權限",
  "Screen access is off.": "螢幕權限已關閉。",
  "Aether is ready": "Aether 已準備就緒",
  "Press {keys} whenever you need it. It’s also in your menu bar and Dock.":
    "需要時按 {keys}。它也在選單列和 Dock 中。",
  "Press {keys} whenever you need it. It’s also in your tray and taskbar.":
    "需要時按 {keys}。它也在系統匣和工作列中。",
  "Open it from the tray whenever you need it.": "需要時從系統匣開啟。",
  "Start using Aether": "開始使用 Aether",
  "Voice couldn’t start. You can skip this and type, then try again later.":
    "無法啟動語音。你可以略過並打字，稍後再試。",
  "Heard {words}. Now try {phrase}.": "聽到了{words}。現在試試{phrase}。",
  "It heard you": "它聽到了",
  "That happened on {computer}. The sound was never saved or sent.":
    "這一切都在{computer}上完成。聲音從未被儲存或傳送。",
  "There it is": "就是它",
  "Same keys to hide it. You can pick a different shortcut in Settings.":
    "按相同的鍵即可隱藏。你可以在設定中更換快速鍵。",
  "No answer, so Aether stopped": "沒有回應，Aether 已停止",
  Stopped: "已停止",
  "Aether waits 24 seconds, then cancels to be safe.":
    "Aether 會等待 24 秒，然後為安全起見取消。",
  "Everything is still as it was, in case you cancelled by accident.":
    "一切保持原樣，如果你是誤取消，可以重試。",
  Discard: "放棄",
  "Ask me again": "再問我一次",
  "Did that work?": "成功了嗎？",
  "Aether clicked, but nothing on screen changed. It stopped so it doesn’t click twice.":
    "Aether 已點按，但螢幕沒有變化。為避免重複點按，它已停止。",
  "Look again": "再看一次",
  "Getting Aether {version}": "正在下載 Aether {version}",
  "It restarts in a few seconds and keeps your settings.":
    "幾秒內會重新啟動，並保留你的設定。",
  Restart: "重新啟動",
  "Setup isn’t finished": "設定尚未完成",
  "Some access is off": "部分權限未開啟",
  "Moving the mouse": "正在移動滑鼠",
  Clicking: "正在點按",
  Typing: "正在輸入",
  "Pressing keys": "正在按鍵",
  Scrolling: "正在捲動",
  "Taking a screenshot": "正在截圖",
  Recording: "正在錄製",
  Thinking: "正在思考",
  "Checking the result": "正在檢查結果",
  "Connecting to ChatGPT": "正在連接到 ChatGPT",
  "There isn’t enough free space for the ChatGPT connector.":
    "可用空間不足，無法安裝 ChatGPT 連接器。",
  "The ChatGPT connector didn’t arrive intact, so Aether threw it away. Try again.":
    "ChatGPT 連接器下載不完整，Aether 已將其刪除。請重試。",
  "The ChatGPT connector couldn’t be downloaded. Check your internet connection.":
    "無法下載 ChatGPT 連接器。請檢查網路連線。",
  "Turn on Voice first.": "請先開啟語音。",
  "That setting couldn’t be changed.": "無法更改此設定。",
  "Aether couldn’t see the screen.": "Aether 無法看到螢幕。",
  "Aether can’t turn this language into text on this computer yet. Type instead, or choose another language.":
    "Aether 目前無法在這台電腦上將此語言轉成文字。請改用打字，或選擇其他語言。",
  "Your plan has no model that can see the screen yet.":
    "你的方案中還沒有能查看螢幕的模型。",
  "None of its models can see pictures. Load one that can, or type its name.":
    "它的模型都看不了圖片。請載入一個能看圖片的，或輸入模型名稱。",
  "Couldn’t reach {service}. Check your internet connection, then try again.":
    "無法連接到 {service}。請檢查網路連線，然後重試。",
  "This key can’t use that model. Choose another one.":
    "此金鑰無法使用該模型。請選擇其他模型。",
  "This server needs a key, or didn’t accept the one you entered.":
    "此伺服器需要金鑰，或未接受你輸入的金鑰。",
  "This server didn’t list any models. Load one, or type its name.":
    "這台伺服器沒有列出任何模型。請載入一個，或輸入模型名稱。",
  "Model name, if it isn’t listed": "沒有列出時，輸入模型名稱",
  "The server didn’t accept “{name}”. Check the name.":
    "伺服器不接受「{name}」。請檢查名稱。",
  "“{name}” didn’t give a usable answer. Check the name, or try another model.":
    "「{name}」沒有給出可用的回答。請檢查名稱，或換一個模型。",
  "That model name can’t be used.": "這個模型名稱不能使用。",
  "It answers, but may not see pictures.": "它會回應，但可能看不了圖片。",
  "Sees your screen well, and answers quickly.": "能很好地查看螢幕，回答迅速。",
  "Sees your screen well. Billed separately from ChatGPT.":
    "能很好地查看螢幕。與 ChatGPT 分開計費。",
  "Better at long tasks. Costs more.": "更擅長長任務。費用較高。",
  "Hears you directly, so your voice goes to OpenAI.":
    "直接聆聽，因此你的聲音會傳送給 OpenAI。",
  "Follows along live. Your voice and screen go to Google.":
    "即時跟進。你的聲音和螢幕會傳送給 Google。",
  "The earlier version. Also hears you directly.":
    "較早的版本。同樣會直接聆聽。",
  "Your voice stays on this computer.": "你的聲音保留在這台電腦上。",
  "Anthropic’s small, quick model.": "Anthropic 的小型快速模型。",
  "Google’s quick model.": "Google 的快速模型。",
  "Your voice and screen go to OpenRouter and Google.":
    "你的聲音和螢幕會傳送給 OpenRouter 和 Google。",
  "Quick, and sees your screen well.": "速度快，能很好地查看螢幕。",
  "Better at long tasks. Uses more of your plan.":
    "更擅長長任務。會消耗更多方案用量。",
  "The most capable. Uses the most of your plan.":
    "能力最強。消耗的方案用量最多。",
  "Your server": "你的伺服器",
  "On-device AI": "裝置端 AI",
  "Use another AI": "使用其他 AI",
  "Aether can’t hear you": "Aether 聽不到你",
  "Check that the microphone is on and that Aether may use it. You can still type.":
    "請檢查麥克風是否已開啟，以及 Aether 是否可以使用它。你仍可以打字。",
  "Aether isn’t allowed to click": "Aether 沒有點按權限",
  "Turn on “Click and type” and Aether will finish this for you.":
    "開啟「點按與輸入」，Aether 就會替你完成。",
  "Windows protects this window": "Windows 保護了此視窗",
  "It’s running as administrator, so Aether can’t click here. You can do this step, then carry on.":
    "它以系統管理員身分執行，因此 Aether 無法在此點按。你可以自己完成這一步，然後繼續。",
  "ChatGPT needs you to sign in": "ChatGPT 需要你登入",
  "Sign in to carry on. Your settings are still here.":
    "登入後即可繼續。你的設定仍在。",
  "You’ve reached your {service} limit": "你已達到 {service} 的使用上限",
  "It comes back when your plan resets. Quick commands still work.":
    "方案重置後即可恢復。快速指令仍然可用。",
  "Check your credit with {service}, or try again soon. Quick commands still work.":
    "請檢查你在 {service} 的餘額，或稍後重試。快速指令仍然可用。",
  "{service} didn’t accept your key": "{service} 未接受你的金鑰",
  "It may have been deleted or replaced. Paste a new one to carry on.":
    "它可能已被刪除或替換。請貼上新金鑰以繼續。",
  "Paste a new key": "貼上新金鑰",
  "Can’t reach {service}": "無法連接 {service}",
  "Check your internet connection. Quick commands like “Scroll down” still work.":
    "請檢查網路連線。「向下捲動」等快速指令仍然可用。",
  "Your server isn’t answering": "你的伺服器沒有回應",
  "Check that {service} is open on {computer}.":
    "請檢查 {service} 是否已在{computer}上開啟。",
  "Check that it’s on and on the same network as {computer}.":
    "請檢查它是否已開啟，並與{computer}在同一網路中。",
  "The model isn’t here yet": "模型尚未就緒",
  "The download needs to finish first. Quick commands already work.":
    "需要先完成下載。快速指令已可使用。",
  "Open the download": "查看下載",
  "The model on {computer} stopped": "{computer}上的模型已停止",
  "Closing other large apps can help. Quick commands still work.":
    "關閉其他大型應用程式可能有幫助。快速指令仍然可用。",
  "Not sent": "未傳送",
  "Not paid": "未付款",
  "Nothing deleted": "未刪除任何內容",
  "Nothing moved": "未移動任何內容",
  "Not recorded": "未錄製",
  "Not run": "未執行",
  "“Turn on dark mode”": "「開啟深色模式」",
  "Turn on dark mode": "開啟深色模式",
  "Dark mode is on": "深色模式已開啟",
  "Changes a setting without the hunt.": "不必到處找設定。",
  "“Where do I turn on captions?”": "「在哪裡開啟字幕？」",
  "Points to it on your screen.": "在螢幕上為你指出來。",
  "“Where did I go over budget?”": "「我哪裡超出預算了？」",
  "Where did I go over budget?": "我哪裡超出預算了？",
  "Groceries and eating out": "食品雜貨和外食",
  "Reads the sheet in front of you and explains it.":
    "讀取眼前的試算表並為你說明。",
  "“Put my screenshots in a folder”": "「把我的截圖放進檔案夾」",
  "Put my screenshots in a folder": "把我的截圖放進檔案夾",
  "Moved 9 screenshots": "已移動 9 張截圖",
  "Tidies up, and checks before it moves anything.":
    "幫你整理，移動前會先確認。",
  "“Fill in this form from the PDF”": "「根據 PDF 填寫這個表單」",
  "Copies details from one window to another.":
    "把資訊從一個視窗複製到另一個。",
  "“What does this error mean?”": "「這個錯誤是什麼意思？」",
  "Tells you in plain words, and what to do next.":
    "用簡單的話解釋，並告訴你下一步。",
  "You’re in control": "一切由你掌控",
  "Say or press Stop at any time to end what Aether is doing.":
    "隨時說「停止」或按停止，即可結束 Aether 的操作。",
  "Some access is still off": "部分權限仍未開啟",
  "You can turn it on now, or carry on and do it later.":
    "你可以現在開啟，也可以繼續，稍後再設定。",
  "Let Aether help on screen": "讓 Aether 在螢幕上協助你",
  "macOS asks you to allow two things. Drag Aether into each list and you’re done.":
    "macOS 需要你允許兩項權限。將 Aether 拖入每個列表即可。",
  "Your desktop asks once. Pick a screen, turn on remote interaction, then press Share.":
    "桌面只會詢問一次。選擇螢幕，開啟遠端互動，然後按「分享」。",
  "This one happens on your real computer, and it’s easy to undo.":
    "這會在你的電腦上真實執行，也很容易還原。",
  "Ask to switch it back whenever you like.": "隨時可以讓它切換回來。",
  "How do I make text bigger?": "怎麼把文字放大？",
  "Ask how, and it shows you where to click.": "問它怎麼做，它會告訴你按哪裡。",
  "Click it yourself, or ask Aether to do it.":
    "你可以自己點按，或讓 Aether 來做。",
  "Before it moves, sends or buys anything, it checks with you.":
    "在移動、傳送或購買任何內容之前，它會先詢問你。",
  "That’s all it takes": "就這麼簡單",
  "Aether always asks before a step like that.":
    "執行這類步驟前，Aether 總會先詢問。",
  "Menu bar": "選單列",
  Dock: "Dock",
  Tray: "系統匣",
  Taskbar: "工作列",
  "Any page": "任意頁面",
  "Any app": "任意應用程式",
  "Any keys": "任意按鍵",
  "Where you’re typing": "你正在輸入的位置",
  "Then “Click 6”": "然後說「Click 6」",
  "To the clipboard": "複製到剪貼簿",
  "Seconds of video": "秒影片",
  "The local model isn’t part of this version of Aether.":
    "此版本的 Aether 不包含本機模型。",
  "I couldn’t locate that control.": "找不到該控制項。",
  "Ask a follow-up…": "繼續提問…",
  Send: "傳送",
  "That didn’t work": "沒有成功",
  "Recording, {now} of {total}": "正在錄製，{now} / {total}",
  "Click the window to watch": "點選要觀察的視窗",
  "Recording {app}, {now} of {total}": "正在錄製 {app}，{now} / {total}",
  "Recording paused": "錄製已暫停",
  "Recording paused while {name} is in front": "{name} 在前景時暫停錄製",
  "Recording paused for a Windows prompt": "因 Windows 提示而暫停錄製",
  "Recording paused in a password field": "在密碼欄位中暫停錄製",
  "Recording stopped. Nothing was saved.": "錄製已停止。沒有儲存任何內容。",
  "Recording stopped at the time limit. Nothing was saved.":
    "已達時間上限，錄製已停止。沒有儲存任何內容。",
  "Recording what you do works on Windows only.":
    "錄製你的操作只適用於 Windows。",
  "Finish or stop the current task first.": "請先完成或停止目前的工作。",
  "Aether doesn’t record {name}.": "Aether 不會錄製 {name}。",
  "No window was chosen. Nothing was recorded.":
    "沒有選擇視窗。沒有錄製任何內容。",
  "Recording isn’t available right now.": "現在無法錄製。",
  Answering: "正在回答",
  "Press + below the list, then choose Aether. Finder shows where it is.":
    "按一下列表下方的 +，然後選擇 Aether。Finder 會顯示它的位置。",
  "Drag Aether into the list": "將 Aether 拖到列表中",
  "This turns on “Click and type”. Your Mac may ask for Touch ID.":
    "這會開啟「點按與輸入」。Mac 可能會要求使用 Touch ID。",
  "This turns on “See your screen”. If your Mac offers “Quit & Reopen”, choose it.":
    "這會開啟「查看螢幕」。如果 Mac 顯示「結束並重新打開」，請選擇它。",
  "Not now": "暫時不要",
  "Add Aether to the list": "將 Aether 加入列表",
  "Paused. You took over.": "已暫停。你接手了操作。",
  Paused: "已暫停",
  "Carry on": "繼續",
  "You can keep working.": "你可以繼續工作。",
  "Aether asks again": "Aether 會重新詢問",
  "Aether asks less now": "Aether 現在會少問一些",
  "It checks with you only when it matters, like before paying or deleting. You can go back to approving every step.":
    "只在重要操作前詢問你，例如付款或刪除。你可以改回逐步核准。",
  "You switched AI, so it checks with you before anything that matters.":
    "你更換了 AI，因此在執行重要操作前會先詢問你。",
  Change: "更改",
  Ready: "就緒",
  "Finish setup": "完成設定",
  "Turn on microphone": "開啟麥克風",
  "Turn on access": "開啟權限",
  "Updates are off": "更新已關閉",
  "Aether doesn’t check for updates yet. It will once it has its own releases.":
    "Aether 目前還不檢查更新。有了自己的版本發佈後才會檢查。",
  "Stopped.": "已停止。",
  "Stopped. Press Esc again to hide.": "已停止。再按一次 Esc 可隱藏。",
  "Opening {name}": "正在開啟 {name}",
  "Saved to Movies": "已儲存到「影片」檔案夾",
  "Saved to Videos": "已儲存到「影片」資料夾",
  "Didn’t catch that. Try again?": "沒有聽清楚。再說一次？",
  "Connecting to {service}": "正在連接 {service}",
  "Voice couldn’t start": "無法啟動語音",
  "Type instead": "改用鍵盤輸入",
  "Try again": "重試",
  "Looking at your screen": "正在查看你的螢幕",
  "Couldn’t find that on your screen.": "在螢幕上找不到它。",
  "Ask Aether": "詢問 Aether",
  "Stop listening": "停止聆聽",
  "Settings…": "設定…",
  "Check for updates": "檢查更新",
  "this Mac": "這台 Mac",
  "this PC": "這台電腦",
  "this computer": "這台電腦",
  Automatic: "自動",
  "Turned off by whoever manages this computer": "已被這台電腦的管理員關閉",
  Help: "說明",
  "Turn on": "開啟",
  On: "已開啟",
  Off: "已關閉",
  "To hear you": "用於聽你說話",
  "Click and type": "點按與輸入",
  "Only when you ask for something": "僅在你提出請求時",
  "See your screen": "查看螢幕",
  "To find the right button": "用於找到正確的按鈕",
  "To find the right button, and to check its work":
    "用於找到正確的按鈕並檢查結果",
  "Not set up yet": "尚未設定",
  "Signed in": "已登入",
  "On {computer}": "在{computer}上執行",
  "Key from {variable}": "使用 {variable} 中的金鑰",
  "Key saved on {computer}": "金鑰已儲存在{computer}上",
  "Your AI": "你的 AI",
  Voice: "語音",
  "Heard by {service}": "由 {service} 聆聽",
  "Turned into text on {computer}": "在{computer}上轉成文字",
  "Ask before": "操作前詢問",
  Access: "權限",
  "Something is off": "有項目未開啟",
  "Everything is on": "全部已開啟",
  Shortcut: "快速鍵",
  "Not set": "未設定",
  "Push to talk": "按鍵通話",
  "Another app already uses these keys. Pick another.":
    "其他應用程式已在使用這些按鍵。請選擇其他按鍵。",
  "Press to start talking and press again to send. On the bar, hold the microphone button and let go to send.":
    "按一下開始說話，再按一下傳送。在列上按住麥克風按鈕，放開即傳送。",
  "The shortcut that opens Aether": "開啟 Aether 的快速鍵",
  "The emergency stop": "緊急停止",
  "Show Aether in": "Aether 顯示在",
  Both: "兩者",
  "Open at login": "登入時開啟",
  More: "更多",
  "Version {version}": "版本 {version}",
  "The one you chose": "你選擇的模型",
  Switch: "切換",
  "Switch AI": "切換 AI",
  Suggested: "建議",
  "More models": "更多模型",
  Speed: "速度",
  "Fast uses more of your plan": "「快速」會消耗更多方案用量",
  Normal: "標準",
  Fast: "快速",
  "Live conversation": "即時對話",
  "Your voice and screen go to {service} while you talk":
    "說話時，你的聲音和螢幕會傳送給 {service}",
  "Follows along as you talk. Costs more.": "在你說話時即時跟進。費用較高。",
  "Search models": "搜尋模型",
  "Nothing found. Only models that can see are listed.":
    "找不到。僅列出能看圖的模型。",
  "Uses the plan you already have": "使用你現有的方案",
  "Private and free. One 3.3 GB download.": "私密且免費。只需下載一次 3.3 GB。",
  "API key": "API 金鑰",
  "OpenAI, Google, OpenRouter, Vercel and more":
    "OpenAI、Google、OpenRouter、Vercel 等",
  "OpenAI, Google, OpenRouter, Vercel and more.":
    "支援 OpenAI、Google、OpenRouter、Vercel 等。",
  "Your own server": "你自己的伺服器",
  "On your network or online": "在你的網路中或線上",
  "Your current AI stays connected until the new one works.":
    "新 AI 可用之前，目前的 AI 會保持連接。",
  "Say it instead of typing": "用說話代替打字",
  "You can still type": "你仍可以打字",
  "Start listening when Aether opens": "開啟 Aether 時開始聆聽",
  "{service} hears you directly while you talk.":
    "說話時，{service} 會直接聽到你的聲音。",
  "Turn speech into text on {computer}": "在{computer}上把語音轉成文字",
  "The sound is never saved or sent": "聲音絕不會被儲存或傳送",
  "Off. ChatGPT hears you directly.": "已關閉。ChatGPT 會直接聽到你的聲音。",
  "This ChatGPT model can’t hear you. Open Settings → Voice and turn speech into text on this computer.":
    "這個 ChatGPT 模型聽不到聲音。請開啟「設定 → 語音」，選擇在這台電腦上把語音轉成文字。",
  "Speech is turned into text on {computer}. The sound is never saved or sent.":
    "語音在{computer}上轉成文字。聲音絕不會被儲存或傳送。",
  "Search {count} languages": "搜尋 {count} 種語言",
  "Search languages": "搜尋語言",
  "Switches as you do": "隨你使用的語言切換",
  "Typing only": "僅支援打字",
  "No language with that name.": "沒有這個名稱的語言。",
  "Moving, sending, buying, deleting or recording.":
    "移動、傳送、購買、刪除或錄製時。",
  "Moving, sending, buying, deleting": "移動、傳送、購買、刪除",
  "Every click and keystroke": "每次點按和按鍵",
  "Slower. You approve each step.": "較慢。每一步都由你核准。",
  Never: "永不",
  "Never asks": "永不詢問",
  "Aether acts without checking with you.": "Aether 會直接操作，不再詢問。",
  "A wrong click could send, buy or delete something. Stop still works at any time.":
    "誤按可能會傳送、購買或刪除內容。你仍可隨時停止。",
  "You can always say or press Stop.": "你隨時可以說「停止」或按停止。",
  "The test stays on {computer}.": "測試只在{computer}上進行。",
  "Test everything": "全部測試",
  "Testing…": "正在測試…",
  "Tested just now. Everything works.": "剛剛測試過。一切正常。",
  "Your desktop doesn’t let apps set this. Add a shortcut in its keyboard settings that opens Aether.":
    "你的桌面不允許應用程式設定快速鍵。請在鍵盤設定中加入開啟 Aether 的快速鍵。",
  "Opens and hides Aether from any app.": "在任何應用程式中開啟或隱藏 Aether。",
  "What you can say": "你可以說什麼",
  "Quick commands that skip your AI": "不需 AI 的快速指令",
  Instructions: "指示",
  "How Aether should work with you": "Aether 應如何配合你",
  "Pause when I move the mouse": "移動滑鼠時暫停",
  Easily: "靈敏",
  Less: "遲緩",
  "Slower mouse": "放慢滑鼠",
  "So you can follow along": "方便你看清操作",
  "Share button names": "分享按鈕名稱",
  "Helps your AI find things. Names can include private text.":
    "協助 AI 找到內容。名稱可能包含私人文字。",
  Updates: "更新",
  "Set up again": "重新設定",
  "These happen right away, without your AI.": "這些會立即執行，不需 AI。",
  "For example: use metric units, and keep emails short.":
    "例如：使用公制單位，電子郵件盡量簡短。",
  "Sent to {service} with your requests. Don’t put passwords here.":
    "會隨你的請求傳送給 {service}。請勿填寫密碼。",
  Save: "儲存",
  "Check every day": "每天檢查",
  "Aether keeps itself up to date": "Aether 會自動保持最新",
  "Once a day, it gets new versions from GitHub and installs them when you quit. GitHub sees your internet address, but nothing you say or do.":
    "每天從 GitHub 取得一次新版本，並在你結束時安裝。GitHub 能看到你的網路位址，但看不到你說了什麼或做了什麼。",
  "This copy can’t update itself. Download the new one.":
    "這個副本無法自行更新。請下載新版本。",
  "Update automatically": "自動更新",
  "Restart to update": "重新啟動以更新",
  "Aether checks for updates": "Aether 會檢查更新",
  "Once a day, it asks GitHub if there’s a new version. GitHub sees your internet address, but nothing you say or do.":
    "每天向 GitHub 詢問一次是否有新版本。GitHub 能看到你的網路位址，但看不到你說了什麼或做了什麼。",
  "Keep on": "保持開啟",
  "Turn off": "關閉",
  "Check now": "立即檢查",
  "switching keyboards": "切換輸入法",
  "Hold Control, Option or Command and press another key with it.":
    "按住 Control、Option 或 Command，再按另一個鍵。",
  "{app} already uses this one. Pick another.":
    "{app}已在使用這個快速鍵。請換一個。",
  "Another app already uses this one. Pick another.":
    "其他應用程式已在使用這個快速鍵。請換一個。",
  "Keep {keys}": "保留 {keys}",
  "Press the keys you want": "按下你想用的按鍵",
  "Use Control, Option or Command with another key.":
    "將 Control、Option 或 Command 與另一個鍵組合使用。",
  "Use Ctrl or Alt with another key.": "將 Ctrl 或 Alt 與另一個鍵組合使用。",
  Back: "返回",
  "Step {now} of {total}": "第 {now} 步，共 {total} 步",
  "Your computer, by voice": "用聲音操作電腦",
  "Say what you want, or type it. Aether sees your screen and does the clicking.":
    "說出或輸入你的需求。Aether 會查看螢幕並替你點按。",
  "Set up Aether": "設定 Aether",
  "Voice needs one more step": "語音還需要一步",
  "The built-in voice isn’t in the Linux app yet. You can add it with a short guide, or type for now.":
    "Linux 應用程式尚未內建語音。你可以依簡短指南加入，或先用打字。",
  "Open the guide": "開啟指南",
  "Type for now": "先用打字",
  "The microphone is off": "麥克風已關閉",
  "Microphone is off": "麥克風已關閉",
  "Wrong button? Easy to fix. macOS only asks once, so the switch is now in System Settings. Aether takes you straight to it.":
    "按錯了？很容易解決。macOS 只詢問一次，開關現在在「系統設定」中。Aether 會直接帶你過去。",
  "Windows keeps the switch in Settings. Aether takes you straight to it.":
    "Windows 的開關在「設定」中。Aether 會直接帶你過去。",
  "Let Aether hear you": "讓 Aether 聽到你",
  "Press the button, then choose Allow when your Mac asks. Your speech turns into text right on this Mac.":
    "按下按鈕，當 Mac 詢問時選擇「允許」。你的語音會直接在這台 Mac 上轉成文字。",
  "Press the button and start talking. Your speech turns into text right on this computer.":
    "按下按鈕並開始說話。你的語音會直接在這台電腦上轉成文字。",
  "Continue without voice": "不使用語音繼續",
  "Open Microphone Settings": "開啟麥克風設定",
  "Things you can say": "你可以這樣說",
  "Say {phrase}": "說{phrase}",
  "Type {phrase}": "輸入{phrase}",
  "Go ahead. It’s listening.": "請說吧，它正在聽。",
  Skip: "略過",
  "Nothing yet. Check that the right microphone is selected, or skip this.":
    "還沒有聽到聲音。請檢查是否選擇了正確的麥克風，或略過此步。",
  "Choose your AI": "選擇你的 AI",
  "It reads your screen and works out the steps. You can switch any time.":
    "它會讀取螢幕並規劃步驟。你可以隨時更換。",
  "Use ChatGPT": "使用 ChatGPT",
  "Sign in with the account you have. Requests count toward your plan.":
    "使用你現有的帳號登入。請求會計入你的方案。",
  "Best for most people": "適合大多數人",
  "Keep it on {computer}": "保留在{computer}上",
  "Use an API key": "使用 API 金鑰",
  "Connect your own server": "連接你自己的伺服器",
  "On your network or online, if it’s OpenAI compatible.":
    "只要相容 OpenAI，區域網路或線上皆可。",
  "Keep {service}": "繼續使用 {service}",
  "Decide later": "稍後決定",
  "Only when it matters": "只在重要時",
  "Click “{name}”?": "要按一下「{name}」嗎？",
  "Double-click “{name}”?": "要按兩下「{name}」嗎？",
  "Right-click “{name}”?": "要在「{name}」上按右鍵嗎？",
  "Aether will press {keys} in {app}.": "Aether 會在 {app} 中按下 {keys}。",
  "Aether will press {keys}.": "Aether 會按下 {keys}。",
  "Aether will click “{name}” in {app}.":
    "Aether 會在 {app} 中按一下「{name}」。",
  "Aether will click “{name}”.": "Aether 會按一下「{name}」。",
  "Aether can’t read what this button does. Check the picture first.":
    "Aether 無法辨識這個按鈕的作用。請先查看圖片。",
  "Pay for this?": "要付款嗎？",
  "Don’t pay": "不付款",
  "Delete this?": "要刪除嗎？",
  "Keep it": "保留",
  "Send this?": "要傳送嗎？",
  "Don’t send": "不傳送",
  "Run this command?": "要執行此指令嗎？",
  "Don’t run": "不執行",
  "Move or rename this?": "要移動或重新命名嗎？",
  "Record your screen for {seconds} seconds?": "要錄製螢幕 {seconds} 秒嗎？",
  "Video only, no sound. It saves to your Movies folder.":
    "只錄製畫面，沒有聲音。影片會儲存到「影片」檔案夾。",
  "Video only, no sound. It saves to your Videos folder.":
    "只錄製畫面，沒有聲音。影片會儲存到「影片」資料夾。",
  "Copy a picture of your screen?": "要拷貝螢幕截圖嗎？",
  "It replaces what’s on your clipboard.": "它會取代剪貼簿中的內容。",
  "Type this?": "要輸入嗎？",
  "Press {keys}?": "要按下 {keys} 嗎？",
  "In {app}.": "在 {app} 中。",
  "This can give access or accept terms.": "這可能會授予權限或接受條款。",
  "Click here?": "要按一下這裡嗎？",
  Allow: "允許",
  "Click Allow or press {keys}. Voice can’t approve this.":
    "按一下「允許」或按下 {keys}。這項操作無法用語音核准。",
  "Click Allow to continue. Voice can’t approve this.":
    "按一下「允許」以繼續。這項操作無法用語音核准。",
  "Say “Allow” or “{no}”": "說「允許」或「{no}」",
  "{keys} allows. Esc cancels.": "按 {keys} 允許，按 Esc 取消。",
  "Waiting for you": "正在等你回應",
  "Scroll to the end first": "請先捲動到最後",
  "Starting voice…": "正在啟動語音辨識…",

  "Part of Aether’s voice is missing. Install Aether again to use it. You can still type.":
    "Aether 的語音辨識元件不完整。若要使用語音，請重新安裝 Aether。仍可輸入文字。",
  "Voice couldn’t start. Try again, or reopen Aether. You can still type.":
    "無法啟動語音辨識。請再試一次或重新開啟 Aether。仍可輸入文字。",
  "Voice stopped unexpectedly. Try again.": "語音辨識意外停止。請再試一次。",
  "Choose TrustedRouter for this key.": "要使用此金鑰，請選擇 TrustedRouter。",

  "Try scroll, screenshot, open or label.":
    "請使用 scroll、screenshot、open 或 label。",
  "That isn’t available on this computer yet.":
    "這台電腦暫時還不能使用此功能。",
  "Paused · The target changed. Ask again.":
    "已暫停 · 目標已變更，請重新發出指令。",

  "Focus a window before opening Aether.": "開啟 Aether 前，請先選取目標視窗。",

  "Use one active display on niri or Sway.":
    "在 niri 或 Sway 中，請只啟用一台顯示器。",
  "Check your niri or Sway session.": "請檢查 niri 或 Sway 工作階段。",
  "Cannot read the Wayland session.": "無法讀取 Wayland 工作階段。",

  "Display changed. Ask again.": "顯示設定已變更。請重新下達指令。",
  "Pointer outside the display Aether is working on.":
    "指標不在 Aether 正在使用的顯示器上。",
  Marked: "已標記",
  "Say or type “click 1” or “hide numbers”.":
    "請說出或輸入「click 1」或「hide numbers」。",
  "Numbers hidden.": "已隱藏編號。",
  "No matching number. Try “show numbers”.":
    "找不到相符的編號。請試試「show numbers」。",
  "No supported controls found in the active window.":
    "目前的視窗中找不到支援的控制項。",
  "Stop live sharing before showing numbers.": "請先停止即時分享，再顯示編號。",

  Language: "語言",

  "OpenAI-compatible API": "相容於 OpenAI 的 API",

  "These steps came back as text and didn’t run. Choose a model that supports native tool calls.":
    "模型以文字形式傳回這些步驟，因此未執行。請選擇原生支援工具呼叫的模型。",

  "Allow Accessibility to click and type.":
    "請授予「輔助使用」權限，以便點按和輸入。",
  "Standard apps only. Windows protects elevated windows.":
    "Windows 會保護系統管理員視窗，只能控制一般應用程式。",

  "Hyprland tools found. Use one display.":
    "已找到 Hyprland 工具。請只使用一台顯示器。",
  "X11 input via xdotool.": "透過 xdotool 在 X11 中輸入。",
  "Install grim to capture your display.": "請安裝 grim 以擷取螢幕畫面。",
  "Drag to move Aether": "拖曳以移動 Aether",
  "Ask Aether…": "問問 Aether…",
  Command: "指令",
  Settings: "設定",
  Close: "關閉",
  Stop: "停止",

  Model: "模型",

  Microphone: "麥克風",

  Continue: "繼續",

  "Start listening": "開始聆聽",

  Cancel: "取消",

  "whisper-server at {url} timed out. Wait for the model to load, then refresh.":
    "本機 whisper-server（{url}）回應逾時。請等模型載入完成後再重新整理。",
  "Cannot reach whisper-server at {url}. Start it on this computer. You can still type.":
    "無法連線至本機的 whisper-server（{url}）。請先在這台電腦上啟動服務。仍可輸入文字。",
  "The service at {url} did not report ready. Check the whisper-server port and model.":
    "本機服務（{url}）未回報就緒狀態。請檢查 whisper-server 的連接埠和模型。",

  "Choose a model first.": "請先選擇模型。",

  Listening: "正在聆聽",
  Working: "正在處理",

  "Quit Aether": "結束 Aether",
  "Aether · Sharing screen and microphone": "Aether · 正在分享螢幕與麥克風",
  "Aether · Listening": "Aether · 正在聆聽",
  "Aether · Working": "Aether · 正在處理",
  "Listening…": "正在聆聽…",

  "Whisper didn’t recognize a command. Try again or type it.":
    "Whisper 無法辨識指令。請再說一次或輸入指令。",
  Done: "已完成",
  "Screenshot copied": "已複製螢幕截圖",
  "Connecting to ChatGPT…": "正在連線至 ChatGPT…",

  "The Gemini Live connection was refused. Check your network or proxy settings.":
    "連線至 Gemini Live 的要求遭拒。請檢查網路或 Proxy 設定。",
  "Could not reach Gemini Live. Check your network or proxy settings.":
    "無法連線至 Gemini Live。請檢查網路或 Proxy 設定。",
  "Could not verify the Gemini Live server certificate. Check your device clock or contact your network administrator.":
    "無法驗證 Gemini Live 伺服器憑證。請檢查裝置的日期和時間，或聯絡網路管理員。",
  "Gemini Live connection failed. Try again.":
    "連線至 Gemini Live 失敗。請重試。",
  "{provider} timed out. Try again.": "{provider} 回應逾時。請重試。",
  "The response from {provider} ended early. Check your connection.":
    "{provider} 的回覆中斷了。請檢查網路連線。",
  "Could not resolve {provider}. Check your network and DNS.":
    "無法解析 {provider} 的伺服器位址。請檢查網路和 DNS。",
  "The {provider} connection was refused. Check your network or proxy settings.":
    "連線至 {provider} 的要求遭拒。請檢查網路或 Proxy 設定。",
  "Could not reach {provider}. Check your network or proxy settings.":
    "無法連線至 {provider}。請檢查網路或 Proxy 設定。",
  "Could not verify the {provider} server certificate. Check your device clock or contact your network administrator.":
    "無法驗證 {provider} 伺服器憑證。請檢查裝置的日期和時間，或聯絡網路管理員。",
  "{provider} request failed. Check your network and API key.":
    "{provider} 要求失敗。請檢查網路和 API 金鑰。",
  "OpenAI Realtime connection timed out. Try again.":
    "連線至 OpenAI Realtime 逾時。請重試。",
  "Could not resolve OpenAI Realtime. Check your network and DNS.":
    "無法解析 OpenAI Realtime 的伺服器位址。請檢查網路和 DNS。",
  "Could not reach OpenAI Realtime. Check your network or proxy settings.":
    "無法連線至 OpenAI Realtime。請檢查網路或 Proxy 設定。",
  "Could not verify the OpenAI Realtime server certificate. Check your device clock or contact your network administrator.":
    "無法驗證 OpenAI Realtime 伺服器憑證。請檢查裝置的日期和時間，或聯絡網路管理員。",
  "OpenAI Realtime connection failed. Try again.":
    "連線至 OpenAI Realtime 失敗。請重試。",
  "OpenAI Realtime is temporarily unavailable. Try again shortly.":
    "OpenAI Realtime 暫時無法使用。請稍後再試。",
  "Check your OpenAI API key.": "請檢查你的 OpenAI API 金鑰。",
  "Check your OpenAI API key and access to this Realtime model.":
    "請檢查你的 OpenAI API 金鑰以及此 Realtime 模型的存取權限。",
  "OpenAI rate limit or quota reached. Check your usage and try again.":
    "已達到 OpenAI 的速率限制或額度上限。請檢查用量後再試。",
  "OpenAI Realtime refused the connection.": "OpenAI Realtime 拒絕了連線。",

  "Enter a base URL like https://gateway.example.com/v1 without credentials, a query or a fragment.":
    "請輸入類似 https://gateway.example.com/v1 的基底網址，請勿包含認證資訊、查詢參數或片段。",

  "Enter the base URL without repeated /chat/completions paths.":
    "請輸入基底網址，避免重複加入 /chat/completions 路徑。",
  "Install a local vision model in Ollama.": "請在 Ollama 安裝本機視覺模型。",
  "Start Ollama to list installed models.":
    "請啟動 Ollama 以查看已安裝的模型。",
  "This Studio model can’t see the screen. For Qwen4, choose 10 GB Memory Saver or turn it off.":
    "此 Studio 模型無法檢視螢幕。使用 Qwen4 時，請將 Memory Saver 設為 10 GB 或將其關閉。",
  "Looking…": "正在尋找…",

  "Paused · You took control": "已暫停 · 你已接手操作",

  Later: "稍後",
  OK: "確定",
  "Checking for updates…": "正在檢查更新…",
  "Aether is up to date": "Aether 已是最新版本",
  "You’re running {version}. No newer compatible download is available.":
    "目前版本為 {version}，沒有可用的相容更新。",
  "Aether {version} is available": "Aether {version} 已推出",
  "Current version {version}. Download the update now? You’ll choose when to restart.":
    "目前版本為 {version}。要立即下載更新嗎？你可以自行選擇重新啟動的時間。",
  "Current version {version}. Open the release page to update this installation manually.":
    "目前版本為 {version}。請開啟版本發布頁面手動更新。",
  "Download update": "下載更新",
  "View release": "檢視版本",
  "Update downloaded": "更新已下載",

  "Aether {version} is ready": "Aether {version} 已準備就緒",

  "A session is active": "工作階段正在進行中",
  "Stop the session before restarting.": "請先停止工作階段，再重新啟動。",
  "Couldn’t complete the update": "無法完成更新",
  "Check your connection or download a release from GitHub.":
    "請檢查網路連線，或從 GitHub 下載發行版本。",
  "View releases": "檢視所有版本",

  "Unknown connection.": "未知的連線方式。",
  "Use a locally installed model.": "請使用本機已安裝的模型。",
  "Select a supported Gemini Live model.": "請選擇支援的 Gemini Live 模型。",
  "The environment key is active.": "正在使用環境變數中的金鑰。",
  "Choose Vercel AI Gateway for this key.":
    "若要使用此金鑰，請選擇 Vercel AI Gateway。",

  "Use a Vercel AI Gateway API key.": "請使用 Vercel AI Gateway 的 API 金鑰。",
  "Choose OpenRouter for this key.": "若要使用此金鑰，請選擇 OpenRouter。",
  "Use an OpenRouter key beginning with sk-or-.":
    "請使用以 sk-or- 開頭的 OpenRouter 金鑰。",
  "Use a Gemini API key from Google AI Studio.":
    "請使用從 Google AI Studio 取得的 Gemini API 金鑰。",

  "Unlock the system key store or set both OPENSKY_CUSTOM_BASE_URL and OPENSKY_CUSTOM_API_KEY.":
    "請解鎖系統金鑰庫，或同時設定 OPENSKY_CUSTOM_BASE_URL 和 OPENSKY_CUSTOM_API_KEY。",
  "Unexpected sign-in location.": "登入網址異常。",
  "Sign-in timed out. Try again.": "登入逾時，請再試一次。",
  "Sign-in was cancelled.": "已取消登入。",
  "Sign-in cancelled.": "已取消登入。",
  "Microphone access is restricted by this Mac’s policy.":
    "這部 Mac 的政策限制了麥克風存取權限。",
  "Turn on Aether in System Settings → Privacy & Security → Microphone. Then quit and reopen Aether.":
    "請在「系統設定 → 隱私權與安全性 → 麥克風」中開啟 Aether，然後結束並重新開啟 Aether。",

  "Choose a connection in Settings and save before sharing your screen.":
    "請先在設定中選擇連線方式並儲存，再分享螢幕。",

  "Local Whisper took more than {seconds} seconds. Try a shorter command or a smaller Whisper model.":
    "本機 Whisper 超過 {seconds} 秒仍未完成辨識。請縮短指令或改用較小的 Whisper 模型。",
  "The local model took more than {seconds} seconds to reply. Try a smaller model or a shorter request.":
    "本機模型超過 {seconds} 秒仍未回覆。請改用較小的模型或縮短請求。",
  "No stop shortcut": "沒有停止快速鍵",
  "Every stop shortcut Aether tried is in use. Esc and the Stop button still work.":
    "Aether 嘗試的停止快速鍵都已被佔用。Esc 和「停止」按鈕仍然可用。",
  "Stop shortcut changed": "停止快速鍵已變更",
  "{wanted} is in use, so {keys} stops Aether from any app now. Esc and the Stop button still work.":
    "{wanted} 已被佔用，現在在任何應用程式中按 {keys} 都能停止 Aether。Esc 和「停止」按鈕仍然可用。",
  "Claude Code is signed in another way, not with your Claude subscription, so Aether didn’t use it.":
    "Claude Code 是用其他方式登入的，不是你的 Claude 訂閱，因此 Aether 沒有使用它。",
  "Claude Code isn’t installed on this computer. Install it, then choose Claude again. Quick commands still work.":
    "這台電腦上沒有安裝 Claude Code。安裝後再選擇 Claude。快速指令仍然可用。",
  "Claude Code isn’t signed in. Connect Claude in Settings. Quick commands still work.":
    "Claude Code 尚未登入。請在設定中連接 Claude。快速指令仍然可用。",
  "Claude Code started in a way Aether doesn’t allow, so Aether stopped it.":
    "Claude Code 以 Aether 不允許的方式啟動，因此 Aether 已將其停止。",
  "Claude Code stopped unexpectedly. Nothing was done.":
    "Claude Code 意外停止。沒有執行任何操作。",
  "Claude can’t be reached. Check your network connection.":
    "無法連線到 Claude。請檢查網路連線。",
  "Claude can’t see your screen yet. It can answer and open apps or folders, nothing else.":
    "Claude 暫時還看不到你的螢幕。它只能回答，以及開啟應用程式或資料夾。",
  "Claude can’t act on the screen until it can see it. It can answer and open apps or folders. Nothing was done.":
    "Claude 要能看到螢幕才能在螢幕上操作。它可以回答，以及開啟應用程式或資料夾。沒有執行任何操作。",
  "Claude couldn’t answer. Nothing was done.":
    "Claude 無法回答。沒有執行任何操作。",
  "Claude didn’t answer in time. Nothing was done.":
    "Claude 沒有及時回答。沒有執行任何操作。",
  "Claude is busy or having a problem right now. Try later.":
    "Claude 目前忙碌或發生問題。請稍後再試。",
  "Claude’s answer couldn’t be used, so Aether ignored it. Nothing was done.":
    "Claude 的回答無法使用，因此 Aether 忽略了它。沒有執行任何操作。",
  "Missing screen image.": "缺少螢幕畫面。",
  "Paused · Claude took 20 rounds without finishing. Ask to carry on.":
    "已暫停 · Claude 進行了 20 輪仍未完成。如需繼續，請再次發出指令。",
  "Paused · Aether didn’t repeat a step it couldn’t confirm.":
    "已暫停 · Aether 沒有重複一個無法確認結果的步驟。",
  "Paused · Aether carried on, but it can’t ask you about that step, so it didn’t run it. Do it yourself or ask again.":
    "已暫停 · Aether 繼續了任務，但無法就這一步詢問你，所以沒有執行。請自己完成或重新提出要求。",
  "Paused · The app in front changed since the task was paused. Ask again.":
    "已暫停 · 任務暫停後，前景的應用程式已改變。請重新提出要求。",
  "Paused · Aether started again with a task paused after step {count}. Carry on? Aether looks first and asks before it changes anything.":
    "已暫停 · Aether 已重新啟動，有一個任務在第 {count} 步後暫停。要繼續嗎？Aether 會先查看螢幕，並在變更任何內容前詢問你。",
  "Type what you were doing, and Aether will carry on from where it stopped. It looks first and asks before it changes anything.":
    "輸入你剛才在做的事，Aether 會從停下的地方繼續。它會先查看螢幕，並在變更任何內容前詢問你。",
  "That task was paused too long ago, so Aether won’t carry it on. Ask again.":
    "該任務暫停得太久了，Aether 不會繼續它。請重新提出要求。",
  "Aether couldn’t tell where that task stopped, so it won’t carry it on. Ask again.":
    "Aether 無法確定該任務停在哪裡，所以不會繼續它。請重新提出要求。",
  "Paused · Aether didn’t run that step. Ask again.":
    "已暫停 · Aether 沒有執行該步驟。請再次發出指令。",
  "Aether tried other ways and stopped.": "Aether 嘗試了其他方法，然後停止了。",
  "Aether isn’t using Claude. Connect it again in Settings.":
    "Aether 目前沒有使用 Claude。請在設定中重新連接。",
  "That request is too long to send to Claude. Nothing was sent.":
    "這個請求太長，無法傳送給 Claude。沒有傳送任何內容。",
  "You’ve reached your Claude plan’s limit for now. Quick commands still work.":
    "你暫時已達到 Claude 方案的用量上限。快速指令仍然可用。",
  "You’ve reached your Claude plan’s limit until {time}. Quick commands still work.":
    "你已達到 Claude 方案的用量上限，{time} 恢復。快速指令仍然可用。",
  "Claude Code signs you in on its own page in your browser. Aether never sees your password.":
    "Claude Code 會在瀏覽器中用它自己的頁面讓你登入。Aether 永遠看不到你的密碼。",
  "Connect Claude": "連接 Claude",
  "Claude isn’t ready yet, so your current AI stays connected.":
    "Claude 還沒準備好，所以目前的 AI 保持連線。",
  "Use Claude": "使用 Claude",
  Disconnect: "中斷連線",
  "In use": "使用中",
  "Install Claude Code": "安裝 Claude Code",
  "Opens the official page": "開啟官方頁面",
  "Through Claude Code on {computer}, with your Claude plan":
    "透過{computer}上的 Claude Code，使用你的 Claude 方案",
  "Waiting for sign-in…": "正在等待登入…",
  Connected: "已連接",
  "Through Claude Code on {computer}": "透過{computer}上的 Claude Code",
  "Not signed in": "未登入",
  "Sign in to Claude Code to use your plan":
    "登入 Claude Code 即可使用你的方案",
  "Not installed": "未安裝",
  "Claude Code isn’t on {computer} yet": "{computer}上還沒有 Claude Code",
  "Signed in another way": "以其他方式登入",
  "Aether only uses your Claude subscription sign-in":
    "Aether 只使用你的 Claude 訂閱登入",
  "Limit reached": "已達上限",
  "It comes back when your plan resets": "方案重置後即可恢復",
  "Aether isn’t using Claude": "Aether 目前沒有使用 Claude",
  "Can’t tell": "無法確定",
  "Claude Code didn’t give a clear answer": "Claude Code 沒有給出明確的回答",
  "Aether couldn’t read that from Windows. Try again in a moment.":
    "Aether 無法從 Windows 讀取該資訊。請稍後再試。",
  "Aether reads device facts on Windows only.":
    "Aether 僅在 Windows 上讀取裝置資訊。",
  "{days} d {hours} h": "{days} 天 {hours} 小時",
  "{hours} h {minutes} min": "{hours} 小時 {minutes} 分鐘",
  "{minutes} min": "{minutes} 分鐘",
  "Windows doesn’t report how busy the processor is.":
    "Windows 沒有回報處理器的忙碌程度。",
  "Your processor is mostly idle, {percent}% busy.":
    "處理器大致閒置，使用率 {percent}%。",
  "Your processor is moderately busy, {percent}%.":
    "處理器中度忙碌，{percent}%。",
  "Your processor is very busy, {percent}%.": "處理器非常忙碌，{percent}%。",
  "{app} is using the most, {percent}%.": "{app} 使用最多，{percent}%。",
  "Windows doesn’t report memory use.": "Windows 沒有回報記憶體使用情況。",
  "Your memory is nearly full.": "記憶體快滿了。",
  "{app} is using most of your memory, {amount}.":
    "{app} 使用了大部分記憶體，{amount}。",
  "{app} is using the most memory, {amount}.":
    "{app} 使用的記憶體最多，{amount}。",
  "{used} of {total} is in use ({percent}%).":
    "已使用 {used}，共 {total}（{percent}%）。",
  "Windows doesn’t report graphics use.": "Windows 沒有回報顯示卡使用情況。",
  "Your graphics processor is mostly idle, {percent}% busy.":
    "顯示卡大致閒置，使用率 {percent}%。",
  "Your graphics processor is moderately busy, {percent}%.":
    "顯示卡中度忙碌，{percent}%。",
  "Your graphics processor is very busy, {percent}%.":
    "顯示卡非常忙碌，{percent}%。",
  "{amount} of graphics memory is in use.": "已使用 {amount} 顯示記憶體。",
  "Windows doesn’t report any drives.": "Windows 沒有回報任何磁碟機。",
  "Drive {drive} is nearly full, {free} free of {total}.":
    "{drive} 磁碟快滿了，共 {total}，剩餘 {free}。",
  "Drive {drive} is getting full, {free} free of {total}.":
    "{drive} 磁碟空間漸少，共 {total}，剩餘 {free}。",
  "Drive {drive} has {free} free of {total}.":
    "{drive} 磁碟共 {total}，剩餘 {free}。",
  "This computer has no battery.": "這台電腦沒有電池。",
  "Windows doesn’t report the battery level.": "Windows 沒有回報電池電量。",
  "Your battery is low.": "電池電量低。",
  "Battery is at {percent}% and charging.": "電池電量 {percent}%，正在充電。",
  "Battery is at {percent}% and plugged in.":
    "電池電量 {percent}%，已接上電源。",
  "Battery is at {percent}%, about {time} left.":
    "電池電量 {percent}%，大約還能用 {time}。",
  "Battery is at {percent}%, on battery power.":
    "電池電量 {percent}%，正在使用電池供電。",
  "Windows doesn’t report battery health here.":
    "Windows 在這裡沒有回報電池健康狀況。",
  "Battery health is good: it holds {percent}% of its original charge.":
    "電池狀況良好：容量為原始容量的 {percent}%。",
  "The battery has worn: it holds {percent}% of its original charge.":
    "電池已有耗損：容量為原始容量的 {percent}%。",
  "The battery has worn a lot: it holds {percent}% of its original charge.":
    "電池耗損嚴重：容量為原始容量的 {percent}%。",
  "Windows has been running for {time} since it last started.":
    "Windows 自上次啟動以來已執行 {time}。",
  "Aether changes device settings on Windows only.":
    "Aether 只在 Windows 上變更裝置設定。",
  "Aether is running as administrator, so it changes nothing on this computer. Start it normally and ask again.":
    "Aether 正以系統管理員身分執行，因此不會變更這台電腦上的任何設定。請正常啟動後再試一次。",
  "Your computer is locked.": "電腦已鎖定。",
  "Windows didn’t lock the computer.": "Windows 沒有鎖定電腦。",
  "Windows doesn’t report a sound device to change.":
    "Windows 沒有回報可變更的音效裝置。",
  "Windows doesn’t report a microphone to change.":
    "Windows 沒有回報可變更的麥克風。",
  "Windows doesn’t let Aether change this screen’s brightness. Use the screen’s own buttons or Settings › System › Display.":
    "Windows 不允許 Aether 變更此螢幕的亮度。請使用螢幕本身的按鈕，或前往 設定 › 系統 › 顯示器。",
  "Windows didn’t make that change. Aether didn’t try again.":
    "Windows 沒有完成這項變更。Aether 沒有再試。",
  "The volume is already {after}%.": "音量已經是 {after}%。",
  "The volume is now {after}%. It was {before}%.":
    "音量現在是 {after}%，之前是 {before}%。",
  "The screen brightness is already {after}%.": "螢幕亮度已經是 {after}%。",
  "The screen brightness is now {after}%. It was {before}%.":
    "螢幕亮度現在是 {after}%，之前是 {before}%。",
  "The sound is already muted.": "聲音已經靜音。",
  "The sound is muted.": "聲音已靜音。",
  "The sound is already on.": "聲音已經開啟。",
  "The sound is on again.": "聲音已重新開啟。",
  "Your microphone is already muted.": "麥克風已經靜音。",
  "Your microphone is muted.": "麥克風已靜音。",
  "Your microphone is already on.": "麥克風已經開啟。",
  "Your microphone is on again.": "麥克風已重新開啟。",
  "Aether can’t open that page.": "Aether 無法開啟該頁面。",
  "Windows didn’t open Settings. Aether didn’t try again.":
    "Windows 沒有開啟設定。Aether 沒有再試。",
  "Settings is open at {place}.": "已在設定中開啟 {place}。",
  "Aether doesn’t see an app called that with a window open.":
    "Aether 沒有看到開著視窗、名為這個的應用程式。",
  "That’s more windows than Aether closes at once.":
    "視窗太多，Aether 不會一次全部關閉。",
  "{app} ({count} windows)": "{app}（{count} 個視窗）",
  "Close {app}?": "關閉 {app} 嗎？",
  "Aether asks it to close, as its close button does. It may ask you to save first.":
    "Aether 會像按它的關閉按鈕一樣要求它關閉。它可能會先問你是否儲存。",
  "End {app}?": "結束 {app} 嗎？",
  "Its unsaved work is lost. This can’t be undone.":
    "未儲存的工作會遺失。此操作無法復原。",
  "The Recycle Bin is already empty.": "資源回收筒已經是空的。",
  "Empty the Recycle Bin?": "清空資源回收筒嗎？",
  "{items} items, {size}. They’re deleted for good. This can’t be undone.":
    "{items} 個項目，{size}。它們會被永久刪除。此操作無法復原。",
  "There are no temporary files older than a day to clean.":
    "沒有超過一天的暫存檔可清理。",
  "Clean temporary files?": "清理暫存檔嗎？",
  "{items} files older than a day, {size}, go to the Recycle Bin. Files in use are left.":
    "{items} 個超過一天的檔案（{size}）會移到資源回收筒。正在使用的檔案會保留。",
  "Forget the saved Wi-Fi network “{name}”?":
    "忘記已儲存的 Wi-Fi 網路「{name}」嗎？",
  "Windows forgets its password too, and you’d need it to connect again. This can’t be undone.":
    "Windows 也會忘記它的密碼，再次連線時需要密碼。此操作無法復原。",
  "Put your computer to sleep?": "讓電腦進入睡眠嗎？",
  "Your apps stay open.": "你的應用程式會保持開啟。",
  "Restart your computer in 1 minute?": "1 分鐘後重新啟動電腦嗎？",
  "Save your work first. Say “cancel the restart” to stop it.":
    "請先儲存工作。要停止，請說「cancel the restart」。",
  "Shut down your computer in 1 minute?": "1 分鐘後關閉電腦嗎？",
  "Save your work first. Say “cancel the shutdown” to stop it.":
    "請先儲存工作。要停止，請說「cancel the shutdown」。",
  "Sign out now?": "現在登出嗎？",
  "Your apps close and unsaved work may be lost.":
    "你的應用程式會關閉，未儲存的工作可能會遺失。",
  "Cancel the restart or shut down?": "取消重新啟動或關機嗎？",
  "{app} changed since you saw it, so Aether left it.":
    "{app} 在你看過之後有變化，所以 Aether 沒有動它。",
  "{app} had already closed.": "{app} 已經關閉了。",
  "{done} files went to the Recycle Bin. Aether left {skipped} that were in use or had changed.":
    "{done} 個檔案已移到資源回收筒。Aether 保留了 {skipped} 個正在使用或已變更的檔案。",
  "{done} files went to the Recycle Bin.": "{done} 個檔案已移到資源回收筒。",
  "Aether cleans only your own Windows temp folder, and it couldn’t confirm that folder safely, so it changed nothing.":
    "Aether 只清理你自己的 Windows 暫存資料夾，但無法安全確認該資料夾，所以沒有做任何變更。",
  "The Recycle Bin is off for that drive, so the files would be deleted for good. Aether changed nothing.":
    "該磁碟機的資源回收筒已關閉，檔案會被永久刪除。Aether 沒有做任何變更。",
  "{items} files older than a day, {size}, in {folder}, go to the Recycle Bin. Files in use are left.":
    "{folder} 中超過一天的 {items} 個檔案（{size}）將移到資源回收筒。正在使用的檔案會保留。",
  "Aether removed {done} files, but Windows didn’t put all of them in the Recycle Bin. Some may be deleted for good.":
    "Aether 刪除了 {done} 個檔案，但 Windows 沒有把它們全部放進資源回收筒。有些可能已被永久刪除。",
  "That changed since you saw it, so Aether left it. Ask again to see it as it is now.":
    "它在你看過之後有變化，所以 Aether 沒有動它。再問一次即可查看現在的情況。",
  "Windows has no saved network with exactly that name.":
    "Windows 沒有名稱完全相同的已儲存網路。",
  "Asked {app} to close.": "已要求 {app} 關閉。",
  "{app} ended.": "{app} 已結束。",
  "The Recycle Bin is empty.": "資源回收筒已清空。",
  "Your computer is going to sleep.": "電腦即將進入睡眠。",
  "Your computer restarts in 1 minute. Say “cancel the restart” to stop it.":
    "電腦將在 1 分鐘後重新啟動。要停止，請說「cancel the restart」。",
  "Your computer shuts down in 1 minute. Say “cancel the shutdown” to stop it.":
    "電腦將在 1 分鐘後關機。要停止，請說「cancel the shutdown」。",
  "Signing out.": "正在登出。",
  "Cancelled. Your computer stays on.": "已取消。電腦會保持開啟。",
  "Windows forgot that network.": "Windows 已忘記該網路。",
  "That question expired, so nothing changed. Ask again.":
    "這個問題已過期，所以沒有任何變更。請再問一次。",
  "Nothing changed: that wasn’t approved.": "沒有任何變更：未獲核准。",
  "Your AI asked for this change. Nothing changes unless you allow it.":
    "你的 AI 要求了這項變更。除非你允許，否則不會有任何變更。",
  "Don’t change": "不變更",
  "Not changed.": "未變更。",
  "Windows is connecting to that saved network.":
    "Windows 正在連線到該已儲存的網路。",
  "Windows has no saved network with exactly that name. Settings › Network & internet › Wi-Fi lists them.":
    "Windows 沒有名稱完全相同的已儲存網路。可在「設定 › 網路和網際網路 › Wi-Fi」中查看清單。",
  "Windows doesn’t offer that display setting for this screen.":
    "Windows 不為此螢幕提供該顯示設定。",
  "Windows doesn’t report this screen’s display settings.":
    "Windows 不回報此螢幕的顯示設定。",
  "Wi-Fi is already on.": "Wi-Fi 已經開啟。",
  "Wi-Fi is on.": "Wi-Fi 已開啟。",
  "Wi-Fi is already off.": "Wi-Fi 已經關閉。",
  "Wi-Fi is off.": "Wi-Fi 已關閉。",
  "Bluetooth is already on.": "藍牙已經開啟。",
  "Bluetooth is on.": "藍牙已開啟。",
  "Bluetooth is already off.": "藍牙已經關閉。",
  "Bluetooth is off.": "藍牙已關閉。",
  "Your mobile hotspot is already on.": "行動熱點已經開啟。",
  "Your mobile hotspot is on.": "行動熱點已開啟。",
  "Your mobile hotspot is already off.": "行動熱點已經關閉。",
  "Your mobile hotspot is off.": "行動熱點已關閉。",
  "The power plan is already {after}.": "電源計劃已經是「{after}」。",
  "The power plan is now {after}. It was {before}.":
    "電源計劃現在是「{after}」。之前是「{before}」。",
  "Your screens already use {after}.": "你的螢幕已經設為「{after}」。",
  "Your screens now use {after}. It was {before}.":
    "你的螢幕現在設為「{after}」。之前是「{before}」。",
  "The display is already {after}.": "顯示器已經是 {after}。",
  "The display is now {after}. It was {before}.":
    "顯示器現在是 {after}。之前是 {before}。",
  "The refresh rate is already {after} Hz.": "重新整理頻率已經是 {after} Hz。",
  "The refresh rate is now {after} Hz. It was {before} Hz.":
    "重新整理頻率現在是 {after} Hz。之前是 {before} Hz。",
  "{hz} Hz": "{hz} Hz",
  "Windows doesn’t let Aether switch {what} here.":
    "Windows 不允許 Aether 在這裡切換{what}。",
  "Keep this display setting?": "保留此顯示設定嗎？",
  "{after} now. Aether puts back {before} in {seconds} seconds unless you keep it.":
    "現在是 {after}。除非你保留，否則 Aether 會在 {seconds} 秒後改回 {before}。",
  Keep: "保留",
  "Put back": "改回",
  "Windows didn’t keep it for after a restart.":
    "Windows 沒有將其保存到重新啟動之後。",
  "The display is {before} again.": "顯示器已改回 {before}。",
  "Windows didn’t put the display back.": "Windows 沒有改回顯示設定。",
  "Use Settings › System › Display.": "請使用「設定 › 系統 › 螢幕」。",
  "Aether couldn’t note this change in its journal, so it changed nothing.":
    "Aether 無法在日誌中記下這項變更，因此沒有做任何變更。",
  "Turn on Wi-Fi?": "開啟 Wi-Fi 嗎？",
  "Turn off Wi-Fi?": "關閉 Wi-Fi 嗎？",
  "Turn on Bluetooth?": "開啟藍牙嗎？",
  "Turn off Bluetooth?": "關閉藍牙嗎？",
  "Turn on your mobile hotspot?": "開啟行動熱點嗎？",
  "Turn off your mobile hotspot?": "關閉行動熱點嗎？",
  "Switch to the {plan} power plan?": "切換到「{plan}」電源計劃嗎？",
  "Set your screens to {mode}?": "將螢幕設為「{mode}」嗎？",
  "Set the display to {size}?": "將顯示器設為 {size} 嗎？",
  "Set the refresh rate to {hz} Hz?": "將重新整理頻率設為 {hz} Hz 嗎？",
  "Connect to the saved Wi-Fi network “{name}”?":
    "連線到已儲存的 Wi-Fi 網路「{name}」嗎？",
  Balanced: "平衡",
  "High performance": "高效能",
  "Power saver": "省電",
  "PC screen only": "僅電腦螢幕",
  Duplicate: "複製",
  Extend: "延伸",
  "Second screen only": "僅第二螢幕",
  "the mobile hotspot": "行動熱點",
  "the power plan": "電源計劃",
  "how your screens are used": "螢幕的使用方式",
  "Connecting a Bluetooth device": "連線藍牙裝置",
  "Wi-Fi": "Wi-Fi",
  Bluetooth: "藍牙",
  "That is not a change Aether can make.": "這不是 Aether 可以進行的變更。",
  "{what} has no supported way for Aether to change it.":
    "{what} 沒有可供 Aether 變更的受支援方式。",
  "Change it there.": "請在那裡變更。",
  "There’s no change of Aether’s to undo.": "沒有可復原的 Aether 變更。",
  "That was changed again since, so Aether left it as it is.":
    "之後它又被變更過，所以 Aether 保持原樣。",
  "Put back.": "已還原。",
  "Set the volume to {level}%?": "將音量設為 {level}%？",
  "Set the screen brightness to {level}%?": "將螢幕亮度設為 {level}%？",
  "Mute the sound?": "將聲音靜音？",
  "Turn the sound on?": "開啟聲音？",
  "Mute your microphone?": "將麥克風靜音？",
  "Turn your microphone on?": "開啟麥克風？",
  "Lock your computer?": "鎖定電腦？",
  "Undo Aether’s last change?": "復原 Aether 的上一次變更？",
  "Open {place}?": "開啟 {place}？",
  // Schedules (Phase 7D).
  "New schedule": "新排程",
  Schedule: "排程",
  // Schedule approval in the review window (A1, Q28 b).
  "Schedule {name} · {when}?": "排程 {name} · {when}？",
  "It can run with nobody there and use {tools}.":
    "它可以在無人時執行，並使用 {tools}。",
  "It can run with nobody there.": "它可以在無人時執行。",
  "Nothing is scheduled unless you allow it.":
    "除非你允許，否則不會排程任何內容。",
  "Don’t schedule": "不排程",
  "Not scheduled.": "未排程。",
  Schedules: "排程",
  "Run now": "立即執行",
  "Planning…": "正在規劃…",
  "Planner at work": "規劃者正在工作",
  "Doer at work": "執行者正在工作",
  "Checker looking": "檢查者正在查看",
  "Claude’s checker looked at the screen and thinks it’s done.":
    "Claude 的檢查者看了螢幕，認為已經完成。",
  "Claude’s checker looked at the screen and thinks it isn’t done.":
    "Claude 的檢查者看了螢幕，認為還沒有完成。",
  "Claude’s checker looked at the screen and can’t tell.":
    "Claude 的檢查者看了螢幕，但無法判斷。",
  "Paused · This task made as many requests to Claude as it may. Ask to carry on.":
    "已暫停 · 此任務已用完可傳給 Claude 的請求次數。如需繼續，請再次發出指令。",
  "Paused · This task took as long as it may. Ask to carry on.":
    "已暫停 · 此任務已用完允許的時間。如需繼續，請再次發出指令。",
  Delete: "刪除",
  "To make a schedule, type it in the bar.": "要建立排程，請在列中輸入。",
  "Workflow {name}": "工作流程 {name}",
  "{name} finished.": "{name} 已完成。",
  "{name} failed.": "{name} 失敗了。",
  "{name} is waiting for you.": "{name} 正在等你。",
  "{name} was missed while the laptop was off.": "筆電關機期間錯過了 {name}。",
  "Aether couldn’t read that schedule. Try: schedule battery check daily at 9:00.":
    "Aether 無法讀懂這個排程。試試：schedule battery check daily at 9:00",
  "That schedule wasn’t approved in time. Type it again.":
    "這個排程沒有及時核准。請重新輸入。",
  "It changed before you approved it. Type it again.":
    "在你核准之前它已變更。請重新輸入。",
  "Aether keeps at most 100 schedules. Delete one first.":
    "Aether 最多保留 100 個排程。請先刪除一個。",
  "There is no saved workflow with that name.":
    "沒有這個名稱的已儲存工作流程。",
  "A workflow that needs inputs can’t be scheduled.":
    "需要輸入的工作流程無法排程。",
  "Only the procedure’s own Tier 2 steps can be named.":
    "只能指定該流程自己的第 2 級步驟。",
  "Aether can’t schedule that.": "Aether 無法為此建立排程。",
  "Battery check": "電池檢查",
  "Processor check": "處理器檢查",
  "Memory check": "記憶體檢查",
  "Graphics check": "顯示卡檢查",
  "Disk check": "磁碟檢查",
  "Uptime check": "執行時間檢查",
  "Once, {time}": "一次，{time}",
  "Every day at {time}": "每天 {time}",
  "Every {day} at {time}": "每{day} {time}",
  "When you sign in": "登入時",
  "When the laptop wakes": "筆電喚醒時",
  "When it is plugged in": "接上電源時",
  "Failed.": "失敗。",
  "Skipped: the battery was low.": "已略過：電池電量低。",
  "Skipped.": "已略過。",
  "Missed while the laptop was off.": "筆電關機期間錯過了。",
  "Waiting for you.": "正在等你。",
  "Waiting for you: it needs the mouse and keyboard.":
    "正在等你：它需要滑鼠和鍵盤。",
  "Waiting for you: it changed since you approved it.":
    "正在等你：核准後它已變更。",
  "Waiting for you: the workflow is gone.": "正在等你：工作流程已不存在。",
  "Waiting for you: it changes something you didn’t name.":
    "正在等你：它會變更你未指定的內容。",
  "Waiting for you: this asks every time.": "正在等你：這每次都要詢問。",
  "You ran it.": "你已執行它。",
  "Next: {time}": "下次：{time}",
  "It runs by itself and only reads. If the laptop is off then, it runs once later.":
    "它會自動執行，只讀取資訊。如果那時筆電關機，之後會執行一次。",
  "It runs by itself and only reads. If the laptop is off then, it is skipped.":
    "它會自動執行，只讀取資訊。如果那時筆電關機，就會略過。",
  "It will wait for you to press Run now.": "它會等你按「立即執行」。",
  "Nothing Aether can repeat was recorded. Nothing was saved.":
    "沒有錄到 Aether 能重複的操作。沒有儲存任何內容。",
  "Aether learned {count} steps. Look them over in Tasks, then type “save this as” and a name.":
    "Aether 學會了 {count} 個步驟。在工作清單中查看後，輸入「save this as」和一個名稱。",
  "There is nothing to save. Type “watch how I do this” first.":
    "沒有可儲存的內容。請先輸入「watch how I do this」。",
  "Look the steps over in Tasks first.": "請先在工作清單中查看這些步驟。",
  "Use a short name with letters, numbers, spaces or hyphens.":
    "請使用由字母、數字、空格或連字號組成的簡短名稱。",
  "A procedure with that name already exists.": "已有同名的流程。",
  "Aether keeps at most 200 procedures. Delete one first.":
    "Aether 最多保存 200 個流程。請先刪除一個。",
  "Aether couldn’t save that.": "Aether 無法儲存。",
  "Discarded. Nothing was saved.": "已捨棄。沒有儲存任何內容。",
  "Saved “{name}”.": "已儲存「{name}」。",
  "Only reads": "只讀取",
  "Tier 1: clicks and types": "第 1 級：點擊和輸入",
  "Tier 2: asks first": "第 2 級：先詢問",
  "Tier 3: Windows asks too": "第 3 級：Windows 也會詢問",
  "Learned in {app} · {count} steps": "在 {app} 中學會 · {count} 個步驟",
  "It always asks first.": "它總是先詢問。",
  "Type “save this as” and a name to keep it.":
    "輸入「save this as」和一個名稱即可保留。",
  "{count} steps in {app}": "{app} 中的 {count} 個步驟",
  "Type into “{name}”: you fill this in each time.":
    "在「{name}」中輸入：每次執行時由你填寫。",
  "Type into a field: you fill this in each time.":
    "在輸入框中輸入：每次執行時由你填寫。",
  "Click a control with no name: found only by where it was, so it always asks.":
    "點擊一個沒有名稱的控制項：只能依位置找到，所以總是先詢問。",
  "Click “{name}”.": "點擊「{name}」。",
  "Then wait for a dialog.": "然後等待對話方塊出現。",
  "Then wait for a window.": "然後等待視窗出現。",
  "Then wait for it to close.": "然後等待它關閉。",
  "New procedure": "新流程",
  Procedures: "流程",
  // The Device sheet and playbooks (DM4, DM6).
  "Check how busy the processor is": "查看處理器有多忙",
  "Check memory": "查看記憶體",
  "Check the graphics processor": "查看圖形處理器",
  "Check disk space": "查看磁碟空間",
  "Check the battery": "查看電池",
  "Check how long Windows has been on": "查看 Windows 已執行多久",
  "Set the volume to {level}%": "將音量設為 {level}%",
  "Turn sound mute on": "開啟聲音靜音",
  "Turn sound mute off": "關閉聲音靜音",
  "Turn microphone mute on": "開啟麥克風靜音",
  "Turn microphone mute off": "關閉麥克風靜音",
  "Set the screen brightness to {level}%": "將螢幕亮度設為 {level}%",
  "Turn Wi-Fi on": "開啟 Wi-Fi",
  "Turn Wi-Fi off": "關閉 Wi-Fi",
  "Turn Bluetooth on": "開啟藍牙",
  "Turn Bluetooth off": "關閉藍牙",
  "Turn the mobile hotspot on": "開啟行動熱點",
  "Turn the mobile hotspot off": "關閉行動熱點",
  "Switch to the {plan} power plan": "切換到「{plan}」電源計劃",
  "Lock the computer": "鎖定電腦",
  "Clean temporary files (shown first)": "清理暫存檔案（先顯示）",
  "Empty the Recycle Bin (shown first)": "清空資源回收筒（先顯示）",
  "A device step": "一個裝置步驟",
  "There’s no playbook with that name.": "沒有叫這個名稱的操作手冊。",
  "Run “{name}”?": "執行「{name}」？",
  "Steps that show things first still ask before they run.":
    "需要先顯示內容的步驟在執行前仍會詢問。",
  "“{name}” didn’t run. Nothing changed.": "「{name}」沒有執行。沒有任何變更。",
  "Step {n} didn’t run.": "第 {n} 步沒有執行。",
  "Steps {from} to {to} didn’t run.": "第 {from} 到 {to} 步沒有執行。",
  "Aether couldn’t do that step.": "Aether 無法完成這一步。",
  "Stopped at step {n} of {count}.": "在第 {n} 步（共 {count} 步）停止。",
  "Stopped at step {n} of {count}:": "在第 {n} 步（共 {count} 步）停止：",
  "“{name}”: {done} of {count} steps done.":
    "「{name}」：已完成 {done}/{count} 步。",
  "Can’t be undone": "無法復原",
  "Built in · {count} steps": "內建 · {count} 步",
  "Yours · {count} steps": "你的 · {count} 步",
  "Aether couldn’t read its journal. Nothing was changed.":
    "Aether 無法讀取它的日誌。沒有任何變更。",
  "Undo the last change": "復原上一次變更",
  "Run “{name}”": "執行「{name}」",
  Overview: "概覽",
  "What Aether changed": "Aether 變更了什麼",
  "Nothing yet.": "暫時沒有。",
  Undo: "復原",
  History: "歷史記錄",
  "{count} older changes": "{count} 項更早的變更",
  Playbooks: "操作手冊",
  "A mode closes at most 8 apps.": "一個模式最多關閉 8 個應用程式。",
  "Ask {app} to close": "請 {app} 關閉",
  "Don’t start": "不開始",
  "Keep it on": "保持開啟",
  "Leave mode": "離開模式",
  "No mode is on. Nothing changed.": "沒有開啟的模式。沒有任何變更。",
  "Not changed by Aether: {place}": "Aether 不變更：{place}",
  "Only you can leave a mode, in your own words.":
    "只有你本人用自己的話才能離開模式。",
  "Only you can start a mode, in your own words.":
    "只有你本人用自己的話才能開始模式。",
  "Aether couldn’t note the mode, so it changed nothing.":
    "Aether 無法記下該模式，因此沒有做任何變更。",
  "Aether uses less of the laptop": "Aether 少佔用電腦資源",
  Start: "開始",
  "Start {mode} mode?": "開始{mode}模式？",
  "Suggestions and Aether’s notifications wait": "建議和 Aether 的通知會暫緩",
  "That isn’t an app name Aether can keep.":
    "這不是 Aether 可以儲存的應用程式名稱。",
  "There’s no such mode.": "沒有這個模式。",
  "To set up a mode, type it in the bar.": "要設定模式，請在列中輸入。",
  "{count} setting changed since stayed as you left it.":
    "之後變更過的 {count} 項設定保持原樣。",
  "{mode} mode closes no apps.": "{mode}模式不關閉任何應用程式。",
  "{mode} mode didn’t start. Nothing changed.":
    "{mode}模式沒有開始。沒有任何變更。",
  "{mode} mode is off.": "{mode}模式已關閉。",
  "{mode} mode is on.": "{mode}模式已開啟。",
  "{mode} mode is on. Leave it first.": "{mode}模式已開啟。請先離開。",
  "{mode} mode was on when Aether stopped. Leave it now?":
    "Aether 停止時{mode}模式是開啟的。現在離開嗎？",
  "{mode} mode will close {apps}.": "{mode}模式將關閉 {apps}。",
  "“Leave mode” puts back what Aether changed.":
    "「離開模式」會還原 Aether 變更的內容。",
  Gaming: "遊戲",
  Presentation: "簡報",
  Quiet: "安靜",
  Modes: "模式",
  "Mode on": "開啟的模式",
  Show: "顯示",
  Run: "執行",
  Device: "裝置",
  "Deleted “{name}”.": "已刪除「{name}」。",
  "To make or change a playbook, type it in the bar.":
    "要建立或變更操作手冊，請在列中輸入。",
  "A playbook with that name already exists.": "已有同名的操作手冊。",
  "Give at least one step after the colon.": "請在冒號後至少寫一個步驟。",
  "A playbook has at most 12 steps.": "一個操作手冊最多 12 步。",
  "Locking can only be the last step.": "鎖定只能是最後一步。",
  "Aether keeps at most 50 playbooks. Delete one first.":
    "Aether 最多保存 50 個操作手冊。請先刪除一個。",
  "Built-in playbooks can’t be changed. Make your own with “new playbook”.":
    "內建操作手冊無法變更。用「new playbook」建立你自己的。",
  "Aether can’t use “{words}” as a playbook step. Nothing was saved.":
    "Aether 不能把「{words}」用作操作手冊步驟。沒有儲存任何內容。",
  "Steps it can use: volume, mute, mic mute, brightness, Wi-Fi, Bluetooth, hotspot, power plan, lock, clean temporary files, empty the Recycle Bin and the six checks.":
    "可用的步驟：音量、靜音、麥克風靜音、亮度、Wi-Fi、藍牙、熱點、電源計劃、鎖定、清理暫存檔案、清空資源回收筒和六項檢查。",
  "Saved “{name}” with {count} steps.": "已儲存「{name}」，共 {count} 步。",
  "Changed “{name}”: {count} steps.": "已變更「{name}」：{count} 步。",
  "To make your own, type “new playbook”, a name, a colon and its steps, such as “new playbook Quiet time: mute, mic off, volume 20”.":
    "要建立自己的，請輸入「new playbook」、名稱、冒號和步驟，例如「new playbook Quiet time: mute, mic off, volume 20」。",
  "Numbers update while this is open. The journal keeps which change, when and what came of it, never its values.":
    "此頁面開啟時數字會更新。日誌只記錄哪項變更、何時以及結果，從不記錄數值。",
  Volume: "音量",
  "Sound mute": "聲音靜音",
  "Microphone mute": "麥克風靜音",
  Brightness: "亮度",
  "Mobile hotspot": "行動熱點",
  "Power plan": "電源計劃",
  "Screen layout": "螢幕配置",
  Resolution: "解析度",
  "Refresh rate": "重新整理頻率",
  "Connect to a saved network": "連線到已儲存的網路",
  Lock: "鎖定",
  "A Settings page": "一個設定頁面",
  "Close an app": "關閉應用程式",
  "End a program": "結束程式",
  "Empty the Recycle Bin": "清空資源回收筒",
  "Clean temporary files": "清理暫存檔案",
  Sleep: "睡眠",
  "Shut down": "關機",
  "Sign out": "登出",
  "Cancel a restart or shut down": "取消重新啟動或關機",
  "Forget a saved network": "忘記已儲存的網路",
  "Didn’t happen": "沒有發生",
  "Not made": "未進行",
  "Asked you first": "已先詢問你",
  "Unknown: Aether stopped before it heard back":
    "未知：Aether 在收到結果前停止了",
  Processor: "處理器",
  Memory: "記憶體",
  Graphics: "圖形",
  Drives: "磁碟機",
  Battery: "電池",
  "On for": "已執行",
  "A device change": "一項裝置變更",
  // Stored data (P5-screen).
  "Export stored data": "匯出儲存的資料",
  "Couldn’t read what Aether keeps.": "無法讀取 Aether 保存的內容。",
  "Nothing changed.": "沒有任何變更。",
  "Stored data": "儲存的資料",
  "Only on {computer}": "僅在{computer}上",
  "Nothing stored": "沒有儲存任何內容",
  "1 entry": "1 筆",
  "{count} entries": "{count} 筆",
  "Kept only on {computer}, never sent anywhere. No passwords, typed text, pictures, window titles or file paths.":
    "僅保存在{computer}上，從不傳送到任何地方。不含密碼、輸入的文字、圖片、視窗標題或檔案路徑。",
  "Export everything": "全部匯出",
  "Delete everything": "全部刪除",
  "Delete {name}": "刪除 {name}",
  "Newest {shown} of {count}.": "共 {count} 筆中最新的 {shown} 筆。",
  "Newest first.": "最新的在前。",
  "Device changes are deleted all together, so undo always knows what changed.":
    "裝置變更只能全部一起刪除，這樣復原始終知道變更了什麼。",
  Export: "匯出",
  "Delete all": "全部刪除",
  "1 step": "1 步",
  "{count} steps": "{count} 步",
  Task: "任務",
  Once: "一次",
  Learned: "已學習",
  Saved: "已儲存",
  Shown: "已顯示",
  "Delete this entry from {name}?": "要從{name}中刪除此筆嗎？",
  "It’s deleted from this PC. This can’t be undone.":
    "將從這台電腦中刪除。此操作無法復原。",
  "Deleted.": "已刪除。",
  "Delete everything Aether keeps?": "要刪除 Aether 保存的所有內容嗎？",
  "{count} entries in task history, schedules, saved procedures and their earlier versions, playbooks, device changes, suggestions and notes. This can’t be undone.":
    "任務紀錄、排程、已儲存的流程及其早期版本、操作手冊、裝置變更、建議和筆記中的 {count} 筆。此操作無法復原。",
  "Keep them": "保留",
  "Delete all {count} from {name}?": "要刪除{name}中的全部 {count} 筆嗎？",
  "They’re deleted from this PC. This can’t be undone.":
    "將從這台電腦中刪除。此操作無法復原。",
  "Deleted {count}.": "已刪除 {count} 筆。",
  "Exported.": "已匯出。",
  "Task history": "任務紀錄",
  "Saved procedures": "已儲存的流程",
  "Device changes": "裝置變更",
  Failed: "失敗",
  Refused: "已拒絕",
  "Every day": "每天",
  "Every week": "每週",
  Started: "已開始",
  "Asked you": "已詢問你",
  Skipped: "已略過",
  "Nothing deleted.": "沒有刪除任何內容。",
  "Aether is working. Try again when it’s done.":
    "Aether 正在工作。完成後再試一次。",
  "Couldn’t delete. Nothing changed.": "無法刪除。沒有任何變更。",
  "That’s already gone.": "它已經不在了。",
  "Device changes are deleted all together.": "裝置變更只能全部一起刪除。",
  "There’s nothing to delete.": "沒有可刪除的內容。",
  "Nothing exported.": "沒有匯出任何內容。",
  "Pick a file outside Aether’s own folder.":
    "請選擇 Aether 自己資料夾以外的檔案。",
  "Couldn’t export. Nothing was saved.": "無法匯出。沒有儲存任何內容。",
  // Set up page (S-SETUP).
  "Set up": "設定",
  "Claude, voice, local models and what this PC still needs":
    "Claude、語音、本機模型，以及這台電腦還需要的東西",
  "Not available yet": "暫不可用",
  Optional: "選用",
  Open: "開啟",
  "Open page": "開啟頁面",
  "Download {size}": "下載 {size}",
  "Downloading {done} of {size}": "正在下載 {done} / {size}",
  "Claude and ChatGPT": "Claude 和 ChatGPT",
  "On this PC": "在這台電腦上",
  Windows: "Windows",
  "On the laptop": "在筆記型電腦上",
  "Couldn’t read the setup items.": "無法讀取設定項目。",
  "Download cancelled. What arrived is kept, so Carry on continues from there.":
    "下載已取消。已收到的部分會保留，按「繼續」即可接著下載。",
  "Claude Code": "Claude Code",
  "Found on this PC": "已在這台電腦上找到",
  "Claude models": "Claude 模型",
  "Fast haiku, standard sonnet, strongest opus":
    "快速 haiku，標準 sonnet，最強 opus",
  "Fast haiku, standard sonnet, strongest opus. To be checked on the laptop":
    "快速 haiku，標準 sonnet，最強 opus。待在筆電上檢查",
  "Not found. Aether uses it for Claude, with your Claude plan":
    "找不到。Aether 透過它使用你的 Claude 方案",
  "Found, but not signed in yet. Open it in Settings, Your AI":
    "已找到，但尚未登入。請在「設定」的「你的 AI」中開啟",
  "ChatGPT sign-in": "ChatGPT 登入",
  "Opens OpenAI’s own page. Aether never sees your password":
    "開啟 OpenAI 自己的頁面。Aether 永遠看不到你的密碼",
  Allowed: "已允許",
  "Turned off for Aether in Windows": "在 Windows 中已對 Aether 關閉",
  "Windows says only when you try. Open the privacy page to check":
    "Windows 只有在你嘗試時才會告知。請開啟隱私頁面查看",
  "Speech to text": "語音轉文字",
  "The built-in base model is in use": "正在使用內建的 base 模型",
  "Better speech, small or medium": "更好的語音辨識，small 或 medium",
  "Aether can’t check these files yet. Not available yet":
    "Aether 還無法驗證這些檔案。暫不可用",
  "Eyes model, 4B": "視覺模型，4B",
  "Not part of this version yet": "這個版本中還沒有",
  "Here and checked": "已下載並驗證",
  "Checking the file": "正在驗證檔案",
  "This PC doesn’t have enough memory for this model":
    "這台電腦的記憶體不足以執行這個模型",
  "There isn’t enough free space": "可用空間不足",
  "Download stopped. What arrived is kept": "下載已停止。已收到的部分會保留",
  "Finds buttons and checks a click worked, only when Windows can’t say":
    "僅在 Windows 無法告知時，尋找按鈕並確認點擊是否生效",
  "Eyes model, 4B": "視覺模型，4B",
  "Backup brain, Qwen 35B-A3B": "備用大腦，Qwen 35B-A3B",
  "Large. Listed only: Aether never starts it unless both clouds are away and you choose local only":
    "體積很大。僅作列出：除非兩個雲端都無法使用且你選擇僅限本機，否則 Aether 不會啟動它",
  "Local runner": "本機執行程式",
  "llama-server comes with Aether. Magnitude isn’t checked and isn’t used":
    "llama-server 隨 Aether 一起提供。Magnitude 未經檢驗，也不會被使用",
  Ollama: "Ollama",
  "Another way to run local models": "執行本機模型的另一種方式",
  "Reading text on screen": "讀取螢幕文字",
  "Add a language in Windows settings if one is missing":
    "如果缺少語言，請在 Windows 設定中新增",
  "Speech voices": "語音",
  "One per language, in Windows settings": "每種語言一個，在 Windows 設定中",
  "Word hints": "詞語提示",
  "Names and words Aether should know": "Aether 應該認識的名字和詞語",
  "Laptop checks": "筆記型電腦檢查",
  "Plug in and set best performance. Point the eyes model at a Settings screenshot: the right spot in under half a second is good":
    "接上電源並設為最佳效能。讓視覺模型看一張「設定」截圖：半秒內指對位置就算好",
  "The download failed. Check your internet connection.":
    "下載失敗。請檢查網路連線。",
  "The download stopped. Check your internet connection.":
    "下載已中斷。請檢查網路連線。",
  "There isn’t enough free space.": "可用空間不足。",
  "The file didn’t arrive intact, so Aether threw it away. Nothing was installed.":
    "檔案沒有完整抵達，Aether 已將其丟棄。沒有安裝任何內容。",
  "Speech model": "語音辨識模型",
  "Pause before sending": "傳送前的停頓",
  "Read it back before sending": "傳送前複述聽到的內容",
  "Shows what Aether heard so you can fix it. Nothing is sent until you press Send.":
    "顯示 Aether 聽到的內容，方便你修改。在你按下「傳送」之前不會傳送任何內容。",
  "{service} hears you directly, so word hints, the speech model, the pause and reading it back don’t apply.":
    "{service} 會直接聆聽你的聲音，因此詞語提示、語音辨識模型、停頓時間和複述確認都不適用。",
  "{count} words": "{count} 個詞語",
  None: "無",
  Base: "基礎",
  Small: "小型",
  Medium: "中型",
  "{seconds} seconds": "{seconds} 秒",
  "Add a name or word": "新增名稱或詞語",
  Add: "新增",
  Remove: "移除",
  "Remove {word}": "移除 {word}",
  "Use plain words, up to 40 letters. No symbols.":
    "請使用不超過 40 個字元的一般詞語，不能含符號。",
  "That word is already here.": "該詞語已在清單中。",
  "Names and words Whisper should listen for. Up to 50, kept on {computer} and never sent anywhere. Whisper hears a short hint, so the first ones count most.":
    "Whisper 應留意的名稱和詞語。最多 50 個，僅儲存在{computer}上，絕不會傳送到任何地方。Whisper 只會讀取一小段提示，因此排在前面的詞語最重要。",
  "You have 50 words. Remove one to add another.":
    "已有 50 個詞語。先移除一個才能再新增。",
  "No words yet. Whisper hears as it did before.":
    "尚未新增詞語。Whisper 的聆聽方式和以前一樣。",
  "Built in. Aether checks the file before it is used.":
    "內建。Aether 會在使用前檢查該檔案。",
  "Larger and slower than Base. Not available yet: Aether can’t check this file.":
    "比 Base 更大、更慢。暫不可用：Aether 還無法檢查此檔案。",
  "The largest and slowest. Not available yet: Aether can’t check this file.":
    "最大也最慢。暫不可用：Aether 還無法檢查此檔案。",
  "Small and medium stay off until Aether can check their files, so nothing unchecked ever loads. The page below is where they come from.":
    "在 Aether 能檢查其檔案之前，small 和 medium 保持關閉，因此不會載入任何未經檢查的檔案。下方頁面是它們的來源。",
  "Open the download page": "開啟下載頁面",
  "Wait after you stop talking": "停止說話後等待",
  Shorter: "縮短",
  Longer: "延長",
  "After you stop talking, Aether waits this long in case you go on. Shorter is faster, but it may cut you off when you stop to think. A whole command like “scroll down” still runs at once.":
    "你停止說話後，Aether 會等待這麼久，以防你繼續說。越短越快，但你停下來思考時可能會被打斷。像「scroll down」這樣的完整指令仍會立即執行。",
  "From 0.5 to 0.9 seconds. 0.9 is the usual.":
    "0.5 到 0.9 秒。通常為 0.9 秒。",
  "Did Aether hear you right?": "Aether 聽對了嗎？",
  "Fix it if it’s wrong. Nothing is sent until you press Send.":
    "如有錯誤請修改。在你按下「傳送」之前不會傳送任何內容。",
  "What Aether heard": "Aether 聽到的內容",
  "That’s too long to send. Shorten it.": "內容太長，無法傳送。請縮短。",
  "Nothing to send. Type what you want, or cancel.":
    "沒有可傳送的內容。請輸入你想說的，或取消。",
  "Cancelled. Nothing was sent.": "已取消。沒有傳送任何內容。",
  // Phase 6 skills (SKILL-1 to SKILL-14).
  "Add a skill": "新增技能",
  "Run the skill “{name}”?": "執行技能「{name}」？",
  "Each step still asks as usual.": "每一步仍會像平常一樣詢問。",
  "To add or change a skill, type it in the bar or use Settings.":
    "要新增或變更技能，請在列中輸入或使用設定。",
  "Couldn’t read your skills.": "無法讀取你的技能。",
  Skills: "技能",
  "Only from folders on {computer} you choose":
    "僅來自你在{computer}上選擇的資料夾",
  "1 tool": "1 個工具",
  "{count} tools": "{count} 個工具",
  "No skills yet. A skill is a folder with a SKILL.md: words for Claude and, if it has them, saved steps.":
    "還沒有技能。技能是一個包含 SKILL.md 的資料夾：給 Claude 的說明，以及（如果有的話）儲存的步驟。",
  "Skills come only from folders on {computer} that you choose. Each one’s tools are the most it can use; every step still asks as usual. A skill can’t approve, schedule or turn anything on.":
    "技能只來自你在{computer}上選擇的資料夾。每個技能列出的工具是它最多能用的；每一步仍會像平常一樣詢問。技能不能核准、排程或開啟任何東西。",
  "Add a skill…": "新增技能…",
  "What it can do": "它能做什麼",
  "It uses no tools: words for Claude only.":
    "它不使用任何工具：只是給 Claude 的說明。",
  For: "適用於",
  "MCP servers it names": "它提到的 MCP 伺服器",
  "Its words for Claude": "給 Claude 的說明",
  "Its steps": "它的步驟",
  "Sent to Claude only as a hint, never as rules.":
    "只作為提示傳送給 Claude，絕不作為規則。",
  "Version {version}, replacing {old}.": "版本 {version}，取代 {old}。",
  "Version {version}.": "版本 {version}。",
  "Tools it can use:": "它可以使用的工具：",
  "New tools: {tools}": "新工具：{tools}",
  "No longer uses: {tools}": "不再使用：{tools}",
  "For: {apps}": "適用於：{apps}",
  "MCP servers it names: {servers}. Each is set up in Settings.":
    "它提到的 MCP 伺服器：{servers}。每個都在設定中單獨設定。",
  "Its words for Claude, sent as a hint and never as rules:":
    "給 Claude 的說明（只作為提示傳送，絕不作為規則）：",
  "Its steps:": "它的步驟：",
  "You fill in: {inputs}": "由你填寫：{inputs}",
  "Every step still asks as usual. A skill can’t approve, schedule, turn anything on or add a tool.":
    "每一步仍會像平常一樣詢問。技能不能核准、排程、開啟任何東西或新增工具。",
  "“{name}” is already added.": "「{name}」已經新增。",
  "Update the skill “{name}”?": "更新技能「{name}」？",
  "Add the skill “{name}”?": "新增技能「{name}」？",
  Update: "更新",
  "Updated “{name}” to version {version}.":
    "已將「{name}」更新到版本 {version}。",
  "Added “{name}”. It’s on.": "已新增「{name}」。它已開啟。",
  "The skill “{name}” changed. Turn it on?": "技能「{name}」已變更。要開啟嗎？",
  "“{name}” is on.": "「{name}」已開啟。",
  "“{name}” is off.": "「{name}」已關閉。",
  "Remove the skill “{name}”?": "移除技能「{name}」？",
  "Aether forgets it and deletes its copy. The folder you added it from isn’t touched.":
    "Aether 會忘記它並刪除它的副本。你新增它時用的資料夾不會被變動。",
  "Removed “{name}”.": "已移除「{name}」。",
  "No skills yet. Type “add skill” and the full path of a skill’s folder.":
    "還沒有技能。輸入「add skill」和技能資料夾的完整路徑。",
  "Can use: {tools}": "可以使用：{tools}",
  "Give the full path of the skill’s folder.": "請給出技能資料夾的完整路徑。",
  "Give the full path of the skill’s folder, starting with the drive.":
    "請給出技能資料夾的完整路徑，從磁碟機開始。",
  "Give the folder’s own path, without “..” in it.":
    "請給出資料夾本身的路徑，不要包含「..」。",
  "There’s no SKILL.md in that folder.": "該資料夾中沒有 SKILL.md。",
  "SKILL.md is a link to somewhere else, so Aether didn’t read it.":
    "SKILL.md 是指向別處的連結，所以 Aether 沒有讀取它。",
  "Aether couldn’t read that SKILL.md.": "Aether 無法讀取那個 SKILL.md。",
  "SKILL.md must be plain UTF-8 text.": "SKILL.md 必須是純 UTF-8 文字。",
  "Aether is already asking about a skill.": "Aether 已經在詢問一個技能。",
  "Aether keeps at most 50 skills. Remove one first.":
    "Aether 最多保留 50 個技能。請先移除一個。",
  "Aether couldn’t save the skill. Nothing changed.":
    "Aether 無法儲存該技能。沒有任何變更。",
  "There’s no skill with that name.": "沒有這個名稱的技能。",
  "This skill’s file changed since you approved it, so it is off. Turn it on to look at it again.":
    "自你核准後此技能的檔案已變更，因此已關閉。開啟它即可再次查看。",
  "Aether’s copy of this skill is missing. Remove it and add it again.":
    "Aether 保存的此技能副本不見了。請移除後重新新增。",
  "This skill lists a tool Aether doesn’t have now, so it is off. Remove it or add a new version.":
    "此技能列出了 Aether 現在沒有的工具，因此已關閉。請移除它或新增新版本。",
  "That skill has no steps to run.": "該技能沒有可執行的步驟。",
  "That skill is off. Turn it on first.": "該技能已關閉。請先開啟它。",
  "SKILL.md is larger than 32 KB.": "SKILL.md 大於 32 KB。",
  "SKILL.md has control characters in it.": "SKILL.md 中含有控制字元。",
  "SKILL.md has hidden characters in it.": "SKILL.md 中含有隱藏字元。",
  "SKILL.md has something that looks like a password or key in it.":
    "SKILL.md 中有看起來像密碼或金鑰的內容。",
  "SKILL.md must start with a --- header.":
    "SKILL.md 必須以 --- 開頭的標頭開始。",
  "SKILL.md’s header has no closing ---.": "SKILL.md 的標頭沒有結尾的 ---。",
  "A line in SKILL.md’s header isn’t “key: value”.":
    "SKILL.md 標頭中有一行不是「key: value」。",
  "SKILL.md’s header has a key Aether doesn’t know. Only name, version, description, apps, tools, mcp and parameters.":
    "SKILL.md 標頭中有 Aether 不認識的鍵。只能用 name、version、description、apps、tools、mcp 和 parameters。",
  "A key appears twice in SKILL.md’s header.":
    "SKILL.md 標頭中有一個鍵出現了兩次。",
  "SKILL.md needs a name, version, description and tools.":
    "SKILL.md 需要 name、version、description 和 tools。",
  "A skill’s name is up to 40 letters, numbers, spaces or hyphens.":
    "技能名稱最多 40 個字母、數字、空格或連字號。",
  "A skill’s version looks like 1.0.0.": "技能版本的格式類似 1.0.0。",
  "A skill’s description is one line up to 300 characters.":
    "技能描述是一行，最多 300 個字元。",
  "The tools list is up to 20 tool names, separated by commas.":
    "工具清單最多 20 個工具名稱，用逗號分隔。",
  "A tool is listed twice.": "有一個工具列了兩次。",
  "The skill lists a tool Aether doesn’t have.":
    "該技能列出了 Aether 沒有的工具。",
  "The skill lists a tool Aether never uses.":
    "該技能列出了 Aether 從不使用的工具。",
  "The skill uses an MCP tool whose server it doesn’t name.":
    "該技能使用了一個未寫明伺服器的 MCP 工具。",
  "Apps are up to 10 program names such as notepad.exe.":
    "應用程式最多 10 個程式名稱，例如 notepad.exe。",
  "MCP servers are up to 5 plain names.": "MCP 伺服器最多 5 個一般名稱。",
  "Parameters are up to 5 plain names.": "參數最多 5 個一般名稱。",
  "The instructions are longer than 4,000 characters.":
    "說明超過 4,000 個字元。",
  "SKILL.md has code in it. A skill is words and saved steps only.":
    "SKILL.md 中含有程式碼。技能只能是文字和儲存的步驟。",
  "The skill’s steps use something it doesn’t list, or a step Aether doesn’t know.":
    "該技能的步驟使用了它沒有列出的東西，或 Aether 不認識的步驟。",
  "The skill’s parameters don’t match the inputs its steps fill in.":
    "該技能的參數與其步驟要填寫的輸入不一致。",
  "Tier 1, asks as Ask before says": "第 1 級，按「操作前詢問」的設定詢問",
  "Tier 2, asks every time": "第 2 級，每次都詢問",
  "Tier 3, asks every time, never by voice": "第 3 級，每次都詢問，不能用語音",
  "Looks only": "只查看",
  "Changed since you approved it, off": "核准後已變更，已關閉",
  "Aether’s copy is missing": "Aether 的副本不見了",
  "Needs a tool Aether doesn’t have": "需要 Aether 沒有的工具",
  "Give a folder on this PC, not a network or device path.":
    "請給出此電腦上的資料夾，而不是網路或裝置路徑。",
  // Phase 6: MCP servers (app/mcp).
  "Aether couldn’t do that.": "Aether 無法完成此操作。",
  "To add or change a tool server, type it in the bar.":
    "要新增或變更工具伺服器，請在列中輸入。",
  "Couldn’t read the tool servers.": "無法讀取工具伺服器。",
  "Aether couldn’t change that.": "Aether 無法變更此項。",
  "Tool servers": "工具伺服器",
  "None yet. To add one, type add mcp server, a name and the program in the bar.":
    "還沒有。要新增，請在列中輸入 add mcp server、名稱和程式。",
  "{program} · {count} tools": "{program} · {count} 個工具",
  "{program} · off": "{program} · 已關閉",
  "Each tool asks before it runs. What it answers is only shown to you and never changes what Aether may do.":
    "每個工具執行前都會詢問。它的回答只顯示給你，絕不會改變 Aether 可以做的事。",
  "A server name is a short lowercase word, like files.":
    "伺服器名稱是一個簡短的小寫單字，例如 files。",
  "Type the program after the name: add mcp server files C:\\Tools\\files-server.exe":
    "在名稱後輸入程式：add mcp server files C:\\Tools\\files-server.exe",
  "Name the program by its full path, or by a name Windows finds.":
    "請用完整路徑或 Windows 能找到的名稱指定程式。",
  "Aether can’t find that program.": "Aether 找不到該程式。",
  "Aether starts only an .exe program as a server. A .cmd, .bat or script needs a shell, and Aether never starts one.":
    "Aether 只把 .exe 程式作為伺服器啟動。.cmd、.bat 或指令碼需要命令列程式，而 Aether 從不啟動它。",
  "Aether never starts a command shell, PowerShell or a script host as a server.":
    "Aether 從不把命令列、PowerShell 或指令碼主機作為伺服器啟動。",
  "Up to 16 arguments, each up to 512 characters.":
    "最多 16 個引數，每個最多 512 個字元。",
  "Aether doesn’t start a program with code written on the line. Point it at the server’s file instead.":
    "Aether 不會用寫在命令列上的程式碼啟動程式。請改為指向伺服器的檔案。",
  "A quote isn’t closed.": "有引號沒有閉合。",
  "it takes lists or groups of values": "它接受清單或成組的值",
  "its schema uses words Aether doesn’t check":
    "其結構描述使用了 Aether 不檢查的關鍵字",
  "it accepts inputs it doesn’t name": "它接受未命名的輸入",
  "it takes more than 16 inputs": "它的輸入超過 16 個",
  "its schema is too long": "其結構描述太長",
  "its description is too long": "其說明太長",
  "its name is taken": "其名稱已被占用",
  "its name can’t be used": "其名稱無法使用",
  "its schema can’t be checked": "無法檢查其結構描述",
  "To add a server, type: add mcp server <name> <program> <arguments>.":
    "要新增伺服器，請輸入：add mcp server <name> <program> <arguments>。",
  "There’s already a server called {name}.": "已經有名為 {name} 的伺服器。",
  "Aether keeps up to 8 servers. Remove one first.":
    "Aether 最多保留 8 個伺服器。請先移除一個。",
  "Finish adding the other server first.": "請先完成新增另一個伺服器。",
  none: "無",
  "Start {program} to see the tools it offers?":
    "啟動 {program} 以查看它提供的工具？",
  "Program: {value}": "程式：{value}",
  "Arguments: {value}": "引數：{value}",
  "Folder: {value}": "資料夾：{value}",
  "It starts without your keys or sign-ins and ends after listing its tools. Its own internet use is up to it; Aether adds no destination.":
    "它啟動時沒有你的金鑰或登入資訊，列出工具後即結束。它自己如何使用網際網路由它決定；Aether 不新增任何目標位址。",
  "Start it": "啟動",
  "Not added. Nothing was started.": "未新增。沒有啟動任何程式。",
  "Aether couldn’t make the server’s folder. Nothing was added.":
    "Aether 無法建立伺服器的資料夾。沒有新增任何內容。",
  "That server offers more than 32 tools. Nothing was added.":
    "該伺服器提供超過 32 個工具。沒有新增任何內容。",
  "That server offers no tool Aether can check. Nothing was added.":
    "該伺服器沒有 Aether 能檢查的工具。沒有新增任何內容。",
  "• {tool}, {count} inputs": "• {tool}，{count} 個輸入",
  "• {tool}: {why}": "• {tool}：{why}",
  "Add {name} with {count} tools?": "新增 {name} 及其 {count} 個工具？",
  "Not offered:": "不提供：",
  "Each tool asks you before it runs, and shows you the values it sends. What it answers is shown to you and nothing else.":
    "每個工具執行前都會詢問你，並顯示它要傳送的值。它的回答只顯示給你，不會用於其他任何事。",
  "Add server": "新增伺服器",
  "Don’t add": "不新增",
  "Not added.": "未新增。",
  "Aether couldn’t save the server. Nothing was added.":
    "Aether 無法儲存該伺服器。沒有新增任何內容。",
  "Added {name}. Its tools ask you before each run.":
    "已新增 {name}。它的工具每次執行前都會詢問你。",
  "Stopped. Nothing was added.": "已停止。沒有新增任何內容。",
  "The program didn’t answer in time. Nothing was added.":
    "程式沒有及時回答。沒有新增任何內容。",
  "The program sent too much. Nothing was added.":
    "程式傳送的內容太多。沒有新增任何內容。",
  "The program couldn’t start. Nothing was added.":
    "程式無法啟動。沒有新增任何內容。",
  "The program didn’t answer as an MCP server. Nothing was added.":
    "程式沒有以 MCP 伺服器的方式回答。沒有新增任何內容。",
  "There’s no server called {name}.": "沒有名為 {name} 的伺服器。",
  "Remove {name}?": "移除 {name}？",
  "Its {count} tools go from Aether. Its folder and the program stay on this PC.":
    "它的 {count} 個工具將從 Aether 移除。它的資料夾和程式會留在這台電腦上。",
  "Kept.": "已保留。",
  "Aether couldn’t save that. Nothing changed.":
    "Aether 無法儲存。沒有任何變更。",
  "Removed {name}.": "已移除 {name}。",
  "{name} is already on.": "{name} 已經開啟。",
  "{name} is already off.": "{name} 已經關閉。",
  "{name} is on. Its tools ask you before each run.":
    "{name} 已開啟。它的工具每次執行前都會詢問你。",
  "{name} is off. Aether won’t start it.": "{name} 已關閉。Aether 不會啟動它。",
  "There’s no server tool called {tool}.": "沒有名為 {tool} 的伺服器工具。",
  "{tool} already runs without asking.": "{tool} 已經不詢問就執行。",
  "{tool} already asks first.": "{tool} 已經會先詢問。",
  "Let {tool} run without asking?": "讓 {tool} 不詢問就執行？",
  "Only when it just reads. Aether can’t check what another program does: mark it only if you know it changes nothing.":
    "僅當它只讀取時。Aether 無法檢查其他程式做了什麼：只有在你確定它不變更任何內容時才這樣標記。",
  "Don’t ask": "不詢問",
  "Keep asking": "繼續詢問",
  "It still asks first.": "它仍會先詢問。",
  "{tool} now runs without asking.": "{tool} 現在不詢問就執行。",
  "{tool} asks first again.": "{tool} 又會先詢問了。",
  "That isn’t a server tool Aether has.": "這不是 Aether 擁有的伺服器工具。",
  "The tool’s values didn’t pass Aether’s checks, so it didn’t run.":
    "該工具的值未通過 Aether 的檢查，因此沒有執行。",
  "Another server tool is still running.": "另一個伺服器工具仍在執行。",
  "{key}: {value}": "{key}：{value}",
  "Run {tool} from {name}?": "執行 {name} 的 {tool}？",
  "No values.": "沒有值。",
  "Your AI asked for this. {program} runs it. What it answers is shown to you; Aether doesn’t act on it.":
    "這是你的 AI 要求的。由 {program} 執行。它的回答會顯示給你；Aether 不會據此行動。",
  "Not run.": "未執行。",
  "Aether couldn’t write its journal, so the tool didn’t run.":
    "Aether 無法寫入日誌，因此該工具沒有執行。",
  "{name} now offers different tools, so Aether turned it off. Add it again to see them.":
    "{name} 現在提供不同的工具，因此 Aether 關閉了它。重新新增即可查看。",
  "{name} didn’t answer in time, so Aether ended it.":
    "{name} 沒有及時回答，因此 Aether 結束了它。",
  "{name} sent too much, so Aether ended it.":
    "{name} 傳送的內容太多，因此 Aether 結束了它。",
  "{name} couldn’t run the tool.": "{name} 無法執行該工具。",
  "{name} said the tool failed:": "{name} 表示該工具失敗了：",
  "{name} answered:": "{name} 的回答：",
  "(No words.)": "（沒有文字。）",
  "(Shortened.)": "（已縮短。）",
  "({count} parts that aren’t words weren’t shown.)":
    "（有 {count} 個非文字部分沒有顯示。）",
  // My notes (M2, app/notes.js).
  "Your notes are off. Type “notes on” or turn them on in Settings.":
    "筆記已關閉。輸入「notes on」或在設定中開啟。",
  "Nothing was saved.": "沒有儲存任何內容。",
  "That looks like a password, key or token, so it wasn’t saved. Notes are kept in plain text on this PC.":
    "這看起來像密碼、金鑰或權杖，所以沒有儲存。筆記以純文字形式儲存在這台電腦上。",
  "A note is up to 200 characters. Nothing was saved.":
    "一則筆記最多 200 個字元。沒有儲存任何內容。",
  "A note is one line. Nothing was saved.":
    "一則筆記只能有一行。沒有儲存任何內容。",
  "A note is one line of plain text. Nothing was saved.":
    "一則筆記是一行純文字。沒有儲存任何內容。",
  "You have 200 notes. Remove one first. Nothing was saved.":
    "你已有 200 則筆記。請先刪除一則。沒有儲存任何內容。",
  "That note is already gone.": "那則筆記已經不在了。",
  "Couldn’t save to this PC. Nothing changed.":
    "無法儲存到這台電腦。沒有任何變更。",
  "Type what to remember after “remember”.":
    "在「remember」後輸入要記住的內容。",
  "That’s already in your notes.": "筆記裡已經有這則了。",
  "Saved to your notes: “{note}”": "已儲存到你的筆記：「{note}」",
  "Changed to: “{note}”": "已改為：「{note}」",
  "Forgot: “{note}”": "已忘記：「{note}」",
  "Private: Claude never sees this note.": "私密：Claude 永遠看不到這則筆記。",
  "Claude can see this note.": "Claude 可以看到這則筆記。",
  "Notes are on. Claude sees up to 5 of your notes with each request.":
    "筆記已開啟。每次請求，Claude 最多看到你的 5 則筆記。",
  "Notes are off. Claude sees none of them, and nothing is saved.":
    "筆記已關閉。Claude 看不到任何筆記，也不會儲存任何內容。",
  "No notes yet. Type “remember” and a preference, like “remember I use metric units”.":
    "還沒有筆記。輸入「remember」和一個偏好，例如「remember I use metric units」。",
  "Your notes are off: Claude sees none of them.":
    "你的筆記已關閉：Claude 看不到任何筆記。",
  "Claude sees up to 5 of your notes with each request. Private ones never.":
    "每次請求，Claude 最多看到你的 5 則筆記。私密筆記永遠看不到。",
  "(private)": "（私密）",
  "Which note? Type “forget note” and its number from “show my notes”.":
    "哪一則？輸入「forget note」和「show my notes」中的編號。",
  "No note matches that. Type “show my notes” to see them.":
    "沒有相符的筆記。輸入「show my notes」查看。",
  "More than one note matches. Type “forget note” and its number from “show my notes”.":
    "有多則筆記相符。輸入「forget note」和「show my notes」中的編號。",
  "To see or change your notes, type it in the bar or use Settings.":
    "要查看或變更筆記，請在列中輸入，或使用設定。",
  "Couldn’t read your notes.": "無法讀取你的筆記。",
  "My notes": "我的筆記",
  "Claude sees up to 5 of your notes with each request":
    "每次請求，Claude 最多看到你的 5 則筆記",
  "Add a note, like “I use metric units”": "新增筆記，例如「我使用公制單位」",
  "Add a note": "新增筆記",
  "Use my notes": "使用我的筆記",
  "Notes are off. Claude sees none of them and nothing new is saved. You can still see, export and delete them.":
    "筆記已關閉。Claude 看不到任何筆記，也不會儲存新內容。你仍可以查看、匯出和刪除它們。",
  "Private: only you see it": "私密：只有你能看到",
  "Claude can see it": "Claude 可以看到",
  "No notes yet. Write a preference or a fact you want Claude to know. Only you can add one: nothing on the screen, in a file or from Claude can.":
    "還沒有筆記。寫下你希望 Claude 知道的偏好或事實。只有你能新增：螢幕、檔案或 Claude 都不能。",
  "You have 200 notes. Remove one first.": "你已有 200 則筆記。請先刪除一則。",
  "Kept only on {computer}, in plain text. Don’t write passwords or keys here. The notes that fit a request go to Claude with it; nothing else leaves {computer}.":
    "只以純文字儲存在 {computer} 上。不要在這裡寫密碼或金鑰。與請求相關的筆記會隨請求傳送給 Claude；其他內容都不會離開 {computer}。",
  "Export…": "匯出…",
  Private: "私密",
  Note: "筆記",
  "Notes are off, so this note can’t be changed. You can remove it.":
    "筆記已關閉，所以這則筆記無法變更。你可以刪除它。",
  "Only you see a private note. Claude never does.":
    "私密筆記只有你能看到，Claude 永遠看不到。",
};

const translations = {
  __proto__: null,
  ko: korean,
  "zh-Hans": simplifiedChinese,
  "zh-Hant": traditionalChinese,
};

function language(locale) {
  if (/^ko(?:[-_]|$)/i.test(locale)) return "ko";
  if (!/^zh(?:[-_]|$)/i.test(locale)) return "en";
  // A script subtag takes precedence over the region (e.g. zh-Hans-HK).
  return /^zh[-_](?:Hant|TW|HK|MO)(?:[-_]|$)/i.test(locale)
    ? "zh-Hant"
    : "zh-Hans";
}

function translate(locale, text, values = {}) {
  if (typeof text !== "string") return text;
  const messages = translations[locale];
  const message =
    messages && Object.hasOwn(messages, text) ? messages[text] : text;
  return message.replace(/\{([a-z]+)\}/g, (token, key) =>
    Object.hasOwn(values, key) ? String(values[key]) : token,
  );
}

// Runs once on the shipped HTML, before provider data or model replies arrive.
// Text nodes are replaced without touching HTML, controls, or command values.
function translateDocument(doc, locale) {
  doc.documentElement.lang = locale;
  if (!Object.hasOwn(translations, locale)) return;
  const nodes = doc.createTreeWalker(doc.body, 4);
  for (let node = nodes.nextNode(); node; node = nodes.nextNode()) {
    if (node.parentElement?.closest("script, style")) continue;
    const key = node.data.trim().replace(/\s+/g, " ");
    const value = translate(locale, key);
    if (value !== key) node.data = value;
  }
  const attrs = ["title", "aria-label", "placeholder", "label"];
  for (const element of doc.querySelectorAll(
    "[title], [aria-label], [placeholder], optgroup[label]",
  )) {
    for (const attr of attrs) {
      if (element.hasAttribute(attr))
        element.setAttribute(
          attr,
          translate(locale, element.getAttribute(attr)),
        );
    }
  }
}

let uiLanguage = "en";
function tr(text, values) {
  return translate(uiLanguage, text, values);
}

function setUiLanguage(locale) {
  uiLanguage = language(locale);
  translateDocument(document, uiLanguage);
}

if (typeof module !== "undefined")
  module.exports = {
    language,
    translate,
    translateDocument,
    tables: {
      ko: korean,
      "zh-Hans": simplifiedChinese,
      "zh-Hant": traditionalChinese,
    },
  };
