<script>
  /**
   * Asistente «Pasar a tipo»: crea un tipo de equipo con los elementos de uno o varios conjuntos (un motor que está en
   * Eléctrico «Motores» y en Electromecánico «Motor») y se lo pone a sus equipos. «Ver qué hará» no guarda nada: dice los
   * componentes que saldrían, los equipos que toman el tipo y lo que se queda en el conjunto. «Crear tipo» lo hace.
   */
  import { createEventDispatcher } from "svelte";
  import { atraparFoco } from "../../../../lib/atraparFoco.js";
  import { substationAdmin } from "../../../../stores/substationAdmin.js";
  import { disciplinas, disciplinaLabel } from "../../../../stores/disciplinas.js";
  import { ROLES, hayPar, problemaPasarATipo, cuerpoPasarATipo } from "../../../../utils/tipoEquipo.js";

  /** Todos los conjuntos (activos e inactivos). */
  export let conjuntos = [];

  const dispatch = createEventDispatcher();

  // Solo los conjuntos de las disciplinas con equipos: el back dice cuáles son.
  $: codigos = $disciplinas.filter((d) => d.usaEquipos).map((d) => d.codigo);
  $: opciones = conjuntos
    .filter((c) => c.activa !== false && codigos.includes(c.disciplina))
    .sort((a, b) => codigos.indexOf(a.disciplina) - codigos.indexOf(b.disciplina) || a.nombre.localeCompare(b.nombre, "es"));

  let elegidos = [];
  let nombre = "";
  let rol = "";
  let porDefecto = false;
  let simulacion = null;
  let trabajando = "";
  let error = "";

  $: ids = elegidos.map(Number);
  $: conPar = hayPar(conjuntos, ids);
  $: datos = { conjuntoIds: elegidos, nombre, rol: conPar ? rol : "", porDefecto };
  $: problema = problemaPasarATipo(datos, conjuntos);

  // Lo que se vio al simular ya no vale si se cambia algo.
  let firma = "";
  $: if (simulacion && JSON.stringify(datos) !== firma) simulacion = null;

  function alternar(id, marcado) {
    elegidos = marcado ? [...new Set([...elegidos, String(id)])] : elegidos.filter((x) => x !== String(id));
  }

  async function pedir(simular) {
    if (problema || trabajando) return;
    trabajando = simular ? "simular" : "crear";
    error = "";
    try {
      const r = await substationAdmin.pasarATipo(cuerpoPasarATipo(datos, simular));
      if (simular) {
        simulacion = r;
        firma = JSON.stringify(datos);
      } else {
        dispatch("creado", r?.tipo ?? r);
      }
    } catch (e) {
      error = e.message;
    } finally {
      trabajando = "";
    }
  }

  const cerrar = () => dispatch("cerrar");
  const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
</script>

<svelte:window on:keydown={(e) => e.key === "Escape" && !trabajando && cerrar()} />

