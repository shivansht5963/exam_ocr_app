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
