import { test, expect } from "@playwright/test";
import { cents, box, singleFlight } from "../src/core";
test("decimal marks use exact hundredths", () => {
  expect(cents("0.10") + cents("0.20")).toBe(30);
  expect(cents("1.234")).toBeNaN();
  expect(cents("")).toBeNaN();
});
test("span normalized in either direction and clipped to the page", () => {
  expect(box(1.5, 0.75, 0.5, -1)).toEqual({ x: 0.5, y: 0, w: 0.5, h: 0.75 });
  expect(box(0.5, 0, 1, 0.75)).toEqual(box(1, 0.75, 0.5, 0));
});
test("concurrent refresh is shared and subsequent calls can rotate again", async () => {
  let calls = 0;
  const renew = singleFlight(async () => ++calls);
  expect(await Promise.all(Array.from({ length: 5 }, renew))).toEqual([
    1, 1, 1, 1, 1,
  ]);
  expect(await renew()).toBe(2);
});

import { relationHint } from "../src/diagram";
test("only explicit diagram relationships yield teacher hints", () => {
  const arrow = ["review:1:diagram=sun -> tree"];
  expect(relationHint("Sun → tree", arrow)).toMatch(/match/);
  expect(relationHint("tree -> sun", arrow)).toMatch(/reversed/);
  expect(
    relationHint("tree -> sun", [...arrow, "review:2:diagram=tree -> sun"]),
  ).toMatch(/Both/);
  expect(relationHint("tree -> sun", ["review:1:diagram=tree, sun"])).toMatch(
    /unverified/,
  );
  expect(relationHint("Correct labels", arrow)).toBeUndefined();
  expect(relationHint("tree -> sun", ["review:1:crossed"])).toBeUndefined();
});
