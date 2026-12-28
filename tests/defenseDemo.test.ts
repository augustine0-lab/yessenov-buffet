import { test } from "node:test";
import assert from "node:assert/strict";
import { MENU_ITEMS } from "../src/data/menu.ts";
import {
  DEFENSE_TOUR_STEPS,
  DEMO_FEATURE_CATALOG,
  buildDemoClassroomOrderPayload,
  buildVipDemoBundle,
  formatPresenterTimer,
  getNextTourIndex,
  hasDefenseUrlFlag,
  isStaffHash,
} from "../src/lib/defenseDemo.ts";
import { computeGamificationSummary } from "../src/lib/gamification.ts";
import { createStandaloneHandler } from "../src/lib/standaloneApi.ts";

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key: string) {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
  };
}

test("defenseDemo: tour has 10 numbered steps covering student and staff ecosystem", () => {
  assert.equal(DEFENSE_TOUR_STEPS.length, 10);
  DEFENSE_TOUR_STEPS.forEach((step, idx) => {
    assert.equal(step.stepNumber, idx + 1);
    assert.ok(step.title.length > 0);
    assert.ok(step.speakerTip.length > 0);
    assert.ok(step.clickHint.length > 0);
  });
  const staffStep = DEFENSE_TOUR_STEPS.find((s) => s.showStaffQuickSwitch);
  assert.ok(staffStep, "expected staff quick-switch step in tour");
  assert.equal(staffStep.action.type, "navigate_hash");
});

test("defenseDemo: catalog covers all 4 groups with unique ids", () => {
  const ids = new Set(DEMO_FEATURE_CATALOG.map((item) => item.id));
  assert.equal(ids.size, DEMO_FEATURE_CATALOG.length);
  const groups = new Set(DEMO_FEATURE_CATALOG.map((item) => item.group));
  assert.ok(groups.has("order_ai"));
  assert.ok(groups.has("social_delivery"));
  assert.ok(groups.has("games_wow"));
  assert.ok(groups.has("staff_ecosystem"));
  assert.ok(DEMO_FEATURE_CATALOG.length >= 20);
});

test("defenseDemo: URL flag, timer formatting, tour wrap, and staff hash helpers", () => {
  assert.equal(hasDefenseUrlFlag("?demo=1"), true);
  assert.equal(hasDefenseUrlFlag("?defense=1"), true);
  assert.equal(hasDefenseUrlFlag("?present=1"), true);
  assert.equal(hasDefenseUrlFlag("?foo=bar&demo=true"), true);
  assert.equal(hasDefenseUrlFlag("?foo=bar"), false);
  assert.equal(hasDefenseUrlFlag(""), false);

  assert.equal(formatPresenterTimer(0), "00:00");
  assert.equal(formatPresenterTimer(65), "01:05");
  assert.equal(formatPresenterTimer(425), "07:05");
  assert.equal(formatPresenterTimer(-5), "00:00");

  assert.equal(getNextTourIndex(0, 1, 10), 1);
  assert.equal(getNextTourIndex(9, 1, 10), 0);
  assert.equal(getNextTourIndex(0, -1, 10), 9);

  assert.equal(isStaffHash("#/kitchen"), true);
  assert.equal(isStaffHash("#/courier"), true);
  assert.equal(isStaffHash("#/board"), true);
  assert.equal(isStaffHash("#/admin"), true);
  assert.equal(isStaffHash(""), false);
});

test("defenseDemo: buildDemoClassroomOrderPayload submits cleanly to standalone POST /api/orders", async () => {
  const payload = buildDemoClassroomOrderPayload(MENU_ITEMS);
  assert.equal(payload.serviceMode, "delivery");
  assert.equal(payload.classroomDelivery.buildingId, "main");
  assert.equal(payload.classroomDelivery.floor, 3);
  assert.equal(payload.classroomDelivery.room, "314");
  assert.equal(payload.classroomDelivery.dropoffMode, "silent_door");
  assert.equal(payload.items.length, 3);

  const storage = createMemoryStorage();
  const { handle } = createStandaloneHandler(storage, { scheduleTimers: false });
  const res = await handle({
    method: "POST",
    pathname: "/api/orders",
    searchParams: new URLSearchParams(),
    headers: {},
    body: payload,
  });
  assert.equal(res.status, 201);
  const body = res.body as {
    order: { id: string; classroomDelivery?: { room: string; dropoffMode: string } };
  };
  assert.ok(body.order.id.startsWith("YU-"));
  assert.equal(body.order.classroomDelivery?.room, "314");
  assert.equal(body.order.classroomDelivery?.dropoffMode, "silent_door");
});

test("defenseDemo: buildVipDemoBundle boosts rank >= Lv.3 and unlocks secret menu while keeping 8 achievements", () => {
  const bundle = buildVipDemoBundle(new Date("2026-12-28T10:00:00Z"));
  assert.ok(bundle.profile.name.length > 0);
  assert.equal(bundle.yusik.secretMenuUnlocked, true);
  assert.equal(bundle.yusik.equippedAccessory, "grad_cap");

  const summary = computeGamificationSummary(bundle.gamification, [], 4, MENU_ITEMS);
  assert.equal(summary.totalAchievements, 8);
  assert.ok(summary.rank.level >= 3, `expected rank >= 3, got ${summary.rank.level}`);
  assert.ok(summary.xp >= 250, `expected xp >= 250, got ${summary.xp}`);
});
