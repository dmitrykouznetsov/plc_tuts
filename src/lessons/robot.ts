export const SOURCE = `FUNCTION_BLOCK FB_PickAndPlaceCell
VAR_INPUT
    i_Start_PB          : BOOL;   // Ловим момент нажатия (фронт), а не удержание
    i_Stop_PB           : BOOL;   // НЗ-контакт (NC): обрыв провода = FALSE = стоп
    i_EStop_OK          : BOOL;   // Статус «безопасность ОК» от реле E-Stop
    i_LightCurtain_OK   : BOOL;   // НЗ-сигнал завесы: TRUE пока луч не перекрыт
    i_Home_PB           : BOOL;
    i_Fault_Reset_PB    : BOOL;
    i_Box_At_Pick       : BOOL;   // TRUE: коробка доехала и перекрыла фотодатчик
    i_Vacuum_OK         : BOOL;   // Факт разрежения (реле давления), не команда
    i_Pallet_Ready      : BOOL;
    i_Robot_Ready       : BOOL;   // Привод готов, но рука может быть не дома
    i_Robot_At_Home     : BOOL;
    i_Rob_Pick_Done     : BOOL;   // Робот подошёл к коробке (вакуум не проверен)
    i_Rob_Place_Done    : BOOL;   // Робот над поддоном (коробка ещё не отпущена)
END_VAR

VAR_OUTPUT
    q_System_Run        : BOOL;
    q_Conv_Motor        : BOOL;
    q_Gripper_Act       : BOOL;
    q_Rob_Cmd_Pick      : BOOL;
    q_Rob_Cmd_Place     : BOOL;
    q_Rob_Cmd_Home      : BOOL;
    q_Alarm_Beacon      : BOOL;
END_VAR

VAR
    safety_OK           : BOOL;
    any_Alarm_Raw       : BOOL;
    can_Reset_Faults    : BOOL;
    cmd_Pick_Raw        : BOOL;
    cmd_Place_Raw       : BOOL;
    cmd_Home_Raw        : BOOL;
    step                : INT := 0;
    m_Homing            : BOOL;
    m_Fault_Active      : BOOL;
    m_Req_Safe_State    : BOOL;
    m_Alarm_Conv_Jam    : BOOL;
    m_Alarm_Grip_Fail   : BOOL;
    m_Alarm_Mot_TO      : BOOL;
    rt_Start_PB         : R_TRIG;
    rt_Home_PB          : R_TRIG;
    rt_Reset_PB         : R_TRIG;
    rt_Rob_Pick_Done    : R_TRIG;
    rt_Rob_Place_Done   : R_TRIG;
    ton_Conv_Jam        : TON;
    ton_Grip_Fail       : TON;
    ton_Drop_Fail       : TON;
    ton_Pick_TO         : TON;
    ton_Place_TO        : TON;
    ton_Home_TO         : TON;
    ton_Homing_TO       : TON;
    ton_Settle          : TON;
    ton_Bleed           : TON;
END_VAR

// 0. Безопасность и фронты. Программа не заменяет аппаратное реле безопасности!
// Каждый R_TRIG хранит свой бит истории и обязан вызываться в каждом скане.
safety_OK := i_EStop_OK AND i_LightCurtain_OK;
rt_Start_PB(CLK := i_Start_PB);
rt_Home_PB(CLK := i_Home_PB);
rt_Reset_PB(CLK := i_Fault_Reset_PB);
rt_Rob_Pick_Done(CLK := i_Rob_Pick_Done);
rt_Rob_Place_Done(CLK := i_Rob_Place_Done);

// 1. Сторожевые таймеры (τ_max): затянувшийся процесс = авария (затор/утечка).
// Здесь q_Conv_Motor ещё хранит команду прошлого скана (выходы пишутся ниже).
ton_Conv_Jam(IN := q_Conv_Motor AND NOT i_Box_At_Pick
                   AND NOT m_Fault_Active, PT := T#10S);
IF ton_Conv_Jam.Q THEN m_Alarm_Conv_Jam := TRUE; END_IF;

ton_Grip_Fail(IN := q_System_Run AND (step = 2) AND NOT i_Vacuum_OK
                    AND NOT m_Fault_Active, PT := T#3S);
IF ton_Grip_Fail.Q THEN m_Alarm_Grip_Fail := TRUE; END_IF;

ton_Drop_Fail(IN := q_System_Run AND (step = 3) AND NOT i_Vacuum_OK
                    AND NOT m_Fault_Active, PT := T#1S);
IF ton_Drop_Fail.Q THEN m_Alarm_Grip_Fail := TRUE; END_IF;

ton_Pick_TO(IN := q_System_Run AND (step = 1) AND NOT i_Rob_Pick_Done
                  AND NOT m_Fault_Active, PT := T#8S);
ton_Place_TO(IN := q_System_Run AND (step = 3) AND NOT i_Rob_Place_Done
                   AND NOT m_Fault_Active, PT := T#8S);
ton_Home_TO(IN := q_System_Run AND (step = 5) AND NOT i_Robot_At_Home
                  AND NOT m_Fault_Active, PT := T#8S);
ton_Homing_TO(IN := m_Homing AND NOT i_Robot_At_Home AND safety_OK
                    AND NOT m_Fault_Active, PT := T#8S);
IF ton_Pick_TO.Q OR ton_Place_TO.Q OR ton_Home_TO.Q OR ton_Homing_TO.Q THEN
    m_Alarm_Mot_TO := TRUE;
END_IF;

// 2. Защёлка аварии держит ошибку до квитирования (сброс ниже, значит сильнее).
any_Alarm_Raw := m_Alarm_Conv_Jam OR m_Alarm_Grip_Fail OR m_Alarm_Mot_TO;
IF any_Alarm_Raw THEN m_Fault_Active := TRUE; END_IF;

can_Reset_Faults := rt_Reset_PB.Q AND safety_OK;
IF can_Reset_Faults THEN
    m_Alarm_Conv_Jam := FALSE;
    m_Alarm_Grip_Fail := FALSE;
    m_Alarm_Mot_TO := FALSE;
    m_Fault_Active := FALSE;
    m_Req_Safe_State := TRUE;
END_IF;

// 3. Главная защёлка System_Run: стоп и авария всегда приоритетнее пуска.
IF rt_Start_PB.Q AND safety_OK AND i_Robot_Ready
   AND NOT m_Homing AND NOT m_Fault_Active THEN
    q_System_Run := TRUE;
END_IF;
IF (NOT i_Stop_PB) OR (NOT safety_OK) OR m_Fault_Active THEN
    q_System_Run := FALSE;
END_IF;
IF (rt_Home_PB.Q AND safety_OK AND NOT q_System_Run) OR m_Req_Safe_State THEN
    m_Homing := TRUE;
END_IF;
IF (m_Homing AND i_Robot_At_Home) OR (NOT safety_OK) OR m_Fault_Active THEN
    m_Homing := FALSE;
END_IF;

// 4. Машина состояний на одном INT: активен строго один шаг за один скан.
IF m_Req_Safe_State THEN step := 0; END_IF;
ton_Settle(IN := q_System_Run AND NOT m_Fault_Active
              AND (step = 2) AND i_Vacuum_OK, PT := T#200MS);
ton_Bleed(IN := q_System_Run AND NOT m_Fault_Active
             AND (step = 4) AND NOT i_Vacuum_OK, PT := T#500MS);

IF q_System_Run AND NOT m_Fault_Active THEN
    CASE step OF
        0:  // Подача коробки до фотодатчика
            IF i_Box_At_Pick AND i_Pallet_Ready AND i_Robot_Ready THEN
                step := 1;
            END_IF;
        1:  // Подход захвата к коробке
            IF rt_Rob_Pick_Done.Q THEN step := 2; END_IF;
        2:  // Стабилизация вакуума (200 мс без провалов)
            IF ton_Settle.Q THEN step := 3; END_IF;
        3:  // Перенос на поддон с контролем вакуума
            IF i_Vacuum_OK AND rt_Rob_Place_Done.Q THEN step := 4; END_IF;
        4:  // Стравливание остаточного вакуума (500 мс)
            IF ton_Bleed.Q THEN step := 5; END_IF;
        5:  // Возврат робота в домашнюю точку
            IF i_Robot_At_Home THEN step := 0; END_IF;
    END_CASE;
END_IF;

// 5. Все физические выходы q_* пишутся в одном месте — нет «двойной катушки».
// Взаимная блокировка: при двух запросах сразу обе команды движения гасятся.
q_Alarm_Beacon := m_Fault_Active;
q_Conv_Motor   := q_System_Run AND NOT m_Fault_Active AND NOT m_Homing
                  AND (step = 0) AND NOT i_Box_At_Pick;
q_Gripper_Act  := q_System_Run AND NOT m_Fault_Active
                  AND ((step = 2) OR (step = 3));

cmd_Pick_Raw   := q_System_Run AND NOT m_Fault_Active AND (step = 1);
cmd_Place_Raw  := q_System_Run AND NOT m_Fault_Active AND (step = 3);
cmd_Home_Raw   := (q_System_Run AND NOT m_Fault_Active AND (step = 5))
                  OR (NOT q_System_Run AND NOT m_Fault_Active
                      AND m_Homing AND safety_OK);

q_Rob_Cmd_Pick  := cmd_Pick_Raw  AND NOT cmd_Place_Raw AND NOT cmd_Home_Raw;
q_Rob_Cmd_Place := cmd_Place_Raw AND NOT cmd_Pick_Raw  AND NOT cmd_Home_Raw;
q_Rob_Cmd_Home  := cmd_Home_Raw  AND NOT cmd_Pick_Raw  AND NOT cmd_Place_Raw;

// 6. Импульс сброса шага действует один скан; сам возврат помнит m_Homing.
m_Req_Safe_State := FALSE;
END_FUNCTION_BLOCK`;
const lines = SOURCE.split("\n");
// Resolve excerpts against the actual source. A changed or ambiguous anchor is an error.
function excerpt(
  label: string,
  anchor: string,
  count: number,
  note: string,
  highlight = 0,
  length = count - highlight,
) {
  const matches = lines.flatMap((line, i) =>
    line.trimStart().replace(/\s+/g, " ").startsWith(anchor) ? [i] : [],
  );
  if (matches.length !== 1)
    throw Error(`Expected one source match for ${anchor}`);
  const first = matches[0];
  return {
    label,
    first,
    count,
    note,
    start: first + highlight,
    end: first + highlight + length,
  };
}
const branch = (n: number, count: number, note: string) =>
  excerpt("Условие перехода", `${n}: //`, count, note, 1, count - 1);
