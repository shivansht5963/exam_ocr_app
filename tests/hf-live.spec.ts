import { createHash } from "node:crypto";
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
test.use({
  viewport: { width: 390, height: 844 },
  launchOptions: { executablePath: process.env.CHROMIUM_PATH },
});
test("isolated HF GPU transcription, teacher decisions and exact science CSV", async ({
  page: p,
}) => {
  const sample = process.env.FOLIO_HF_SYNTHETIC_PAGE;
  test.skip(!sample, "Requires private HF and an isolated local web/API pair on port 4161.");
  expect(createHash("sha256").update(readFileSync(sample!)).digest("hex"))
    .toBe("8de94e947965b51673711b7c7844c395ec5548488b2bddc743c81685b92f463c");
  p.setDefaultTimeout(12000);
  const errors: string[] = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const click = (t: string) =>
    p.getByText(t, { exact: true }).filter({ visible: true }).last().click();
  const fill = (t: string, v: string) =>
    p.getByLabel(t, { exact: true }).last().fill(v);
  await p.goto("http://127.0.0.1:4161");
  await fill("Email address", "teacher@demo.school");
  await fill("Password", "TeacherDemo!2026");
  await click("Sign in");
  await click("Exams");
  await click("New exam");
  await fill("Exam title", "Science GPU " + Date.now());
  await fill("Total marks", "4");
  await click("Ordinary paper");
  await click("Create draft");
  for (const [prompt, key, description] of [
    ["How do plants make food?", "Photosynthesis produces glucose and oxygen.", "Glucose and oxygen identified"],
    ["Boiling and freezing points of water at sea level?", "100 and 0 degrees Celsius.", "One mark for each correct temperature"]
  ]) {
    await click("Add question");
    await fill("Question prompt", prompt);
    await fill("Maximum marks", "2");
    await click("Save question");
    await expect(p.getByLabel("Question prompt", {exact:true})).toHaveCount(0);
    await expect(p.getByText(prompt,{exact:true}).last()).toBeVisible();
    await click("Answer key");
    await fill("Reference answer", key);
    await fill("Description", description);
    await click("Save key");
    await expect(p.getByLabel("Reference answer", {exact:true})).toHaveCount(0);
    await click("Approve key");
    await expect(p.getByRole("button",{name:"Approve key", exact:true})).toHaveCount(0);
    await expect(p.getByText(key,{exact:true}).last()).toBeVisible();
  }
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
  await (await chooser).setFiles(sample!);
  await expect(p.getByText("Page 1 · LOCAL")).toBeVisible();
  await click("Submit pages");
  const start = p.waitForResponse(r => r.url().includes("/v1/ai/start?exam_id="));
  await click("Start Processing");
  expect((await start).status()).toBe(202);
  const transcript = p.getByLabel(/^Transcript · Revision/).last();
  await expect(transcript).toHaveValue(/glucose.*oxygen/is, {timeout:125000});
  await click("Full marks");
  await click("Save & next question");
  await expect(transcript).toHaveValue(/90 degrees.*0 degrees/is);
  await click("More");
  await click("More");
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
    "roll_number,student_alias,attendance_status,Q1,Q2,total_marks,max_marks,release_revision",
    "101,Student 101,PRESENT,2.0,1.0,3.0,4.0,1",
    "102,Student 102,ABSENT,,,,4.0,1",
    "103,Student 103,ABSENT,,,,4.0,1",
  ]);
  expect(errors).toEqual([]);
});
