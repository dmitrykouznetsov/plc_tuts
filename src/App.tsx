import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { temperatureLesson } from "./lessons/temperature";
import { relayLesson } from "./lessons/relay";
import { SOURCE } from "./lessons/robot";
import { parse, limit, type Lesson } from "./lessons/scl";
import { Viewer } from "./lessons/Viewer";
import "./lesson.css";

const samples: Record<string, string> = {
  "Перекладка коробок": SOURCE,
  [relayLesson.name]: relayLesson.source,
  [temperatureLesson.name]: temperatureLesson.source,
};
export default function App() {
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [source, setSource] = useState(SOURCE);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ai, setAI] = useState(false);
  const [enhanced, setEnhanced] = useState(false);
  const [version, setVersion] = useState(0);
  const dialog = useRef<HTMLDialogElement>(null);
  const controller = useRef<AbortController | null>(null);
  function change(text: string) {
    setSource(text);
    setError("");
    setAI(false);
  }
  const prepared = Object.values(samples).includes(source.trim());
  function switchLesson(next: Lesson | null) {
    setEnhanced(false);
    setLesson(next);
    setVersion((v) => v + 1);
  }
  async function generate() {
    setError("");
    let next: Lesson;
    if (prepared) {
      switchLesson(
        source.trim() === SOURCE
          ? null
          : source.trim() === temperatureLesson.source
            ? temperatureLesson
            : relayLesson,
      );
      dialog.current?.close();
      return;
    }
    try {
      next = parse(source);
    } catch (e) {
      setError((e as Error).message);
      return;
    }
    if (ai && next) {
      const request = new AbortController();
      controller.current = request;
      setBusy(true);
      try {
        const res = await fetch("/api/lesson", {
          method: "POST",
          headers: { "content-type": "application/json", "x-plc-lesson": "1" },
          body: JSON.stringify({ source }),
          signal: request.signal,
        });
        if (!res.ok) throw Error();
        const result = await res.json();
        if (request.signal.aborted) return;
        next.stages.forEach((s, i) => (s.story = result.stories[i]));
        next.equipment = result.equipment;
      } catch {
        if (!request.signal.aborted) {
          setError(
            "Не удалось получить пояснения ИИ. Повторите попытку или создайте урок локально.",
          );
          setAI(false);
        }
        return;
      } finally {
        if (controller.current === request) setBusy(false);
      }
    }
    setEnhanced(ai);
    setLesson(next);
    setVersion((v) => v + 1);
    dialog.current?.close();
  }
  return (
    <main className="lesson">
      <Viewer
        key={version}
        lesson={lesson}
        switchLesson={switchLesson}
        enhanced={enhanced}
        edit={() => {
          change(lesson?.source ?? SOURCE);
          dialog.current?.showModal();
        }}
      />
      <dialog
        ref={dialog}
        onClose={() => {
          controller.current?.abort();
          setBusy(false);
        }}
        aria-labelledby="editor-title"
      >
        <div className="editor">
          <div className="bar">
            <h2 id="editor-title">Создать урок из SCL / ST</h2>
            <Button
              variant="ghost"
              onClick={() => dialog.current?.close()}
              aria-label="Закрыть"
            >
              ✕
            </Button>
          </div>
          <div className="actions">
            <select
              aria-label="Пример программы"
              disabled={busy}
              value={
                Object.keys(samples).find((k) => samples[k] === source) ?? ""
              }
              onChange={(e) => change(samples[e.target.value] ?? "")}
            >
              <option value="">Свой код</option>
              {Object.keys(samples).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => change("")}
            >
              Очистить
            </Button>
            <label className="file">
              Открыть файл
              <input
                type="file"
                disabled={busy}
                accept=".scl,.st,.txt"
                className="sr-only"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  if (file.size > limit * 4)
                    return setError("Файл слишком большой.");
                  try {
                    change(await file.text());
                  } catch {
                    setError("Не удалось прочитать файл.");
                  }
                }}
              />
            </label>
          </div>
          <textarea
            aria-label="Код SCL"
            disabled={busy}
            spellCheck={false}
            value={source}
            onChange={(e) => change(e.target.value)}
            onFocus={(e) => e.target.select()}
            placeholder="Вставьте блок Siemens SCL или фрагмент ST…"
          />
          <p>
            Один блок до 60 000 символов. Разбор условий и присваиваний без
            выполнения программы.
          </p>
          {import.meta.env.VITE_LESSON_AI && !prepared && (
            <label>
              <input
                type="checkbox"
                checked={ai}
                disabled={busy}
                onChange={(e) => setAI(e.target.checked)}
              />{" "}
              Передать весь код настроенному сервису ИИ для пояснений и выбора
              оборудования
            </label>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="bar">
            <small>
              {ai ? "Онлайн · ИИ" : "Локально · код не отправляется"}
            </small>
            <Button disabled={busy || !source.trim()} onClick={generate}>
              {busy ? "Подготовка…" : "Создать урок"}
            </Button>
          </div>
        </div>
      </dialog>
    </main>
  );
}
