import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { displayedMobile, randomDni, randomMobileNumber, uniqueWord } from "./support/data";
import { seedUser } from "./support/env";
import { formAlert, logIn, screen } from "./support/session";

// CRUD de contactos en un navegador real: validación en el servidor (R1–R7, R13, R14), detalle,
// búsqueda sin tildes (spec §5), DNI enmascarado en el listado (§7), edición, eliminación lógica
// (R11) y foto (R9, R10). `screen(page)` mira solo la pantalla visible: Next deja ocultas las
// pantallas anteriores (ver support/session.ts).

test.beforeEach(async ({ page }) => {
  await logIn(page, seedUser.email, seedUser.password);
});

test("crear, buscar, editar y eliminar un contacto", async ({ page }) => {
  const ui = screen(page);
  const word = uniqueWord();
  const firstNames = "José";
  const lastNames = `Peña ${word}`;
  const fullName = `${firstNames} ${lastNames}`;
  const dni = randomDni();
  const mobile = randomMobileNumber();
  const email = `${word.toLowerCase()}@empresa.pe`;

  await ui.role("link", { name: "Nuevo contacto" }).click();
  await expect(ui.role("heading", { name: "Nuevo contacto" })).toBeVisible();

  // Primero con un DNI inválido (R2): error en el campo, foco ahí y lo escrito se conserva.
  await ui.role("radio", { name: "Proveedor" }).check();
  await ui.label("Nombres").fill(firstNames);
  await ui.label("Apellidos").fill(lastNames);
  await ui.label("DNI").fill("123");
  await ui.label("Número del móvil 1").fill(`${mobile.slice(0, 3)} ${mobile.slice(3, 6)} ${mobile.slice(6)}`);
  await ui.label("Correo 1").fill(email.toUpperCase());
  await ui.role("button", { name: "Crear contacto" }).click();

  const dniField = ui.label("DNI");
  await expect(dniField).toHaveAttribute("aria-invalid", "true");
  await expect(dniField).toBeFocused();
  await expect(ui.label("Apellidos")).toHaveValue(lastNames);

  await dniField.fill(dni);
  await ui.role("button", { name: "Crear contacto" }).click();

  // Detalle: datos normalizados (móvil en E.164 mostrado con espacios, correo en minúsculas).
  await expect(page).toHaveURL(/\/contacts\/[0-9a-f-]{36}$/);
  const detail = ui.role("article");
  await expect(detail.getByRole("heading", { name: fullName })).toBeVisible();
  await expect(detail.getByText("Proveedor", { exact: true })).toBeVisible();
  await expect(detail.getByText(dni, { exact: true })).toBeVisible();
  await expect(detail.getByRole("link", { name: displayedMobile(mobile) })).toBeVisible();
  await expect(detail.getByRole("link", { name: email, exact: true })).toBeVisible();

  // Búsqueda sin tildes, en otro orden y con ñ como n (spec §5). El listado enmascara el DNI.
  await ui.role("link", { name: "← Volver a contactos" }).click();
  await ui.role("searchbox", { name: "Buscar" }).fill(`${word.toLowerCase()} pena jose`);
  await ui.role("button", { name: "Buscar", exact: true }).click();
  await expect(page).toHaveURL(/q=/);
  const row = ui.role("link", { name: fullName });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText(`****${dni.slice(-4)}`);
  await expect(row).not.toContainText(dni);

  // Edición: cambiar el móvil.
  await row.click();
  await ui.role("link", { name: "Editar" }).click();
  await expect(ui.role("heading", { name: "Editar contacto" })).toBeVisible();
  const newMobile = randomMobileNumber();
  await ui.label("Número del móvil 1").fill(newMobile);
  await ui.role("button", { name: "Guardar cambios" }).click();
  await expect(detail.getByRole("heading", { name: fullName })).toBeVisible();
  await expect(detail.getByRole("link", { name: displayedMobile(newMobile) })).toBeVisible();
  await expect(detail.getByRole("link", { name: displayedMobile(mobile) })).toHaveCount(0);

  // Eliminación lógica (R11): deja de aparecer en el listado y en la búsqueda.
  await ui.text("Eliminar contacto").click();
  await ui.role("button", { name: "Sí, eliminar" }).click();
  await expect(page).toHaveURL(/\/contacts$/);
  await ui.role("searchbox", { name: "Buscar" }).fill(word);
  await ui.role("button", { name: "Buscar", exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`q=${word}`));
  await expect(ui.role("link", { name: fullName })).toHaveCount(0);
});

