<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useUserStore } from '@/stores/users'

// 프로필 사진. 없거나 불러오지 못하면 이름 첫 글자를 사용자별 색 원 위에 보여준다.
// src 를 넘기면 그 값을 쓰고(프로필 수정 미리보기), 안 넘기면 사용자 캐시에서 찾는다.
const props = withDefaults(defineProps<{ userId: number; size?: number; src?: string | null; name?: string }>(), {
  size: 40,
  src: undefined,
  name: undefined
})
const users = useUserStore()

const url = computed(() => (props.src !== undefined ? props.src : (users.get(props.userId)?.profileImageUrl ?? null)))
const label = computed(() => props.name ?? users.name(props.userId))
// 탈퇴한 사용자는 이름이 '(알 수 없음)' 이라 첫 글자가 '(' 가 된다. '?' 로 보인다
const initial = computed(() => (props.name === undefined && users.isGone(props.userId) ? '?' : label.value.trim().charAt(0).toUpperCase() || '?'))
const hue = computed(() => (props.userId * 47) % 360)

const broken = ref(false)
watch(url, () => (broken.value = false))
</script>

<template>
  <span
    class="avatar"
    :style="{ width: `${size}px`, height: `${size}px`, fontSize: `${Math.round(size * 0.42)}px`, background: `hsl(${hue} 50% 45%)` }"
    aria-hidden="true"
  >
    <img v-if="url && !broken" :src="url" alt="" referrerpolicy="no-referrer" @error="broken = true" />
    <template v-else>{{ initial }}</template>
  </span>
</template>
