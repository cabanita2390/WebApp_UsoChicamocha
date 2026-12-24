import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fetchWithAuth, { getFileUrl, conAccesoArchivo, MENSAJE_SIN_CONEXION, nombreDeDescarga, download } from '../stores/api.js';

/**
 * @fileoverview Suite de tests para la función fetchWithAuth.
 * @description Se encarga de verificar que el wrapper de fetch maneje correctamente
 * la autenticación, los headers, las versiones de la API y los diferentes
 * tipos de respuesta (éxito, errores, sin contenido, etc.).
 */

// Mock del módulo de autenticación.
// Se simula la función `checkAuth` para no ejecutar la lógica real de autenticación.
vi.mock('../stores/auth.js', () => ({
  auth: {
    checkAuth: vi.fn(), // vi.fn() crea una función espía para rastrear sus llamadas.
  },
}));

import { auth } from '../stores/auth.js';

// Mock de la función `fetch` global.
// Esto evita que se realicen llamadas de red reales. En su lugar, podemos
// definir qué debe devolver `fetch` en cada test.
global.fetch = vi.fn();

// Mock del `localStorage` del navegador.
// Permite controlar qué token de acceso se "almacena" sin usar el almacenamiento real.
const localStorageMock = {
  getItem: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn(),
};
Object.defineProperty(window, 'localStorage', { value: localStorageMock });