const valve = (note: string) =>
  excerpt("Клапан вакуума", "q_Gripper_Act :=", 2, note);
const command = (name: string, note: string) =>
  excerpt(
    "Запрос движения",
    `cmd_${name}_Raw :=`,
    name === "Home" ? 3 : 1,
    note,
    0,
    1,
  );
export const stages = [
  {
    label: "Подача",
    title: "Как устроен цикл ПЛК и что остановит конвейер?",
    story:
      "Робот в домашней точке, конвейер везёт коробку к зоне захвата. Как только коробка перекроет луч фотодатчика, лента сразу остановится — даже если поддон ещё не готов.",
    tool: [300, 66],
    elbow: [225, 108],
    box: [61, 164],
    route: "M97 184H148",
    blocks: [
      excerpt(
        "Привод конвейера и имена тегов",
        "q_Conv_Motor :=",
        2,
        "Префиксы тегов (i_ — входы, q_ — выходы, m_ — память, ton_ — таймеры) помогают сразу фильтровать список в TIA Portal и не путать сигналы. В условии ленты нет i_Pallet_Ready, поэтому если коробка уже у датчика, остановка штатная — привод тут ни при чём.",
        1,
      ),
      branch(
        0,
        4,
        "Всю машину состояний держит одно целое число step (вместо разрозненных битов %M). Так математически невозможно оказаться в двух шагах сразу, а при отладке сразу видно, где стоит цикл. Для перехода к шагу 1 все три условия должны стать TRUE в одном скане.",
      ),
      excerpt(
        "Память при потере питания (ретентивность)",
        "step : INT",
        1,
        "Счётчики деталей и защёлки аварий обычно помечают как ретентивные (RETAIN), чтобы они пережили отключение света. А сам step делают НЕ ретентивным: продолжать прерванное движение после сбоя питания опасно — машина должна стартовать из безопасного состояния. В этом примере := 0 задаёт лишь начальное значение при старте, а не проверяет положение руки.",
      ),
    ],
  },
  {
    label: "Подход",
    title: "Зачем ловить передний фронт и защищать команды от конфликта?",
    story:
      "Лента остановилась, робот опускает присоску к коробке. Команда подхода уже выдана, но подтверждение прибытия от робота пока не пришло.",
    tool: [195, 79],
    elbow: [309, 64],
    box: [148, 164],
    route: "M174 110Q148 116 148 153",
    blocks: [
      command(
        "Pick",
        "Здесь команды держатся уровнем, но многие реальные контроллеры роботов ждут короткий импульс с подтверждением («рукопожатием»), иначе могут повторить траекторию. Если cmd_Pick_Raw = TRUE, а робот стоит, проверьте q_Rob_Cmd_Pick: при двух запросах сразу взаимная блокировка обнулит оба выхода.",
      ),
      excerpt(
        "Передний фронт R_TRIG",
        "rt_Rob_Pick_Done(CLK",
        1,
        "Сигнал «робот в позиции» часто держится TRUE много сканов подряд, а кнопки ещё и дребезжат. Без R_TRIG программа проскочила бы несколько шагов за один скан. Каждый R_TRIG хранит прошлое значение в своём личном бите памяти — его нельзя использовать повторно в другом месте и нельзя пропускать вызов.",
      ),
      branch(
        1,
        2,
        "ПЛК выполняет программу строго сверху вниз. Как только step станет 2, клапан вакуума включится уже в этом же скане (секция выходов стоит ниже CASE). А вот ветвь шага 2 внутри CASE выполнится только в следующем скане — за один проход работает одна ветвь.",
      ),
    ],
  },
  {
    label: "Захват",
    title: "Почему робот ждёт 200 мс, хотя вакуум уже есть?",
    story:
      "Присоска прижата к коробке, клапан открыт. Реле давления уже выдало i_Vacuum_OK = TRUE, но перед подъёмом контроллер выдерживает паузу 200 мс.",
    tool: [148, 132],
    elbow: [233, 54],
    box: [148, 164],
    blocks: [
      valve(
        "Не путайте команду и физический факт: q_Gripper_Act лишь открывает пневмоклапан, а i_Vacuum_OK измеряет реальное разрежение. Пористому картону нужно конечное время, чтобы вакуум выровнялся по всей площади присоски; подъём в момент первого щелчка реле часто срывает груз.",
      ),
      excerpt(
        "Таймер стабилизации TON",
        "ton_Settle(IN",
        2,
        "Таймер TON требует непрерывного TRUE на входе IN все 200 мс подряд. Если на 190-й миллисекунде датчик моргнёт в FALSE хотя бы на один скан, накопленное время обнулится, и отсчёт начнётся заново.",
      ),
      branch(
        2,
        2,
        "Если ячейка «зависла» на шаге 2, а авария не срабатывает, запишите тренд i_Vacuum_OK. Короткие провалы давления сбрасывают 200-миллисекундный таймер, но не держатся 3 с подряд, которые нужны для срабатывания сторожевой аварии ton_Grip_Fail.",
      ),
    ],
  },
  {
    label: "Перенос",
    title: "Как удержать груз в пути и не потерять сигнал прибытия?",
    story:
      "Робот переносит коробку к поддону. Луч фотодатчика на конвейере снова свободен, но лента не тронется: подача разрешена только на шаге 0.",
    tool: [398, 65],
    elbow: [270, 62],
    box: [398, 97],
    route: "M438 110Q495 109 495 156",
    blocks: [
      command(
        "Place",
        "Команда q_Rob_Cmd_Place запускает только траекторию переноса, а не сброс коробки. Разделять движение и захват по разным выходам критично: потерю груза в полёте нужно уметь обнаруживать и отрабатывать независимо.",
      ),
      valve(
        "Условие (step = 2) OR (step = 3) держит клапан открытым при смене шага без единого провала. Если забыть про шаг 3, ПЛК выключит вакуум в тот самый скан, когда робот начнёт поднимать коробку.",
      ),
      branch(
        3,
        2,
        "Вакуум контролируют и при захвате, и в пути: провал давления во время движения означает, что деталь сорвалась. Учтите ловушку: если i_Vacuum_OK просядет в тот же скан, когда придёт фронт Place_Done, импульс пропадёт — понадобится новый фронт.",
      ),
    ],
  },
  {
    label: "Сброс",
    title: "Зачем ждать ещё полсекунды после закрытия клапана?",
    story:
      "Коробка на поддоне, клапан выключен, реле давления уже не видит вакуума. Робот выдерживает 500 мс перед отводом руки.",
    tool: [495, 132],
    elbow: [399, 56],
    box: [495, 164],
    blocks: [
      valve(
        "На шаге 4 оба сравнения (step = 2 и step = 3) ложны, поэтому q_Gripper_Act сам становится FALSE. Отдельная команда выключения не нужна: проходная логика пересчитывает выход заново в каждом скане.",
      ),
      excerpt(
        "Выдержка стравливания воздуха",
        "ton_Bleed(IN",
        2,
        "Реле давления часто размыкается, когда остаточный вакуум ещё слегка «присасывает» коробку. Таймер ton_Bleed начинает отсчёт только после i_Vacuum_OK = FALSE и ждёт выравнивания с атмосферным давлением — иначе робот потянет коробку за собой.",
      ),
      branch(
        4,
        2,
        "Если датчик давления залипнет в TRUE, таймер не стартует — в рабочем проекте здесь полезен свой сторожевой таймер. На пусконаладке сначала проверяйте цикл в PLCSIM, затем вхолостую на скорости 5–10 % с отключённым воздухом.",
      ),
    ],
  },
  {
    label: "Возврат",
    title: "Почему выходы пишут в одном месте и зачем проверять +Z?",
    story:
      "Коробка осталась на поддоне, робот возвращается в домашнюю точку. Пока i_Robot_At_Home не станет TRUE, конвейер не запустит новый цикл.",
    tool: [413, 78],
    elbow: [312, 58],
    box: [495, 164],
    route: "M386 96H300",
    blocks: [
      command(
        "Home",
        "Возврат домой нужен и в автомате (шаг 5), и вручную после аварии (m_Homing), но всегда под контролем safety_OK. Обе ветви сведены через OR в одну запись: запись в %Q из двух мест даёт «синдром двойной катушки», когда нижняя строка молча перетирает верхнюю.",
      ),
      branch(
        5,
        2,
        "Здесь проверяется уровень i_Robot_At_Home, а не фронт: если робот уже дома при входе в шаг 5, ПЛК сразу выберет шаг 0. На пусконаладке убедитесь, что траектория Home сначала поднимает руку по +Z и лишь потом ведёт вбок — иначе можно снести штабель поддонов.",
      ),
      excerpt(
        "Граница программной и аппаратной безопасности",
        "safety_OK :=",
        1,
        "Обычный ПЛК сам по себе не является устройством безопасности — его выход может залипнуть при отказе. E-Stop и световую завесу (с нормально замкнутыми NC-контактами) заводят в аппаратное реле безопасности или сертифицированный F-CPU, а обычный ПЛК получает лишь статус «безопасность ОК».",
      ),
    ],
  },
];
function faultBlocks(timer: string, note: string) {
  return [
    excerpt("Сторожевой таймер τ_max", timer, 3, note, 2),
    excerpt(
      "Защёлка аварии",
      "any_Alarm_Raw :=",
      2,
      "Как только ячейка остановилась, условие таймера пропадает и его выход .Q сразу становится FALSE. Поэтому причину хранят в защёлке (биты m_Alarm_… и m_Fault_Active): она не даёт машине молча поехать дальше после случайного восстановления датчика и ждёт квитирования оператором.",
      1,
    ),
    excerpt(
      "Безопасный останов и сброс",
      "IF (NOT i_Stop_PB)",
      3,
      "Недостаточно просто зажечь маяк: нужно немедленно снять все команды движения и вернуть автомат в известное безопасное состояние, иначе после сброса робот продолжит прерванную траекторию. Нюанс примера: сброс через m_Req_Safe_State сам запускает возврат домой — в реальной ячейке сброс аварии не должен сам начинать движение.",
    ),
  ];
}
export const faults = {
  jam: {
    step: 0,
    title: "Затор: коробка не дошла до датчика за 10 с",
    story:
      "Команда на конвейер была активна 10 с, но фотодатчик так и не увидел коробку. Сторожевой таймер снял все команды движения и защёлкнул аварию.",
    blocks: faultBlocks(
      "ton_Conv_Jam(IN",
      "У каждого физического процесса есть разумный предел времени τ_max; его превышение значит, что энергия уходит в аварию. Таймер работает только пока включён привод (мы ждём деталь), иначе пустая линия постоянно давала бы ложную тревогу. Помните: q_Conv_Motor — лишь команда, проверьте привод, наличие коробок и датчик.",
    ),
  },
  drop: {
    step: 3,
    title: "Потеря вакуума во время переноса",
    story:
      "Коробка сорвалась по пути к поддону. Когда датчик 1 с не видел разрежения, контроллер остановил цикл и защёлкнул аварию.",
    box: [398, 206],
    blocks: faultBlocks(
      "ton_Drop_Fail(IN",
      "Провал вакуума в пути значит, что груз упал; задержка 1 с фильтрует случайные помехи, но сама по себе не спасёт коробку от падения. Здесь ошибки захвата и переноса идут в один бит m_Alarm_Grip_Fail — на практике полезно сохранять и номер шага в момент аварии, чтобы знать, где именно сорвало деталь.",
    ),
  },
};

