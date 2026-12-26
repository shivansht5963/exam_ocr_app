import { expect, test, Page } from "@playwright/test";
test.use({ launchOptions: { executablePath: process.env.CHROMIUM_PATH } });
async function signIn(p: Page, admin = false) {
  await p.goto("http://127.0.0.1:4173");
  await p
    .getByLabel("Email address")
    .fill((admin ? "admin" : "teacher") + "@demo.school");
  await p
    .getByLabel("Password", { exact: true })
    .fill(admin ? "AdminDemo!2026" : "TeacherDemo!2026");
  await p.getByRole("button", { name: "Sign in" }).click();
  await expect(p.getByText("Class 10-A", { exact: true })).toBeVisible();
}
test("teacher roster preview, student consent panel and calibration PDF", async ({
  page: p,
}) => {
  await signIn(p);
  await p.getByText("Class 10-A", { exact: true }).click();
  await p.getByText("Import CSV").click();
  await p
    .getByLabel("Paste CSV")
    .fill(
      "roll_number,display_name,school_record_id\n101,Existing,TEST1\n994,New,TEST2",
    );
  await p.getByText("Preview import").click();
  await expect(p.getByText("Commit 1 valid rows")).toBeVisible();
  await p.getByText("Cancel").click();
  await p.getByText(/101.*Student/).click();
  await expect(p.getByText("Consent records")).toBeVisible();
  await p.getByText("Grid", { exact: true }).click();
  const pdf = p.waitForEvent("download");
  await p.getByText("Print blank grid").click();
  expect((await pdf).suggestedFilename()).toBe("grid.pdf");
});
test("school admin can browse audit history", async ({ page: p }) => {
  await signIn(p, true);
  await p.getByRole("tab", { name: "Account" }).click();
  await p.getByText("Administration").click();
  await p.getByText("Audit", { exact: true }).click();
  await expect(p.getByText(/LOGIN/).first()).toBeVisible();
});
test("create a question bank from an uploaded scan and queue analysis", async ({
  page: p,
}) => {
  await signIn(p);
  await p.getByRole("tab", { name: "Exams" }).click();
  await p.getByText("Question banks", { exact: true }).click();
  await p.getByLabel("Bank title").fill("Structures " + Date.now());
  await p
    .getByText("Computer Science", { exact: true })
    .filter({ visible: true })
    .click();
  const chooser = p.waitForEvent("filechooser");
  await p.getByText("Attach PDF or image").click();
  await (await chooser).setFiles("tests/answer.jpg");
  await expect(p.getByText("1 files ready")).toBeVisible();
  await p.getByText("Create bank", { exact: true }).last().click();
  await p.getByText("Analyze files").click();
  await expect(
    p.getByText(/^(PROCESSING|REVIEW)$/).filter({ visible: true }),
  ).toBeVisible();
});

test("teacher pastes, reviews, searches and imports every bank question", async ({
  page: p,
}) => {
  await p.setViewportSize({ width: 390, height: 844 });
  await signIn(p);
  const click = (text: string) =>
    p.getByText(text, { exact: true }).filter({ visible: true }).last().click();
  const fill = (label: string, text: string) =>
    p.getByLabel(label, { exact: true }).last().fill(text);
  const title = "Question set " + Date.now();
  const questions = [
    "Define a queue.",
    "Explain stack operations.",
    "Draw a binary tree.",
  ];
  await p.getByRole("tab", { name: "Exams" }).click();
  await click("Question banks");
  await fill("Bank title", title);
  await click("Computer Science");
  await click("Type or paste");
  await fill("Questions", questions.join("\n"));
  await click("Create bank");
  await fill("Q2 max marks", "4");
  await fill("Q3 topic", "Trees");
  await click("Save question bank");
  await fill("Search questions or topics", "Trees");
  await expect(p.getByText(questions[2], { exact: true })).toBeVisible();
  await expect(p.getByText(questions[0], { exact: true })).toHaveCount(0);
  await p.getByLabel("Back", { exact: true }).last().click();
  await click("New exam");
  await fill("Exam title", title + " paper");
  await fill("Total marks", "8");
  await click("Create draft");
  await click("Import from bank");
  await fill("Search banks", title);
  await click(title);
  await click("Select all questions");
  const response = p.waitForResponse((r) =>
    r.url().endsWith("/import-questions"),
  );
  await click("Import 3 questions");
  const data = await (await response).json();
  expect(data.exam_total_marks).toBe("8.0");
  expect(data.questions.map((q: any) => q.prompt_text)).toEqual(questions);
  for (const prompt of questions)
    await expect(
      p.getByText(prompt, { exact: true }).filter({ visible: true }),
    ).toBeVisible();
});

test("published Folio PDF returns five questions and their marks without a GPU", async ({
  page: p,
}) => {
  const sample = process.env.FOLIO_PDF_FIXTURE;
  test.skip(
    !sample,
    "Provide a sample Folio Data Structures booklet and enable LOCAL_BANK_PDF.",
  );
  await p.setViewportSize({ width: 390, height: 844 });
  await signIn(p);
  const click = (s: string) =>
    p.getByText(s, { exact: true }).filter({ visible: true }).last().click();
  const title = "Past paper " + Date.now();
  await p.getByRole("tab", { name: "Exams" }).click();
  await click("Question banks");
  await p.getByLabel("Bank title").fill(title);
  await click("Computer Science");
  const chooser = p.waitForEvent("filechooser");
  await click("Attach PDF or image");
  await (await chooser).setFiles(sample!);
  await expect(p.getByText("1 files ready")).toBeVisible({ timeout: 16000 });
  await click("Create bank");
  const result = p.waitForResponse((r) => r.url().endsWith("/analyze"));
  await click("Analyze files");
  const analyzed = await (await result).json();
  expect(analyzed.status).toEqual("REVIEW");
  expect(analyzed.job_ids).toEqual([]);
  await expect(p.getByText("5 questions", { exact: true })).toBeVisible();
  const save = p.waitForResponse((r) => r.url().endsWith("/save"));
  await click("Save question bank");
  const response = await (await save).json();
  expect(response.saved_question_count).toEqual(5);
  expect(response.questions.map((q: any) => Number(q.max_marks))).toEqual([
    2, 2, 3, 4, 4,
  ]);
  expect(response.questions.map((q: any) => q.label)).toEqual([
    "Q1",
    "Q2",
    "Q3",
    "Q4",
    "Q5",
  ]);
  expect(response.questions[4].prompt_text).toContain("handle an empty list.");
  await p.getByLabel("Back", { exact: true }).last().click();
  await click("New exam");
  await p.getByLabel("Exam title").fill(title + " retest");
  await p.getByLabel("Total marks").fill("15");
  await click("Create draft");
  await click("Import from bank");
  await click(title);
  await click("Select all questions");
  const imported = p.waitForResponse((r) =>
    r.url().endsWith("/import-questions"),
  );
  await click("Import 5 questions");
  const data = await (await imported).json();
  expect(data.imported_count).toEqual(5);
  expect(data.exam_total_marks).toEqual("15.0");
});