// describe agrupa un conjunto de tests relacionados.
describe('fetchWithAuth', () => {
  
  // `beforeEach` se ejecuta antes de cada test (`it`).
  // Es útil para limpiar y resetear los mocks, asegurando que cada test
  // comience desde un estado limpio e independiente.
  beforeEach(() => {
    vi.clearAllMocks(); // Limpia el historial de llamadas de todos los mocks.
    // Configuración por defecto para el "camino feliz":
    auth.checkAuth.mockResolvedValue(true); // Simula que la autenticación es exitosa.
    localStorageMock.getItem.mockReturnValue('mockToken'); // Simula que hay un token guardado.
    global.fetch.mockClear(); // Limpia solo el mock de fetch.
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8080'); // URL base determinística para los tests.
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  // --- Casos de Prueba ---

  it('servidor caído o sin internet: mensaje legible en vez de "Failed to fetch"', async () => {
    global.fetch.mockRejectedValue(new TypeError('Failed to fetch'));

    await expect(fetchWithAuth('substation/cronograma?anio=2026')).rejects.toThrow(MENSAJE_SIN_CONEXION);
  });

  /**
   * @test Caso exitoso (Happy Path).
   * @description Verifica que la función construye y ejecuta correctamente una petición
   * autenticada cuando todo está en orden.
   */
  it('makes authenticated request successfully', async () => {
    const mockResponse = { data: 'test' };
    // Se configura `fetch` para que devuelva una respuesta exitosa (200 OK) con un cuerpo JSON.
    global.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      text: () => Promise.resolve(JSON.stringify(mockResponse)),
    });

    const result = await fetchWithAuth('test/endpoint');

    // Se realizan las aserciones (expect) para verificar que todo ocurrió como se esperaba:
    // Nota: checkAuth ya no se invoca por request; el refresh de token es proactivo (monitor en segundo plano).
    expect(localStorageMock.getItem).toHaveBeenCalledWith('accessToken'); // Se obtuvo el token.
    expect(global.fetch).toHaveBeenCalledWith( // Se llamó a fetch con la URL y headers correctos.
      `${import.meta.env.VITE_API_BASE_URL}/api/v1/test/endpoint`,
      {
        headers: {
          'Authorization': 'Bearer mockToken',
          'Content-Type': 'application/json; charset=UTF-8',
        },
      }
    );
    expect(result).toEqual(mockResponse); // La función devolvió los datos parseados.
  });

  /**
   * @test Manejo de error 403 (Prohibido).
   * @description Verifica que la función lanza un error específico y amigable
   * cuando la API responde con un estado 403.
   */
  it('handles 403 forbidden error', async () => {
    global.fetch.mockResolvedValue({
      ok: false,
      status: 403,
      text: () => Promise.resolve('Forbidden'),
    });

    // Se espera que la promesa sea rechazada (`rejects`) con un mensaje de error específico.
    await expect(fetchWithAuth('test/endpoint')).rejects.toThrow('No tiene permisos para realizar esta acción.');
  });

  /**
   * @test Manejo de otros errores del servidor.
   * @description Prueba que la función maneja correctamente errores genéricos (ej. 500)
   * y lanza un error con el mensaje devuelto por el servidor.
   */
  it('handles other error responses', async () => {
    global.fetch.mockResolvedValue({
      ok: false,
      status: 500,
      statusText: 'Internal Server Error',
      text: () => Promise.resolve('Server error'),
    });

    await expect(fetchWithAuth('test/endpoint')).rejects.toThrow('Server error');
  });

  it('una página HTML (502 del proxy) no se muestra: mensaje en español (H-28)', async () => {
    global.fetch.mockResolvedValue({
      ok: false,
      status: 502,
      statusText: 'Bad Gateway',
      text: () => Promise.resolve('<html><head><title>502 Bad Gateway</title></head><body>nginx</body></html>'),
    });

    await expect(fetchWithAuth('test/endpoint')).rejects.toThrow('El servidor no está disponible en este momento');
  });

  it('un error sin cuerpo da un mensaje en español con el código (H-28)', async () => {
    global.fetch.mockResolvedValue({ ok: false, status: 500, statusText: 'Internal Server Error', text: () => Promise.resolve('') });

    await expect(fetchWithAuth('test/endpoint')).rejects.toThrow('Ocurrió un error en el servidor (código 500)');
  });

  /**
   * @test Manejo de errores con cuerpo JSON.
   * @description Verifica que si el servidor devuelve un error con un cuerpo JSON
   * (práctica común en APIs REST), se extrae el mensaje de dicho JSON.
   */
  it('handles JSON error responses', async () => {
    const errorResponse = { message: 'Validation error' };
    global.fetch.mockResolvedValue({
      ok: false,
      status: 400,
      text: () => Promise.resolve(JSON.stringify(errorResponse)),
    });

    await expect(fetchWithAuth('test/endpoint')).rejects.toThrow('Validation error');
  });

  /**
   * @test Manejo de respuesta 204 (Sin Contenido).
   * @description Asegura que si la API responde con 204, la función devuelve `null`
   * en lugar de intentar parsear un cuerpo vacío, lo cual daría un error.
   */
  it('returns null for 204 no content', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      status: 204,
      text: () => Promise.resolve(''),
    });

    const result = await fetchWithAuth('test/endpoint');
    expect(result).toBe(null);
  });

  /**
   * @test Manejo de respuesta con JSON inválido.
   * @description Verifica que la función lanza un error claro si la respuesta del servidor
   * es exitosa pero el cuerpo no es un JSON válido.
   */
  it('throws error for invalid JSON response', async () => {
    global.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      text: () => Promise.resolve('invalid json'), // Texto que no es JSON
    });

    await expect(fetchWithAuth('test/endpoint')).rejects.toThrow("La respuesta del servidor no es un JSON válido.");
  });

  /**
   * @test Error cuando no hay token.
   * @description Simula un escenario donde el usuario no está autenticado (no hay token
   * en localStorage) y verifica que se lanza un error antes de hacer la llamada a la API.
   */
  it('throws error if no token', async () => {
    localStorageMock.getItem.mockReturnValue(null); // No hay token

    await expect(fetchWithAuth('test/endpoint')).rejects.toThrow('Sesión no válida. Por favor, inicie sesión de nuevo.');
  });

  /**
   * @test Uso de una versión de API personalizada.
   * @description Verifica que se puede especificar una versión de API diferente a la
   * por defecto ('v1') y que la URL se construye correctamente.
   */
  it('uses custom version', async () => {
    // ... configuración de fetch ...
    global.fetch.mockResolvedValue({ ok: true, status: 200, text: () => Promise.resolve('{}') });

    await fetchWithAuth('test/endpoint', { version: 'v2' });

    expect(global.fetch).toHaveBeenCalledWith(`${import.meta.env.VITE_API_BASE_URL}/api/v2/test/endpoint`, expect.any(Object));
  });

  /**
   * @test Uso sin versión de API.
   * @description Comprueba que si `version` se pasa como `null`, la URL se
   * construye sin el prefijo de versión.
   */
  it('uses no version if specified', async () => {
    // ... configuración de fetch ...
     global.fetch.mockResolvedValue({ ok: true, status: 200, text: () => Promise.resolve('{}') });
    
    await fetchWithAuth('test/endpoint', { version: null });

    expect(global.fetch).toHaveBeenCalledWith(`${import.meta.env.VITE_API_BASE_URL}/api/test/endpoint`, expect.any(Object));
  });

  /**
   * @test Fusión de headers personalizados.
   * @description Asegura que los headers por defecto (Authorization, Content-Type)
   * se combinan correctamente con cualquier header personalizado que se pase en las opciones.
   */
  it('merges custom headers', async () => {
    // ... configuración de fetch ...
    global.fetch.mockResolvedValue({ ok: true, status: 200, text: () => Promise.resolve('{}') });

    await fetchWithAuth('test/endpoint', {
      headers: { 'Custom-Header': 'value' },
    });

    expect(global.fetch).toHaveBeenCalledWith(`${import.meta.env.VITE_API_BASE_URL}/api/v1/test/endpoint`, {
      headers: {
        'Authorization': 'Bearer mockToken',
        'Content-Type': 'application/json; charset=UTF-8',
        'Custom-Header': 'value', // El header personalizado está presente
      },
    });
  });
});

