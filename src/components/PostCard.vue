<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { postApi } from '@/api'
import { errorMessage } from '@/api/http'
import { postImages, type Post } from '@/api/types'
import PostImages from '@/components/PostImages.vue'
import QuoteDialog from '@/components/QuoteDialog.vue'
import QuotedPostBox from '@/components/QuotedPostBox.vue'
import UserAvatar from '@/components/UserAvatar.vue'
import CharCount from '@/components/CharCount.vue'
import { MAX_POST_LENGTH } from '@/utils/post'
import { useAuthStore } from '@/stores/auth'
import { useUserStore } from '@/stores/users'
import { fullDate, timeAgo } from '@/utils/format'

/**
 * X 스타일 게시글 카드.
 *  - link: 카드 아무 곳이나 누르면 이 글의 스레드(부모 글 + 이 글 + 답글)로 이동
 *  - hideParent: 스레드 화면처럼 부모 글이 이미 위에 보일 때 "원글 보기" 줄을 숨긴다
 *  - large: 스레드에서 지금 보고 있는 글. 글자를 키우고 정확한 작성 시각을 보여준다
 * 본인 글이면 ⋯ 메뉴에서 삭제할 수 있고, 삭제되면 deleted 이벤트로 목록에서 빼게 한다.
 * 🔁 를 누르면 재게시 / 인용하기 메뉴. 인용 글을 쓰면 quoted 이벤트로 새 글을 넘긴다.
 * 인용 글이면 본문 아래에 원글 상자를 그린다 (§6.10).
 */
const props = defineProps<{ post: Post; link?: boolean; hideParent?: boolean; large?: boolean }>()
const emit = defineEmits<{ deleted: [id: number]; quoted: [created: Post] }>()

const router = useRouter()
const auth = useAuthStore()
const users = useUserStore()
const images = computed(() => postImages(props.post))

const likeCount = ref(props.post.likeCount)
const commentCount = ref(props.post.commentCount)
const liked = ref(props.post.liked)
const repostCount = ref(props.post.repostCount ?? 0)
const reposted = ref(props.post.reposted ?? false)
const quoteCount = ref(props.post.quoteCount ?? 0)
// 🔁 옆 숫자는 재게시 + 인용 (X 와 같음, §6.10 [결정]). 저장은 서버가 따로 한다
const shareCount = computed(() => repostCount.value + quoteCount.value)
const busy = ref(false)
const repostBusy = ref(false)
const error = ref('')

watch(
  () => props.post,
  (p) => {
    likeCount.value = p.likeCount
    commentCount.value = p.commentCount
    liked.value = p.liked
    repostCount.value = p.repostCount ?? 0
    reposted.value = p.reposted ?? false
    quoteCount.value = p.quoteCount ?? 0
    content.value = p.content
  }
)

const isMine = computed(() => auth.user?.id === props.post.userId)
const postRoute = computed(() => ({ name: 'post', params: { id: props.post.id } }))
const profileRoute = computed(() => ({ name: 'profile', params: { id: props.post.userId } }))

// 카드 클릭 → 스레드. 안쪽의 링크·버튼을 눌렀거나 글자를 드래그해 선택한 경우는 제외한다.
function openThread(e: MouseEvent) {
  if (!props.link) return
  // 인용하기 창(dialog)도 카드 안에 있으므로 그 안의 클릭은 무시한다
  if ((e.target as HTMLElement).closest('a, button, input, textarea, dialog')) return
  if (window.getSelection()?.toString()) return
  if (e.ctrlKey || e.metaKey) {
    window.open(router.resolve(postRoute.value).href, '_blank')
    return
  }
  router.push(postRoute.value)
}

async function toggleLike() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const { data } = await postApi.toggleLike(props.post.id)
    liked.value = data.liked
    likeCount.value = Math.max(0, likeCount.value + (data.liked ? 1 : -1))
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    busy.value = false
  }
}

