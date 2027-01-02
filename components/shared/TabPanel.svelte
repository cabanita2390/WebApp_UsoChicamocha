<script>
  import { createEventDispatcher } from 'svelte';

  /** @type {{ id: string; label: string }[]} */
  export let tabs = [];
  export let activeTab = '';
  /** Oculta la barra de pestañas (vista ampliada del Cronograma). */
  export let hideBar = false;

  const dispatch = createEventDispatcher();

  function switchTab(id) {
    activeTab = id;
    dispatch('tabChange', id);
  }
</script>

<div class="tab-panel">
  {#if !hideBar}
  <div class="tab-bar" role="tablist">
    {#each tabs as tab}
      <button
        role="tab"
        aria-selected={activeTab === tab.id}
        class="tab-btn"
        class:active={activeTab === tab.id}
        on:click={() => switchTab(tab.id)}
      >
        {tab.label}
      </button>
    {/each}
  </div>
  {/if}

  <div class="tab-content" role="tabpanel">
    <slot {activeTab} />
  </div>
</div>

<style>
  .tab-panel {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    background: #f7f7f6;
    border: 1px solid rgba(11, 11, 11, 0.08);
    border-radius: 12px;
  }

  .tab-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
    padding: 8px 12px;
    background: #fff;
    border-bottom: 1px solid rgba(11, 11, 11, 0.08);
    flex-shrink: 0;
  }

  .tab-btn {
    padding: 8px 16px;
    background: transparent;
    border: 0;
    border-radius: 999px;
    cursor: pointer;
    font-family: system-ui, -apple-system, "Segoe UI", sans-serif;
    font-size: 13px;
    color: #33322f;
    white-space: nowrap;
  }

  .tab-btn:hover:not(.active) {
    background: #f5f5f4;
  }

  .tab-btn.active {
    background: #e8f1fb;
    color: #1f5fae;
    font-weight: 650;
  }

  .tab-btn:focus-visible {
    outline: 2px solid #2a78d6;
    outline-offset: -2px;
  }

  .tab-content {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
</style>
