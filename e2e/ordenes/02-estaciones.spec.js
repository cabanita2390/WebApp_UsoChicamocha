// Módulo Órdenes de trabajo, estaciones: hallazgo → Pendientes → crear → editar → el operario ejecuta (como el móvil)
// → devolver → vuelve a ejecutar → verificar y cerrar; y otra que se anula. Contra una COPIA de la base.
import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { API, loginWeb, token, apiGet } from "../subestaciones/helpers.js";

const SUPERVISOR = process.env.E2E_SUPERVISOR ?? "supervisor1";

for (const usuario of ["admin", SUPERVISOR]) {
  test(`el recorrido completo de una orden de estación, como ${usuario}`, async ({ page, request }) => {
    const errores = [];
    page.on("pageerror", (e) => errores.push(e.message));
    page.on("response", (r) => r.status() >= 400 && errores.push(`${r.status()} ${r.url()}`));
    const op = await token(request, "civil1");
    const enviar = (metodo, path, data, jwt = op) => request[metodo](`${API}${path}`, { headers: { Authorization: `Bearer ${jwt}` }, data });
    const hoy = new Date(Date.now() - 5 * 3600e3);
    const estacion = (await apiGet(request, op, "/substation/estaciones")).find((e) => e.activa !== false);
    const visita = async (extra) => {
      const r = await enviar("post", "/substation/ejecuciones", {
        fecha: hoy.toISOString().slice(0, 10), mesEjecucion: hoy.getUTCMonth() + 1, semanaEjecucion: 4, estacionId: estacion.id,
        disciplina: "CIVIL", tipoMantenimiento: "CORRECTIVO", tipoActividad: "MANTENIMIENTO", motivoNoCatalogado: "NO_PROGRAMADO",
        resultado: "REQUIERE_INTERVENCION", observaciones: "Grieta en el muro", uuidCliente: randomUUID(), ...extra,
      });
      expect(r.ok(), await r.text()).toBeTruthy();
      return r.json();
    };
    const texto = `E2E estación ${Date.now()}`;
    const hallazgo = await visita({ descripcionLibre: texto });
    const lista = async () => (await apiGet(request, op, "/substation/ordenes/asignadas")).map((o) => o.orden).find((o) => o.instrucciones.includes(texto));

    await loginWeb(page, usuario);
    await page.goto("/#/work-orders");
    const pendiente = page.locator("tbody tr", { hasText: texto });
    const crear = async (instrucciones) => {
      await pendiente.getByRole("button", { name: "Crear orden" }).click();
      const v = page.getByRole("dialog", { name: "Crear orden de trabajo" });
      const boton = v.getByRole("button", { name: "Crear orden" });
      await expect(boton).toBeDisabled();
      const operario = v.locator("select").nth(0);
      await operario.selectOption(await operario.locator("option", { hasText: /cualquier/i }).getAttribute("value"));
      await v.locator("select").nth(1).selectOption({ index: 1 });
      await v.locator("textarea").fill(instrucciones);
      await boton.click();
      await expect(pendiente).toHaveCount(0);
    };

    // 1. Una que se anula: el hallazgo vuelve a Pendientes.
    await crear(`Primera ${texto}`);
    await page.getByRole("tab", { name: "Estaciones" }).click();
    const abrir = async (vista, consecutivo) => {
      await page.locator(".vistas button", { hasText: vista }).first().click();
      await page.locator("tbody tr", { hasText: consecutivo }).first().locator("td").first().click();
      await expect(page.getByRole("button", { name: "← Órdenes de trabajo" })).toBeVisible();
    };
    const primera = await lista();
    await abrir("Pendientes", primera.consecutivo);
    const accion = async (nombre, comentario) => {
      await page.getByRole("button", { name: nombre }).first().click();
      const caja = page.locator(".form textarea");
      const confirmar = page.locator(".form .acciones button").last();
      if (comentario) {
        await expect(confirmar).toBeDisabled(); // el motivo es obligatorio
        await caja.fill(comentario);
      }
      await confirmar.click();
      await expect(page.locator(".form")).toHaveCount(0);
    };
    await accion("Anular", "Se hace con otra orden");
    await expect(page.getByText("Motivo de la anulación")).toBeVisible();
    expect(await lista()).toBeUndefined();
    await page.getByRole("tab", { name: /^Pendientes/ }).first().click();
    await expect(pendiente).toHaveCount(1);

    // 2. La buena: editar, ejecutar, devolver, volver a ejecutar y cerrar.
    await crear(`Segunda ${texto}`);
    const orden = await lista();
    await page.getByRole("tab", { name: "Estaciones" }).click();
    const volver = page.getByRole("button", { name: "← Órdenes de trabajo" });
    if (await volver.isVisible()) await volver.click();
    await abrir("Pendientes", orden.consecutivo);
    await page.getByRole("button", { name: "Editar", exact: true }).click();
    await page.locator(".form select").first().selectOption("MEDIA");
    await page.locator(".form textarea").fill(`Segunda ${texto} editada`);
    await page.getByRole("button", { name: "Guardar cambios" }).click();
    await expect(page.getByText("Prioridad media", { exact: true })).toBeVisible();

    const ejecutar = (observaciones) => visita({ descripcionLibre: `${texto} corrección`, resultado: "CONFORME", observaciones, ordenId: orden.id });
    await ejecutar("Muro sellado a medias");
    await expect(page.getByRole("button", { name: /Verificar y cerrar/ })).toBeVisible(); // llega sola, sin recargar
    await accion(/Devolver al operario/, "Falta sellar el lado norte");
    expect(await lista()).toBeTruthy();
    await ejecutar("Muro sellado completo");
    await expect(page.getByText("Muro sellado completo").first()).toBeVisible();
    await accion(/Verificar y cerrar/, "Revisado en sitio");
    await expect(page.getByText("Verificación", { exact: true })).toBeVisible();

    const det = await apiGet(request, await token(request, "admin"), `/substation/ordenes/${orden.id}`);
    expect(det.orden.estado).toBe("CERRADA");
    expect(det.eventos.map((e) => e.tipo)).toEqual(["CREADA", "EDITADA", "EJECUTADA", "DEVUELTA", "EJECUTADA", "CERRADA"]);
    expect((await apiGet(request, await token(request, "admin"), "/order/pendientes")).filter((p) => p.ejecucionId === hallazgo.id)).toHaveLength(0);
    // Cerrada ya no se toca.
    const adm = await token(request, "admin");
    for (const a of ["cerrar", "anular", "devolver"]) expect((await enviar("put", `/substation/ordenes/${orden.id}/${a}`, { comentario: "x" }, adm)).status()).toBe(409);
    expect((await enviar("put", `/substation/ordenes/${orden.id}/cerrar`, { comentario: "x" })).status()).toBe(403);
    expect(errores).toEqual([]);
  });
}