export function snapshot(step: number, scenario: "" | "jam" | "drop") {
  const fault = scenario ? faults[scenario] : undefined;
  const scene = { ...stages[step], ...fault };
  const run = !fault;
  const atPick = scene.box[0] === 148 && scene.box[1] === 164;
  const inputs = {
    Start_PB: false,
    Stop_PB: true,
    EStop_OK: true,
    LightCurtain_OK: true,
    Home_PB: false,
    Fault_Reset_PB: false,
    Box_At_Pick: atPick,
    Vacuum_OK: run && (step === 2 || step === 3),
    Pallet_Ready: true,
    Robot_Ready: true,
    Robot_At_Home: scene.tool[0] === 300,
    Rob_Pick_Done: false,
    Rob_Place_Done: false,
  };
  const outputs = {
    System_Run: run,
    Conv_Motor: run && step === 0 && !atPick,
    Gripper_Act: run && (step === 2 || step === 3),
    Rob_Cmd_Pick: run && step === 1,
    Rob_Cmd_Place: run && step === 3,
    Rob_Cmd_Home: run && step === 5,
    Alarm_Beacon: !run,
  };
  if (fault) {
    scene.route = "";
  }
  return { scene, inputs, outputs };
}
const spans = [
  "safety_OK :=",
  ...["Start_PB", "Home_PB", "Reset_PB", "Rob_Pick_Done", "Rob_Place_Done"].map(
    (n) => `rt_${n}(CLK`,
  ),
  ...["Conv_Jam", "Grip_Fail", "Drop_Fail"].flatMap((n) => [
    [`ton_${n}(IN`, 2],
    `IF ton_${n}.Q`,
  ]),
  ...["Pick", "Place", "Home", "Homing"].map((n) => [`ton_${n}_TO(IN`, 2]),
  ["IF ton_Pick_TO.Q", 3],
  "any_Alarm_Raw :=",
  "IF any_Alarm_Raw",
  "can_Reset_Faults :=",
  "m_Alarm_Conv_Jam := FALSE",
  "m_Alarm_Grip_Fail := FALSE",
  "m_Alarm_Mot_TO := FALSE",
  "m_Fault_Active := FALSE",
  "m_Req_Safe_State := TRUE",
  ["IF rt_Start_PB.Q", 4],
  ["IF (NOT i_Stop_PB)", 3],
  ["IF (rt_Home_PB.Q", 3],
  ["IF (m_Homing AND", 3],
  "IF m_Req_Safe_State THEN",
  ["ton_Settle(IN", 2],
  ["ton_Bleed(IN", 2],
  ...stages.map((_, n) => [`${n}: //`, n === 0 ? 4 : 2]),
  "q_Alarm_Beacon :=",
  ["q_Conv_Motor :=", 2],
  ["q_Gripper_Act :=", 2],
  "cmd_Pick_Raw :=",
  "cmd_Place_Raw :=",
  ["cmd_Home_Raw :=", 3],
  "q_Rob_Cmd_Pick :=",
  "q_Rob_Cmd_Place :=",
  "q_Rob_Cmd_Home :=",
  "m_Req_Safe_State := FALSE",
].map((spec) => {
  const [anchor, count = 1] = (Array.isArray(spec) ? spec : [spec]) as [
    string,
    number?,
  ];
  const { first } = excerpt("", anchor, count, "");

  return { first, last: first + count - 1 };
});
export type Bit = { name: string; value?: boolean; nc?: boolean };
export type Rung = {
  tag: string;
  paths: Bit[][];
  kind: string;
  focus: boolean;
  target?: boolean;
  first: number;
  last: number;
  group: string;
};
export function program(step: number, scenario: "" | "jam" | "drop") {
  const { inputs: i, outputs: o } = snapshot(step, scenario);
  const groups: Rung[] = [];
  let section = "";
  const group = (title: string) => {
    section = title;
  };
  const add = (tag: string, paths: Bit[][], kind = "coil", focus = false) => {
    const row: Rung = {
      tag,
      paths,
      kind,
      focus,
      group: section,
      ...spans[groups.length],
    };
    groups.push(row);
    return row;
  };
  const c = (name: string, value: boolean, nc = false) => ({ name, value, nc });
  const not = (bit: Bit) => ({ ...bit, nc: true });
  const at = (n: number) => c(`Шаг ${n}`, step === n);
  const safe = c("Защита ОК", i.EStop_OK && i.LightCurtain_OK),
    fault = c("Авария", o.Alarm_Beacon),
    run = c("Работа", o.System_Run);
  const homing = c("Возврат", false),
    home = c("Дома", i.Robot_At_Home),
    ready = c("Робот готов", i.Robot_Ready);
  const vac = c("Вакуум", i.Vacuum_OK),
    box = c("Коробка", i.Box_At_Pick),
    req = c("Запрос возврата", false);
  const jam = c("Затор", scenario === "jam"),
    grip = c("Сбой захвата", scenario === "drop");
  const auto = [run, not(fault)];
  group("Блокировки и фронты");
  add("safety_OK", [
    [
      c("Аварийный стоп ОК", i.EStop_OK),
      c("Завеса свободна", i.LightCurtain_OK),
    ],
  ]);
  for (const [tag, name, value] of [
    ["Start_PB", "Пуск", i.Start_PB],
    ["Home_PB", "Домой", i.Home_PB],
    ["Reset_PB", "Сброс", i.Fault_Reset_PB],
    ["Rob_Pick_Done", "Подход завершён", i.Rob_Pick_Done],
    ["Rob_Place_Done", "Перенос завершён", i.Rob_Place_Done],
  ] as const) {
    add(`rt_${tag}.Q`, [[c(name, value)]], "P");
  }
  group("Контроль времени");
  add(
    "ton_Conv_Jam",
    [[c("Привод", o.Conv_Motor), not(box), not(fault)]],
    "10 s",
    step === 0,
  );
  add("m_Alarm_Conv_Jam", [[c("Jam.Q", false)]], "S", jam.value);
  for (const [n, name, time] of [
    [2, "Grip", "3 s"],
    [3, "Drop", "1 s"],
  ] as const) {
    add(
      `ton_${name}_Fail`,
      [[run, at(n), not(vac), not(fault)]],
      time,
      step === n,
    );
    add(
      "m_Alarm_Grip_Fail",
      [[c(`${name}_Fail.Q`, false)]],
      "S",
      grip.value && n === 3,
    );
  }
  for (const [n, name, done] of [
    [1, "Pick", c("Pick_Done", i.Rob_Pick_Done)],
    [3, "Place", c("Place_Done", i.Rob_Place_Done)],
    [5, "Home", home],
  ] as const) {
    add(
      `ton_${name}_TO`,
      [[run, at(n), not(done), not(fault)]],
      "8 s",
      step === n,
    );
  }
  add("ton_Homing_TO", [[homing, not(home), safe, not(fault)]], "8 s");
  add(
    "m_Alarm_Mot_TO",
    ["Pick", "Place", "Home", "Homing"].map((name) => [
      c(`${name} TO.Q`, false),
    ]),
    "S",
  );
  group("Аварии и сброс");
  add(
    "any_Alarm_Raw",
    [[jam], [grip], [c("Тайм-аут движения", false)]],
    "coil",
    fault.value,
  );
  add(
    "m_Fault_Active",
    [[c("Есть авария", jam.value || grip.value)]],
    "S",
    fault.value,
  ).target = fault.value;
  add("can_Reset_Faults", [[c("Фронт сброса", false), safe]]);
  for (const tag of [
    "m_Alarm_Conv_Jam",
    "m_Alarm_Grip_Fail",
    "m_Alarm_Mot_TO",
    "m_Fault_Active",
    "m_Req_Safe_State",
  ]) {
    add(
      tag,
      [[c("Сброс разрешён", false)]],
      tag === "m_Req_Safe_State" ? "S" : "R",
    );
  }
  group("Автомат и возврат");
  add(
    "q_System_Run",
    [[c("↑ Пуск", false), safe, ready, not(homing), not(fault)]],
    "S",
  );
  add(
    "q_System_Run",
    [[not(c("Стоп ОК", i.Stop_PB))], [not(safe)], [fault]],
    "R",
    fault.value,
  );
  add("m_Homing", [[c("↑ Домой", false), safe, not(run)], [req]], "S");
  add("m_Homing", [[homing, home], [not(safe)], [fault]], "R");
  group("Шаги цикла");
  add("step := 0", [[req]], "MOV");
  add("ton_Settle", [[...auto, at(2), vac]], "200 ms", step === 2);
  add("ton_Bleed", [[...auto, at(4), not(vac)]], "500 ms", step === 4);
  const tests = [
    [box, c("Поддон готов", i.Pallet_Ready), ready],
    [c("↑ Pick_Done", false)],
    [c("Settle.Q", false)],
    [vac, c("↑ Place_Done", false)],
    [c("Bleed.Q", false)],
    [home],
  ];
  tests.forEach((test, n) => {
    // Combine the shared CASE enable to keep five-contact rungs legible.
    const row = add(
      `${n} · ${stages[n].label} → step := ${(n + 1) % 6}`,
      [[c("Ход без аварии", run.value && !fault.value), at(n), ...test]],
      "MOV",
      step === n,
    );
    row.target = step === n && !fault.value;
  });
  group("Выходы");
  add("q_Alarm_Beacon", [[fault]], "coil", fault.value);
  add(
    "q_Conv_Motor",
    [[...auto, not(homing), at(0), not(box)]],
    "coil",
    step === 0,
  );
  add(
    "q_Gripper_Act",
    [
      [...auto, at(2)],
      [...auto, at(3)],
    ],
    "coil",
    [2, 3, 4].includes(step),
  );
  const commands = ["Pick", "Place", "Home"];
  const raw = commands.map((name, index) => {
    const n = [1, 3, 5][index],
      paths = [[...auto, at(n)]];
    if (n === 5) paths.push([not(run), not(fault), homing, safe]);
    add(`cmd_${name}_Raw`, paths, "coil", step === n);
    return c(`${name}_Raw`, paths.some(conducts));
  });
  commands.forEach((name, index) =>
    add(
      `q_Rob_Cmd_${name}`,
      [[raw[index], ...raw.filter((_, j) => j !== index).map(not)]],
      "coil",
      step === [1, 3, 5][index],
    ),
  );
  group("Конец скана");
  add("m_Req_Safe_State", [[]], "R");
  return groups;
}
const passes = (bit: Bit) => bit.value !== bit.nc;
const conducts = (path: Bit[]) => path.every(passes);
