import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/svelte';
import { tick } from 'svelte';
import ExecuteOrderModal from '../../components/shared/ExecuteOrderModal.svelte';

// Simularemos createEventDispatcher por prueba en lugar de globalmente

/**
 * @description Suite de pruebas para el componente ExecuteOrderModal.
 * Verifica el renderizado del modal, validación de formularios, eventos y funcionalidades.
 * Tests incluidos:
 * - renders modal with work order details: Verifica que el modal se renderice con detalles de la orden de trabajo, incluyendo máquina y descripción.
 * - parses work order description correctly: Verifica que la descripción de la orden de trabajo se analice correctamente (Tipo, Sector, Estado, etc.).
 * - validates form - incomplete form is invalid: Verifica que el formulario sea inválido cuando esté incompleto.
 * - renders form fields correctly: Verifica que se rendericen correctamente los campos del formulario (tiempo empleado, descripción, contratista, etc.).
 * - handles checkbox for same mechanic: Verifica que se maneje correctamente el checkbox para el mismo mecánico.
 * - prevents double-click on submit button: Verifica que no se pueda hacer doble clic en el botón de ejecutar.
 * - handles empty labor price as 0: Verifica que el precio de mano de obra vacío se envíe como 0.
 */
describe('ExecuteOrderModal', () => {
  const mockWorkOrder = {
    order: {
      id: 'WO001',
      description: 'Tipo|Sector|Estado|Descripción|Asignado'
    },
    machine: {
      name: 'Test Machine',
      model: 'Model X'
    }
  };

  async function setInputValue(input, value) {
    await fireEvent.input(input, { target: { value } });
    await tick();
  }

  /**
   * @test renders modal with work order details.
   * Verifica que el modal se renderice con detalles de la orden de trabajo, incluyendo máquina y descripción.
   */
  it('renders modal with work order details', () => {
    render(ExecuteOrderModal, {
      props: { workOrder: mockWorkOrder }
    });

    expect(screen.getByText('Ejecutar Orden de Trabajo')).toBeTruthy();
    expect(screen.getByText('Test Machine - Model X')).toBeTruthy();
    expect(screen.getByText('Tipo')).toBeTruthy();
  });

  /**
   * @test parses work order description correctly.
   * Verifica que la descripción de la orden de trabajo se analice correctamente (Tipo, Sector, Estado, etc.).
   */
  it('parses work order description correctly', () => {
    render(ExecuteOrderModal, {
      props: { workOrder: mockWorkOrder }
    });

    expect(screen.getByText('Tipo')).toBeTruthy();
    expect(screen.getByText('Sector')).toBeTruthy();
    expect(screen.getByText('Estado')).toBeTruthy();
    expect(screen.getByText('Descripción')).toBeTruthy();
    expect(screen.getByText('Asignado')).toBeTruthy();
  });

  /**
   * @test validates form - incomplete form is invalid.
   * Verifica que el formulario sea inválido cuando esté incompleto.
   */
  it('validates form - incomplete form is invalid', async () => {
    render(ExecuteOrderModal, {
      props: { workOrder: mockWorkOrder }
    });

    await tick();

    const submitButton = screen.getByText('Ejecutar y Completar Orden');
    expect(submitButton.disabled).toBe(true);
  });

  /**
   * @test renders form fields correctly.
   * Verifica que se rendericen correctamente los campos del formulario (tiempo empleado, descripción, contratista, etc.).
   */
  it('renders form fields correctly', async () => {
    render(ExecuteOrderModal, {
      props: { workOrder: mockWorkOrder }
    });

    await tick();

    // Verificar que todas las secciones requeridas del formulario estén presentes
    expect(screen.getByText('Horas empleadas:')).toBeTruthy();
    expect(screen.getByText('Minutos empleados:')).toBeTruthy();
    expect(screen.getByText('Descripción / Detalles del Trabajo Realizado:')).toBeTruthy();
    expect(screen.getByText('Contratista:')).toBeTruthy();
    expect(screen.getAllByText('Precio:').length).toBeGreaterThan(0);
    expect(screen.getByText('Observaciones de Mano de Obra:')).toBeTruthy();
    expect(screen.getByText('Referencia:')).toBeTruthy();
    expect(screen.getByText('Nombre:')).toBeTruthy();
    expect(screen.getByText('Cantidad:')).toBeTruthy();
  });

  /**
   * @test handles checkbox for same mechanic.
   * Verifica que se maneje correctamente el checkbox para el mismo mecánico.
   */
  it('handles checkbox for same mechanic', async () => {
    render(ExecuteOrderModal, {
      props: { workOrder: mockWorkOrder }
    });

    await tick();

    const checkbox = screen.getByLabelText('El arreglo fue realizado por el mismo operario que reportó');

    // Inicialmente debería estar marcado (sameMecanic: true por defecto)
    expect(checkbox.checked).toBe(true);

    // Hacer clic para desmarcar
    await fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(false);

    // Hacer clic nuevamente para marcar
    await fireEvent.click(checkbox);
    expect(checkbox.checked).toBe(true);
  });

  /**
   * @test prevents double-click on submit button.
   * Verifica que no se pueda hacer doble clic en el botón de ejecutar.
   */
  it('prevents double-click on submit button', async () => {
    const { component } = render(ExecuteOrderModal, {
      props: { workOrder: mockWorkOrder }
    });

    let executeCount = 0;
    component.$on('execute', () => {
      executeCount++;
    });

    await tick();

    // Llenar el formulario con datos válidos
    const hoursInput = screen.getByLabelText('Horas empleadas:');
    const minutesInput = screen.getByLabelText('Minutos empleados:');
    const descriptionInput = screen.getByLabelText('Descripción / Detalles del Trabajo Realizado:');
    const priceInput = screen.getByLabelText('Precio:');
    const refInput = screen.getByLabelText('Referencia:');
    const nameInput = screen.getByLabelText('Nombre:');
    const supplierInput = screen.getByLabelText('Proveedor:');
    const quantityInput = screen.getByLabelText('Cantidad:');
    const sparePartPriceInput = screen.getByLabelText('Precio total:');

    await setInputValue(hoursInput, '2');
    await setInputValue(minutesInput, '0');
    await setInputValue(descriptionInput, 'Trabajo realizado');
    await setInputValue(priceInput, '100');
    await setInputValue(refInput, 'REF001');
    await setInputValue(nameInput, 'Repuesto 1');
    await setInputValue(supplierInput, 'Distribuidora XYZ');
    await setInputValue(quantityInput, '1');
    await setInputValue(sparePartPriceInput, '50');

    await tick();

    const submitButton = screen.getByText('Ejecutar y Completar Orden');
    await tick();

    // Hacer clic múltiples veces rápidamente
    await fireEvent.click(submitButton);
    await tick();
    await fireEvent.click(submitButton);
    await tick();
    await fireEvent.click(submitButton);
    await tick();

    // Solo debería haberse ejecutado una vez
    expect(executeCount).toBe(1);
  });

  /**
   * @test handles empty labor price as 0.
   * Verifica que el precio de mano de obra vacío se envíe como 0.
   */
  it('handles empty labor price as 0', async () => {
    const { component } = render(ExecuteOrderModal, {
      props: { workOrder: mockWorkOrder }
    });

    let executedPayload = null;
    component.$on('execute', (event) => {
      executedPayload = event.detail;
    });

    await tick();

    // Llenar el formulario sin precio de mano de obra
    const hoursInput = screen.getByLabelText('Horas empleadas:');
    const minutesInput = screen.getByLabelText('Minutos empleados:');
    const descriptionInput = screen.getByLabelText('Descripción / Detalles del Trabajo Realizado:');
    const refInput = screen.getByLabelText('Referencia:');
    const nameInput = screen.getByLabelText('Nombre:');
    const supplierInput = screen.getByLabelText('Proveedor:');
    const quantityInput = screen.getByLabelText('Cantidad:');
    const sparePartPriceInput = screen.getByLabelText('Precio total:');

    await setInputValue(hoursInput, '2');
    await setInputValue(minutesInput, '0');
    await setInputValue(descriptionInput, 'Trabajo realizado');
    await setInputValue(refInput, 'REF001');
    await setInputValue(nameInput, 'Repuesto 1');
    await setInputValue(supplierInput, 'Distribuidora XYZ');
    await setInputValue(quantityInput, '1');
    await setInputValue(sparePartPriceInput, '50');

    await tick();

    const submitButton = screen.getByText('Ejecutar y Completar Orden');
    await fireEvent.click(submitButton);

    await waitFor(() => {
      expect(executedPayload).toBeTruthy();
      expect(executedPayload.labor.price).toBe(0);
    });
  });

  /**
   * @test allows submit without filling spare parts.
   * Verifica que los repuestos son opcionales: se puede ejecutar la orden dejando esa sección en blanco.
   */
  it('allows submit without filling spare parts', async () => {
    const { component } = render(ExecuteOrderModal, {
      props: { workOrder: mockWorkOrder }
    });

    let executedPayload = null;
    component.$on('execute', (event) => {
      executedPayload = event.detail;
    });

    await tick();

    const hoursInput = screen.getByLabelText('Horas empleadas:');
    const minutesInput = screen.getByLabelText('Minutos empleados:');
    const descriptionInput = screen.getByLabelText('Descripción / Detalles del Trabajo Realizado:');

    await setInputValue(hoursInput, '1');
    await setInputValue(minutesInput, '30');
    await setInputValue(descriptionInput, 'Trabajo realizado sin repuestos');

    await tick();

    const submitButton = screen.getByText('Ejecutar y Completar Orden');
    expect(submitButton.disabled).toBe(false);

    await fireEvent.click(submitButton);

    await waitFor(() => {
      expect(executedPayload).toBeTruthy();
      expect(executedPayload.sparePart.ref).toBe('');
      expect(executedPayload.sparePart.name).toBe('');
      expect(executedPayload.sparePart.supplier).toBe('');
      expect(executedPayload.sparePart.price).toBe(0);
    });
  });

  it('agrega y quita repuestos, y solo envía los que quedaron', async () => {
    const { component, container } = render(ExecuteOrderModal, { props: { workOrder: mockWorkOrder } });
    const enviado = vi.fn();
    component.$on('execute', (event) => enviado(event.detail));
    const llenar = async (i, ref, nombre, precio) => {
      await setInputValue(screen.getAllByLabelText('Referencia:')[i], ref);
      await setInputValue(screen.getAllByLabelText('Nombre:')[i], nombre);
      await setInputValue(screen.getAllByLabelText('Proveedor:')[i], 'Repuestos SAS');
      await setInputValue(screen.getAllByLabelText('Precio total:')[i], precio);
    };
    await setInputValue(screen.getByLabelText('Horas empleadas:'), '1');
    await setInputValue(screen.getByLabelText('Descripción / Detalles del Trabajo Realizado:'), 'Cambio de filtros');

    expect(container.querySelectorAll('.spare-part-card')).toHaveLength(1);
    await fireEvent.click(screen.getByText('+ Agregar Repuesto'));
    await fireEvent.click(screen.getByText('+ Agregar Repuesto'));
    expect(container.querySelectorAll('.spare-part-card')).toHaveLength(3);
    await llenar(0, 'R1', 'Filtro', '10000');
    await llenar(1, 'R2', 'Correa', '20000');
    await llenar(2, 'R3', 'Empaque', '5000');

    await fireEvent.click(container.querySelectorAll('.spare-part-card .btn-remove')[1]);
    expect(container.querySelectorAll('.spare-part-card')).toHaveLength(2);

    await fireEvent.click(screen.getByText('Ejecutar y Completar Orden'));
    expect(enviado.mock.calls[0][0].sparePart).toMatchObject({ ref: 'R1 - R3', name: 'Filtro - Empaque', price: 15000 });
  });

  it('no acepta horas con decimales: el servidor guardaría 1.5 como 1 hora', async () => {
    render(ExecuteOrderModal, { props: { workOrder: mockWorkOrder } });
    const boton = screen.getByText('Ejecutar y Completar Orden');
    await setInputValue(screen.getByLabelText(/Descripción \/ Detalles/), 'Hecho');
    await setInputValue(screen.getByLabelText(/Horas empleadas/), '1.5');
    expect(boton.disabled).toBe(true);
    await setInputValue(screen.getByLabelText(/Horas empleadas/), '1');
    expect(boton.disabled).toBe(false);
  });
});
