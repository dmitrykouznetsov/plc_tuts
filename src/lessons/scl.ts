import type { Bit, Rung } from "./robot.ts";

export type Equipment = "tank" | "belt" | "drive" | "flow";
export type Block = {
  label: string;
  first: number;
  count: number;
  start: number;
  end: number;
  note: string;
};
export type Stage = {
  label: string;
  title: string;
  story: string;
  blocks: Block[];
};
export type Lesson = {
  source: string;
  name: string;
  inputs: string[];
  outputs: string[];
  stages: Stage[];
  rows: Rung[];
  equipment: Equipment;
  warnings: string[];
};
export const limit = 60000;
const id =
  /(?:#?"(?:[^"\n]|"")+"|%[IQM][XBWD]?\d+(?:\.\d+)?|#?[\p{L}_][\p{L}_\d]*)(?:\.(?:"[^"\n]+"|[\p{L}_][\p{L}_\d]*))*/iu;
const lex = new RegExp(
  String.raw`\/\/[^\n]*|\(\*[\s\S]*?\*\)|\{[^}]*\}|'(?:\$'|[^'])*'|(?:TIME|LT|T)#[\w.]+|${id.source}|:=|=>|<>|<=|>=|\.\.|\d+(?:\.\d+)?|\S`,
  "giu",
);
const key = (s: string) => s.replace(/[#"]/g, "").toUpperCase();
export function references(text: string, name: string) {
  return Array.from(text.matchAll(lex), (m) => m[0]).some(
    (t) => key(t) === key(name) || key(t).startsWith(key(name) + "."),
  );
}
function device(text: string): Equipment {
  if (/tank|level|reservoir|уров|бак|ёмкост|füllstand/i.test(text))
    return "tank";
  if (/conv(eyor)?|belt|лента|конвей|förderband/i.test(text)) return "belt";
  if (/motor|drive|pump|насос|двигат|pumpe/i.test(text)) return "drive";
  return "flow";
}
// Only expand Boolean expressions with an unambiguous contact representation.
function contacts(tokens: string[]): Bit[][] | null {
  let i = 0;
  function factor(): Bit[][] | null {
    if (tokens[i] === "(") {
      i++;
      const paths = or();
      return tokens[i++] === ")" ? paths : null;
    }
    const nc = tokens[i]?.toUpperCase() === "NOT";
    if (nc) i++;
    const name = tokens[i++];
    return name && id.test(name) && !/^(TRUE|FALSE|T#|TIME#)/i.test(name)
      ? [[{ name, nc }]]
      : null;
  }
  function and(): Bit[][] | null {
    let paths = factor();
    while (paths && tokens[i]?.toUpperCase() === "AND") {
      i++;
      const rhs = factor();
      if (!rhs || paths.length * rhs.length > 8) return null;
      paths = paths.flatMap((a) => rhs.map((b) => a.concat(b)));
      if (paths.some((p) => p.length > 5)) return null;
    }
    return paths;
  }
  function or(): Bit[][] | null {
    const paths = and();
    while (paths && tokens[i]?.toUpperCase() === "OR") {
      i++;
      const rhs = and();
      if (!rhs || paths.length + rhs.length > 8) return null;
      paths.push(...rhs);
    }
    return paths;
  }
  const result = or();
  return i === tokens.length ? result : null;
}
export function parse(source: string): Lesson {
  if (source.length > limit)
    throw Error("Размер программы превышает 60 000 символов.");
  source = source.replace(/\r\n?/g, "\n");
  let line = 0,
    offset = 0,
    depth = 0;
  const tokens: { text: string; line: number; upper: string }[] = [];
  for (const m of source.matchAll(lex)) {
    line += source.slice(offset, m.index).split("\n").length - 1;
    offset = m.index;
    const text = m[0];
    if (/^(\/\/|\(\*|\{)/.test(text)) continue;
    if (text === "(" && ++depth > 64)
      throw Error("Слишком глубокая вложенность выражения.");
    if (text === ")" && --depth < 0)
      throw Error(`Лишняя скобка: строка ${line + 1}.`);
    tokens.push({ text, line, upper: text.toUpperCase() });
  }
  if (depth) throw Error("Проверьте парные скобки.");
  if (line > 5000) throw Error("Выберите фрагмент до 5000 строк.");
  const words = tokens.map((t) => t.text),
    u = tokens.map((t) => t.upper);
  const header = u.findIndex((w) =>
    ["FUNCTION_BLOCK", "FUNCTION", "ORGANIZATION_BLOCK", "PROGRAM"].includes(w),
  );
  if (
    header >= 0 &&
    u
      .slice(header + 1)
      .some((w) =>
        [
          "FUNCTION_BLOCK",
          "FUNCTION",
          "ORGANIZATION_BLOCK",
          "PROGRAM",
        ].includes(w),
      )
  )
    throw Error("Вставьте один блок программы за раз.");
  const name =
    header < 0
      ? "Фрагмент SCL"
      : words[header + 1]?.replaceAll('"', "") || "Блок SCL";
  const inputs = new Set<string>(),
    outputs = new Set<string>(),
    bool = new Set<string>(),
    timers = new Map<string, string>();
  const warnings = new Set<string>();
  let pos = 0;
  for (let n = 0; n < u.length; n++) {
    if (u[n] === "BEGIN") {
      pos = n + 1;
      break;
    }
    if (!/^VAR(?:_\w+)?$/.test(u[n])) continue;
    const section = u[n];
    let start = n + 1;
    while (++n < u.length && u[n] !== "END_VAR") {
      if (u[n] !== ";") continue;
      const colon = u.indexOf(":", start);
      if (colon >= start && colon < n)
        for (const tag of words.slice(start, colon)) {
          if (!id.test(tag) || /^(RETAIN|NON_RETAIN|CONSTANT)$/i.test(tag))
            continue;
          if (section === "VAR_INPUT" || section === "VAR_IN_OUT")
            inputs.add(tag);
          if (section === "VAR_OUTPUT" || section === "VAR_IN_OUT")
            outputs.add(tag);
          if (u[colon + 1] === "BOOL") bool.add(key(tag));
          if (/^(TON|TOF|TP|R_TRIG|F_TRIG)/.test(u[colon + 1]))
            timers.set(key(tag), key(u[colon + 1]).split("_TIME")[0]);
        }
      start = n + 1;
    }
    if (n === u.length) throw Error("Не найден END_VAR.");
    pos = n + 1;
  }
  const inferredInputs = new Set<string>(),
    inferredOutputs = new Set<string>();
  for (let n = pos; n < words.length; n++) {
    const t = words[n];
    if (t.startsWith("#") && !t.includes(".") && words[n + 1] !== "(") {
      if (words[n + 1] === ":=" || words[n - 1] === "=>")
        inferredOutputs.add(t);
      else inferredInputs.add(t);
    }
    if (/^%I/i.test(t)) inputs.add(t);
    if (/^%Q/i.test(t)) outputs.add(t);
    if (t.startsWith('"') && words[n + 1] !== "(" && words[n + 1] !== ".") {
      if (words[n + 1] === ":=" || words[n - 1] === "=>") outputs.add(t);
      else inputs.add(t);
    }
  }
  if (!u.includes("END_VAR") && (inferredInputs.size || inferredOutputs.size)) {
    for (const t of inferredOutputs) outputs.add(t);
    for (const t of inferredInputs) if (!outputs.has(t)) inputs.add(t);
    warnings.add(
      "Без объявлений VAR входы и выходы определены по чтению и записи. Среди них могут быть внутренние переменные.",
    );
  }
  for (const t of outputs) if (t.startsWith('"')) inputs.delete(t);
  if (inputs.size + outputs.size > 300)
    throw Error("Слишком много сигналов. Выберите меньший фрагмент.");
  const stages: Stage[] = [],
    rows: Rung[] = [];
  type Frame = {
    kind: string;
    start: number;
    guard: string;
    label: string;
    stage?: Stage;
    prior: string[];
  };
  const stack: Frame[] = [];
  function until(end: string) {
    const a = pos;
    while (pos < u.length && u[pos] !== end) pos++;
    if (pos === u.length)
      throw Error(`Ожидалось ${end} после строки ${tokens[a - 1].line + 1}.`);
    pos++;
    return words.slice(a, pos - 1).join(" ");
  }
  while (pos < u.length) {
    const start = pos,
      word = u[pos],
      top = stack.at(-1);
    if (/^END_(FUNCTION|PROGRAM|ORGANIZATION)/.test(word)) break;
    if (word === ";" || word === "END_REGION") {
      pos++;
      continue;
    }
    if (word === "REGION") {
      while (tokens[pos]?.line === tokens[start].line) pos++;
      continue;
    }
    if (
      ["FOR", "WHILE", "REPEAT", "GOTO", "RETURN", "EXIT", "CONTINUE"].includes(
        word,
      )
    )
      throw Error(
        `Строка ${tokens[pos].line + 1}: ${word} пока не поддерживается. Выберите отдельный участок без изменения потока выполнения.`,
      );
    if (word === "IF" || word === "CASE") {
      if (stack.length >= 32) throw Error("Слишком много вложенных ветвей.");
      pos++;
      const expr = until(word === "IF" ? "THEN" : "OF");
      if (!expr)
        throw Error(`Пустое условие в строке ${tokens[start].line + 1}.`);
      stack.push({
        kind: word,
        start,
        guard: word === "IF" ? expr : "",
        label: expr,
        prior: [expr],
      });
      continue;
    }
    if (word === "END_CASE" || word === "END_IF") {
      if ("END_" + stack.pop()?.kind !== word)
        throw Error(`Проверьте ${word} на строке ${tokens[pos].line + 1}.`);
      pos++;
      continue;
    }
    if (word === "ELSE" || word === "ELSIF") {
      if (!top) throw Error("Ветвь без IF или CASE.");
      pos++;
      top.stage = undefined;
      top.start = start;
      if (top.kind === "CASE") top.guard = "Иначе: " + top.label;
      else {
        top.guard = `NOT (${top.prior.map((x) => `(${x})`).join(" OR ")})`;
        if (word === "ELSIF") {
          const expr = until("THEN");
          top.prior.push(expr);
          top.guard += " AND (" + expr + ")";
        }
      }
      continue;
    }
    if (top?.kind === "CASE") {
      let j = pos;
      while (j < u.length && ![";", ":", ":=", "("].includes(u[j])) j++;
      if (u[j] === ":") {
        top.guard = top.label + " = " + words.slice(pos, j).join(" ");
        top.start = start;
        top.stage = undefined;
        pos = j + 1;
        continue;
      }
    }
    let nesting = 0;
    while (pos < u.length) {
      if (u[pos] === "(") nesting++;
      if (u[pos] === ")") nesting--;
      if (
        !nesting &&
        [";", "END_IF", "END_CASE", "ELSE", "ELSIF"].includes(u[pos])
      )
        break;
      pos++;
    }
    const statement = words.slice(start, pos),
      last = tokens[pos - 1].line;
    if (u[pos] === ";") pos++;
    else warnings.add("Проверьте разделители «;» в исходном коде.");
    const [target, op, ...rhs] = statement;
    if (!target || ![":=", "("].includes(op) || !id.test(target)) {
      warnings.add(`Строка ${tokens[start].line + 1}: инструкция пропущена.`);
      continue;
    }
    if (op === ":=" && (!rhs.length || rhs[0] === ";"))
      throw Error(`Нет выражения в строке ${tokens[start].line + 1}.`);
    if (rows.length >= 300) throw Error("Выберите фрагмент до 300 инструкций.");
    const guard = stack
      .map((f) => f.guard)
      .filter(Boolean)
      .join(" → ");
    if (guard.length > 2000)
      throw Error(
        "Условие слишком длинное для разбора. Выберите меньший фрагмент.",
      );
    const first = tokens[start].line,
      call = op === "(",
      value = rhs.join(" ");
    const timer =
      timers.get(key(target)) ||
      target.split(".").at(-1)!.replace(/[#"]/g, "").toUpperCase();
    const label = call ? `Вызов ${target}` : `Запись в ${target}`;
    const frame = stack.findLast((f) => f.kind === "CASE") || stack[0];
    let stage = frame?.stage;
    if (!stage) {
      const caption = frame?.guard || target;
      stage = {
        label: caption,
        title: frame ? `Ветвь: ${caption}` : label,
        story:
          frame?.kind === "CASE"
            ? "Внутри CASE за один скан выполняется ровно одна ветвь. Даже если здесь меняется переменная шага, следующая ветвь заработает только в следующем скане."
            : frame
              ? "Эта ветвь сработает только при истинном условии IF. Когда условие ложно, ПЛК её пропускает, а старые значения переменных остаются в памяти."
              : call
                ? "Параметры вызова связывают этот блок с остальной программой. Посмотрите, какие сигналы приходят на вход и кто ниже читает его выходы."
                : `ПЛК сначала вычисляет выражение справа и записывает результат в ${target}. Все строки ниже в этом же скане увидят уже новое значение.`,
        blocks: [],
      };
      stages.push(stage);
      if (frame) frame.stage = stage;
    }
    const begin = top && !top.stage ? tokens[top.start].line : first;
    if (top) top.stage = stage;
    const from =
      stage.blocks.length === 0 && frame ? tokens[frame.start].line : begin;
    const prev = rows.find((r) => r.tag === target);
    const transition =
      frame?.kind === "CASE" && key(frame.label) === key(target);
    let note = guard ? `Условие: ${guard}. ` : "";
    if (call && timer === "TON")
      note +=
        "Таймер TON ждёт непрерывного TRUE на входе IN всё время PT. Если сигнал моргнёт в FALSE хотя бы на один скан, накопленное время обнулится.";
    else if (call && ["R_TRIG", "F_TRIG"].includes(timer))
      note += `Выдаёт импульс ровно на один скан по ${timer === "R_TRIG" ? "переднему (FALSE→TRUE)" : "заднему (TRUE→FALSE)"} фронту. Хранит прошлое состояние в своём бите — нельзя пропускать вызов или делить экземпляр с другой логикой.`;
    else if (call)
      note +=
        "Через := передаются входные параметры, а через => считываются выходы блока. Внутренняя логика этого блока здесь не показана.";
    else if (transition)
      note += `Выходы ниже END_CASE увидят новое значение ${target} уже в этом скане, а новая ветвь CASE выполнится только на следующем скане.`;
    else if (guard && /^(TRUE|FALSE)$/i.test(value))
      note += `Когда ветвь пропускается, ${target} не сбрасывается сам по себе — в FB или DB он хранит прошлое значение. Убедитесь, что есть явное отключение.`;
    else if (prev && !guard)
      note += `Осторожно, «двойная катушка»: в ${target} уже была запись в строке ${prev.first + 1}. ПЛК читает код сверху вниз, поэтому победит последняя запись.`;
    else if (rhs.some((t) => key(t) === key(target)))
      note +=
        "Переменная справа читает своё значение с прошлого скана (эффект самоподхвата или счётчика). Проверьте её начальное значение и ретентивность при перезапуске.";
    else if (
      rhs.some((t) => /^OR$/i.test(t)) &&
      rhs.some((t) => /^AND$/i.test(t))
    )
      note +=
        "AND выполняется раньше OR (как умножение раньше сложения). Проверьте скобками, ко всем ли ветвям относится защитная блокировка.";
    else if (rhs.some((t) => /\.Q$/i.test(t)))
      note +=
        "Следите за порядком строк: если блок вызывается ниже, то его выход .Q здесь ещё хранит результат прошлого скана.";
    else if (!guard)
      note += `Выход пересчитывается в каждом скане по формуле: ${value}. Убедитесь, что ниже нет повторной записи в ${target}.`;
    const block = {
      label,
      first: from,
      count: last - from + 1,
      start: first,
      end: last + 1,
      note: note.trim(),
    };
    stage.blocks.push(block);
    const latch =
      guard &&
      !call &&
      /^(TRUE|FALSE)$/i.test(value) &&
      stack.every((f) => f.kind === "IF");
    const paths = latch
      ? contacts(
          stack.flatMap((f, i) => [
            ...(i ? ["AND"] : []),
            "(",
            ...Array.from(f.guard.matchAll(lex), (m) => m[0]),
            ")",
          ]),
        )
      : !guard &&
          !call &&
          (bool.has(key(target)) || rhs.some((t) => /^(AND|OR|NOT)$/i.test(t)))
        ? contacts(rhs)
        : null;
    const kind = paths
      ? latch
        ? value.toUpperCase() === "TRUE"
          ? "S"
          : "R"
        : "coil"
      : `${guard ? guard + " → " : ""}${statement.join(" ")}`;
    rows.push({
      first,
      last,
      group: stage.label,
      tag: target,
      focus: false,
      kind,
      paths: paths || [],
    });
  }
  if (stack.length) throw Error(`Не найден END_${stack.at(-1)!.kind}.`);
  if (!stages.length)
    throw Error(
      "Не найдены присваивания или вызовы. Вставьте SCL с телом блока, например #Motor := #Start AND NOT #Stop;",
    );
  return {
    name,
    source,
    inputs: [...inputs],
    outputs: [...outputs],
    equipment: device(
      [name, ...inputs, ...outputs, ...rows.map((r) => r.tag)].join(" "),
    ),
    stages,
    rows,
    warnings: [...warnings],
  };
}
