// Mantenimiento Eléctrico de punta a punta en la web (demostración):
//   1. Un operario registra por la API (como el móvil) una visita con hallazgo en Monquira:
//      Motor eléctrico 3 + Transformador, con foto.
//   2. La web la muestra en «Ejecuciones y Hallazgos» con equipo, elementos, hallazgo y foto.
//   3. Desde el detalle se crea la orden de trabajo y se asigna a electrico1.
//   4. La orden aparece en «Órdenes de trabajo»; la hoja de vida marca el hallazgo.
//   5. Configuración muestra el conjunto Motores con sus elementos y equipos.
//   6. El Excel de la hoja de vida (F18) se descarga.
// La orden queda ASIGNADA a electrico1 para ejecutarla desde el móvil; 02-… la cierra.
import { test, expect } from "@playwright/test";
import { API, loginWeb, token, apiGet, irAEstaciones, irAOrdenes } from "./helpers.js";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const MARCA = `E2E ${Date.now()}`;

test.describe.configure({ mode: "serial" });

let visita; // respuesta del POST

test("el operario registra una visita eléctrica con hallazgo (como el móvil)", async ({ request }) => {
  const jwt = await token(request, "electrico1");
  const estaciones = await apiGet(request, jwt, "/substation/estaciones");
  const monquira = estaciones.find((e) => e.nombre === "Monquira");
  const conjuntos = await apiGet(request, jwt, "/substation/conjuntos", { disciplina: "ELECTRICO" });
  const cj = Object.fromEntries(conjuntos.map((c) => [c.nombre, c]));
  const equipos = await apiGet(request, jwt, "/substation/equipos", { disciplina: "ELECTRICO" });
  const motor3 = equipos.find((q) => q.estacionId === monquira.id && q.nombre === "Motor eléctrico 3");
  const el = (c, n) => cj[c].elementos.find((x) => x.nombre === n).id;
  const actividades = await apiGet(request, jwt, "/substation/actividades");
  const act = actividades.find((a) => a.nombre.startsWith("Inspección eléctrica"));
  expect(monquira && motor3 && act).toBeTruthy();

  const d = new Date();
  const hoy = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const r = await request.post(`${API}/substation/ejecuciones`, {
    headers: { Authorization: `Bearer ${jwt}` },
    data: {
      fecha: hoy, mesEjecucion: Number(hoy.slice(5, 7)), semanaEjecucion: 2, estacionId: monquira.id,
      disciplina: "ELECTRICO", tipoMantenimiento: "CORRECTIVO", tipoActividad: "INSPECCION",
      actividadId: act.id, resultado: "CON_HALLAZGOS", uuidCliente: crypto.randomUUID(),
      observaciones: `${MARCA}: fuga de aceite en el transformador`,
      conjuntoIds: [cj["Motores"].id, cj["Transformador"].id],
      elementosMarcados: [
        { conjuntoId: cj["Motores"].id, elementoId: el("Motores", "Vibración"), equipoId: motor3.id },
        { conjuntoId: cj["Transformador"].id, elementoId: el("Transformador", "Fugas de aceite"),
          conHallazgo: true, hallazgoDetalle: "Fuga en buje de baja" },
      ],
      lecturasHoras: [{ equipoId: motor3.id, horas: 8150 }],
    },
  });
  expect(r.status(), await r.text()).toBeLessThan(300);
  visita = await r.json();
  const f = await request.post(`${API}/substation/ejecuciones/${visita.id}/evidencia`, {
    headers: { Authorization: `Bearer ${jwt}` },
    multipart: { file: { name: "foto.png", mimeType: "image/png", buffer: PNG } },
  });
  expect(f.status()).toBeLessThan(300);
});

