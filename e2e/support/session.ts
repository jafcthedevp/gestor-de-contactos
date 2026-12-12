import { expect, type Locator, type Page } from "@playwright/test";

/**
 * Mensaje de error de un formulario (`FormAlert`, role="alert"). Se busca dentro de `<main>`: Next
 * agrega fuera su propio `role="alert"` (`#__next-route-announcer__`) para anunciar navegaciones.
 */
export function formAlert(page: Page): Locator {
  return visible(page.getByRole("main").getByRole("alert"));
}

/** Confirmación de un formulario (`FormNotice`, role="status"), dentro de `<main>` por lo mismo. */
export function formNotice(page: Page): Locator {
  return visible(page.getByRole("main").getByRole("status"));
}

/**
 * Solo lo que se ve. Con `cacheComponents`, Next no desmonta la pantalla anterior al navegar: la deja
 * oculta con `<Activity mode="hidden">` para conservar su estado al volver (docs de Next:
 * config/next-config-js/cacheComponents.md). Contar o buscar texto sin filtrar incluiría esas
 * pantallas ocultas (p. ej. el formulario de alta detrás del detalle recién creado).
 */
export function visible(locator: Locator): Locator {
  return locator.filter({ visible: true });
}

/** Los mismos buscadores de Playwright, pero solo sobre la pantalla visible (ver `visible`). */
export function screen(page: Page) {
  return {
    role: (...args: Parameters<Page["getByRole"]>): Locator => visible(page.getByRole(...args)),
    label: (...args: Parameters<Page["getByLabel"]>): Locator => visible(page.getByLabel(...args)),
    text: (...args: Parameters<Page["getByText"]>): Locator => visible(page.getByText(...args)),
    css: (selector: string): Locator => visible(page.locator(selector)),
  };
}

/** Inicia sesión desde el formulario, como un usuario, y espera el listado (`/` → `/contacts`). */
export async function logIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Correo").fill(email);
  await page.getByLabel("Contraseña").fill(password);
  await page.getByRole("button", { name: "Ingresar" }).click();
  await expect(page).toHaveURL(/\/contacts$/);
}

/** Producción (`next start`): el navegador exige `Secure` y `Path=/` a una cookie `__Host-` (spec §6). */
export const SESSION_COOKIE = "__Host-sesion";
