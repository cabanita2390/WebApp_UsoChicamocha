// Módulo Órdenes de trabajo, flota: inspección mala → Pendientes → crear → ejecutar (tiempo, mano de obra, repuestos)
// → conteos, pestañas y hoja de vida. Mismo recorrido para máquina, vehículo y moto.
// Crea inspecciones y órdenes: córrase contra una COPIA de la base (E2E_BASE_URL y E2E_API). Usuarios admin,
// civil1 y E2E_SUPERVISOR (supervisor1).
import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import { API, loginWeb, token, apiGet } from "../subestaciones/helpers.js";

const SUPERVISOR = process.env.E2E_SUPERVISOR ?? "supervisor1";
const post = (request, jwt, path, data) => request.post(`${API}${path}`, { headers: { Authorization: `Bearer ${jwt}` }, data });
const contenido = (r) => (Array.isArray(r) ? r : r.content ?? []);
const optimo = "Óptimo";
const ahora = () => new Date(Date.now() - 5 * 3600e3).toISOString().slice(0, 19);

const CASOS = {
  maquina: {
    pestana: "Maquinaria", usuario: "admin", area: "Sistema Frenos", modulo: "MAQUINARIA", lista: "/order/all?",
    async inspeccion(request, jwt) {
      const m = contenido(await apiGet(request, jwt, "/machine"))[0];
      const r = await post(request, await token(request, "civil1"), "/inspection", {
        UUID: randomUUID(), isUnexpected: false, dateStamp: ahora(), hourMeter: 0, leakStatus: optimo, brakeStatus: "Malo",
        beltsPulleysStatus: optimo, tireLanesStatus: optimo, carIgnitionStatus: optimo, electricalStatus: optimo, mechanicalStatus: optimo,
        temperatureStatus: optimo, oilStatus: optimo, hydraulicStatus: optimo, coolantStatus: optimo, structuralStatus: optimo,
        expirationDateFireExtinguisher: "2028-12", observations: "E2E órdenes", machineId: m.id,
      });
      expect(r.ok(), await r.text()).toBeTruthy();
      return { nombre: m.name, hoja: `/curriculum/${m.id}`, resultados: (h) => h.inspections.flatMap((i) => i.results) };
    },
  },
  vehiculo: {
    pestana: "Vehículos", usuario: SUPERVISOR, area: "Frenos", modulo: "VEHICULO", lista: "/order/vehicle/all?soloMotos=false&",
    async inspeccion(request, jwt) {
      const v = contenido(await apiGet(request, jwt, "/vehicle")).find((x) => !/moto/i.test(x.tipoVehiculo ?? ""));
      const r = await post(request, await token(request, "civil1"), "/vehicle-inspection", {
        placaVehiculo: v.placa, kilometrajeReportado: 0, aprobadoRuta: true, nivelAceite: optimo, nivelFrenos: "Malo",
        lucesGeneral: optimo, checkSoat: "Vigente", uuidCliente: randomUUID(),
      });
      expect(r.ok(), await r.text()).toBeTruthy();
      return { nombre: v.placa, hoja: `/curriculum/vehicle/${v.idVehiculo ?? v.id}` };
    },
  },
  moto: {
    pestana: "Motos", usuario: SUPERVISOR, area: "Estado", modulo: "MOTO", lista: "/order/vehicle/all?soloMotos=true&",
    async inspeccion(request, jwt) {
      const v = contenido(await apiGet(request, jwt, "/moto"))[0];
      const r = await post(request, await token(request, "civil1"), "/moto/inspeccion", {
        idVehiculo: v.idVehiculo ?? v.id, kilometrajeReportado: 0, estadoVehiculo: "Malo", checkSoat: "Vigente", checkTecno: "Vigente",
        uuidCliente: randomUUID(),
      });
      expect(r.ok(), await r.text()).toBeTruthy();
      return { nombre: v.placa, hoja: `/curriculum/vehicle/${v.idVehiculo ?? v.id}` };
    },
  },
};

