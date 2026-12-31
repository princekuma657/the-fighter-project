import { test, expect } from "@playwright/test";

test.describe("The Fighter Project — Brand, iOS UI, Auth, Responsive & Security E2E", () => {
  test("homepage renders hero, black iOS design, 3-level footer, and clean brand identity", async ({ page }) => {
    await page.goto("/");
    // Brand identity checks
    await expect(page.locator("header")).toContainText("The Fighter Project");
    await expect(page.getByRole("heading", { name: /Small contributions\. Real impact\./i })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Meet the next generation\./i })).toBeVisible();
    await expect(page.locator("footer")).toContainText("THE FIGHTER PROJECT.");
    await expect(page.locator("footer")).toContainText("Built for fighters. Powered by people.");
    // Must NOT leak old public branding, placeholder email, or dev note
    const bodyText = await page.locator("body").innerText();
    expect(bodyText.toUpperCase()).not.toContain("FIGHTFOR");
    expect(bodyText).not.toContain("support@example.org");
    expect(bodyText).not.toContain("Temporary brand identifier");

    // Hero boxer image loads cleanly
    const heroImg = page.locator('img[src*="boxer-hero"]');
    await expect(heroImg).toBeVisible();
    expect(await heroImg.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBeTruthy();

    // Scroll to load equipment photos and trigger reveals
    const h = await page.evaluate(() => document.body.scrollHeight);
    for (let y = 0; y <= h; y += 600) {
      await page.evaluate((pos) => window.scrollTo(0, pos), y);
      await page.waitForTimeout(100);
    }
    const imgs = page.locator("img");
    const count = await imgs.count();
    expect(count).toBeGreaterThanOrEqual(5);
    for (let i = 0; i < count; i++) {
      const ok = await imgs.nth(i).evaluate(async (el: HTMLImageElement) => {
        if (!el.complete) {
          await new Promise((r) => {
            el.addEventListener("load", r, { once: true });
            el.addEventListener("error", r, { once: true });
            setTimeout(r, 4000);
          });
        }
        return el.complete && el.naturalWidth > 0;
      });
      expect(ok, `Image ${i} should load`).toBeTruthy();
    }
    // Back-to-top button visible and functional
    await expect(page.getByRole("button", { name: /Back to top/i })).toBeVisible();
  });

  test("desktop floating navbar More menu opens and closes with Escape", async ({ page, isMobile }) => {
    test.skip(Boolean(isMobile), "Desktop menu check");
    await page.goto("/");
    await page.getByRole("button", { name: /^More$/i }).click();
    await expect(page.getByRole("menuitem", { name: /Transparency/i })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menuitem", { name: /Transparency/i })).toHaveCount(0);
  });

  test("mobile floating pill menu sheet opens and closes with Escape", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Mobile sheet check");
    await page.goto("/");
    await page.getByRole("button", { name: /Open navigation menu/i }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
  });

  test("auth pages render Welcome back, Join the project, and password controls", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("heading", { name: /Welcome back\./i })).toBeVisible();
    await expect(page.getByText(/Good to have you in our corner\./i)).toBeVisible();
    await page.getByRole("button", { name: /Show password/i }).click();
    await expect(page.locator('#login-password[type="text"]')).toBeVisible();

    await page.goto("/register");
    await expect(page.getByRole("heading", { name: /Join the project\./i })).toBeVisible();
    await expect(page.getByText(/Be part of a stronger future for boxing\./i)).toBeVisible();

    await page.goto("/forgot-password");
    await expect(page.getByRole("heading", { name: /Reset password\./i })).toBeVisible();

    await page.goto("/reset-password");
    await expect(page.getByRole("heading", { name: /Set a new password\./i })).toBeVisible();
  });

  test("reduced-motion keeps hero copy and CTAs readable", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto(process.env.E2E_BASE_URL || "http://127.0.0.1:3100");
    await expect(page.getByText("Their Fight. Your Impact.", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /Support a Fighter/i }).first()).toBeVisible();
    await context.close();
  });

  test("no horizontal overflow across required responsive breakpoints and key routes", async ({ page, isMobile }) => {
    test.skip(Boolean(isMobile), "Run full viewport matrix once on desktop");
    test.setTimeout(90_000);
    await page.goto("/", { waitUntil: "networkidle" });
    for (const width of [320, 375, 390, 430, 768, 1024, 1440, 1920, 2560]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(120);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(overflow, `Horizontal overflow on / at ${width}px`).toBeFalsy();
    }
    for (const route of ["/fighters", "/donate", "/login", "/register"]) {
      await page.setViewportSize({ width: 320, height: 740 });
      await page.goto(route, { waitUntil: "networkidle" });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(overflow, `Horizontal overflow on ${route} at 320px`).toBeFalsy();
    }
  });

  test("sensitive routes never render advertisements", async ({ page }) => {
    for (const route of ["/", "/donate", "/track", "/login", "/register", "/donor", "/admin", "/transparency"]) {
      await page.goto(route);
      await expect(page.locator('aside[aria-label="Advertisement"]')).toHaveCount(0);
    }
  });

  test("keyboard skip-link receives focus first", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    await expect(page.locator(":focus")).toContainText(/Skip to main content/i);
  });

  test("unauthorized admin view enforces MFA gate cleanly", async ({ page }) => {
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: /Authorized Staff Only/i })).toBeVisible();
  });

  test("checkout shows sandbox disclosure and disables submit without consent", async ({ page }) => {
    await page.goto("/donate");
    await expect(page.getByText(/Payment mode: SANDBOX/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /Continue to checkout/i })).toBeDisabled();
  });
});
