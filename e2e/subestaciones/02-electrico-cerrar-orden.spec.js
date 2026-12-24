// Segunda mitad del flujo de la orden: después de que el operario la ejecuta desde el móvil
// (queda POR_VERIFICAR), el admin la abre en la web, ve el antes y el después, y la cierra.
// Necesita al menos una orden POR_VERIFICAR (la deja el paso del móvil); si no hay, se salta.
import { test, expect } from "@playwright/test";
import { loginWeb, token, apiGet, irAEstaciones } from "./helpers.js";

test("el admin verifica y cierra la orden ejecutada desde el móvil", async ({ page, request }) => {
  const jwt = await token(request, "admin");
  const pag = await apiGet(request, jwt, "/substation/ordenes", { estado: "POR_VERIFICAR" });
  const lista = Array.isArray(pag) ? pag : pag.content ?? [];
  test.skip(!lista.length, "No hay órdenes por verificar: ejecuta una desde el móvil primero");
  const orden = lista[0];

  await loginWeb(page);
  await irAEstaciones(page, "Órdenes de trabajo");
  const fila = page.getByRole("row").filter({ hasText: orden.consecutivo }).first();
  await expect(fila).toBeVisible({ timeout: 15000 });
  await expect(fila).toContainText(/Por verificar/i);
  await fila.getByRole("cell").first().click();

  await expect(page.getByText(orden.consecutivo).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Verificar y cerrar/ }).first()).toBeVisible({ timeout: 10000 });
  await page.screenshot({ path: "e2e/subestaciones/screenshots/07-orden-por-verificar.png", fullPage: true });
  await page.getByRole("button", { name: /Verificar y cerrar/ }).first().click();
  await page.locator("textarea").last().fill("Revisado en sitio: sin fuga y nivel de aceite correcto (E2E).");
  await page.getByRole("button", { name: "Verificar y cerrar", exact: true }).last().click();
  await expect(page.getByText(/cerrada/i).first()).toBeVisible({ timeout: 10000 });

  const det = await apiGet(request, jwt, `/substation/ordenes/${orden.id}`);
  expect(det.orden.estado).toBe("CERRADA");
  expect(det.eventos.map((e) => e.tipo)).toEqual(expect.arrayContaining(["CREADA", "EJECUTADA", "CERRADA"]));
  await page.screenshot({ path: "e2e/subestaciones/screenshots/08-orden-cerrada.png", fullPage: true });
});
