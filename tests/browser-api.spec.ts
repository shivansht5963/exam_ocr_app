import { expect, test } from "@playwright/test";

test.use({ launchOptions: { executablePath: process.env.CHROMIUM_PATH } });

test("PWA and API boundaries through the deployed web proxy", async ({
  page,
}) => {
  await page.goto(process.env.WEB_URL || "http://127.0.0.1:4173");
  await expect(page.getByLabel("Email address")).toBeVisible();
  const result = await page.evaluate(async () => {
    const manifest = await (
      await fetch(
        document.querySelector<HTMLLinkElement>('link[rel="manifest"]')!.href,
      )
    ).json();
    await navigator.serviceWorker.ready;
    const spec = await (await fetch("/openapi.json")).json();
    const failed: string[] = [];
    let checked = 0;
    for (const [path, operations] of Object.entries(spec.paths)) {
      for (const [verb, op] of Object.entries(
        operations as Record<string, any>,
      )) {
        const method = verb.toUpperCase();
        const url = path.replace(
          /\{[^}]+\}/g,
          "00000000-0000-0000-0000-000000000001",
        );
        const response = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: method === "GET" ? undefined : "{}",
        });
        const accepted = op.security?.length
          ? [401, 403]
          : path.endsWith("/health")
            ? [200]
            : path.includes("/storage/")
              ? [403, 401]
              : [422];
        if (
          !accepted.includes(response.status) ||
          !response.headers.has("x-request-id")
        )
          failed.push(method + " " + path + " " + response.status);
        checked++;
      }
    }
    return {
      checked,
      failed,
      display: manifest.display,
      start: !!spec.paths["/v1/ai/start"],
    };
  });
  console.log("Browser API operations checked", result.checked);
  expect(result.failed).toEqual([]);
  expect(result.display).toBe("standalone");
  expect(result.start).toBe(true);
});
