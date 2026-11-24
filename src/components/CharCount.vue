<script setup lang="ts">
/** 글자 수. 한도에 가까워졌을 때(90%)만 보인다. 세는 법은 textarea maxlength, 서버 @Size 와 같다 */
defineProps<{ text: string; max: number }>()
</script>

<template>
  <small v-if="text.length >= max * 0.9" class="char-count" :class="{ error: text.length >= max }" aria-live="polite">
    {{ text.length }}/{{ max }}
  </small>
</template>