for (const [tipo, c] of Object.entries(CASOS)) {
  test(`${tipo}: de la inspección mala a la hoja de vida, como ${c.usuario}`, async ({ page, request }) => {
    const errores = [];
    page.on("pageerror", (e) => errores.push(e.message));
    page.on("response", (r) => r.status() >= 400 && errores.push(`${r.status()} ${r.url()}`));
    const jwt = await token(request, "admin");
    // Lo que ya está por ejecutar no vuelve a salir en Pendientes: se cierra antes para empezar limpio.
    for (const o of (await apiGet(request, jwt, `${c.lista}ejecutada=false&page=0&size=100`)).content) {
      await post(request, jwt, "/results/execute", { orderId: o.order.id, hoursSpent: 1, minutesSpent: 0, description: "Previa" });
    }
    const activo = await c.inspeccion(request, jwt);
    const conteo = async () => (await apiGet(request, jwt, "/order/conteos")).find((x) => x.modulo === c.modulo);
    const antes = await conteo();
    const texto = `E2E ${tipo} ${Date.now()}`;

    await loginWeb(page, c.usuario);
    await page.goto("/#/work-orders");
    const pendiente = page.locator("tbody tr", { has: page.locator("strong", { hasText: new RegExp(`^${activo.nombre}`) }) }).filter({ hasText: c.area }).first();
    await pendiente.getByRole("button", { name: "Crear orden" }).click();
    await page.locator("#detalles").fill(texto);
    await page.locator("#asignadoA").fill("Taller E2E");
    await page.getByRole("button", { name: "Crear Orden de Trabajo" }).click();
    await page.getByRole("button", { name: "Aceptar" }).click();
    await expect(pendiente).toHaveCount(0);

    await page.getByRole("tab", { name: c.pestana }).click();
    const vista = (n) => page.locator(".sub-seg button", { hasText: n });
    await expect(vista("Por ejecutar")).toContainText(String(antes.porEjecutar + 1));
    const fila = page.locator("tbody tr", { hasText: texto });
    await expect(fila).toContainText(activo.nombre);
    await expect(fila).toContainText("Taller E2E");

    // El detalle se abre desde la fila y lleva a la misma ventana de ejecutar.
    await fila.locator("td").first().click();
    const detalle = page.getByRole("dialog", { name: "Detalle de la orden" });
    await expect(detalle).toContainText(texto);
    await detalle.getByRole("button", { name: "Ejecutar esta orden" }).click();

    const guardar = page.getByRole("button", { name: "Ejecutar y Completar Orden" });
    await expect(guardar).toBeDisabled();
    await page.getByLabel("Minutos empleados:").fill("75");
    await page.getByLabel("Descripción / Detalles del Trabajo Realizado:").fill(`${texto} realizado`);
    await expect(guardar).toBeDisabled(); // 75 minutos no es un tiempo válido
    await page.getByLabel("Horas empleadas:").fill("2");
    await page.getByLabel("Minutos empleados:").fill("30");
    await expect(guardar).toBeEnabled();
    await page.getByLabel(/El arreglo fue realizado por el mismo operario/).uncheck();
    await expect(guardar).toBeDisabled(); // falta el contratista
    await page.getByLabel("Contratista:").fill("Contratista E2E");
    await page.getByLabel("Precio:", { exact: true }).fill("120000");
    const repuesto = async (i, d) => {
      const t = page.locator(".spare-part-card").nth(i);
      await t.getByLabel("Referencia:").fill(d[0]);
      await expect(guardar).toBeDisabled(); // un repuesto empezado debe quedar completo
      await t.getByLabel("Nombre:").fill(d[1]);
      await t.getByLabel("Proveedor:").fill(d[2]);
      await t.getByLabel("Cantidad:").fill(d[3]);
      await t.getByLabel("Precio total:").fill(d[4]);
      await expect(guardar).toBeEnabled();
    };
    await repuesto(0, ["R-1", "Pastillas", "Proveedor A", "2", "50000"]);
    await page.getByRole("button", { name: "+ Agregar Repuesto" }).click();
    await repuesto(1, ["R-2", "Líquido de frenos", "Proveedor B", "1", "30000"]);
    await guardar.click();
    await expect(page.getByRole("heading", { name: "Ejecutar Orden de Trabajo" })).toHaveCount(0);

    await expect(vista("Por ejecutar")).toContainText(String(antes.porEjecutar));
    await expect(vista("Completadas")).toContainText(String(antes.completadas + 1));
    await vista("Completadas").click();
    await expect(fila).toContainText("Completada");
    await expect(fila.getByRole("button", { name: "Ejecutar" })).toHaveCount(0);
    await fila.locator("td").first().click();
    await expect(detalle).toContainText("2h 30m");
    await expect(detalle.getByRole("button", { name: "Ejecutar esta orden" })).toHaveCount(0);

    // La misma orden no se ejecuta dos veces.
    const orden = (await apiGet(request, jwt, `${c.lista}page=0&size=20`)).content.find((o) => o.order.description.includes(texto));
    expect((await post(request, jwt, "/results/execute", { orderId: orden.order.id, hoursSpent: 1, minutesSpent: 0, description: "otra" })).status()).toBe(409);
    expect((await apiGet(request, jwt, "/order/pendientes")).filter((p) => p.activo?.includes(activo.nombre) && p.area?.includes(c.area))).toHaveLength(0);

    // Hoja de vida: tiempo, mano de obra, repuestos y el total.
    const hoja = JSON.stringify(await apiGet(request, jwt, activo.hoja));
    for (const t of [`${texto} realizado`, "2h 30m", "Contratista E2E", "Pastillas - Líquido de frenos", "R-1 - R-2", "2 - 1", "200000"]) expect(hoja).toContain(t);
    expect(errores).toEqual([]);
  });
}

