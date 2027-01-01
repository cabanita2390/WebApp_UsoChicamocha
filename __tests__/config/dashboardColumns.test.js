import { describe, expect, it } from "vitest";
import { dashboardColumns } from "../../config/table-definitions/dashboard.js";

const valor = (id, fila) => dashboardColumns.find((c) => c.id === id).accessorFn(fila);

describe("tabla de inspecciones de maquinaria del Dashboard", () => {
    it("una inspección vieja sin usuario o sin máquina no rompe la tabla", () => {
        const fila = { dateStamp: "2027-01-01T08:00:00", user: null, machine: null };
        expect(valor("responsable", fila)).toBe("N/A");
        expect(valor("maquina", fila)).toBe("");
    });

    it("con usuario y máquina muestra sus nombres", () => {
        const fila = { user: { fullName: "Ana Ruiz" }, machine: { name: "Buldócer", model: null, numInterIdentification: "MQ-3" } };
        expect(valor("responsable", fila)).toBe("Ana Ruiz");
        expect(valor("maquina", fila)).toBe("Buldócer MQ-3");
    });
});