describe('getFileUrl', () => {
  beforeEach(() => {
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8080');
    localStorageMock.getItem.mockReturnValue(null); // sin credencial de archivos: solo se prueba la unión de rutas
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns null for a falsy path', () => {
    expect(getFileUrl(null)).toBe(null);
    expect(getFileUrl('')).toBe(null);
  });

  it('returns the path as-is when it is already an absolute URL', () => {
    expect(getFileUrl('https://cdn.test/file.pdf')).toBe('https://cdn.test/file.pdf');
  });

  it('joins BASE_URL and a leading-slash relative path without a double slash', () => {
    // Regresión: FuelDocumentStorageService/VehicleDocumentStorageService devuelven
    // rutas con "/" inicial (ej. "/uploads/documents/fuel/refueling/18/current.jpeg").
    // Concatenar sin normalizar producía "http://localhost:8080//uploads/...", que
    // Spring Security no matchea contra "/uploads/**" (permitAll) y devolvía 403.
    expect(getFileUrl('/uploads/documents/fuel/refueling/18/current.jpeg'))
      .toBe('http://localhost:8080/uploads/documents/fuel/refueling/18/current.jpeg');
  });

  it('joins BASE_URL and a relative path without a leading slash', () => {
    expect(getFileUrl('uploads/documents/fuel/refueling/18/current.jpeg'))
      .toBe('http://localhost:8080/uploads/documents/fuel/refueling/18/current.jpeg');
  });

  it('does not produce a double slash even if BASE_URL has a trailing slash', () => {
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8080/');
    expect(getFileUrl('/uploads/documents/fuel/refueling/18/current.jpeg'))
      .toBe('http://localhost:8080/uploads/documents/fuel/refueling/18/current.jpeg');
  });
});
// Auditoría QA 2026-10-13: /uploads/** era público. Las URL de archivos llevan ahora la
// credencial de archivos (?k=) porque <img src> y window.open no envían el header Authorization.
describe('conAccesoArchivo', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8080');
    localStorageMock.getItem.mockImplementation((key) => (key === 'archivosToken' ? 'K1' : null));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('agrega ?k= a las URL de /uploads', () => {
    expect(conAccesoArchivo('http://localhost:8080/uploads/a/b/c.jpg'))
      .toBe('http://localhost:8080/uploads/a/b/c.jpg?k=K1');
  });

  it('usa & si la URL ya tiene query y reemplaza un k viejo', () => {
    expect(conAccesoArchivo('http://h/uploads/a.jpg?v=2')).toBe('http://h/uploads/a.jpg?v=2&k=K1');
    expect(conAccesoArchivo('http://h/uploads/a.jpg?k=VIEJO')).toBe('http://h/uploads/a.jpg?k=K1');
  });

  it('sin token de archivos usa el access token (sesiones de antes del cambio)', () => {
    localStorageMock.getItem.mockImplementation((key) => (key === 'accessToken' ? 'ACC' : null));
    expect(conAccesoArchivo('http://h/uploads/a.jpg')).toBe('http://h/uploads/a.jpg?k=ACC');
  });

  it('no toca URL que no son de /uploads ni funciona sin token', () => {
    expect(conAccesoArchivo('https://cdn.test/file.pdf')).toBe('https://cdn.test/file.pdf');
    localStorageMock.getItem.mockReturnValue(null);
    expect(conAccesoArchivo('http://h/uploads/a.jpg')).toBe('http://h/uploads/a.jpg');
  });

  it('getFileUrl ya devuelve la URL con la credencial', () => {
    expect(getFileUrl('/uploads/documents/fuel/refueling/18/current.jpeg'))
      .toBe('http://localhost:8080/uploads/documents/fuel/refueling/18/current.jpeg?k=K1');
  });
});

