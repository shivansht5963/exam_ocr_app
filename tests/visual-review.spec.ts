import { expect, test } from "@playwright/test";

test.use({ launchOptions: { executablePath: process.env.CHROMIUM_PATH } });
for (const width of [390, 1280]) {
  test(
    "combined answer requires visual scoring at width " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.addInitScript(() =>
        sessionStorage.setItem("folio.refresh.", "fixture"),
      );
      const pages = [1, 2].map((n) => ({
        id: "p" + n,
        page_number: n,
        access_url: "/favicon.ico",
      }));
      const answer = {
        id: "a",
        exam_question_id: "q",
        mapping_status: "MAPPED",
        question_label: "Q1",
        mark_step: "0.5",
        max_marks: "2",
        etag: 1,
        current_revision_num: 1,
        visual_review: ["review:1:crossed", "review:2:diagram=sun -> tree"],
        spans: pages.map((p) => ({
          page_id: p.id,
          norm_bbox: { x: 0, y: 0, w: 1, h: 1 },
        })),
        revisions: [{ transcript_text: "water\nlight" }],
        drafts: [],
        decisions: [],
      };
      const routes: Record<string, unknown> = {
        "/v1/auth/refresh": {
          access_token: "fixture",
          refresh_token: "fixture",
        },
        "/v1/submissions/s": {
          state: "NEEDS_REVIEW",
          pages,
          answers: [answer],
        },
        "/v1/exams/e": {
          title: "Plants",
          questions: [
            {
              id: "q",
              prompt_text: "Explain growth.",
              is_required: true,
              criteria: [{ id: "c1", description: "Inputs", max_marks: "2" }],
            },
          ],
          choice_groups: [],
        },
      };
      await page.route("**/v1/**", (route) =>
        route.fulfill({
          json: routes[new URL(route.request().url()).pathname] || {},
        }),
      );
      await page.goto(
        (process.env.WEB_URL || "http://127.0.0.1:4173") +
          "/review?id=s&exam=e",
      );
      await expect(
        page.getByText("One answer · Page 1 → Page 2"),
      ).toBeVisible();
      await expect(page.getByText(/Check the cancellation/)).toBeVisible();
      await expect(
        page.getByText("Part 2 · Possible diagram · sun -> tree"),
      ).toBeVisible();
      await expect(page.getByText("Suggest marks (AI)")).toHaveCount(0);
      await expect(
        page.getByText("Inputs", { exact: false }).first(),
      ).toBeVisible();
    },
  );
}
