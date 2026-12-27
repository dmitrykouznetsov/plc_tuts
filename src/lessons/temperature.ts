import type { Bit, Rung } from "./robot.ts";
import type { Lesson } from "./scl.ts";

const source = `IF enable THEN
    // Положительная ошибка: в камере холоднее, чем нужно.
    temp_error := setpoint - sensor_temp;

    // TON начинает отсчёт заново после каждого FALSE.
    timer(IN := (temp_error > 2.0), PT := T#5s);

    IF timer.Q THEN
        heater_on := TRUE;
        cooler_on := FALSE;
    ELSIF temp_error < -2.0 THEN
        heater_on := FALSE;
        cooler_on := TRUE;
    ELSE
        heater_on := FALSE;
        cooler_on := FALSE;
    END_IF;

    // Авария сообщает о выходе за пределы, но не блокирует выходы.
    IF (sensor_temp > 50.0) OR (sensor_temp < 0.0) THEN
        alarm := TRUE;
    ELSE
        alarm := FALSE;
    END_IF;
ELSE
    heater_on := FALSE;
    cooler_on := FALSE;
    alarm := FALSE;
    counter := 0;
    // Важно вызвать таймер с FALSE, а не просто пропустить вызов.
    timer(IN := FALSE, PT := T#5s);
END_IF;`;

const lines = source.split("\n");
function block(label: string, anchor: string, count: number, note: string) {
  const first = lines.findIndex((line) => line.trim() === anchor);
  if (first < 0) throw Error(anchor);
  return { label, first, count, start: first, end: first + count, note };
}
const error = (note: string) =>
  block(
    "Разность температур",
    "temp_error := setpoint - sensor_temp;",
    1,
    note,
  );
const timer = (note: string) =>
  block(
    "Задержка нагрева",
    "timer(IN := (temp_error > 2.0), PT := T#5s);",
    1,
    note,
  );
const heat = (note: string) =>
  block("Команда нагревателю", "IF timer.Q THEN", 3, note);
const cool = (note: string) =>
  block("Команда на охлаждение", "ELSIF temp_error < -2.0 THEN", 3, note);
const idle = (note: string) => block("Оба выхода выключены", "ELSE", 3, note);
const alarm = (note: string) =>
  block(
    "Проверка показаний датчика",
    "IF (sensor_temp > 50.0) OR (sensor_temp < 0.0) THEN",
    5,
    note,
  );

