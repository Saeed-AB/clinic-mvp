import { mapEmbed, mapInput } from "./center-map";
import test from "node:test";
import assert from "node:assert/strict";
import { conflictsWithSchedule, normalize, time, period, intervals, overlaps, available, type CenterData, type Unit } from "./center";
import { can } from "./permissions";
const clinic = { id: "a", center_id: "c" } as Unit;
const roster = {
  slots: [{ clinic_id: "a", doctor_id: "d", weekday: 6, starts: 1320, ends: 120 }],
  exceptions: [],
  catalog: [
    { id: "one", available_in_all: false },
    { id: "all", available_in_all: true },
  ],
  scope: [{ clinic_id: "a", service_id: "one" }],
} as unknown as CenterData;
test("overnight and week boundary", () => {
  assert.deepEqual(intervals(roster, clinic, "d", "2026-12-13"), [[0, 120]]);
  assert.deepEqual(intervals(roster, clinic, "d", "2026-12-12"), [[1320, 1440]]);
  assert.ok(overlaps(roster.slots[0], { weekday: 0, starts: 60, ends: 180 }));
  assert.ok(!overlaps(roster.slots[0], { weekday: 0, starts: 120, ends: 180 }));
});
test("closed center removes carry-over", () => {
  const exceptions = [
    { ...roster.slots[0], center_id: "c", clinic_id: null, doctor_id: null, day: "2026-12-13", kind: "closed" as const },
  ];
  assert.deepEqual(intervals({ ...roster, exceptions }, clinic, "d", "2026-12-13"), []);
});
test("catalog scope and closing permissions", () => {
  assert.ok(available(roster, "b", "all"));
  assert.ok(available(roster, "a", "one"));
  assert.ok(!available(roster, "b", "one"));
  assert.ok(can("receptionist", "closing.view"));
  assert.ok(!can("receptionist", "closing.anyDay"));
});
test("Arabic search", () => assert.equal(normalize("عِيَادة أحمَد مصطفى"), normalize("عياده احمد مصطفي")));

import { resolveSlug } from "./center";
test("optional public links stay empty until publication and persist on subsequent saves", () => {
  assert.equal(resolveSlug({}, { published: false, slug: "" }), null);
  const slug = resolveSlug({}, { published: true });
  assert.match(slug!, /^center-[a-f0-9]{16}$/);
  assert.equal(resolveSlug({ slug }, { published: true }), slug);
  assert.equal(resolveSlug({ slug }, { published: true, slug: "alamal" }), "alamal");
});

test("Arabic schedule times distinguish noon, midnight and overnight ranges", () => {
  assert.equal(time(0), "١٢:٠٠ ص");
  assert.equal(time(12 * 60 + 5), "١٢:٠٥ م");
  assert.equal(time(1439), "١١:٥٩ م");
  assert.equal(period({ starts: 480, ends: 840 }), "٠٨:٠٠ ص – ٠٢:٠٠ م");
  assert.equal(period({ starts: 1320, ends: 120 }), "١٠:٠٠ م – ٠٢:٠٠ ص (اليوم التالي)");
  assert.equal(period({ starts: 1320, ends: 1440 }), "١٠:٠٠ م – ١٢:٠٠ ص (اليوم التالي)");
  assert.equal(period({ starts: 0, ends: 1440 }), "٢٤ ساعة");
});

test("editing skips only the original shift and checks other clinics and overnight shifts", () => {
  const existing = { ...roster.slots[0], id: "original" };
  const changed = { ...existing, starts: 1340 };
  const adjacent = { ...existing, id: "other", clinic_id: "b", weekday: 0, starts: 60, ends: 180 };
  assert.equal(conflictsWithSchedule([existing], [changed], existing.id), false);
  assert.equal(conflictsWithSchedule([existing], [changed]), true);
  assert.equal(conflictsWithSchedule([existing, adjacent], [changed], existing.id), true);
  assert.equal(conflictsWithSchedule([], [changed, adjacent]), true);
  assert.equal(conflictsWithSchedule([{ ...adjacent, doctor_id: "another" }], [changed]), false);
});

test("center map normalizes Google embeds and keeps unsupported links out of frames", () => {
  const url = "https://www.google.com/maps/embed?pb=example";
  assert.equal(mapEmbed(mapInput('<iframe src="' + url + '" width="600"></iframe>')), url);
  assert.equal(mapEmbed("https://maps.google.com/?q=12,45"), "https://www.google.com/maps?q=12%2C45&output=embed");
  assert.equal(mapEmbed("https://www.google.com/maps/place/test/data=!3d12.2!4d45.2"), "https://www.google.com/maps?q=12.2%2C45.2&output=embed");
  assert.equal(mapEmbed("https://maps.app.goo.gl/example"), null);
  assert.equal(mapEmbed("https://www.google.com.example.org/maps/embed?pb=test"), null);
  assert.equal(mapEmbed("http://www.google.com/maps/embed?pb=test"), null);
  assert.equal(mapEmbed(null), null);
});
