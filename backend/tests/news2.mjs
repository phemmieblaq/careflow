import test from "node:test";
import assert from "node:assert/strict";
import { calculate } from "../src/clinical/news2.ts";
const base = {
  eligible: true,
  values: [16, 98, 120, 70, 37],
  scale: 1,
  oxygen: "No",
  consciousness: "Alert",
};
const check = (patch = {}) => calculate({ ...base, ...patch });
for (const [index, points] of [
  [
    0,
    [
      [8, 3],
      [9, 1],
      [11, 1],
      [12, 0],
      [20, 0],
      [21, 2],
      [24, 2],
      [25, 3],
    ],
  ],
  [
    1,
    [
      [91, 3],
      [92, 2],
      [93, 2],
      [94, 1],
      [95, 1],
      [96, 0],
    ],
  ],
  [
    2,
    [
      [90, 3],
      [91, 2],
      [100, 2],
      [101, 1],
      [110, 1],
      [111, 0],
      [219, 0],
      [220, 3],
    ],
  ],
  [
    3,
    [
      [40, 3],
      [41, 1],
      [50, 1],
      [51, 0],
      [90, 0],
      [91, 1],
      [110, 1],
      [111, 2],
      [130, 2],
      [131, 3],
    ],
  ],
  [
    4,
    [
      [35, 3],
      [35.1, 1],
      [36, 1],
      [36.1, 0],
      [38, 0],
      [38.1, 1],
      [39, 1],
      [39.1, 2],
    ],
  ],
])
  test("NEWS2 limits " + index, () => {
    for (const [value, expected] of points) {
      const values = [...base.values];
      values[index] = value;
      const score = check({ values });
      assert.equal(score.total, expected);
      assert.equal(score.single, expected === 3);
      assert.equal(
        score.level,
        expected === 3 ? "medium" : expected ? "low" : "routine",
      );
    }
  });
test("Scale 2 with and without oxygen", () => {
  for (const [sat, value] of [
    [83, 3],
    [84, 2],
    [85, 2],
    [86, 1],
    [87, 1],
    [88, 0],
    [92, 0],
    [93, 1],
    [94, 1],
    [95, 2],
    [96, 2],
    [97, 3],
    [100, 3],
  ]) {
    const patch = {
      scale: 2,
      authorization: "plan",
      values: [16, sat, 120, 70, 37],
    };
    assert.equal(check(patch).total, sat > 92 ? 0 : value);
    assert.equal(check({ ...patch, oxygen: "Yes" }).total, value + 2);
  }
});
test("ACVPU, thresholds and invalid readings", () => {
  for (const consciousness of [
    "New confusion",
    "Voice",
    "Pain",
    "Unresponsive",
  ])
    assert.equal(check({ consciousness }).total, 3);
  for (const patch of [
    { eligible: false },
    { scale: 2 },
    { scale: 0 },
    { oxygen: null },
    { consciousness: "unknown" },
    { values: [16, null, 120, 70, 37] },
    { values: [16, 98, 120, 70, 37.12] },
    { values: [16, 101, 120, 70, 37] },
  ])
    assert.throws(() => check(patch));
  for (const [values, total, level] of [
    [[22, 98, 98, 70, 37], 4, "low"],
    [[22, 95, 98, 70, 37], 5, "high"],
    [[22, 95, 98, 92, 37], 6, "high"],
    [[22, 95, 98, 115, 37], 7, "critical"],
  ]) {
    const s = check({ values });
    assert.equal(s.total, total);
    assert.equal(s.level, level);
  }
  assert.equal(
    check({
      values: [30, 80, 80, 150, 34],
      oxygen: "Yes",
      consciousness: "Voice",
    }).total,
    20,
  );
});