const offStart = lines.lastIndexOf("ELSE");
const scenes = [
  {
    label: "Ожидание",
    temp: 17,
    seconds: 4,
    title: "В камере холодно. Почему нагреватель молчит?",
    story:
      "Нужно 20 °C, датчик показывает 17 °C. Нагрев нужен уже четыре секунды, но на выходе heater_on пока FALSE.",
    blocks: [
      error(
        "Уставка — температура, которую хотим получить. Из неё вычитаем показание датчика: 20 − 17 = +3 °C. Знак «плюс» означает, что тепла не хватает. Если поменять числа местами, регулятор начнёт охлаждать холодную камеру.",
      ),
      timer(
        "Представьте секундомер. IN запускает его, PT задаёт время ожидания, а Q сообщает, что время вышло. Пока ошибка больше 2 °C, отсчёт идёт. ПЛК тем временем продолжает выполнять остальные строки, а не ждёт пять секунд на месте.",
      ),
    ],
  },
  {
    label: "Сброс времени",
    temp: 18,
    seconds: 0,
    title: "Куда делись четыре секунды?",
    story:
      "Датчик на мгновение показал 18 °C. Ошибка стала ровно +2 °C. Этого достаточно, чтобы сбросить таймер.",
    blocks: [
      timer(
        "Здесь стоит строгое сравнение: 2 > 2 ложно. Если при очередном вызове таймера ПЛК увидит это значение, накопленное время обнулится. Когда температура снова опустится до 17 °C, ждать придётся пять секунд, а не одну.",
      ),
      idle(
        "Нагрев ещё не разрешён, а для охлаждения в камере слишком холодно. Поэтому выполняется ELSE. Важная деталь: обе команды получают FALSE явно, а не сохраняют старое значение.",
      ),
    ],
  },
  {
    label: "Нагрев",
    temp: 17,
    seconds: 5,
    title: "Когда включится нагреватель?",
    story:
      "Температура снова упала до 17 °C и оставалась такой пять секунд подряд. Таймер выдал TRUE. ПЛК включил нагрев.",
    blocks: [
      timer(
        "Пять секунд — задержка перед включением, а не длительность нагрева. Выход timer.Q останется TRUE и через минуту, если при каждом вызове ошибка по-прежнему больше 2 °C.",
      ),
      heat(
        "Команда уже есть, но датчик всё ещё показывает 17 °C. Это нормально: сначала нагревается сам элемент, затем воздух и стенки камеры. Чем больше теплоёмкость, тем медленнее растёт температура при той же мощности.",
      ),
    ],
  },
  {
    label: "Зона покоя",
    temp: 20,
    seconds: 0,
    title: "Почему температура растёт при выключенном нагревателе?",
    story:
      "При 18 °C нагрев уже отключился. Пока горячий элемент отдавал тепло воздуху, температура в камере дошла до 20 °C.",
    blocks: [
      error(
        "При уставке 20 °C оба выхода выключены во всём диапазоне от 18 до 22 °C включительно. Так небольшие колебания около 20 °C не заставляют регулятор попеременно греть и охлаждать камеру.",
      ),
      idle(
        "Это зона нечувствительности, а не гистерезис. Например, при 18 °C нагрев всегда выключен. При гистерезисе ответ мог бы зависеть от того, был ли нагрев включён раньше.",
      ),
    ],
  },
  {
    label: "Охлаждение",
    temp: 23,
    seconds: 0,
    title: "Почему охлаждение включилось сразу?",
    story:
      "В камеру поместили тёплую деталь. Датчик показывает 23 °C. Регулятор включает охлаждение без пятисекундной паузы.",
    blocks: [
      error(
        "Теперь 20 − 23 = −3 °C. Отрицательный знак говорит, что в камере теплее, чем нужно. При 22 °C ошибка была бы ровно −2 °C, и охлаждение ещё не включилось бы.",
      ),
      cool(
        "В условии ELSIF нет таймера. Если показания колеблются между 22,1 и 21,9 °C, команда будет часто переключаться. Для компрессора это может быть вредно: минимальную паузу между пусками уточняют по его паспорту.",
      ),
    ],
  },
  {
    label: "Авария",
    temp: 51,
    seconds: 0,
    title: "Почему одновременно горят «Авария» и «Охлаждение»?",
    story:
      "Представим перегрев: датчик показывает 51 °C. ПЛК выдаёт сигнал тревоги, но оставляет охлаждение включённым.",
    blocks: [
      alarm(
        "Здесь сравнивают саму температуру, а не ошибку. Пределы 0 и 50 °C не зависят от уставки. Ровно на границе тревоги нет. Как только показание вернётся в диапазон, alarm сам станет FALSE — подтверждать аварию не нужно.",
      ),
      cool(
        "Это два отдельных IF. Второй меняет только alarm и не отменяет решение первого. Сигнал тревоги сам по себе не защищает от перегрева. Для реальной установки отдельно определяют, как остановить опасный нагрев при отказе датчика или силового ключа.",
      ),
    ],
  },
  {
    label: "Отключение",
    disabled: true,
    temp: 51,
    seconds: 0,
    title: "Авария погасла. Камера остыла?",
    story:
      "Нет. Датчик всё ещё показывает 51 °C. Сняли разрешение enable, и программа отключила сразу нагрев, охлаждение и сигнал тревоги.",
    blocks: [
      {
        label: "Что отключает enable",
        first: offStart,
        count: 5,
        start: offStart + 1,
        end: offStart + 5,
        note: "Когда enable = FALSE, программа не проверяет температуру. Поэтому по погасшему индикатору alarm нельзя судить, что камера остыла. Переменная counter здесь только обнуляется: секунды считает не она, а таймер.",
      },
      block(
        "Подготовка к повторному пуску",
        "timer(IN := FALSE, PT := T#5s);",
        1,
        "Если просто пропустить вызов TON, его состояние не обязательно сбросится. Явный вызов с IN = FALSE обнуляет отсчёт и снимает Q. После повторного пуска нагрев снова потребует полных пяти секунд.",
      ),
    ],
  },
];

