<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { postApi } from '@/api'
import { errorMessage, isMissingApi } from '@/api/http'
import UserAvatar from '@/components/UserAvatar.vue'
import { useUserStore } from '@/stores/users'

/**
 * 좋아요 누른 사람 목록 창 (§6.7). 최근에 누른 순.
 * 서버는 id 만 주므로(서비스 경계) 이름·사진은 사용자 캐시가 GET /users?ids= 로 한 번에 받는다.
 */
const props = defineProps<{ postId: number }>()
const emit = defineEmits<{ close: [] }>()

const users = useUserStore()
const dlg = ref<HTMLDialogElement | null>(null)

const ids = ref<number[]>([])
const nextCursor = ref<number | null>(null)
const loading = ref(false)
const loaded = ref(false)
const error = ref('')

async function load() {
  if (loading.value) return
  loading.value = true
  error.value = ''
  try {
    const { data } = await postApi.likeUsers(props.postId, nextCursor.value)
    // 이름을 받은 뒤에 그려야 '사용자 #id' 가 잠깐 보였다 바뀌지 않는다. 실패해도 ensure 는 던지지 않는다
    await users.ensure(data.userIds)
    // 보는 사이 취소했다 다시 누른 사람이 두 번 나오지 않게 거른다
    ids.value = [...new Set([...ids.value, ...data.userIds])]
    nextCursor.value = data.nextCursor
    loaded.value = true
  } catch (e) {
    error.value = isMissingApi(e)
      ? '백엔드에 좋아요 목록 API(GET /posts/{id}/likes)가 아직 없습니다.'
      : errorMessage(e)
  } finally {
    loading.value = false
  }
}

onMounted(() => {
  dlg.value?.showModal()
  void load()
})

function close() {
  dlg.value?.close() // 네이티브 close 이벤트가 emit('close') 를 부른다 (Esc 로 닫아도 같음)
}
function onBackdrop(e: MouseEvent) {
  if (e.target === dlg.value) close()
}
</script>

<template>
  <dialog ref="dlg" class="dialog" aria-labelledby="like-users-title" @close="emit('close')" @click="onBackdrop">
    <div class="dialog-body">
      <div class="dialog-head">
        <button type="button" class="btn ghost icon" aria-label="닫기" @click="close">✕</button>
        <h2 id="like-users-title">좋아요 누른 사람</h2>
      </div>

      <ul v-if="ids.length" class="follow-list">
        <li v-for="id in ids" :key="id" class="follow-row">
          <RouterLink :to="{ name: 'profile', params: { id } }" class="follow-who" @click="close">
            <UserAvatar :user-id="id" :size="44" />
            <span class="follow-text">
              <strong>{{ users.name(id) }}</strong>
              <small class="muted">{{ users.handle(id) }}</small>
              <span v-if="users.get(id)?.bio" class="follow-bio">{{ users.get(id)?.bio }}</span>
            </span>
          </RouterLink>
        </li>
      </ul>
      <p v-else-if="loaded" class="muted center">아직 좋아요를 누른 사람이 없습니다.</p>
      <p v-else-if="loading" class="muted center">불러오는 중…</p>

      <p v-if="error" class="error">{{ error }}</p>
      <div v-if="error || nextCursor != null" class="center">
        <button type="button" class="btn" :disabled="loading" @click="load">
          {{ loading ? '불러오는 중…' : error ? '다시 시도' : '더 보기' }}
        </button>
      </div>
    </div>
  </dialog>
</template>