test("textos largos y dos personas que ejecutan la misma orden a la vez", async ({ request }) => {
  const jwt = await token(request, "admin");
  await CASOS.maquina.inspeccion(request, jwt);
  const p = (await apiGet(request, jwt, "/order/pendientes")).find((x) => x.modulo === "MAQUINARIA");
  const largo = "Se desmontó, se limpió y se volvió a armar el conjunto. ".repeat(20);
  const r = await post(request, jwt, "/order", { inspectionId: p.inspeccionId, description: `Inspección|${p.area}|${p.estado}|${largo}|Taller E2E` });
  expect(r.status(), await r.text()).toBe(201);
  const orderId = (await r.json()).id;
  const ejecutar = () => post(request, jwt, "/results/execute", {
    orderId, hoursSpent: 1, minutesSpent: 0, description: largo, labor: { price: 0, sameMecanic: true, contractor: "", observations: largo },
    sparePart: { ref: largo, name: largo, quantity: "1 - 1", price: 1000, supplier: largo },
  });
  const estados = (await Promise.all(Array.from({ length: 5 }, ejecutar))).map((x) => x.status()).sort();
  expect(estados).toEqual([200, 409, 409, 409, 409]);
});

test("un operario no crea ni ejecuta órdenes y no ve Pendientes", async ({ request }) => {
  const jwt = await token(request, "civil1");
  expect((await post(request, jwt, "/order", { inspectionId: 1, description: "x" })).status()).toBe(403);
  expect((await post(request, jwt, "/order/vehicle", { vehicleInspectionId: 1, description: "x" })).status()).toBe(403);
  expect((await post(request, jwt, "/results/execute", { orderId: 1, hoursSpent: 1, minutesSpent: 0, description: "x" })).status()).toBe(403);
  const r = await request.get(`${API}/order/pendientes`, { headers: { Authorization: `Bearer ${jwt}` } });
  expect(r.status()).toBe(403);
});
