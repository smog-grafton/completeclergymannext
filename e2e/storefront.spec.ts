import { expect, test } from "@playwright/test";

// Run against the standard Laravel sample catalogue or set a paid, readable book slug.
const book = process.env.STOREFRONT_BOOK;
test.describe("book purchases", () => {
  test.skip(
    !book,
    "Set STOREFRONT_BOOK to a published paid book slug on the test API",
  );
  const checkout = "/checkout?book=" + encodeURIComponent(book ?? "");
  test.use({ viewport: { width: 390, height: 844 } });
  test.beforeEach(async ({ page }) => {
    // Deny all real checkout and verification calls during storefront tests.
    await page.route("**/api/v1/payments/**", (route) => route.abort());
  });
  test("guest sign-in and registration preserve the selected book", async ({
    page,
  }) => {
    await page.goto(checkout);
    await expect(page.locator("#payment-phone")).toHaveCount(0);
    await page.getByRole("link", { name: "Sign in to continue" }).click();
    await expect(page).toHaveURL(/\/login\?next=/);
    await page.getByRole("link", { name: "Create an account" }).last().click();
    await expect(page).toHaveURL(/\/register\?next=/);
    expect(new URL(page.url()).searchParams.get("next")).toBe(checkout);
  });
  test("an entitled reader skips payment", async ({ page }) => {
    await page.route("**/api/v1/books/*/access", (route) =>
      route.fulfill({
        headers: { "Access-Control-Allow-Origin": "*" },
        json: {
          data: {
            canAccess: true,
            accessType: "purchase",
            reader: { available: true, modes: ["pdf"] },
          },
        },
      }),
    );
    await page.goto(checkout);
    await expect(page.getByRole("link", { name: "Open book" })).toHaveAttribute(
      "href",
      "/books/" + book + "/read",
    );
    await expect(page.getByRole("button", { name: /^Pay / })).toHaveCount(0);
  });
  test("a verified response links to the book and the library", async ({
    page,
  }) => {
    await page.addInitScript(() =>
      localStorage.setItem("cc_access_token", "reader-fixture"),
    );
    const headers = {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "*",
      "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    };
    await page.route("**/api/v1/auth/me", (route) =>
      route.fulfill({
        headers,
        json: { data: { user: { id: 1, status: "active", name: "Reader" } } },
      }),
    );
    await page.route("**/api/v1/books/*/access", (route) =>
      route.fulfill({
        headers,
        json: {
          data: {
            canAccess: false,
            accessType: "purchase",
            reader: { available: true, modes: ["pdf"] },
          },
        },
      }),
    );
    await page.route("**/api/v1/payments/methods?*", (route) =>
      route.fulfill({
        headers,
        json: {
          data: {
            gateways: [
              {
                code: "iotec",
                name: "Mobile Money",
                methods: ["mobile_money"],
              },
            ],
          },
        },
      }),
    );
    let requests = 0;
    await page.route("**/api/v1/payments/checkout", (route) => {
      if (route.request().method() === "POST") {
        requests++;
        expect(route.request().postDataJSON()).toMatchObject({
          kind: "book",
          slug: book,
        });
        expect(route.request().headers()["idempotency-key"]).toBeTruthy();
      }
      return route.fulfill({
        headers,
        json: {
          data: { status: "paid", reference: "demo", provider: "iotec" },
        },
      });
    });
    await page.goto(checkout);
    await page.locator("#payment-phone").fill("0700000000");
    await page.getByRole("button", { name: /^pay /i }).click();
    await expect(page.getByText("Payment confirmed")).toBeVisible();
    await expect(page.getByRole("link", { name: "Open book" })).toHaveAttribute(
      "href",
      "/books/" + book,
    );
    await expect(page.locator("main a[href='/account/library']")).toBeVisible();
    expect(requests).toBe(1);
  });
});
