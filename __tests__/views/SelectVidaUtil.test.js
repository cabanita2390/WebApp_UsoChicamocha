import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/svelte';
import Harness from './HarnessVidaUtil.svelte';
import SelectVidaUtil from '../../components/views/subestaciones/config/SelectVidaUtil.svelte';

describe('SelectVidaUtil', () => {
  it('ofrece los plazos de siempre y «Otro…»', () => {
    render(SelectVidaUtil, { value: 'm6' });
    const select = screen.getByLabelText('Se cambia cada');
    const textos = [...select.options].map((o) => o.textContent);
    expect(textos).toContain('6 meses');
    expect(textos).toContain('8.000 horas');
    expect(textos.at(-1)).toBe('Otro…');
    expect(select.value).toBe('m6');
  });

  it('un valor guardado que no es de la lista se ve como tal, no en blanco', () => {
    render(SelectVidaUtil, { value: 'h5000' });
    const select = screen.getByLabelText('Se cambia cada');
    expect(select.options[select.selectedIndex].textContent).toBe('5.000 horas');
  });

  it('«Otro…» pide cantidad y unidad y deja el valor en el formato de siempre', async () => {
    render(Harness, { value: '' });
    const select = screen.getByLabelText('Se cambia cada');
    await fireEvent.change(select, { target: { value: '__otro' } });
    await fireEvent.input(screen.getByLabelText('Se cambia cada: cantidad'), { target: { value: '3000' } });
    expect(screen.getByTestId('valor').textContent).toBe('h3000');
    // El selector sigue en «Otro…» mientras se escribe.
    expect(select.value).toBe('__otro');
    await fireEvent.change(screen.getByLabelText('Se cambia cada: unidad'), { target: { value: 'meses' } });
    expect(screen.getByTestId('valor').textContent).toBe('m3000');
  });

  it('elegir un plazo de la lista cierra «Otro…»', async () => {
    render(Harness, { value: 'h5000' });
    const select = screen.getByLabelText('Se cambia cada');
    await fireEvent.change(select, { target: { value: '__otro' } });
    expect(screen.getByLabelText('Se cambia cada: cantidad').value).toBe('5000');
    await fireEvent.change(select, { target: { value: 'm12' } });
    expect(screen.queryByLabelText('Se cambia cada: cantidad')).toBeNull();
    expect(screen.getByTestId('valor').textContent).toBe('m12');
  });
});
