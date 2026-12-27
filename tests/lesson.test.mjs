import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { once } from "node:events";
import { relayLesson, relaySnapshot } from "../src/lessons/relay.ts";
import { parse, references } from "../src/lessons/scl.ts";
import { SOURCE, snapshot, program, stages } from "../src/lessons/robot.ts";
import {
  temperatureLesson,
  temperatureSnapshot,
  temperatureState,
} from "../src/lessons/temperature.ts";
import { lessonApi } from "../server/lesson.ts";

test("original source, six scenes, fault latches and 48 source anchors", () => {
  const strip = (s) =>
    s
      .split("\n")
      .map((line) => line.replace(/\/\/.*$/, "").trimEnd())
      .filter(Boolean)
      .join("\n");
  const original = readFileSync("pick_and_place.html", "utf8").match(
    /const SOURCE = `([\s\S]*?)`;/,
  )?.[1];
  assert(original);
  assert.equal(strip(SOURCE), strip(original));
  assert.equal(stages.length, 6);
  for (let i = 0; i < 6; i++) {
    const { outputs } = snapshot(i, "");
    assert.equal(outputs.Conv_Motor, i === 0);
    assert.equal(outputs.Gripper_Act, i === 2 || i === 3);
    const rows = program(i, "");
    assert.equal(rows.length, 48);
    assert.equal(rows.filter((r) => r.target).length, 1);
    for (const r of rows) {
      const excerpt = SOURCE.split("\n")
        .slice(r.first, r.last + 1)
        .join(" ");
      assert(excerpt.includes(r.tag.split(".Q")[0].split(" → ").pop()), r.tag);
    }
  }
  for (const [i, f] of [
    [0, "jam"],
    [3, "drop"],
  ]) {
    const { outputs } = snapshot(i, f);
    assert(outputs.Alarm_Beacon);
    assert.equal(Object.values(outputs).filter(Boolean).length, 1);
    assert.equal(program(i, f).find((r) => r.target).tag, "m_Fault_Active");
  }
  assert.equal(parse(SOURCE).rows.length, 48);
});
test("relay coil follows the button, contact lags on both edges", () => {
  assert.deepEqual(relayLesson.inputs, ["Button"]);
  assert.deepEqual(relayLesson.outputs, ["Relay"]);
  assert.equal(relayLesson.stages.length, 5);
  relayLesson.stages.forEach((stage, i) => {
    const { pressed, closed, values, rows } = relaySnapshot(i);
    assert.equal(pressed, i === 1 || i === 2);
    assert.equal(closed, i === 2 || i === 3);
    assert.deepEqual(values, { Button: pressed, Relay: pressed });
    assert.equal(rows[0].paths[0][0].value, pressed);
    assert.equal(rows[0].first, stage.blocks[1].start);
    assert.equal(
      relayLesson.source.split("\n")[rows[0].first].trim(),
      "#Relay := #Button;",
    );
  });
});
test("temperature thresholds, timing and independent alarm", () => {
  const run = (t, seconds = 5) => temperatureState(true, 20, t, seconds);
  assert.equal(run(17, 4.99).heater_on, false);
  assert.equal(run(17).heater_on, true);
  for (const t of [18, 20, 22]) {
    const s = run(t);
    assert.equal(s.seconds, 0);
    assert(!s.heater_on && !s.cooler_on);
  }
  assert(run(22.1, 0).cooler_on);
  assert(!run(0).alarm && !run(50).alarm);
  assert(run(-1).heater_on && run(-1).alarm);
  assert(run(51).cooler_on && run(51).alarm);
  for (const t of [-1, 51]) {
    const s = temperatureState(false, 20, t, 5);
    assert(!s.alarm && !s.heater_on && !s.cooler_on && !s.seconds);
  }
});
test("temperature walkthrough and ladder match linked source", () => {
  const lines = temperatureLesson.source.split("\n");
  assert.deepEqual(
    temperatureLesson.stages.map(
      (_, i) => temperatureSnapshot(i).state.seconds,
    ),
    [4, 0, 5, 0, 0, 0, 0],
  );
  temperatureLesson.stages.forEach((scene, i) => {
    const { rows, state } = temperatureSnapshot(i);
    assert.equal(rows.filter((r) => r.target).length, 1);
    for (const b of scene.blocks)
      assert(rows.some((r) => r.first <= b.start && r.last >= b.start));
    const active = rows.map((r) =>
      r.paths.some((p) => p.every((b) => b.value !== !!b.nc)),
    );
    assert.deepEqual(active, [
      state.enable,
      state.demand,
      state.heater_on,
      state.cooler_on,
      state.enable && !state.cooler_on && !state.heater_on,
      state.alarm,
      !state.enable,
      !state.enable,
    ]);
    rows.forEach((r, j) =>
      assert(
        lines[r.first].includes(
          [
            "temp_error :=",
            "timer(IN := (",
            "IF timer.Q",
            "ELSIF",
            "ELSE",
            "IF (sensor_temp",
            "ELSE",
            "timer(IN := FALSE",
          ][j],
        ),
      ),
    );
  });
});
test("custom CASE, timer and Boolean expressions", () => {
  const l = parse(
    "CASE #Step OF 10: #Step := 20; END_CASE;\n#Delay.TON(IN := #Motor, PT := T#10s);\n#Motor := (#Start OR #Motor) AND NOT #Stop;",
  );
  assert.match(l.stages[0].blocks[0].note, /END_CASE/);
  assert.match(l.stages[1].blocks[0].note, /TON/);
  assert.equal(l.rows[2].paths.length, 2);
  assert(l.rows[2].paths[0][1].nc);
});
test("multiline expressions, quoted tags, local fragments and unsupported statements", () => {
  const l = parse(
    '(* IF fake THEN *)\n#Done := #Ready AND\n NOT "Stop button"; // #Fake\n%Q0.0 := %I0.1;',
  );
  assert.equal(l.rows[0].last, 2);
  assert(l.inputs.includes("#Ready"));
  assert(l.outputs.includes("%Q0.0"));
  assert(!references(l.source, "Fake"));
  assert(references(l.source, "ready"));
  assert.throws(() => parse("IF #Start THEN #Run := TRUE;"), /END_IF/);
  assert.throws(() => parse("FOR #i := 0 TO 1 DO END_FOR;"), /FOR/);
  assert.throws(() => parse("x := ;"));
  assert.throws(() => parse(""));
});
test("opt-in adapter with local mock only: disabled, valid and malformed replies", async (t) => {
  async function serve(handler) {
    const server = createServer(handler).listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => server.close());
    return "http://127.0.0.1:" + server.address().port;
  }
  let story = "Проверьте сигнал.";
  const url = await serve((req, res) => {
    req.resume();
    res.end(
      JSON.stringify({
        choices: [
          {
            message: {
              content: JSON.stringify({
                equipment: "tank",
                stories: [story],
                source: "untrusted",
              }),
            },
          },
        ],
      }),
    );
  });
  const endpoint = await serve(
    lessonApi({ PLC_AI_MODEL: "mock", PLC_AI_URL: url }),
  );
  const options = {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-plc-lesson": "1" },
    body: JSON.stringify({ source: "#a := #b;" }),
  };
  assert.equal((await fetch(await serve(lessonApi({})), options)).status, 503);
  assert.equal((await fetch(endpoint)).status, 403);
  assert.deepEqual(await (await fetch(endpoint, options)).json(), {
    equipment: "tank",
    stories: [story],
  });
  story = "";
  assert.equal((await fetch(endpoint, options)).status, 502);
});