// 재게시: 숫자는 화면 값에 ±1 하지 않고 서버가 돌려준 값을 그대로 쓴다 (§6.8)
async function toggleRepost() {
  closeShareMenu()
  if (repostBusy.value) return
  repostBusy.value = true
  error.value = ''
  try {
    const { data } = await postApi.toggleRepost(props.post.id)
    reposted.value = data.reposted
    repostCount.value = data.repostCount
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    repostBusy.value = false
  }
}

// ⋯ 메뉴: 열려 있을 때만 바깥 클릭을 감지한다
const menuOpen = ref(false)
const menuEl = ref<HTMLElement | null>(null)
function onOutside(e: MouseEvent) {
  if (!menuEl.value?.contains(e.target as Node)) closeMenu()
}
function closeMenu() {
  menuOpen.value = false
  document.removeEventListener('click', onOutside, true)
}
function toggleMenu() {
  if (menuOpen.value) return closeMenu()
  menuOpen.value = true
  document.addEventListener('click', onOutside, true)
}
onBeforeUnmount(closeMenu)

// 🔁 메뉴: 재게시 / 인용하기. ⋯ 메뉴와 같은 방식으로 바깥 클릭에 닫힌다
const shareOpen = ref(false)
const shareEl = ref<HTMLElement | null>(null)
function onShareOutside(e: MouseEvent) {
  if (!shareEl.value?.contains(e.target as Node)) closeShareMenu()
}
function closeShareMenu() {
  shareOpen.value = false
  document.removeEventListener('click', onShareOutside, true)
}
function toggleShareMenu() {
  if (shareOpen.value) return closeShareMenu()
  shareOpen.value = true
  document.addEventListener('click', onShareOutside, true)
}
onBeforeUnmount(closeShareMenu)

const quoting = ref(false)
function openQuote() {
  closeShareMenu()
  quoting.value = true
}
function onQuoted(created: Post) {
  quoteCount.value += 1
  emit('quoted', created)
}

// 수정: ⋯ 메뉴 → 본문 자리에 입력창. 이미지는 그대로 두고 본문만 바꾼다 (§6.3)
const content = ref(props.post.content)
const editing = ref(false)
const draft = ref('')
const saving = ref(false)
function startEdit() {
  closeMenu()
  draft.value = content.value
  error.value = ''
  editing.value = true
}
function cancelEdit() {
  editing.value = false
}
async function saveEdit() {
  const text = draft.value.trim()
  if (!text) return
  saving.value = true
  error.value = ''
  try {
    const { data } = await postApi.update(props.post.id, text, images.value)
    content.value = data.content
    editing.value = false
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    saving.value = false
  }
}

const deleting = ref(false)
async function remove() {
  closeMenu()
  if (!window.confirm('이 게시물을 삭제할까요? 삭제하면 되돌릴 수 없습니다.')) return
  deleting.value = true
  error.value = ''
  try {
    await postApi.remove(props.post.id)
    emit('deleted', props.post.id)
  } catch (e) {
    error.value = errorMessage(e)
  } finally {
    deleting.value = false
  }
}

defineExpose({
  /** 답글을 달거나 지웠을 때 💬 숫자만 바로 맞춘다 */
  bumpReply: (delta = 1) => {
    commentCount.value = Math.max(0, commentCount.value + delta)
  }
})
</script>

