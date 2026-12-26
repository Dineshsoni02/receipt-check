import { readFile } from "node:fs/promises";
import { expect, type Locator, type Page, type Request } from "@playwright/test";
import { receipt } from "../helpers";
import { test } from "./fixtures";

const photo = (name: string) => `samples/${name}`;
const listed = (page: Page, list: string) =>
  page.getByRole("region", { name: list }).getByRole("listitem");

/** Photos can only be chosen while the page handles it, so this also waits until it is ready. */
async function choosePhotos(page: Page, files: Parameters<Locator["setInputFiles"]>[0]) {
  const input = page.getByLabel(/Choose photos/);
  await expect(input).toBeEnabled();
  await input.setInputFiles(files);
}

async function openSample(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("button", { name: "Try the samples" }).click();
  await listed(page, "To review").filter({ hasText: name }).getByRole("link").click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
}

/** Holds back requests until the returned function is called. */
async function hold(page: Page, isMeant: (request: Request) => boolean) {
  let release = () => {};
  const isReleased = new Promise<void>((resolve) => (release = resolve));
  await page.route("**", async (route) => {
    if (isMeant(route.request())) await isReleased;
    await route.continue();
  });
  return release;
}

test("corrects samples with the keyboard and exports them", async ({ page, service }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Try the samples" }).click();
  await expect(listed(page, "To review")).toHaveCount(4);
  await expect(listed(page, "Ready")).toHaveCount(4);

  // The reader mixed up three numbers of this receipt.
  await listed(page, "To review").filter({ hasText: "validation-023" }).getByRole("link").click();
  await expect(page.getByRole("status")).toHaveText("1 sum doesn't add up.");
  await expect(
    page.getByText("Items + tax comes to 36,364, but the total is 1,818."),
  ).toBeVisible();
  await expect(page.getByLabel("Total", { exact: true })).toBeFocused();
  await page.keyboard.type("20.000");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("ArrowUp");
  await expect(page.getByLabel("Tax")).toBeFocused();
  await page.keyboard.type("1.818");
  await expect(page.getByRole("status")).toHaveText("Everything adds up.");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.press("Shift+Enter");
  await expect(page.getByLabel("Subtotal")).toBeFocused();
  await page.keyboard.type("18.182");
  await expect(page.getByRole("status")).toHaveText("Everything adds up.");
  await page.keyboard.press("Control+Enter");

  // The next one opens by itself. Its tax is included in the price, which no sum can confirm.
  await expect(page.getByRole("heading", { name: "validation-077.jpg" })).toBeVisible();
  await page.getByRole("button", { name: "Confirm anyway" }).click();
  await expect(page.getByRole("heading", { name: "validation-094.jpg" })).toBeVisible();
  await page.getByRole("link", { name: "All receipts" }).click();
  await expect(listed(page, "To review")).toHaveCount(2);

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "receipts.csv" }).click();
  const rows = (await readFile(await (await download).path(), "utf8")).split("\r\n");
  expect(rows).toContain("5,validation-023.jpg,IDR,18182,,,1818,,20000,20000,,person,yes");
  expect(rows).toContain("7,validation-077.jpg,IDR,58000,,,5272.73,,58000,100000,42000,person,no");
  expect(rows.filter((row) => row.includes("validation-094"))).toEqual([]);
  expect(service.asked).toEqual([]);
});

test("adds a missing line, and keeps what was typed without a confirmation", async ({ page }) => {
  await openSample(page, "validation-007");
  await page.getByRole("button", { name: "Add a line" }).click();
  await page.getByLabel("Item in line 1").fill("Choco Devil");
  await page.getByLabel("Quantity in line 1").fill("4");
  await page.getByLabel("Amount in line 1").fill("63.636");
  await expect(page.getByRole("status")).toHaveText("Everything adds up.");

  await page.getByRole("link", { name: "All receipts" }).click();
  const entry = listed(page, "To review").filter({ hasText: "validation-007" });
  await expect(entry).toContainText("Everything adds up, but nobody has confirmed the changes.");
  await entry.getByRole("link").click();
  await expect(page.getByLabel("Item in line 1")).toHaveValue("Choco Devil");
});

test("doesn't put what is typed too early into the receipt before", async ({ page }) => {
  await openSample(page, "validation-023");
  await page.getByLabel("Tax").fill("1.818");
  await page.getByLabel("Total", { exact: true }).fill("20.000");
  const release = await hold(page, (request) => request.method() === "POST");
  await page.keyboard.press("Control+Enter");
  await page.keyboard.type("999");
  release();

  await expect(page.getByRole("heading", { name: "validation-077.jpg" })).toBeVisible();
  await page.getByRole("link", { name: "All receipts" }).click();
  const confirmed = listed(page, "Ready").filter({ hasText: "validation-023" });
  await expect(confirmed).toContainText("20,000");
  await expect(confirmed).toContainText("Confirmed by you");
});