export function temperatureState(
  enable: boolean,
  setpoint: number,
  sensor_temp: number,
  elapsed: number,
) {
  const error = setpoint - sensor_temp;
  const demand = enable && error > 2;
  const seconds = demand ? Math.min(5, elapsed) : 0;
  const heater_on = seconds >= 5;
  const cooler_on = enable && !heater_on && error < -2;
  const alarm = enable && (sensor_temp > 50 || sensor_temp < 0);
  return {
    enable,
    setpoint,
    sensor_temp,
    error,
    demand,
    seconds,
    heater_on,
    cooler_on,
    alarm,
  };
}

export function temperatureSnapshot(step: number) {
  const scene = scenes[step];
  const state = temperatureState(
    !scene.disabled,
    20,
    scene.temp,
    scene.seconds,
  );
  const {
    enable,
    setpoint,
    sensor_temp,
    error,
    seconds,
    heater_on,
    cooler_on,
    alarm,
  } = state;
  const values: Record<string, string | boolean> = {
    enable,
    setpoint: `${setpoint} °C`,
    sensor_temp: `${sensor_temp} °C`,
    heater_on,
    cooler_on,
    alarm,
  };
  const en = { name: "enable", value: enable },
    q = { name: "timer.Q", value: heater_on },
    hot = { name: "temp_error < −2", value: error < -2 };
  const not = (b: Bit) => ({ ...b, nc: true });
  const rows: Rung[] = [];
  function add(
    group: string,
    tag: string,
    first: number,
    last: number,
    paths: Bit[][],
    kind = "coil",
  ) {
    const focus = scene.blocks.some((b) => first < b.end && last >= b.start);
    rows.push({ group, tag, first, last, paths, kind, focus });
  }
  const [a] = scene.blocks;
  const control = "Регулирование";
  add(control, "temp_error := setpoint − sensor_temp", 2, 2, [[en]], "SUB");
  add(
    control,
    `timer · ${seconds} / 5 с`,
    5,
    5,
    [[en, { name: "temp_error > 2", value: error > 2 }]],
    "5 s",
  );
  add(
    control,
    "heater_on := TRUE · cooler_on := FALSE",
    7,
    9,
    [[en, q]],
    "MOV",
  );
  add(
    control,
    "heater_on := FALSE · cooler_on := TRUE",
    10,
    12,
    [[en, not(q), hot]],
    "MOV",
  );
  add(
    control,
    "heater_on := FALSE · cooler_on := FALSE",
    13,
    15,
    [[en, not(q), not(hot)]],
    "MOV",
  );
  add("Контроль диапазона", "alarm", 19, 23, [
    [en, { name: "sensor_temp > 50", value: sensor_temp > 50 }],
    [en, { name: "sensor_temp < 0", value: sensor_temp < 0 }],
  ]);
  add(
    "Отключение",
    "heater_on, cooler_on, alarm := FALSE · counter := 0",
    offStart,
    offStart + 4,
    [[not(en)]],
    "MOV",
  );
  add(
    "Отключение",
    "timer · сброс отсчёта",
    offStart + 6,
    offStart + 6,
    [[not(en)]],
    "RST",
  );
  const target = rows.find((r) => r.first <= a.start && r.last >= a.start);
  if (target) target.target = true;
  return { state, values, rows };
}
export const temperatureLesson: Lesson = {
  name: "Регулирование температуры",
  source,
  inputs: ["enable", "setpoint", "sensor_temp"],
  outputs: ["heater_on", "cooler_on", "alarm"],
  equipment: "flow",
  warnings: [],
  stages: scenes,
  rows: temperatureSnapshot(0).rows,
};