test("el DNI de un contacto activo no se puede repetir (R3)", async ({ page }) => {
  const ui = screen(page);
  const dni = randomDni();
  for (const attempt of ["primero", "repetido"]) {
    await page.goto("/contacts/new");
    await ui.role("radio", { name: "Cliente" }).check();
    await ui.label("Nombres").fill(uniqueWord());
    await ui.label("Apellidos").fill(uniqueWord());
    await ui.label("DNI").fill(dni);
    await ui.label("Número del móvil 1").fill(randomMobileNumber());
    await ui.label("Correo 1").fill(`${uniqueWord().toLowerCase()}@empresa.pe`);
    await ui.role("button", { name: "Crear contacto" }).click();
    if (attempt === "primero") await expect(page).toHaveURL(/\/contacts\/[0-9a-f-]{36}$/);
  }
  await expect(page).toHaveURL(/\/contacts\/new$/);
  await expect(formAlert(page)).toHaveText("Ya existe un contacto activo con este DNI");
  await expect(ui.label("DNI")).toHaveAttribute("aria-invalid", "true");
});

test("foto con JavaScript: un archivo vacío se avisa, una imagen se sube y se puede quitar (R9, R10)", async ({ page }) => {
  const ui = screen(page);
  const firstNames = uniqueWord();
  const lastNames = uniqueWord();
  const fullName = `${firstNames} ${lastNames}`;

  await page.goto("/contacts/new");
  await ui.role("radio", { name: "Cliente" }).check();
  await ui.label("Nombres").fill(firstNames);
  await ui.label("Apellidos").fill(lastNames);
  await ui.label("DNI").fill(randomDni());
  await ui.label("Número del móvil 1").fill(randomMobileNumber());
  await ui.label("Correo 1").fill(`${uniqueWord().toLowerCase()}@empresa.pe`);

  // Un archivo vacío se avisa en el navegador y se descarta (el servidor lo tomaría como "sin foto").
  const photoInput = ui.label("Subir una foto");
  await photoInput.setInputFiles({ name: "vacia.jpg", mimeType: "image/jpeg", buffer: Buffer.alloc(0) });
  await expect(ui.text("El archivo está vacío")).toBeVisible();
  await expect(photoInput).toHaveJSProperty("value", "");

  // Una imagen real (PNG generado con sharp): se sube, se re-codifica y se sirve solo con sesión.
  const png = await sharp({ create: { width: 300, height: 200, channels: 3, background: "#3366cc" } }).png().toBuffer();
  await photoInput.setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: png });
  await ui.role("button", { name: "Crear contacto" }).click();
  const detail = ui.role("article");
  await expect(detail.getByRole("heading", { name: fullName })).toBeVisible();

  const avatar = detail.locator('img[src^="/api/photos/"]');
  await expect(avatar).toBeVisible();
  const photoUrl = (await avatar.getAttribute("src")) ?? "";
  expect(photoUrl).not.toBe("");
  const photo = await page.request.get(photoUrl);
  expect(photo.status()).toBe(200);
  expect(photo.headers()["content-type"]).toBe("image/webp");
  const { width, height } = await sharp(await photo.body()).metadata();
  // R9: 160×160, recortada al centro.
  expect([width, height]).toEqual([160, 160]);

  // Quitar la foto (R10): vuelve la inicial y la ruta deja de servirla.
  await detail.getByRole("link", { name: "Editar" }).click();
  await expect(ui.role("heading", { name: "Editar contacto" })).toBeVisible();
  await ui.label("Quitar la foto").check();
  await ui.role("button", { name: "Guardar cambios" }).click();
  await expect(detail.getByRole("heading", { name: fullName })).toBeVisible();
  await expect(detail.locator('img[src^="/api/photos/"]')).toHaveCount(0);
  expect((await page.request.get(photoUrl)).status()).toBe(404);
});
