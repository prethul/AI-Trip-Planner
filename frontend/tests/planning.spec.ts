import { test, expect } from "@playwright/test";
for (const width of [390, 1440]) {
  test("Plan and edit " + width, async ({ page, context }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await page.locator("html[data-theme]").waitFor();
    await expect(page.locator(".coin-badge")).toHaveText("500");
    await page.locator(".coin-badge").click();
    await expect(page.getByRole("dialog")).toContainText("Welcome bonus");
    await page.keyboard.press("Escape");
    await expect(page.locator("h1")).toContainText("Bangladesh is waiting.");
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);
    await page.getByRole("button", { name: "Language" }).click();
    await expect(page.locator("h1")).toContainText("বাংলাদেশ");
    await page.getByRole("button", { name: "Language" }).click();
    await page.getByRole("button", { name: "Favorite Srimangal" }).click();
    await expect(
      page.getByRole("button", { name: "Favorite Srimangal" }),
    ).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Plan with AI" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "From", exact: true }).click();
    await context.grantPermissions([]);
    await dialog.getByText("Use my current location").click();
    await expect(dialog.getByRole("status")).toContainText("unavailable", {
      timeout: 15000,
    });
    await dialog.getByText("Continue").click();
    await dialog
      .getByPlaceholder("Search districts, cities or upazilas")
      .fill("srimangal");
    await dialog.locator(".locations button").first().click();
    await dialog.getByText("Continue").click();
    await dialog.getByText("Continue").click();
    await dialog.getByLabel("Budget (BDT)").fill("200");
    await dialog.getByText("Continue").click();
    await dialog.getByText("Generate demo trip").click();
    await expect(page.locator(".coin-badge")).toHaveText("400",{timeout:45000});
    await expect(page.getByText("Daily itinerary")).toBeVisible({
      timeout: 45000,
    });
    await expect(
      page.getByText("over budget. Try", { exact: false }),
    ).toBeVisible();
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(width);
    const item = page.getByPlaceholder("Custom item");
    await item.fill("Hat");
    await item.press("Enter");
    await expect(page.getByText("Hat", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.locator(".coin-badge")).toHaveText("400");
    await expect(page.getByText("Hat", { exact: true })).toBeVisible();
    await page.getByText("Export or save offline").click();
    await page.getByText("Save offline copy").click();
    await page.getByText("Offline copies", { exact: true }).click();
    await expect(page.getByText("□ Hat")).toBeVisible();
    await context.setOffline(true);
    await page.getByPlaceholder("Expense").fill("Dinner");
    await page.getByPlaceholder("BDT").fill("45.12");
    await page.getByPlaceholder("Paid by").fill("Sam");
    await page.getByPlaceholder("Shared with, separated by commas").fill("Sam");
    await page.getByText("Queue expense").click();
    await expect(page.getByText("Dinner · ৳45.12 · Sam")).toBeVisible();
    await context.setOffline(false);
    await page.goto("/trips");
    await expect(page.getByText("Open trip").first()).toBeVisible();
    await page.getByText("Open trip").first().click();
    await page.getByRole("link", { name: "expenses", exact: true }).click();
    await page.getByText("Import queued expenses").click();
    await expect(page.getByText("৳45.12 spent")).toBeVisible();
    await page.getByLabel("Expense", { exact: true }).fill("Launch");
    await page.getByLabel("Amount (BDT)").fill("123.45");
    await page.getByLabel("Paid by").fill("Sam");
    await page.getByLabel("Shared with").fill("Sam, Mina");
    await page.getByRole("button", { name: "Add expense" }).click();
    await expect(page.getByText("Mina → Sam · ৳61.72")).toBeVisible();
    await page.getByRole("link", { name: "itinerary", exact: true }).click();
    page.once("dialog", (dialog) => dialog.accept());
    await page.getByText("Replan day").first().click();
    await expect(page.getByText("Flexible indoor break")).toBeVisible({
      timeout: 25000,
    });
  });
}