test("la web muestra la visita con equipo, hallazgo y foto, y crea la orden", async ({ page }) => {
  await loginWeb(page);
  await irAEstaciones(page, "Ejecuciones y Hallazgos");
  // La tabla no muestra observaciones: la visita es la fila más reciente de Monquira.
  const d = new Date();
  const hoyTabla = `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}/${d.getFullYear()}`;
  const fila = page.getByRole("row").filter({ hasText: hoyTabla }).filter({ hasText: "Monquira" })
    .filter({ hasText: "Con hallazgos" }).first();
  await expect(fila).toBeVisible({ timeout: 15000 });
  // Puede haber otras visitas de hoy en Monquira (corridas anteriores): abre hasta dar con la de esta corrida.
  const filas = page.getByRole("row").filter({ hasText: hoyTabla }).filter({ hasText: "Monquira" });
  const detalle = page.getByRole("region", { name: "Detalle de la visita" });
  let encontrada = false;
  for (let i = 0; i < (await filas.count()) && !encontrada; i++) {
    await filas.nth(i).getByRole("cell", { name: "Monquira" }).click();
    await expect(detalle).toBeVisible();
    encontrada = await detalle.getByText(`${MARCA}: fuga de aceite`).first()
      .waitFor({ state: "visible", timeout: 4000 }).then(() => true, () => false);
    if (!encontrada) await detalle.getByRole("button", { name: /Volver/ }).first().click();
  }
  expect(encontrada, "la visita de esta corrida aparece en la tabla").toBe(true);
  await expect(detalle.getByText("Monquira").first()).toBeVisible();
  await expect(detalle.getByText("Motor eléctrico 3").first()).toBeVisible();
  await expect(detalle.getByText("Vibración").first()).toBeVisible();
  await expect(detalle.getByText("Fuga en buje de baja").first()).toBeVisible();
  await expect(detalle.locator("img").first()).toBeVisible();
  await page.screenshot({ path: "e2e/subestaciones/screenshots/01-detalle-visita.png" });

  await detalle.getByRole("button", { name: "Crear orden de trabajo" }).click();
  const modal = page.getByRole("dialog", { name: "Crear orden de trabajo" });
  await expect(modal).toBeVisible();
  await expect(modal.getByText("Fuga en buje de baja")).toBeVisible();
  await modal.getByRole("button", { name: "Alta" }).click();
  await modal.locator("select").first().selectOption({ label: "Operario Eléctrico 1" });
  await modal.locator("textarea").fill(`${MARCA}: cambiar empaque del buje y completar aceite`);
  await page.screenshot({ path: "e2e/subestaciones/screenshots/02-crear-orden.png" });
  await modal.getByRole("button", { name: "Crear orden" }).click();
  await expect(modal).toBeHidden({ timeout: 10000 });
  // Queda abierta en Órdenes de Trabajo › Estaciones, su único sitio.
  await expect(page).toHaveURL(/#\/work-orders$/);
  await expect(page.getByRole("tab", { name: "Estaciones" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText(`${MARCA}: cambiar empaque del buje y completar aceite`).first()).toBeVisible();
  await page.getByRole("button", { name: "← Órdenes de trabajo" }).click();
  // Desde el hallazgo, «Ver orden» lleva al mismo sitio; en Seguimiento ya no hay pestaña de órdenes.
  await irAEstaciones(page, "Ejecuciones y Hallazgos");
  await expect(page.getByRole("tab", { name: "Órdenes de trabajo" })).toHaveCount(0);
  await fila.getByRole("cell", { name: "Monquira" }).click();
  await detalle.getByRole("button", { name: "Ver orden →" }).click();
  await expect(page).toHaveURL(/#\/work-orders$/);
  await expect(page.getByRole("button", { name: "← Órdenes de trabajo" })).toBeVisible();
});

test("la orden aparece asignada en Órdenes de trabajo", async ({ page }) => {
  await loginWeb(page);
  await irAOrdenes(page);
  const fila = page.locator("tr, [role=row]").filter({ hasText: "Monquira" }).first();
  await expect(fila).toBeVisible({ timeout: 15000 });
  await expect(fila).toContainText(/Asignada/i);
  await expect(fila).toContainText("Operario Eléctrico 1");
  await page.screenshot({ path: "e2e/subestaciones/screenshots/03-ordenes.png" });
});

test("la hoja de vida de Monquira marca el hallazgo abierto", async ({ page }) => {
  await loginWeb(page);
  await irAEstaciones(page, "Dashboard de Estaciones");
  await page.locator("select").filter({ hasText: "Todas las disciplinas" }).first().selectOption({ label: "Eléctrico" });
  await page.getByRole("button", { name: "Hoja de vida", exact: true }).click();
  await expect(page.getByText(/Hoja de vida por estación/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Necesitan atención \(\d+\)/ })).toBeVisible();
  const fila = page.getByRole("button", { name: /^Monquira Bombeo/ });
  await expect(fila).toBeVisible();
  await page.screenshot({ path: "e2e/subestaciones/screenshots/04-hoja-vida.png" });
  await fila.click();
  await expect(page.getByText(/Hallazgo abierto/i).first()).toBeVisible({ timeout: 10000 });
  await expect(page.getByText("Motor eléctrico 3").first()).toBeVisible();
  await page.screenshot({ path: "e2e/subestaciones/screenshots/05-hoja-vida-monquira.png" });
});

test("Configuración: el conjunto Motores tiene sus elementos y los motores cargados", async ({ page }) => {
  await loginWeb(page);
  await page.goto("/#/subestaciones/configuracion");
  await page.getByRole("tab", { name: "Disciplinas" }).click();
  await page.getByRole("button", { name: /^Eléctrico/ }).first().click();
  await page.getByRole("button", { name: /^Motores\b/ }).first().click();
  await expect(page).toHaveURL(/configuracion\/conjunto\/\d+/);
  await expect(page.getByRole("heading", { name: "Motores", level: 1 })).toBeVisible();
  await expect(page.getByRole("tab", { name: /Elementos y repuestos · \d+/ })).toBeVisible();
  await expect(page.getByRole("tab", { name: /Equipos · 55/ })).toBeVisible();
  await page.getByRole("tab", { name: /Elementos y repuestos/ }).click();
  for (const e of ["Borneras de potencia", "Rodamientos y engrase", "Placa de datos"]) {
    await expect(page.getByText(e).locator("visible=true").first()).toBeVisible();
  }
  await page.getByRole("tab", { name: /Equipos · 55/ }).click();
  await expect(page.getByText("Motor eléctrico 1").locator("visible=true").first()).toBeVisible();
  await page.screenshot({ path: "e2e/subestaciones/screenshots/06-conjunto-motores.png", fullPage: true });
});

test("se descarga el Excel de avance de estaciones", async ({ page }) => {
  await loginWeb(page);
  await irAEstaciones(page, "Dashboard de Estaciones");
  await page.getByRole("button", { name: /Descargar Excel/ }).first().click();
  const panel = page.getByRole("dialog", { name: "Descargar Excel" });
  const descarga = page.waitForEvent("download");
  if (await panel.waitFor({ state: "visible", timeout: 5000 }).then(() => true, () => false)) {
    await panel.getByRole("button", { name: "Descargar", exact: true }).click();
  }
  const d = await descarga;
  expect(d.suggestedFilename()).toMatch(/\.xlsx$/);
  await d.saveAs(`e2e/subestaciones/screenshots/${d.suggestedFilename()}`);
});
