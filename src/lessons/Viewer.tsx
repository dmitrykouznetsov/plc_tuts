import { Fragment, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { faults, program, snapshot, SOURCE, stages } from "./robot";
import { Robot } from "./Robot";
import { relayLesson, relaySnapshot } from "./relay";
import { RelayDiagram } from "./RelayDiagram";
import { EquipmentView, Ladder } from "./Diagram";
import { references, type Block, type Lesson } from "./scl";

import { temperatureLesson, temperatureSnapshot } from "./temperature";
import { TemperatureDiagram } from "./TemperatureDiagram";

const tabs = ["Разбор", "Схема LD", "Весь код"];
function highlight(s: string) {
  return s
    .split(
      /(\/\/.*|\b(?:BEGIN|END_\w+|FUNCTION_BLOCK|VAR\w*|IF|THEN|ELSIF|ELSE|CASE|OF|AND|OR|NOT|TRUE|FALSE|BOOL|INT)\b)/gi,
    )
    .map((t, i) =>
      i % 2 ? (
        <b key={i} className={t.startsWith("//") ? "comment" : ""}>
          {t}
        </b>
      ) : (
        t
      ),
    );
}
function Reserved({ values, text }: { values: string[]; text: string }) {
  return (
    <span className="reserved">
      <span>{text}</span>
      {values.map((s, i) => (
        <span aria-hidden key={i}>
          {s}
        </span>
      ))}
    </span>
  );
}
export function Viewer({
  lesson,
  edit,
  enhanced,
  switchLesson,
}: {
  switchLesson: (lesson: Lesson | null) => void;
  lesson: Lesson | null;
  edit: () => void;
  enhanced: boolean;
}) {
  const [step, go] = useState(0),
    [fault, setFault] = useState<"" | "jam" | "drop">(""),
    [tab, setTab] = useState(0),
    [link, setLink] = useState<number | null>(null);
  const pane = useRef<HTMLDivElement>(null);
  const relay = lesson === relayLesson ? relaySnapshot(step) : null;
  const thermal =
    lesson === temperatureLesson ? temperatureSnapshot(step) : null;
  const generated = lesson && !relay && !thermal;
  const demo = snapshot(lesson ? 0 : step, fault);
  const list = lesson?.stages ?? stages,
    scene = lesson ? list[step] : demo.scene;
  const options = lesson ? list : [...stages, ...Object.values(faults)];
  const lines = (lesson?.source ?? SOURCE).split("\n");
  const focused = (i: number) =>
    scene.blocks.some((b) => i >= b.start && i < b.end);
  const rows =
    thermal?.rows ??
    relay?.rows ??
    (lesson
      ? lesson.rows.map((r) => ({ ...r, focus: focused(r.first) }))
      : program(step, fault));
  const signals = scene.blocks
    .map((b) => lines.slice(b.first, b.first + b.count).join("\n"))
    .join("\n");
  const sides = lesson
    ? [lesson.inputs, lesson.outputs]
    : [
        Object.keys(demo.inputs).map((t) => "i_" + t),
        Object.keys(demo.outputs).map((t) => "q_" + t),
      ];
  const used = sides.map((tags) => tags.filter((t) => references(signals, t)));
  const targets = rows.filter((r) => r.focus).map((r) => r.tag);
  function select(n: number) {
    go(n);
    setLink(null);
    setFault("");
  }
  function open(t: number, n: number | null = null) {
    setTab(t);
    setLink(n);
  }
  function center(selector: string) {
    const box = pane.current,
      el = box?.querySelector<HTMLElement>(selector);
    if (!box) return;
    box.scrollTop = el
      ? box.scrollTop +
        el.getBoundingClientRect().top -
        box.getBoundingClientRect().top -
        (box.clientHeight - el.offsetHeight) / 2
      : 0;
  }
  useLayoutEffect(() => {
    if (tab) center("[data-chosen=true], [data-current=true]");
    else if (pane.current) pane.current.scrollTop = 0;
  }, [tab, step, link, fault]);
  const index =
    link ??
    (rows.findIndex((r) => r.target) >= 0
      ? rows.findIndex((r) => r.target)
      : rows.findIndex((r) => r.focus));
  function code(b?: Block) {
    const first = b?.first ?? 0;
    return (
      <div className="listing">
        {lines.slice(first, b ? first + b.count : undefined).map((text, j) => {
          const i = j + first,
            n =
              link !== null && i >= rows[link].first && i <= rows[link].last
                ? link
                : rows.findIndex((r) => i >= r.first && i <= r.last),
            hit = b ? i >= b.start && i < b.end : focused(i);
          const content = (
            <>
              <span>{i + 1}</span>
              <code>{highlight(text)}</code>
            </>
          );
          const cls =
            "line " +
            (link !== null && n === link ? "chosen" : hit ? "hit" : "");
          return n < 0 ? (
            <div className={cls} key={i}>
              {content}
            </div>
          ) : (
            <button
              key={i}
              data-chosen={n === index && i === rows[n].first}
              title={`Открыть цепь ${n + 1}`}
              className={cls}
              onClick={() => open(1, n)}
            >
              {content}
            </button>
          );
        })}
      </div>
    );
  }
  return (
    <div className={fault ? "failure" : ""}>
      <div className="bar controls">
        <h1>
          <select
            aria-label="Урок"
            value={
              thermal
                ? "thermal"
                : relay
                  ? "relay"
                  : lesson
                    ? "custom"
                    : "robot"
            }
            onChange={(e) =>
              switchLesson(
                e.target.value === "thermal"
                  ? temperatureLesson
                  : e.target.value === "relay"
                    ? relayLesson
                    : null,
              )
            }
          >
            <option value="robot">Перекладка коробок</option>
            <option value="relay">{relayLesson.name}</option>
            <option value="thermal">{temperatureLesson.name}</option>
            {generated && <option value="custom">{lesson.name}</option>}
          </select>
        </h1>
        <div className="actions">
          <Button variant="outline" onClick={edit}>
            Урок из SCL / ST
          </Button>
          {!lesson && (
            <select
              aria-label="Сценарий"
              value={fault}
              onChange={(e) => {
                const f = e.target.value as typeof fault;
                select(f ? faults[f].step : 0);
                setFault(f);
              }}
            >
              <option value="">Штатный цикл</option>
              <option value="jam">Затор на конвейере</option>
              <option value="drop">Потеря вакуума</option>
            </select>
          )}
          <Button
            variant="outline"
            aria-label="Начать заново"
            onClick={() => select(0)}
          >
            ↺
          </Button>
          <Button
            variant="outline"
            disabled={!!fault || !step}
            onClick={() => select(step - 1)}
          >
            Назад
          </Button>
          <Button
            className="next"
            onClick={() => select(fault ? 0 : (step + 1) % list.length)}
          >
            {fault || step === list.length - 1 ? "Заново" : "Далее →"}
          </Button>
        </div>
      </div>
      {list.length <= 7 ? (
        <nav>
          {list.map((s, i) => (
            <button
              key={i}
              disabled={!!fault}
              aria-current={step === i ? "step" : undefined}
              title={s.label}
              onClick={() => select(i)}
            >
              {i + 1}. {s.label}
            </button>
          ))}
        </nav>
      ) : (
        <select
          className="jump"
          value={step}
          aria-label="Шаг"
          onChange={(e) => select(+e.target.value)}
        >
          {list.map((s, i) => (
            <option key={i} value={i}>
              {i + 1}. {s.label}
            </option>
          ))}
        </select>
      )}
      <section className="story" aria-live="polite">
        <h2>
          <Reserved text={scene.title} values={options.map((s) => s.title)} />
        </h2>
        <Reserved text={scene.story} values={options.map((s) => s.story)} />
      </section>
      {lesson && !!lesson.warnings.length && (
        <p role="alert">
          {lesson.warnings.slice(0, 4).join(" ")}{" "}
          {lesson.warnings.length > 4 && `Ещё: ${lesson.warnings.length - 4}`}
        </p>
      )}
      <div className="workspace">
        <section className="panel logic">
          <div className="bar">
            <h3>Логика ПЛК</h3>
            <div className="tabs">
              {tabs.map((t, i) => (
                <button
                  key={t}
                  aria-pressed={tab === i}
                  onClick={() => open(i)}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          {tab === 1 && (
            <div className="actions toolbar">
              <select
                aria-label="К разделу"
                value=""
                onChange={(e) => center(`[data-row="${e.target.value}"]`)}
              >
                <option value="" disabled>
                  К разделу
                </option>
                {rows.map((r, n) =>
                  n && rows[n - 1].group === r.group ? null : (
                    <option key={n} value={n}>
                      {r.group}
                    </option>
                  ),
                )}
              </select>
              <Button
                variant="ghost"
                onClick={() => {
                  setLink(null);
                  center(
                    rows.some((r) => r.target)
                      ? "[data-target=true]"
                      : "[data-focus=true]",
                  );
                }}
              >
                К шагу
              </Button>
              <small>
                {generated
                  ? "Сложные выражения показаны в SCL. "
                  : "Нажмите на цепь для перехода к коду."}
              </small>
            </div>
          )}
          {tab === 2 && (
            <p className="toolbar">
              Нажмите строку с подчёркнутым номером для перехода к схеме.
            </p>
          )}
          <div className={tab ? "scroll" : "guided"} ref={pane}>
            {tab === 0
              ? scene.blocks.map((b, i) => (
                  <article key={i}>
                    <h4>{b.label}</h4>
                    {code(b)}
                    <p>
                      {!generated && i < 2 ? (
                        <Reserved
                          text={b.note}
                          values={options.map((s) => s.blocks[i]?.note ?? "")}
                        />
                      ) : (
                        b.note
                      )}
                    </p>
                  </article>
                ))
              : tab === 2
                ? code()
                : rows.map((r, i) => (
                    <Fragment key={i}>
                      {(!i || r.group !== rows[i - 1].group) && (
                        <h4>{r.group}</h4>
                      )}
                      <button
                        className={
                          "rung " +
                          (link === i ? "chosen" : r.focus ? "hit" : "")
                        }
                        data-row={i}
                        data-focus={r.focus}
                        data-target={r.target}
                        data-current={index === i}
                        onClick={() => open(2, i)}
                      >
                        <span>
                          {r.tag}
                          <small>
                            {i + 1} · стр. {r.first + 1}
                            {r.first !== r.last ? "–" + (r.last + 1) : ""} ↗
                          </small>
                        </span>
                        <Ladder row={r} />
                      </button>
                    </Fragment>
                  ))}
          </div>
        </section>
        <aside className="panel">
          <div className="bar">
            <h3>{lesson ? "Схема процесса" : "Ячейка"}</h3>
            <small>
              {lesson
                ? `${step + 1} / ${list.length}`
                : `step = ${step} · ${fault ? "Авария" : scene.label}`}
            </small>
          </div>
          {thermal ? (
            <TemperatureDiagram state={thermal.state} />
          ) : relay ? (
            <RelayDiagram {...relay} />
          ) : lesson ? (
            <>
              <EquipmentView
                device={lesson.equipment}
                signals={used[0]}
                targets={targets}
              />
              <p className="caption">
                {enhanced ? "Пояснения ИИ · " : ""}Статический разбор. Выделены
                упоминания, а не состояния сигналов.
              </p>
            </>
          ) : (
            <Robot {...demo} />
          )}
          <div className="signals">
            {sides.map((tags, k) => (
              <section key={k}>
                <h4>{k ? "Выходы" : "Входы"}</h4>
                {!tags.length && <small>Не определены</small>}
                {tags.map((t) => {
                  const values: Record<string, boolean> = k
                    ? demo.outputs
                    : demo.inputs;
                  const value = thermal
                    ? thermal.values[t]
                    : relay
                      ? relay.values[t]
                      : lesson
                        ? used[k].includes(t)
                        : values[t.slice(2)];
                  return (
                    <div key={t} className={value === true ? "marked" : ""}>
                      <code>{t}</code>
                      <span>
                        {typeof value === "string"
                          ? value
                          : generated
                            ? value
                              ? "●"
                              : "—"
                            : value
                              ? "TRUE"
                              : "FALSE"}
                      </span>
                    </div>
                  );
                })}
              </section>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
