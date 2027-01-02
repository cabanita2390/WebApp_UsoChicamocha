<script>
  /**
   * «¿Cómo está organizado?»: el dibujo de cómo se conectan las cosas de Configuración. Plegable; se
   * muestra abierto solo la primera vez (se recuerda en este navegador).
   */
  import { CLAVE_ORGANIZACION_VISTA } from "../../../../utils/configuracion.js";

  const leer = () => {
    try {
      return localStorage.getItem(CLAVE_ORGANIZACION_VISTA) === "1";
    } catch {
      return true;
    }
  };
  let abierto = !leer();

  function alternar(e) {
    abierto = e.currentTarget.open;
    try {
      localStorage.setItem(CLAVE_ORGANIZACION_VISTA, "1");
    } catch {
      /* sin almacenamiento: se vuelve a mostrar abierto la próxima vez */
    }
  }

  const COLUMNAS = [
    { t: "Dónde", cajas: [
      ["Estación", "Surba, Ayalas…"],
      ["Línea de bombeo", "solo en Electromecánico: un motor y su bomba"],
      ["Equipo", "Bomba 1 de Surba, con su ficha F18"],
    ] },
    { t: "Qué se revisa", cajas: [
      ["Disciplina", "Civil, Eléctrico, Electromecánico"],
      ["Conjunto", "lo que el operario elige en la visita"],
      ["Elemento", "lo que marca: Rodamientos de la bomba"],
    ] },
    { t: "Con qué", cajas: [
      ["Tipo de equipo", "las piezas y el preventivo del F18"],
      ["Lista de repuestos", "las referencias que elige al cambiar una pieza"],
    ] },
  ];
</script>

<details class="sub-card organizacion" open={abierto} on:toggle={alternar}>
  <summary>¿Cómo está organizado?</summary>
  <div class="columnas">
    {#each COLUMNAS as c (c.t)}
      <div class="columna">
        <span class="col-t">{c.t}</span>
        {#each c.cajas as [nombre, frase], i (nombre)}
          {#if i > 0}<span class="flecha" aria-hidden="true">↓</span>{/if}
          <div class="caja"><strong>{nombre}</strong><span>{frase}</span></div>
        {/each}
      </div>
    {/each}
  </div>
  <p class="nota">
    Un equipo aparece en un conjunto de cada disciplina. Así el Motor 1 se revisa en Eléctrico y en Electromecánico
    y tiene una sola hoja de vida.
  </p>
</details>

<style>
  .organizacion {
    padding: 12px 18px;
    margin-bottom: 14px;
  }
  summary {
    cursor: pointer;
    font-size: 15px;
    font-weight: 700;
    min-height: 32px;
    display: flex;
    align-items: center;
  }
  summary:focus-visible {
    outline: 2px solid #2a78d6;
    outline-offset: 2px;
  }
  .columnas {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 18px;
    margin-top: 12px;
  }
  .columna {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 4px;
  }
  .col-t {
    font-size: 13px;
    font-weight: 700;
    color: #52514e;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .caja {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 10px 12px;
    border: 1px solid #e3e1dc;
    border-radius: 10px;
    background: #fbfaf8;
    font-size: 14px;
  }
  .caja span {
    color: #52514e;
  }
  .flecha {
    text-align: center;
    color: #898781;
    font-size: 14px;
  }
  .nota {
    margin: 12px 0 4px;
    font-size: 14px;
    color: #3f3e3b;
  }
  @media (max-width: 760px) {
    .columnas {
      grid-template-columns: 1fr;
    }
  }
</style>
