import { expect, test, Page } from "@playwright/test";

test.use({
  viewport: { width: 390, height: 844 },
  launchOptions: { executablePath: process.env.CHROMIUM_PATH },
});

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

test("EXT-01..EXT-08 live backend-frontend connectivity for teacher screens & CORS", async ({
  page: p,
}) => {
  const pageErrors: string[] = [];
  const badResponses: string[] = [];
  p.on("pageerror", (e) => pageErrors.push(e.message));
  p.on("response", (r) => {
    if (r.url().includes("/v1/") && (r.status() === 404 || r.status() === 405 || r.status() >= 500)) {
      badResponses.push(`${r.status()} ${r.request().method()} ${r.url()}`);
    }
  });

  const click = (t: string) =>
    p.getByText(t, { exact: true }).filter({ visible: true }).last().click();
  const fill = (t: string, v: string) =>
    p.getByLabel(t, { exact: true }).last().fill(v);

  await signIn(p);

  // EXT-08: Verify direct browser CORS request from :4173 to :8000 (both localhost & LAN IP)
  const corsCheck = await p.evaluate(async (origin) => {
    const r = await fetch(origin + "/v1/health");
    return { status: r.status, body: await r.json() };
  }, process.env.TEST_API_ORIGIN || "http://127.0.0.1:8000");
  expect(corsCheck.status).toBe(200);
  expect(corsCheck.body.cloud_ai_enabled).toBe(process.env.CLOUD_AI_ENABLED === "true");
  expect(corsCheck.body.flags.question_banks).toBe(true);
  expect(corsCheck.body.flags.handwriting_profiles).toBe(true);

  // EXT-02: Global Inbox (/v1/inbox) loads cleanly without 404
  const inboxReq = p.waitForResponse(
    (r) => r.url().endsWith("/v1/inbox") && r.request().method() === "GET",
  );
  await p.getByRole("tab", { name: "Inbox" }).click();
  expect((await inboxReq).status()).toBe(200);
  await expect(p.getByText("Choose a paper to open its inbox.")).not.toBeVisible();

  // EXT-03: Question Banks list (GET /v1/question-banks) loads cleanly without fallback banner
  await p.getByRole("tab", { name: "Exams" }).click();
  const qbReq = p.waitForResponse(
    (r) => r.url().endsWith("/v1/question-banks") && r.request().method() === "GET",
  );
  await click("Question banks");
  expect((await qbReq).status()).toBe(200);
  await expect(p.getByText("Bank list unavailable. Open a bank by ID.")).not.toBeVisible();

  // EXT-06: Draft Exam question DELETE (/v1/exams/{id}/questions/{eq_id})
  await p.getByRole("tab", { name: "Exams" }).click();
  await click("New exam");
  await fill("Exam title", "EXT06 Delete Check " + Date.now());
  await fill("Total marks", "10");
  await click("Ordinary paper");
  await click("Create draft");
  await click("Add question");
  const promptText = "Temporary EXT06 question " + Date.now();
  await fill("Question prompt", promptText);
  await fill("Maximum marks", "10");
  await click("Save question");
  await expect(p.getByText(promptText)).toBeVisible();

  const delReq = p.waitForResponse(
    (r) => r.url().includes("/questions/") && r.request().method() === "DELETE",
  );
  await click("Delete");
  await click("Confirm · Delete");
  expect((await delReq).status()).toBe(200);
  await expect(p.getByText(promptText)).not.toBeVisible();

  // EXT-04: Student Writing Samples history (GET /v1/students/{id}/writing-samples)
  await p.getByRole("tab", { name: "Classes" }).click();
  await click("Class 10-A");
  await p.getByText(/101.*Student/).filter({ visible: true }).first().click();
  const wsReq = p.waitForResponse(
    (r) => r.url().includes("/writing-samples") && r.request().method() === "GET",
  );
  await click("Writing");
  expect((await wsReq).status()).toBe(200);
  await expect(
    p.getByText("Writing history unavailable on this server."),
  ).not.toBeVisible();

  expect(badResponses).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("EXT-07 admin teacher directory loads cleanly without fallback banner", async ({
  page: p,
}) => {
  const pageErrors: string[] = [];
  const badResponses: string[] = [];
  p.on("pageerror", (e) => pageErrors.push(e.message));
  p.on("response", (r) => {
    if (r.url().includes("/v1/") && (r.status() === 404 || r.status() === 405 || r.status() >= 500)) {
      badResponses.push(`${r.status()} ${r.request().method()} ${r.url()}`);
    }
  });

  await signIn(p, true);
  await p.getByRole("tab", { name: "Account" }).click();
  const dirReq = p.waitForResponse(
    (r) => r.url().endsWith("/v1/admin/teachers") && r.request().method() === "GET",
  );
  await p.getByText("Administration").click();
  expect((await dirReq).status()).toBe(200);
  await expect(
    p.getByText("Directory unavailable. Use the teacher ID."),
  ).not.toBeVisible();
  await expect(p.getByText(/teacher@demo\.school/).first()).toBeVisible();

  expect(badResponses).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test("one tap starts a whole batch and reports the Kaggle queue", async ({page}) => {
  let starts = 0;
  let phase = "ready";
  await page.route("**/v1/health", route => route.fulfill({
    json: {status: "ok", flags: {kaggle_launch_configured: true}},
  }));
  await page.route("**/v1/ai/status", route => route.fulfill({
    json: {queue_depth: 2, workers_online: phase === "processing" ? 1 : 0,
           launch_state: phase, cloud_ai_enabled: false},
  }));
  await page.route("**/v1/ai/start", route => {
    starts++;
    phase = "queued";
    return route.fulfill({status: 202, json: {message: "Accepted"}});
  });
  await signIn(page);
  await page.getByRole("tab", {name: "Inbox"}).click();
  const start = page.getByText("Start Processing", {exact: true});
  await start.click();
  await expect(page.getByText("Waiting for a Kaggle GPU")).toBeVisible();
  await expect(start).toHaveCount(0);
  phase = "processing";
  await expect(page.getByText("Processing scripts", {exact: true})).toBeVisible({timeout: 18000});
  expect(starts).toBe(1);
});

test("Review can start a queued script and follow it through a queued GPU and resume", async ({page}) => {
  let starts = 0;
  let phase = "ready";
  const script = {id: "one", exam_id: "science", state: "PROCESSING", student_display_name: "River",
    roll_number: "101", attempt_number: 1, pages: [], answers: []};
  await page.route("**/v1/health", route => route.fulfill({
    json: {status: "ok", flags: {kaggle_launch_configured: true}},
  }));
  await page.route("**/v1/inbox", route => route.fulfill({json: {items: [script]}}));
  await page.route("**/v1/exams/science", route => route.fulfill({
    json: {title: "Science", questions: [], choice_groups: []},
  }));
  await page.route("**/v1/submissions/one", route => route.fulfill({json: script}));
  await page.route("**/v1/ai/status", route => route.fulfill({
    json: {queue_depth: 1, workers_online: phase === "processing" ? 1 : 0, launch_state: phase},
  }));
  await page.route("**/v1/ai/start", async route => {
    starts++;
    phase = "queued";
    await route.fulfill({status: 202, json: {message: "Accepted"}});
  });
  await signIn(page);
  await page.getByRole("tab", {name: "Inbox"}).click();
  await page.getByText(/Roll 101.*River/).last().click();
  await expect(page.getByText("Review script")).toBeVisible();
  const start = page.getByText("Start Processing", {exact: true}).last();
  await start.click();
  await expect(page.getByText("Waiting for a Kaggle GPU").last()).toBeVisible();
  phase = "connecting";
  await page.reload();
  await expect(page.getByText("Kaggle is starting the worker")).toBeVisible();
  await expect(start).toHaveCount(0);
  phase = "processing";
  await expect(page.getByText("Processing scripts")).toBeVisible({timeout: 18000});
  expect(starts).toBe(1);
});

test("HF pilot requires an exam and shows the paused queue without automatic fallback", async ({page}) => {
  let starts = 0;
  const id = "12345678-90ab-4cde-a123-456789012345";
  await page.route("**/v1/ai/status", r => r.fulfill({json:{
    ocr_provider:"huggingface", queue_depth:1, workers_online:0, kaggle_fallback:true,
    launch_state:starts ? "quota" : "ready", launch_message:starts ? "Quota exhausted. Pages saved." : null
  }}));
  await page.route("**/v1/ai/start**", r => {
    expect(new URL(r.request().url()).search).toBe("?exam_id="+id);
    starts++;
    return r.fulfill({status:202,json:{message:"Accepted"}});
  });
  await page.route("**/v1/inbox", r=>r.fulfill({json:{items:[{id:"one",exam_id:id,state:"PROCESSING",
    student_display_name:"River",roll_number:"101",attempt_number:1}]}}));
  await page.route("**/v1/submissions/one", r=>r.fulfill({json:{id:"one",exam_id:id,pages:[],answers:[],state:"PROCESSING"}}));
  await page.route("**/v1/exams/"+id, r=>r.fulfill({json:{title:"Pilot", questions:[],choice_groups:[]}}));
  await signIn(page);
  await page.getByRole("tab",{name:"Inbox"}).click();
  await expect(page.getByText(/Open a script to start/)).toBeVisible();
  await expect(page.getByText("Start Processing",{exact:true})).toHaveCount(0);
  await page.getByText(/Roll 101.*River/).last().click();
  await page.getByText("Start Processing",{exact:true}).last().click();
  await expect(page.getByText("Use Kaggle for this exam").last()).toBeVisible();
  expect(starts).toBe(1);
});
