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
  await p
    .getByText(/101.*Student/)
    .last()
    .click();
  const chooser = p.waitForEvent("filechooser");
  await click("Choose page");
  await (await chooser).setFiles("tests/answer.jpg");
  await click("Submit pages");
  await click("Grade manually");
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
  expect(readFileSync(await (await csv).path(), "utf8")).toContain("101");
  expect(errors).toEqual([]);
});