test("confirms only one receipt if the keys are held down", async ({ page }) => {
  await openSample(page, "validation-023");
  await page.keyboard.down("Control");
  await page.keyboard.down("Enter");
  await expect(page.getByRole("heading", { name: "validation-077.jpg" })).toBeVisible();
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await page.keyboard.up("Control");

  await page.getByRole("link", { name: "All receipts" }).click();
  await expect(listed(page, "Ready")).toHaveCount(5);
  await expect(listed(page, "To review")).toHaveCount(3);
});

test("takes no input before it can keep it", async ({ page }) => {
  await openSample(page, "validation-023");
  const release = await hold(page, (request) => request.resourceType() === "script");
  const review = page.url();

  await page.goto("/", { waitUntil: "commit" });
  await expect(page.getByLabel(/Choose photos/)).toBeDisabled();
  await page.goto(review, { waitUntil: "commit" });
  await expect(page.getByLabel("Tax")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Confirm anyway" })).toBeDisabled();

  release();
  await expect(page.getByLabel("Total", { exact: true })).toBeFocused();
  await page.getByLabel("Tax").fill("1.818");
  await expect(
    page.getByText("Items + tax comes to 20,000, but the total is 1,818."),
  ).toBeVisible();
});

const RIGHT = receipt(
  [
    ["1", "REAL GANACHE", "", "16,500"],
    ["1", "EGG TART", "", "13,000"],
    ["1", "PIZZA TOAST", "", "16,000"],
  ],
  { total: "45,500", paid: "50,000", change: "4,500" },
);

test("lets the model look again, and doesn't trust a receipt that still doesn't add up", async ({
  page,
  service,
}) => {
  const wrong = JSON.stringify({ ...RIGHT, total: "46,500" });
  service.replies.push(
    { content: wrong, delayMs: 1000 },
    { content: JSON.stringify(RIGHT) },
    { content: wrong },
    { content: wrong },
  );
  await page.goto("/");
  await choosePhotos(page, [photo("validation-000.jpg"), photo("validation-014.jpg")]);
  await expect(page.getByRole("status")).toContainText("to go");
  await expect(listed(page, "Ready")).toContainText("Adds up after a second look");
  await expect(listed(page, "To review")).toContainText(
    "The items come to 45,500, but the total is 46,500.",
  );

  const [first, second] = service.asked;
  expect(JSON.stringify(first?.body.messages)).toContain("data:image/jpeg;base64,");
  expect(JSON.stringify(second?.body.messages)).toContain(
    "The items come to 45,500, but the total is 46,500.",
  );
  await listed(page, "Ready").getByRole("link").click();
  await expect(page.getByText("The second look changed: total 46,500 → 45,500.")).toBeVisible();
});

test("keeps the photos when the model's daily limit is used up", async ({ page, service }) => {
  service.replies.push(
    { status: 429, body: '{"quotaId":"GenerateRequestsPerDay"}' },
    { content: JSON.stringify(RIGHT) },
  );
  await page.goto("/");
  await choosePhotos(page, photo("validation-000.jpg"));
  await expect(
    page.getByText("The model's daily limit is used up. 1 photo is waiting."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(listed(page, "Ready")).toHaveCount(1);
});

test("refuses files that aren't photos, and photos that are already there", async ({
  page,
  service,
}) => {
  service.replies.push({ content: JSON.stringify(RIGHT) });
  await page.goto("/");
  await choosePhotos(page, {
    name: "notes.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("no"),
  });
  await expect(page.getByText("notes.jpg can't be opened.")).toBeVisible();
  await choosePhotos(page, photo("validation-000.jpg"));
  await expect(listed(page, "Ready")).toHaveCount(1);
  await choosePhotos(page, photo("validation-000.jpg"));
  await expect(page.getByText("validation-000.jpg was already added.")).toBeVisible();
  await expect(listed(page, "Ready")).toHaveCount(1);
});

test("doesn't answer under the name of a website", async ({ request }) => {
  for (const path of ["/", "/export/receipts.csv", "/photos/1"]) {
    const status = async (host: string) =>
      (await request.get(path, { headers: { host } })).status();
    expect(await status("website.example:3700")).toBe(400);
    expect(await status("localhost.website.example")).toBe(400);
    expect(await status("localhost:3700")).toBe(path === "/photos/1" ? 404 : 200);
  }
});
