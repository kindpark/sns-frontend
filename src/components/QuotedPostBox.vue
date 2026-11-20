<script lang="ts">
import { postApi } from '@/api'
import type { Post } from '@/api/types'

// 같은 원글을 여러 카드가 인용해도 한 번만 부른다 (모든 상자가 함께 쓰는 캐시)
const cache = new Map<number, Promise<Post | null>>()
function fetchOnce(id: number) {
  if (!cache.has(id)) cache.set(id, postApi.get(id).then((r) => r.data).catch(() => null))
  return cache.get(id)!
}
</script>

<script setup lang="ts">
import { ref, watch } from 'vue'
import UserAvatar from '@/components/UserAvatar.vue'
import { useUserStore } from '@/stores/users'
import { timeAgo } from '@/utils/format'

/**
 * 인용 글 안에 들어가는 원글 상자 (§6.10).
 *  - post 가 오면 그대로 그린다 (서버가 quotedPost 를 채워 준 경우, 또는 인용 작성 창의 미리보기)
 *  - post 가 null 이면 원글이 삭제된 것 → "삭제된 게시물"
 *  - post 가 undefined 면 백엔드가 아직 quotedPost 를 안 채우는 것 → quoteId 로 직접 불러온다
 * 상자는 한 단계만 그린다. 원글이 또 인용 글이어도 그 안의 상자는 그리지 않는다.
 */
const props = defineProps<{ quoteId: number; post?: Post | null; nolink?: boolean }>()

const users = useUserStore()
const shown = ref<Post | null>(null)
const missing = ref(false)

watch(
  () => [props.quoteId, props.post] as const,
  async ([id, post]) => {
    const p = post === undefined ? await fetchOnce(id) : post
    shown.value = p
    missing.value = p == null
    if (p) await users.ensure([p.userId])
  },
  { immediate: true }
)
</script>

<template>
  <p v-if="missing" class="quoted quoted-missing muted">삭제되었거나 볼 수 없는 게시물입니다.</p>
  <template v-else-if="shown">
    <div v-if="nolink" class="quoted">
      <span class="quoted-head">
        <UserAvatar :user-id="shown.userId" :size="20" />
        <strong>{{ users.name(shown.userId) }}</strong>
        <span class="muted">{{ users.handle(shown.userId) }} · {{ timeAgo(shown.createdAt) }}</span>
      </span>
      <span class="quoted-content">{{ shown.content }}</span>
      <img v-if="shown.imageUrl" :src="shown.imageUrl" alt="" class="quoted-img" loading="lazy" referrerpolicy="no-referrer" />
    </div>
    <RouterLink v-else :to="{ name: 'post', params: { id: shown.id } }" class="quoted">
      <span class="quoted-head">
        <UserAvatar :user-id="shown.userId" :size="20" />
        <strong>{{ users.name(shown.userId) }}</strong>
        <span class="muted">{{ users.handle(shown.userId) }} · {{ timeAgo(shown.createdAt) }}</span>
      </span>
      <span class="quoted-content">{{ shown.content }}</span>
      <img v-if="shown.imageUrl" :src="shown.imageUrl" alt="" class="quoted-img" loading="lazy" referrerpolicy="no-referrer" />
    </RouterLink>
  </template>
</template>
