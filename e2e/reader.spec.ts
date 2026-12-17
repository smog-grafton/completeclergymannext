import { expect, test, type Page } from "@playwright/test";
import path from "node:path";

// Real, synthetic publications. No login, production bucket, or database mutations.
const route = "/books/reader-check/read";
const contents = Array.from({ length: 10 }, (_, i) => ({
  title: "Letter " + (i + 1),
  href: "OPS/sec" + (i + 1) + ".xhtml",
}));
async function publication(page: Page, failOnce = false) {
  await page.route("**/api/v1/books/reader-check/reader", async (request) => {
    const headers = {
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "no-store",
    };
    if (failOnce) {
      failOnce = false;
      await request.fulfill({
        status: 503,
        headers,
        json: { message: "Try again" },
      });
      return;
    }
    const origin = new URL(page.url()).origin;
    await request.fulfill({
      headers,
      json: {
        data: {
          book: { id: 1, title: "The Open Parish" },
          capabilities: {
            modes: ["flipbook", "pdf", "epub"],
            preferred: "auto",
          },
          editions: {
            pdf: {
              url: origin + "/fixture/typical.pdf",
              revision: "pdf-test",
              pageCount: 110,
              cover: true,
            },
            epub: {
              url: origin + "/fixture/letters.epub",
              revision: "epub-test",
              layout: "reflowable",
              spine: contents,
              toc: contents,
            },
          },
          chapters: [
            {
              id: 1,
              number: 1,
              title: "A quiet morning",
              startPage: 2,
              epubHref: contents[1].href,
            },
          ],
        },
      },
    });
  });
  for (const name of ["typical.pdf", "letters.epub"]) {
    await page.route("**/fixture/" + name, (r) =>
      r.fulfill({ path: path.resolve("e2e", "fixtures", name) }),
    );
  }
}
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true }).first();
const position = (p: Page) => p.getByLabel("Reading position", { exact: true });
async function action(p: Page, name: string) {
  await p.keyboard.press("Escape");
  await button(p, name).click();
}
test("cover, opening spread, shared PDF location and guest resume", async ({
  page,
}) => {
  await publication(page);
  await page.goto(route);
  await expect(page.locator("main[data-reading]")).toHaveCount(1);
  await expect(page.locator("header,footer")).toHaveCount(0);
  await expect(page.locator('[data-busy="false"] .opf-book')).toBeVisible();
  await expect(position(page)).toHaveValue("1");
  await action(page, "Next page");
  await expect(position(page)).toHaveValue("2");
  await expect(page.locator('[data-open="true"]')).toBeVisible();
  await action(page, "Reading settings");
  await button(page, "PDF").click();
  await expect(page.locator('[data-page="2"] canvas')).toBeVisible();
  await expect(position(page)).toHaveValue("2");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(
            localStorage.getItem("cc-reader:/books/reader-check") || "{}",
          ).pdf?.mode,
      ),
    )
    .toBe("pdf");
  await page.goto(route);
  await expect(
    page.locator('[data-mode="pdf"] [data-page="2"] canvas'),
  ).toBeVisible();
});
test("dark surround keeps a white page, dark ink and searchable text", async ({
  page,
}) => {
  await publication(page);
  await page.goto(route + "?format=pdf&page=3");
  await expect(page.locator('[data-page="3"] canvas')).toBeVisible();
  await action(page, "Reading settings");
  await button(page, "Dark").click();
  await button(page, "Close panel").click();
  await expect(page.locator('[data-backdrop="dark"]')).toHaveCount(1);
  await expect
    .poll(() =>
      page.locator('[data-page="3"] canvas').evaluate((el) => {
        const c = el as HTMLCanvasElement;
        const { data } = c
          .getContext("2d")!
          .getImageData(0, 0, c.width, c.height);
        let white = 0,
          ink = 0;
        for (let i = 0; i < data.length; i += 16) {
          if (data[i + 3] !== 255) continue;
          if (data[i] > 235 && data[i + 1] > 235 && data[i + 2] > 235) white++;
          if (data[i] < 95 && data[i + 1] < 95 && data[i + 2] < 95) ink++;
        }
        return (
          ink > 250 && white > ink * 3 && getComputedStyle(c).filter === "none"
        );
      }),
    )
    .toBeTruthy();
  await action(page, "Search book");
  await page.getByRole("searchbox").fill("hidden cedar");
  await page.getByText("Page 3", { exact: true }).first().click();
  await expect(page.locator("[data-match=true]").first()).toBeVisible();
});
test("a failed manifest can be retried in place", async ({ page }) => {
  await publication(page, true);
  await page.goto(route + "?format=pdf");
  await expect(page.getByRole("alert")).toBeVisible();
  await button(page, "Retry").click();
  await expect(page.locator("[data-page] canvas").first()).toBeVisible();
});
for (const width of [320, 390, 430]) {
  test(
    "phone " + width + " reflows EPUB and preserves fixed PDF proportions",
    async ({ page }) => {
      await page.setViewportSize({ width, height: 820 });
      await publication(page);
      await page.goto(route);
      const frame = page
        .frameLocator('iframe[title="EPUB reading page"]')
        .first();
      await expect(frame.getByText("Letter 1", { exact: true })).toBeVisible();
      await action(page, "Reading settings");
      await button(page, "Sepia").click();
      await page.getByRole("slider", { name: "Text size" }).fill("23");
      await button(page, "Close panel").click();
      await expect(frame.locator("p").first()).toHaveCSS("font-size", "23px");
      await action(page, "Contents");
      await page
        .locator("dialog button")
        .filter({ hasText: "Letter 7" })
        .first()
        .click();
      await expect(position(page)).toHaveValue("7");
      await action(page, "Reading settings");
      await button(page, "PDF").click();
      const canvas = page.locator("[data-page] canvas").first();
      await expect(canvas).toBeVisible();
      await expect
        .poll(() =>
          canvas.evaluate((c) =>
            Math.abs(c.clientWidth / c.clientHeight - 2 / 3),
          ),
        )
        .toBeLessThan(0.005);
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      await action(page, "Reading settings");
      await button(page, "EPUB").click();
      await expect(position(page)).toHaveValue("7");
    },
  );
}