<template>
  <article class="card post" :class="{ clickable: link, large, deleting }" @click="openThread">
    <RouterLink :to="profileRoute" class="post-avatar" :aria-label="`${users.name(post.userId)} 프로필`">
      <UserAvatar :user-id="post.userId" :size="large ? 48 : 40" />
    </RouterLink>

    <div class="post-body">
      <!-- 피드에서 팔로우한 사람의 재게시로 들어온 카드 (§7.0) -->
      <p v-if="post.repostedBy" class="muted repost-by">
        🔁
        <RouterLink :to="{ name: 'profile', params: { id: post.repostedBy } }">{{
          users.name(post.repostedBy)
        }}</RouterLink>님이 재게시함
      </p>
      <header class="post-head">
        <RouterLink :to="profileRoute" class="post-author">{{ users.name(post.userId) }}</RouterLink>
        <span class="muted post-handle">{{ users.handle(post.userId) }}</span>
        <template v-if="!large">
          <span class="muted" aria-hidden="true">·</span>
          <RouterLink v-if="link" :to="postRoute" class="muted" :title="fullDate(post.createdAt)">
            {{ timeAgo(post.createdAt) }}
          </RouterLink>
          <span v-else class="muted" :title="fullDate(post.createdAt)">{{ timeAgo(post.createdAt) }}</span>
        </template>

        <div v-if="isMine" ref="menuEl" class="menu-wrap">
          <button
            class="btn ghost icon"
            aria-label="게시물 메뉴"
            :aria-expanded="menuOpen"
            :disabled="deleting"
            @click="toggleMenu"
          >
            ⋯
          </button>
          <div v-if="menuOpen" class="menu" role="menu">
            <button class="menu-item" role="menuitem" @click="startEdit">수정</button>
            <button class="menu-item danger" role="menuitem" @click="remove">삭제</button>
          </div>
        </div>
      </header>

      <p v-if="post.parentId != null && !hideParent" class="reply-to">
        <RouterLink :to="{ name: 'post', params: { id: post.parentId } }">↩ 답글 · 원글 보기</RouterLink>
      </p>

      <!-- 수정 중이면 본문 자리에 입력창. 카드 클릭(스레드 이동)이 일어나지 않게 click 을 막는다 -->
      <div v-if="editing" class="edit-box" @click.stop>
        <textarea v-model="draft" rows="3" :maxlength="MAX_POST_LENGTH" :disabled="saving" />
        <CharCount :text="draft" :max="MAX_POST_LENGTH" />
        <div class="edit-actions">
          <button class="btn ghost" :disabled="saving" @click="cancelEdit">취소</button>
          <button class="btn primary" :disabled="saving || !draft.trim()" @click="saveEdit">
            {{ saving ? '저장 중…' : '저장' }}
          </button>
        </div>
      </div>
      <p v-else class="content">{{ content }}</p>
      <PostImages :urls="images" />
      <QuotedPostBox v-if="post.quoteId != null" :quote-id="post.quoteId" :post="post.quotedPost" />

      <p v-if="large" class="muted post-date">{{ fullDate(post.createdAt) }}</p>

      <footer class="post-foot">
        <RouterLink v-if="link" :to="postRoute" class="btn ghost action" title="답글">
          💬 <span>{{ commentCount }}</span>
        </RouterLink>
        <span v-else class="btn ghost action static" title="답글">💬 <span>{{ commentCount }}</span></span>
        <div ref="shareEl" class="share-wrap">
          <button
            class="btn ghost action repost"
            :class="{ active: reposted }"
            :disabled="repostBusy"
            aria-haspopup="menu"
            :aria-expanded="shareOpen"
            :title="`재게시 ${repostCount} · 인용 ${quoteCount}`"
            @click="toggleShareMenu"
          >
            🔁 <span>{{ shareCount }}</span>
          </button>
          <div v-if="shareOpen" class="menu share-menu" role="menu">
            <button class="menu-item" role="menuitem" @click="toggleRepost">
              {{ reposted ? '재게시 취소' : '재게시' }}
            </button>
            <button class="menu-item" role="menuitem" @click="openQuote">인용하기</button>
          </div>
        </div>
        <button
          class="btn ghost action"
          :class="{ active: liked }"
          :disabled="busy"
          :aria-pressed="liked"
          :title="liked ? '좋아요 취소' : '좋아요'"
          @click="toggleLike"
        >
          {{ liked ? '❤️' : '🤍' }} <span>{{ likeCount }}</span>
        </button>
      </footer>
      <p v-if="error" class="error">{{ error }}</p>
    </div>
    <QuoteDialog v-if="quoting" :post="post" @close="quoting = false" @quoted="onQuoted" />
  </article>
</template>