describe('nombreDeDescarga (el nombre que pone el motor de reportes)', () => {
  it('lee filename*=UTF-8 y, si no, filename', () => {
    expect(nombreDeDescarga("attachment; filename=\"ordenes.xlsx\"; filename*=UTF-8''%C3%B3rdenes_2026.xlsx")).toBe('órdenes_2026.xlsx');
    expect(nombreDeDescarga('attachment; filename="consolidado_motos_2026-11-23.xlsx"')).toBe('consolidado_motos_2026-11-23.xlsx');
    expect(nombreDeDescarga(null)).toBeNull();
    expect(nombreDeDescarga('attachment')).toBeNull();
  });
});

describe('download: si el back no puede generar el archivo, dice por qué', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorageMock.getItem.mockReturnValue('mockToken');
    vi.stubEnv('VITE_API_BASE_URL', 'http://localhost:8080');
  });
  afterEach(() => vi.unstubAllEnvs());

  const respuesta = (status, texto) => ({ ok: false, status, text: () => Promise.resolve(texto), headers: new Headers() });

  it('texto plano del back', async () => {
    global.fetch.mockResolvedValue(respuesta(404, 'No hay historial de rendimiento para este activo.'));
    await expect(download('reportes/rendimiento-historial?tipo=MAQUINARIA&activoId=1', 'x.xlsx'))
      .rejects.toThrow('No hay historial de rendimiento para este activo.');
  });

  it('JSON con message', async () => {
    global.fetch.mockResolvedValue(respuesta(400, JSON.stringify({ message: 'Falta el filtro tipo' })));
    await expect(download('reportes/tanqueos', 'x.xlsx')).rejects.toThrow('Falta el filtro tipo');
  });

  it('sin explicación (o una página HTML), el código', async () => {
    global.fetch.mockResolvedValue(respuesta(500, '<html>error</html>'));
    await expect(download('reportes/x', 'x.xlsx')).rejects.toThrow('Error 500: no se pudo descargar el archivo.');
  });
});
