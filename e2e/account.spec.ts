import { expect, test, type Page } from "@playwright/test";
import { randomMobileNumber, uniqueWord } from "./support/data";
import { formAlert, formNotice, logIn } from "./support/session";
import { createTestUser } from "./support/users";

// "Mi cuenta" (R16) en un navegador real. Cada prueba usa un usuario propio (creado con
// `npm run user:create`): cambiarle el correo al usuario de prueba rompería las demás pruebas.

async function openAccount(page: Page): Promise<void> {
  await page.getByRole("link", { name: "Mi cuenta" }).click();
  await expect(page.getByRole("heading", { name: "Mi cuenta", level: 1 })).toBeVisible();
}

test("móviles: hasta 2, nunca quedarse sin ninguno, y el respaldo pasa a principal", async ({ page }) => {
  const user = createTestUser();
  await logIn(page, user.email, user.password);
  await openAccount(page);

  const principal = page.getByLabel("Número del móvil principal", { exact: true });
  const respaldo = page.getByLabel("Número del móvil de respaldo", { exact: true });
  const save = page.getByRole("button", { name: "Guardar móviles" });
  // Un usuario recién creado empieza sin móviles.
  await expect(principal).toHaveValue("");
  await expect(respaldo).toHaveValue("");

  const first = randomMobileNumber();
  await principal.fill(first);
  await save.click();
  await expect(formNotice(page)).toHaveText("Móviles actualizados.");
  await expect(principal).toHaveValue(first);

  // Ya tiene uno: vaciarlo se rechaza (MOVIL_REQUERIDO) y lo guardado no cambia.
  await principal.fill("");
  await save.click();
  await expect(formAlert(page)).toHaveText("Debes conservar al menos un móvil");
  await page.reload();
  await expect(principal).toHaveValue(first);

  // Vaciar el principal y llenar el respaldo: el respaldo pasa a ser el principal.
  const second = randomMobileNumber();
  await principal.fill("");
  await respaldo.fill(second);
  await save.click();
  await expect(formNotice(page)).toHaveText("Móviles actualizados.");
  await expect(principal).toHaveValue(second);
  await expect(respaldo).toHaveValue("");

  // Sus dos móviles no pueden ser el mismo número, comparando ya normalizados.
  await respaldo.fill(`${second.slice(0, 3)}-${second.slice(3, 6)}-${second.slice(6)}`);
  await save.click();
  await expect(page.getByText("Este móvil ya está en la lista")).toBeVisible();
  await expect(respaldo).toHaveAttribute("aria-invalid", "true");
  await expect(respaldo).toBeFocused();
});

test("cambiar el correo pide la contraseña y cierra las demás sesiones", async ({ browser }) => {
  const user = createTestUser();
  const newEmail = `e2e-nuevo-${uniqueWord().toLowerCase()}@example.com`;

  // Dos "dispositivos" con sesión abierta.
  const deviceA = await browser.newContext();
  const deviceB = await browser.newContext();
  const pageA = await deviceA.newPage();
  const pageB = await deviceB.newPage();
  await logIn(pageA, user.email, user.password);
  await logIn(pageB, user.email, user.password);

  await openAccount(pageA);
  const emailField = pageA.getByLabel("Correo nuevo");
  const passwordField = pageA.getByLabel("Contraseña actual");
  const change = pageA.getByRole("button", { name: "Cambiar correo" });

  // Contraseña incorrecta: no cambia nada, el correo escrito se conserva y el foco va a la contraseña.
  await emailField.fill(newEmail.toUpperCase());
  await passwordField.fill("no-es-la-contraseña");
  await change.click();
  await expect(formAlert(pageA)).toHaveText("Contraseña incorrecta");
  await expect(passwordField).toBeFocused();
  await expect(emailField).toHaveValue(newEmail.toUpperCase());
  await expect(pageA.locator("dl")).toContainText(user.email);

  // Contraseña correcta: guarda el correo en minúsculas y esta sesión sigue abierta.
  await passwordField.fill(user.password);
  await change.click();
  await expect(formNotice(pageA)).toHaveText("Correo actualizado. Se cerraron tus otras sesiones abiertas.");
  await expect(pageA.locator("dl")).toContainText(newEmail);
  await pageA.reload();
  await expect(pageA.getByRole("heading", { name: "Mi cuenta", level: 1 })).toBeVisible();

  // El otro dispositivo quedó fuera.
  await pageB.goto("/contacts");
  await expect(pageB).toHaveURL(/\/login$/);

  // Ahora se entra con el correo nuevo; con el viejo, no.
  await pageB.getByLabel("Correo").fill(user.email);
  await pageB.getByLabel("Contraseña").fill(user.password);
  await pageB.getByRole("button", { name: "Ingresar" }).click();
  await expect(formAlert(pageB)).toHaveText("Correo o contraseña incorrectos.");
  await logIn(pageB, newEmail, user.password);

  await deviceA.close();
  await deviceB.close();
});
