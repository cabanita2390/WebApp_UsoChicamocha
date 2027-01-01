// Helpers de los E2E de Estaciones de Bombeo (Eléctrico). Corren contra el backend real
// de VITE_API_BASE_URL con los datos de demostración (back/UsochimochaBackend/scripts/
// datos-demo-estaciones.sql + inventario-electrico-equipos.sql): usuarios admin y
// electrico1 con contraseña «password», 23 estaciones, Motores con «Motor eléctrico N».
// Crean visitas y órdenes: córranse contra una COPIA de la base, nunca la de la demo.

export const API = (process.env.E2E_API ?? "http://localhost:8080") + "/api/v1";
export const PASSWORD = process.env.E2E_PASSWORD ?? "password";

/** Login real en la web + overlay de sonido (igual que e2e/fuel/helpers.js). */
export async function loginWeb(page, username = "admin", password = PASSWORD) {
  await page.goto("/");
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(password);
  await page.locator(".login-btn").click();
  await page.waitForSelector(".app-container", { timeout: 15000 });
  const overlay = page.locator(".sound-activation-overlay");
  if (await overlay.isVisible().catch(() => false)) await overlay.click();
}

/** Token de un usuario para hablar con la API como lo hace el móvil. */
export async function token(request, username, password = PASSWORD) {
  const r = await request.post(`${API}/auth/login`, { data: { username, password } });
  if (!r.ok()) throw new Error(`login ${username}: ${r.status()}`);
  return (await r.json()).jwt;
}

export async function apiGet(request, jwt, path, params) {
  const r = await request.get(`${API}${path}`, { headers: { Authorization: `Bearer ${jwt}` }, params });
  if (!r.ok()) throw new Error(`GET ${path}: ${r.status()} ${await r.text()}`);
  return r.json();
}

/** La lista única de órdenes de estación: Órdenes de Trabajo › Estaciones. */
export async function irAOrdenes(page) {
  await page.goto("/#/work-orders");
  await page.getByRole("tab", { name: "Estaciones" }).click();
}

/** Abre Estaciones de Bombeo en una pestaña del TabPanel. */
export async function irAEstaciones(page, pestana) {
  await page.goto("/#/subestaciones");
  await page.getByRole("tab", { name: pestana }).click();
}