<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
<div class="sub-overlay" on:click|self={() => !elegidos.length && !nombre && cerrar()}>
  <div class="sub-modal pasar" role="dialog" aria-modal="true" aria-label="Pasar a tipo" use:atraparFoco>
    <div class="sub-modal-head">
      <span class="sub-modal-title">Pasar a tipo</span>
      <button class="sub-modal-x" aria-label="Cerrar" on:click={cerrar}>×</button>
    </div>
    <div class="sub-modal-body">
      <span class="sub-field-hint">Crea un tipo con los elementos de los conjuntos que elijas y se lo pone a sus equipos. Los elementos también se quedan en el conjunto mientras haya celulares con la app anterior; a los equipos con el tipo se les pregunta solo lo del tipo.</span>

      <fieldset class="conjuntos">
        <legend>Conjuntos</legend>
        {#each opciones as c (c.id)}
          <label class="check"><input type="checkbox" checked={elegidos.includes(String(c.id))}
            on:change={(e) => alternar(c.id, e.currentTarget.checked)} />{c.nombre}<span class="disc">{" · "}{disciplinaLabel(c.disciplina)}</span></label>
        {:else}
          <span class="gris">No hay conjuntos con equipos.</span>
        {/each}
      </fieldset>

      <div class="dos-campos">
        <label class="sub-field">Nombre del tipo
          <input class="sub-input" bind:value={nombre} maxlength="120" placeholder="Ej. Motor WEG 150 HP" />
        </label>
        {#if conPar}
          <label class="sub-field">¿De qué equipo de la línea son?
            <select class="sub-select" bind:value={rol}>
              <option value="">Elegir…</option>
              {#each ROLES.filter((r) => r.value === "MOTOR" || r.value === "BOMBA") as r (r.value)}<option value={r.value}>{r.label}</option>{/each}
            </select>
            <span class="sub-field-hint">En una línea motor-bomba, a qué equipo van sus componentes.</span>
          </label>
        {/if}
      </div>

      <label class="check"><input type="checkbox" bind:checked={porDefecto} />Que los equipos que nazcan en la primera visita sean de este tipo</label>
      {#if conPar}
        <span class="sub-field-hint">En una línea motor-bomba: {rol === "BOMBA" ? "la bomba" : "el motor"} de una línea nueva nace con este tipo.</span>
      {/if}

      {#if simulacion}
        <div class="resultado" role="region" aria-label="Lo que hará">
          <strong>Así quedaría «{simulacion.nombre}»</strong>
          <span class="mini-t">Componentes ({simulacion.componentes?.length ?? 0})</span>
          <ul>
            {#each simulacion.componentes ?? [] as c}
              <li>{c.nombre} · {(c.disciplinas ?? []).map(disciplinaLabel).join(", ") || "solo F18"}
                <span class="gris"> · {plural(c.repuestos ?? 0, "repuesto", "repuestos")} · {plural(c.medidas ?? 0, "medida", "medidas")}</span></li>
            {/each}
          </ul>
          <span class="mini-t">Equipos que toman el tipo ({simulacion.equipos?.length ?? 0})</span>
          <ul>{#each simulacion.equipos ?? [] as e}<li>{e}</li>{:else}<li class="gris">Ninguno todavía.</li>{/each}</ul>
          {#if simulacion.equiposQueNoLoToman?.length}
            <span class="mini-t">Equipos que no lo toman ({simulacion.equiposQueNoLoToman.length})</span>
            <ul>{#each simulacion.equiposQueNoLoToman as e}<li>{e}</li>{/each}</ul>
          {/if}
          <span class="mini-t">Se queda solo en el conjunto (no pasa al tipo)</span>
          <ul>{#each simulacion.quedanEnElConjunto ?? [] as e}<li>{e}</li>{:else}<li class="gris">Nada.</li>{/each}</ul>
        </div>
      {/if}

      {#if error}<div class="sub-field-error" role="alert">{error}</div>{/if}
    </div>
    <div class="sub-modal-foot">
      {#if problema && (elegidos.length || nombre)}<span class="gris">{problema}</span>{/if}
      <span class="espacio"></span>
      <button type="button" class="sub-btn" on:click={cerrar} disabled={!!trabajando}>Cancelar</button>
      <button type="button" class="sub-btn" disabled={!!problema || !!trabajando} on:click={() => pedir(true)}>
        {trabajando === "simular" ? "Mirando…" : "Ver qué hará"}</button>
      <button type="button" class="sub-btn-primary" disabled={!!problema || !!trabajando} on:click={() => pedir(false)}>
        {trabajando === "crear" ? "Creando…" : "Crear tipo"}</button>
    </div>
  </div>
</div>

<style>
  .pasar {
    max-width: 640px;
    /* Con la simulación (14 componentes, 12 equipos…) es más alto que la pantalla: se recorre adentro y
       «Crear tipo» siempre se alcanza (como CrearOrdenModal). */
    max-height: calc(100vh - 40px);
    overflow-y: auto;
  }
  .conjuntos {
    display: flex;
    flex-direction: column;
    gap: 6px;
    border: 1px solid #ebe9e4;
    border-radius: 8px;
    padding: 8px 12px;
    max-height: 220px;
    overflow-y: auto;
  }
  .conjuntos legend {
    font-size: 13px;
    font-weight: 600;
    padding: 0 4px;
  }
  .check {
    display: inline-flex;
    gap: 6px;
    align-items: center;
    font-size: 14px;
  }
  .disc,
  .gris {
    color: #6b6a66;
    font-size: 13px;
  }
  .dos-campos {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    gap: 12px;
  }
  .resultado {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 10px 12px;
    border: 1px solid #d9e4f2;
    border-radius: 8px;
    background: #f7faff;
    font-size: 13px;
  }
  .resultado ul {
    margin: 0 0 4px;
    padding-left: 18px;
  }
  .mini-t {
    font-weight: 600;
  }
  .espacio {
    flex: 1;
  }
</style>
