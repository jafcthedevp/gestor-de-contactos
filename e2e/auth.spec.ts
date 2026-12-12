import { expect, test } from "@playwright/test";
import { seedUser } from "./support/env";
import { formAlert, logIn, SESSION_COOKIE } from "./support/session";

// Spec §6: login, sesión persistente (30 días, sobrevive a recargas y a cerrar el navegador) y logout.

const MS_PER_DAY = 24 * 60 * 60 * 1000;
/** Spec §6: Max-Age de 30 días. Se escribe el valor de la spec, no la constante del código. */
const SESSION_DAYS = 30;

test("sin sesión, las pantallas protegidas llevan al login", async ({ page }) => {
  for (const path of ["/contacts", "/contacts/new", "/account"]) {
    await page.goto(path);
    await expect(page, `${path} sin sesión`).toHaveURL(/\/login$/);
  }
});

test("credenciales incorrectas: mensaje genérico y sigue en el login", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(seedUser.email);
  await page.getByLabel("Contraseña").fill("no-es-la-contraseña");
  await page.getByRole("button", { name: "Ingresar" }).click();

  // Spec §7: el mismo mensaje exista o no el correo.
  await expect(formAlert(page)).toHaveText("Correo o contraseña incorrectos.");
  await expect(page).toHaveURL(/\/login$/);
  // El correo se conserva; la contraseña no se devuelve nunca.
  await expect(page.getByLabel("Correo")).toHaveValue(seedUser.email);
  await expect(page.getByLabel("Contraseña")).toHaveValue("");
});

test("la sesión sobrevive a recargar y a cerrar el navegador; cerrar sesión la termina", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await logIn(page, seedUser.email, seedUser.password);
  await expect(page.getByRole("heading", { name: "Contactos", exact: true })).toBeVisible();

  // Cookie persistente (no de sesión del navegador), HttpOnly y SameSite=Lax.
  const cookie = (await context.cookies()).find((c) => c.name === SESSION_COOKIE);
  expect(cookie, `cookie ${SESSION_COOKIE}`).toBeDefined();
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.secure).toBe(true);
  expect(cookie?.sameSite).toBe("Lax");
  const daysLeft = ((cookie?.expires ?? 0) * 1000 - Date.now()) / MS_PER_DAY;
  expect(daysLeft).toBeGreaterThan(SESSION_DAYS - 0.1);
  expect(daysLeft).toBeLessThanOrEqual(SESSION_DAYS);

  await page.reload();
  await expect(page).toHaveURL(/\/contacts$/);
  await expect(page.getByRole("heading", { name: "Contactos", exact: true })).toBeVisible();

  // "Cerrar el navegador": se descarta el contexto y se abre otro con lo que el navegador guarda
  // en disco. Las cookies de sesión del navegador no sobrevivirían; esta sí.
  const saved = await context.storageState();
  await context.close();
  const reopened = await browser.newContext({ storageState: saved });
  const reopenedPage = await reopened.newPage();
  await reopenedPage.goto("/account");
  await expect(reopenedPage.getByRole("heading", { name: "Mi cuenta" })).toBeVisible();

  await reopenedPage.getByRole("button", { name: "Cerrar sesión" }).click();
  await expect(reopenedPage).toHaveURL(/\/login$/);
  expect((await reopened.cookies()).some((c) => c.name === SESSION_COOKIE)).toBe(false);

  // La cookie vieja ya no sirve: la sesión se borró de la BD, no solo del navegador.
  const withOldCookie = await browser.newContext({ storageState: saved });
  const oldCookiePage = await withOldCookie.newPage();
  await oldCookiePage.goto("/contacts");
  await expect(oldCookiePage).toHaveURL(/\/login$/);
  await expect(oldCookiePage.getByRole("heading", { name: "Contactos", exact: true })).toHaveCount(0);

  await reopened.close();
  await withOldCookie.close();
});
