import { test } from "node:test";
import assert from "node:assert/strict";
import {
  estimateClassroomDeliveryMinutes,
  formatClassroomAddress,
  generateHandoffCode,
  getClassroomDeliveryFee,
  getClassroomRouteSteps,
  parseAddressToClassroom,
  validateClassroomDeliveryInput,
} from "../src/data/classrooms.ts";

test("classrooms: тарифы корпусов, бесплатный порог и расчёт ETA", () => {
  assert.equal(getClassroomDeliveryFee("main", 1500), 150);
  assert.equal(getClassroomDeliveryFee("technopark", 1500), 250);
  assert.equal(getClassroomDeliveryFee("lab", 1500), 250);
  assert.equal(getClassroomDeliveryFee("maritime", 1500), 300);
  assert.equal(getClassroomDeliveryFee("dorm", 2999), 300);
  assert.equal(getClassroomDeliveryFee("dorm", 3000), 0);
  assert.equal(getClassroomDeliveryFee("main", 3500), 0);

  const mainEta = estimateClassroomDeliveryMinutes("main", 2, 4);
  const dormEta = estimateClassroomDeliveryMinutes("dorm", 5, 4);
  assert.ok(mainEta < dormEta);
  assert.ok(mainEta >= 5);
});

test("classrooms: форматирование адреса, обратный парсинг и валидация", () => {
  assert.equal(
    formatClassroomAddress("main", 3, "314"),
    "Бас корпус, 3-қабат, 314-аудитория"
  );
  assert.equal(
    formatClassroomAddress("technopark", 2, "Т-201 (IT-Hub)"),
    "Технопарк корпусы, 2-қабат, Т-201 (IT-Hub)"
  );

  assert.deepEqual(
    parseAddressToClassroom("Технопарк корпусы, 2-қабат, Т-201"),
    { buildingId: "technopark", floor: 2, room: "Т-201" }
  );
  assert.deepEqual(parseAddressToClassroom("Бас корпус, 412-ауд."), {
    buildingId: "main",
    floor: 4,
    room: "412",
  });

  const invalidBuilding = validateClassroomDeliveryInput({
    buildingId: "unknown",
    floor: 2,
    room: "201",
  });
  assert.equal(invalidBuilding.ok, false);

  const invalidFloor = validateClassroomDeliveryInput({
    buildingId: "technopark",
    floor: 5,
    room: "Т-501",
  });
  assert.equal(invalidFloor.ok, false);

  const valid = validateClassroomDeliveryInput({
    buildingId: "lab",
    floor: 2,
    room: "  З-208  ",
    dropoffMode: "hallway_break",
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value.buildingId, "lab");
    assert.equal(valid.value.room, "З-208");
    assert.equal(valid.value.dropoffMode, "hallway_break");
    assert.ok(valid.value.walkMinutes >= 6);
  }
});

test("classrooms: 4-значный PIN-код и 4 шага кампусного маршрута", () => {
  const pin = generateHandoffCode();
  assert.match(pin, /^\d{4}$/);

  const steps = getClassroomRouteSteps({
    buildingId: "technopark",
    buildingName: "Технопарк корпусы",
    floor: 2,
    room: "Т-201",
    dropoffMode: "silent_door",
    handoffCode: pin,
    walkMinutes: 8,
  });
  assert.equal(steps.length, 4);
  assert.equal(steps[0]?.label, "2-қабат буфет");
  assert.equal(steps[1]?.label, "Кампус жаяу жолы");
  assert.equal(steps[2]?.labelKey, "{building} · {n}-қабат");
  assert.equal(steps[3]?.label, "Т-201");
});
