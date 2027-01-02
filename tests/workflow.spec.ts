import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
test.use({
  viewport: { width: 390, height: 844 },
  launchOptions: { executablePath: process.env.CHROMIUM_PATH },
});
test("teacher can publish, capture, mark manually and release a paper", async ({
  page: p,
}) => {
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const click = (t: string) =>
    p.getByText(t, { exact: true }).filter({ visible: true }).last().click();
  const fill = (t: string, v: string) =>
    p.getByLabel(t, { exact: true }).last().fill(v);
  await p.goto("http://127.0.0.1:4173");
  await fill("Email address", "teacher@demo.school");
  await fill("Password", "TeacherDemo!2026");
  await click("Sign in");
  await click("Exams");
  await click("New exam");
  await fill("Exam title", "Computer Science " + Date.now());
  await fill("Total marks", "60");
  await click("Ordinary paper");
  await click("Create draft");
  await click("Add question");
  await fill("Question prompt", "What is a queue?");
  await fill("Maximum marks", "60");
  await click("Save question");
  await click("Answer key");
  await fill("Reference answer", "First in, first out.");
  await fill("Description", "FIFO");
  await click("Save key");
  await click("Approve key");
  await click("Publish exam");
  await click("Confirm · Publish exam");
  const pdf = p.waitForEvent("download");
  await click("Student PDF");
  expect(
    readFileSync(await (await pdf).path())
      .subarray(0, 4)
      .toString(),
  ).toBe("%PDF");
  await p.getByRole("button", { name: "Capture", exact: true }).click();
  await expect(p.getByRole("textbox", { name: "Roll number or name" })).toBeVisible();
  await p.getByRole("button", { name: /^101 Student 101 .*PRESENT/ }).click();
  await expect(p.getByText("Choose another student", { exact: true })).toBeVisible();
  const chooser = p.waitForEvent("filechooser");
  await click("Choose page");
  await (await chooser).setFiles("tests/answer.jpg");
  await expect(p.getByText("Page 1 · LOCAL")).toBeVisible();
  const more = p.waitForEvent("filechooser");
  await click("Choose page");
  await (await more).setFiles("tests/second.jpg");
  await expect(p.getByText("Page 2 · LOCAL")).toBeVisible();
  let uploads = 0,
    submissions = 0;
  p.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/submissions"))
      submissions++;
  });
  await p.route("**/v1/storage/local/**", (route) => {
    if (route.request().method() === "PUT" && ++uploads === 2)
      return route.abort();
    return route.continue();
  });
  await click("Submit pages");
  await expect(p.getByText(/Your draft is saved/)).toBeVisible();
  await p.reload();
  await expect(p.getByRole("textbox", { name: "Roll number or name" })).toBeVisible();
  await p.getByRole("button", { name: /^101 Student 101 LOCAL DRAFT/ }).click();
  await expect(p.getByText("Choose another student", { exact: true })).toBeVisible();
  await click("Resume upload");
  await expect(p.getByRole("button", { name: "Grade manually", exact: true })).toBeVisible();
  expect(uploads).toBe(3);
  expect(submissions).toBe(1);
  await click("Grade manually");
  await click("Map answer");
  const scan = p.getByTestId("scan-region");
  await scan.evaluate((el) => el.scrollIntoView({ block: "start" }));
  const bounds = await scan.boundingBox();
  if (!bounds) throw Error("Page image is missing");
  await p.mouse.move(bounds.x + 8, bounds.y + 16);
  await p.mouse.down();
  await p.mouse.move(bounds.x + bounds.width - 10, bounds.y + 144, {
    steps: 10,
  });
  await p.mouse.up();
  const saved = p.waitForResponse(
    (r) => r.url().endsWith("/spans") && r.request().method() === "PATCH",
  );
  await click("Save mapping");
  const answer = await (await saved).json();
  expect(answer.spans).toHaveLength(1);
  expect(answer.spans[0].norm_bbox.x).toBeCloseTo(8 / bounds.width, 2);
  expect(answer.spans[0].norm_bbox.w).toBeCloseTo(1 - 18 / bounds.width, 2);
  expect(answer.spans[0].norm_bbox.h).toBeCloseTo(128 / bounds.height, 2);
  await expect(p.getByText("Map answer", { exact: true })).toBeVisible();
  await fill("Transcript · Revision 1", "First in first out");
  await click("Save transcript");
  await expect(p.getByLabel("Transcript · Revision 2")).toBeVisible();
  await click("Full marks");
  await click("Save & next question");
  await click("Approve script");
  await click("Results");
  for (let i = 0; i < 2; i++) {
    await p.getByRole("button", { name: "ABSENT", exact: true }).nth(i).click();
    await click("Save attendance");
    await expect(p.getByText(i + 1 + " ABSENT", { exact: true })).toBeVisible();
  }
  await click("Publish results");
  await click("Confirm · Publish results");
  const csv = p.waitForEvent("download");
  await click("Export CSV");
  // Compare every released row against the approved script and the two absences.
  const released = readFileSync(await (await csv).path(), "utf8")
    .trimEnd()
    .split(/\r?\n/);
  expect(released).toEqual([
    "roll_number,student_alias,attendance_status,Q1,total_marks,max_marks,release_revision",
    "101,Student 101,PRESENT,60.0,60.0,60.0,1",
    "102,Student 102,ABSENT,,,60.0,1",
    "103,Student 103,ABSENT,,,60.0,1",
  ]);
  expect(errors).toEqual([]);
});
