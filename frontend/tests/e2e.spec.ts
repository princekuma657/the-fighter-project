import { test, expect } from "@playwright/test";

test.describe("The Fighter Project — Signature Motion, Mobile Menu, Auth, Responsive & Security E2E", () => {
  test("homepage renders hero, pinned story, clean wordmark footer, zero FIGHTFOR, and zero console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.locator("header")).toContainText("The Fighter Project");
    await expect(page.getByRole("heading", { name: /Small contributions\. Real impact\./i })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Meet the next generation\./i })).toBeVisible();
    await expect(page.locator("footer")).toContainText("THE FIGHTER PROJECT.");
    await expect(page.locator("footer")).toContainText("Built for fighters. Powered by people.");

    // Must NOT leak old FIGHTFOR branding, placeholder email, or dev note
    const bodyText = await page.locator("body").innerText();
    expect(bodyText.toUpperCase()).not.toContain("FIGHTFOR");
    expect(bodyText).not.toContain("support@example.org");
    expect(bodyText).not.toContain("Temporary brand identifier");

    // Hero boxer image loads sharply
    const heroImg = page.locator('img[src*="boxer-hero"]');
    await expect(heroImg).toBeVisible();
    expect(await heroImg.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBeTruthy();

    // Footer oversized wordmark must NOT be DONATION/DONATIONS
    const footerWordmark = await page.locator("footer .font-poster").innerText();
    expect(footerWordmark.trim()).toBe("THE FIGHTER PROJECT.");
    expect(footerWordmark.toUpperCase()).not.toContain("DONATION");
    expect(bodyText.toUpperCase()).not.toMatch(/\bDONATIONS?\b/);

    // Spotlight interactive image loads cleanly (wait for lazy load on mobile)
    const spotlightImg = page.locator('img[src*="spotlight-gloves"]').first();
    await spotlightImg.scrollIntoViewIfNeeded();
    await expect(spotlightImg).toBeVisible();
    const spotlightLoaded = await spotlightImg.evaluate(async (el: HTMLImageElement) => {
      if (!el.complete) {
        await new Promise((r) => {
          el.addEventListener("load", r, { once: true });
          el.addEventListener("error", r, { once: true });
          setTimeout(r, 4000);
        });
      }
      return el.complete && el.naturalWidth > 0;
    });
    expect(spotlightLoaded).toBeTruthy();

    // Scroll forward to footer and back to top cleanly
    const h = await page.evaluate(() => document.body.scrollHeight);
    for (let y = 0; y <= h; y += 700) {
      await page.evaluate((pos) => window.scrollTo(0, pos), y);
      await page.waitForTimeout(60);
    }
    const imgs = page.locator("img");
    const count = await imgs.count();
    expect(count).toBeGreaterThanOrEqual(5);
    let loadedVisible = 0;
    for (let i = 0; i < count; i++) {
      const result = await imgs.nth(i).evaluate(async (el: HTMLImageElement) => {
        const style = getComputedStyle(el);
        const hiddenByAncestor = Boolean(el.closest('[style*="display: none"], .hidden')) || style.display === "none" || el.offsetParent === null;
        if (hiddenByAncestor) return { skip: true, ok: true };
        if (!el.complete) {
          await new Promise((r) => {
            el.addEventListener("load", r, { once: true });
            el.addEventListener("error", r, { once: true });
            setTimeout(r, 4000);
          });
        }
        return { skip: false, ok: el.complete && el.naturalWidth > 0 };
      });
      if (!result.skip) {
        loadedVisible += 1;
        expect(result.ok, `Visible image ${i} should load`).toBeTruthy();
      }
    }
    expect(loadedVisible).toBeGreaterThanOrEqual(5);

    // Reverse scroll back to top
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(150);
    await expect(page.getByRole("button", { name: /Back to top/i })).toBeAttached();
    expect(errors, `Unexpected runtime errors: ${errors.join(" | ")}`).toHaveLength(0);
  });

  test("desktop floating navbar More menu is truly positioned absolutely and closes on Escape", async ({ page, isMobile }) => {
    test.skip(Boolean(isMobile), "Desktop menu check");
    await page.goto("/", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /^More$/i }).click();
    const menu = page.locator("#desktop-more-menu");
    await expect(menu).toBeVisible();
    const metrics = await menu.evaluate((el) => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return { position: cs.position, top: r.top, bottom: r.bottom, vh: window.innerHeight };
    });
    expect(metrics.position).toBe("absolute");
    expect(metrics.top).toBeGreaterThan(40);
    expect(metrics.bottom).toBeLessThan(metrics.vh);
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
  });

  test("mobile hamburger is visible, sheet renders fixed inside viewport, manages focus, unlocks scroll, and closes on route change", async ({ page, isMobile }) => {
    test.skip(!isMobile, "Mobile menu regression check");

    for (const width of [320, 360, 375, 390, 412, 430]) {
      await page.setViewportSize({ width, height: 780 });
      await page.goto("/", { waitUntil: "networkidle" });
      const trigger = page.getByRole("button", { name: /Open navigation menu/i });
      await expect(trigger, `Hamburger visible at ${width}px`).toBeVisible();
      const box = await trigger.boundingBox();
      expect(box, `Hamburger box at ${width}px`).not.toBeNull();
      expect(box!.x + box!.width, `Hamburger inside right edge at ${width}px`).toBeLessThanOrEqual(width);
      expect(box!.width, `Touch target width at ${width}px`).toBeGreaterThanOrEqual(36);
      expect(box!.height, `Touch target height at ${width}px`).toBeGreaterThanOrEqual(36);
    }

    // Open menu at 390x844 and verify computed position=fixed & strictly inside viewport
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "networkidle" });
    const trigger = page.getByRole("button", { name: /Open navigation menu/i });
    await trigger.click();

    const sheet = page.locator("#mobile-nav-sheet");
    await expect(sheet).toBeVisible();
    await page.waitForTimeout(350);

    const sheetMetrics = await sheet.evaluate((el) => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        position: cs.position,
        top: r.top,
        bottom: r.bottom,
        vh: window.innerHeight,
        left: r.left,
        right: r.right,
        vw: window.innerWidth,
      };
    });
    expect(sheetMetrics.position).toBe("fixed");
    expect(sheetMetrics.top).toBeGreaterThanOrEqual(0);
    expect(sheetMetrics.bottom).toBeLessThanOrEqual(sheetMetrics.vh + 2);
    expect(sheetMetrics.left).toBeGreaterThanOrEqual(0);
    expect(sheetMetrics.right).toBeLessThanOrEqual(sheetMetrics.vw + 2);

    // Required mobile links inside sheet navigation
    const mobileNav = sheet.getByRole("navigation", { name: "Mobile navigation" });
    for (const label of ["Home", "Fighters", "Our Impact", "How It Works", "Stories", "Transparency", "About", "Account"]) {
      await expect(mobileNav.getByRole("link", { name: label, exact: true })).toBeVisible();
    }

    // Escape closes and restores focus to trigger; body scroll is unlocked
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(trigger).toBeFocused();
    const overflowAfterClose = await page.evaluate(() => getComputedStyle(document.body).overflow);
    expect(overflowAfterClose).not.toBe("hidden");

    // Re-open and navigate via link — menu auto-closes & body scroll unlocks
    await trigger.click();
    await expect(sheet).toBeVisible();
    await sheet.getByRole("link", { name: "Fighters", exact: true }).click();
    await expect(page).toHaveURL(/\/fighters/);
    await expect(sheet).toHaveCount(0);
    const overflowAfterNav = await page.evaluate(() => getComputedStyle(document.body).overflow);
    expect(overflowAfterNav).not.toBe("hidden");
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

  test("reduced-motion keeps hero copy, pinned story chapters, and CTAs readable without pinning", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto(process.env.E2E_BASE_URL || "http://127.0.0.1:3100");
    await expect(page.getByText("Their Fight. Your Impact.", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: /Support a Fighter/i }).first()).toBeVisible();
    const hasPinSpacer = await page.locator(".pin-spacer").count();
    expect(hasPinSpacer).toBe(0);
    await context.close();
  });

  test("no horizontal overflow across all 11 required responsive breakpoints and key routes", async ({ page, isMobile }) => {
    test.skip(Boolean(isMobile), "Run full viewport matrix once on desktop");
    test.setTimeout(110_000);
    await page.goto("/", { waitUntil: "networkidle" });
    for (const width of [320, 360, 375, 390, 412, 430, 768, 1024, 1440, 1920, 2560]) {
      await page.setViewportSize({ width, height: 900 });
      await page.waitForTimeout(120);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(overflow, `Horizontal overflow on / at ${width}px`).toBeFalsy();
    }
    for (const route of ["/fighters", "/announcements", "/support", "/login", "/register"]) {
      await page.setViewportSize({ width: 320, height: 740 });
      await page.goto(route, { waitUntil: "networkidle" });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth + 1,
      );
      expect(overflow, `Horizontal overflow on ${route} at 320px`).toBeFalsy();
    }
  });

  test("announcements page renders cleanly and sticky note links to it while staying hidden on auth", async ({ page }) => {
    await page.goto("/announcements", { waitUntil: "networkidle" });
    await expect(page.getByRole("heading", { name: /^Announcements\.$/i })).toBeVisible();

    await page.goto("/", { waitUntil: "networkidle" });
    const noteTrigger = page.locator('aside[aria-label*="note"] button').first();
    await expect(noteTrigger).toBeVisible();
    await noteTrigger.click();
    await expect(page.locator('aside[aria-label*="note"] a[href="/announcements"]')).toBeVisible();
    await page.keyboard.press("Escape");

    for (const authRoute of ["/login", "/register", "/support"]) {
      await page.goto(authRoute, { waitUntil: "networkidle" });
      await expect(page.locator('aside[aria-label*="note"]')).toHaveCount(0);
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

  test("unauthorized admin URL returns generic 404 without revealing admin console", async ({ page }) => {
    const res = await page.goto("/admin");
    expect(res?.status()).toBe(404);
    const text = await page.locator("body").innerText();
    expect(text).not.toMatch(/Authorized Staff Only|MFA Verification Required|Operations Console/i);
  });

  test("checkout shows sandbox disclosure and disables submit without consent", async ({ page }) => {
    await page.goto("/support");
    await expect(page.getByText(/Payment mode: SANDBOX/i)).toBeVisible();
    await expect(page.getByRole("button", { name: /Continue to checkout/i })).toBeDisabled();
  });
});
