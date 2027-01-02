<script>
  import SelectVidaUtil from "../../components/views/subestaciones/config/SelectVidaUtil.svelte";
  export let value = "";
</script>
<SelectVidaUtil bind:value />
<output data-testid="valor">{value}</output>
