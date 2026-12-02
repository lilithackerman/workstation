<script setup>
const WS = window.WS;
</script>

<template>
  <div class="page">
    <div class="empty">
      <span class="empty-ic" v-html="WS.ui.icon('compass')"></span>
      <strong>页面不存在</strong>
      <p>检查一下地址，或者回到工作台。</p>
      <a class="btn sm primary" href="#/dashboard">回到工作台</a>
    </div>
  </div>
</template>