test("scrolling EPUB restores the selected section instead of its neighbour", async ({
  page,
}) => {
  await publication(page);
  await page.goto(route + "?format=epub");
  await expect(position(page)).toHaveValue("1");
  await action(page, "Reading settings");
  await button(page, "Scroll").click();
  await button(page, "Close panel").click();
  await action(page, "Contents");
  await page
    .locator("dialog button")
    .filter({ hasText: "Letter 7" })
    .first()
    .click();
  await expect(position(page)).toHaveValue("7");
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          JSON.parse(
            localStorage.getItem("cc-reader:/books/reader-check") || "{}",
          ).epub?.location?.href,
      ),
    )
    .toBe("OPS/sec7.xhtml");
  await page.reload();
  await expect(position(page)).toHaveValue("7");
  const heading = page
    .frameLocator('iframe[title="EPUB reading page"]')
    .first()
    .getByText("Letter 7", { exact: true });
  await expect(heading).toBeInViewport();
});

test.describe("touch", () => {
  test.use({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 320, height: 820 },
  });
  test("a deliberate slow swipe turns just one page", async ({
    page,
    browserName,
  }) => {
    test.skip(
      browserName !== "chromium",
      "Touch events use Chromium's DevTools protocol",
    );
    await publication(page);
    await page.goto(route + "?format=flipbook&page=2");
    await expect(page.locator('[data-busy="false"] .opf-book')).toBeVisible();
    const session = await page.context().newCDPSession(page);
    for (let i = 0; i <= 8; i++) {
      await session.send("Input.dispatchTouchEvent", {
        type: i === 0 ? "touchStart" : "touchMove",
        touchPoints: [{ x: 282 - i * 30, y: 420 }],
      });
      // Intentionally exceed the engine's quick-swipe interval.
      await page.waitForTimeout(48);
    }
    await session.send("Input.dispatchTouchEvent", {
      type: "touchEnd",
      touchPoints: [],
    });
    await expect(position(page)).toHaveValue("3");
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            JSON.parse(
              localStorage.getItem("cc-reader:/books/reader-check") || "{}",
            ).pdf?.location?.page,
        ),
      )
      .toBe(3);
  });
});
