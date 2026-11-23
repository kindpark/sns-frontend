<script setup lang="ts">
import { useImageViewer } from '@/stores/imageViewer'

/**
 * 글의 이미지 1~4장 (API_SPEC §6.11). X 처럼 장 수에 따라 격자 모양이 바뀐다.
 *  1장: 원래 비율 / 2장: 좌우 / 3장: 왼쪽 큰 것 + 오른쪽 위아래 / 4장: 2x2
 * 누르면 그 장을 크게 본다.
 */
const props = defineProps<{ urls: string[] }>()
const viewer = useImageViewer()
</script>

<template>
  <div v-if="props.urls.length === 1" class="post-images n1">
    <button type="button" class="img-zoom" aria-label="이미지 크게 보기" @click="viewer.openGallery(props.urls, 0)">
      <img :src="props.urls[0]" alt="" class="post-img" loading="lazy" referrerpolicy="no-referrer" />
    </button>
  </div>
  <div v-else-if="props.urls.length" class="post-images grid" :class="`n${Math.min(props.urls.length, 4)}`">
    <button
      v-for="(u, i) in props.urls.slice(0, 4)"
      :key="i"
      type="button"
      class="img-zoom cell"
      :aria-label="`이미지 ${i + 1}/${Math.min(props.urls.length, 4)} 크게 보기`"
      @click="viewer.openGallery(props.urls.slice(0, 4), i)"
    >
      <img :src="u" alt="" loading="lazy" referrerpolicy="no-referrer" />
    </button>
  </div>
</template>
