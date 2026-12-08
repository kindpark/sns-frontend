import { reactive } from 'vue'
import { defineStore } from 'pinia'
import { userApi } from '@/api'
import type { PublicUser } from '@/api/types'

/** 사용자 ID -> 공개 정보 캐시. 목록 화면에서 필요한 ID 를 모아 한 번에 조회한다. */
export const useUserStore = defineStore('users', () => {
  const byId = reactive<Record<number, PublicUser>>({})
  const pending = new Set<number>()

  async function ensure(ids: (number | null | undefined)[]) {
    // null 이 섞이면 ?ids=1,,3 처럼 나가 묶음 조회 전체가 실패한다. 먼저 걸러 낸다
    const valid = ids.filter((id): id is number => id != null)
    const missing = [...new Set(valid)].filter((id) => byId[id] === undefined && !pending.has(id))
    if (!missing.length) return
    missing.forEach((id) => pending.add(id))
    try {
      for (let i = 0; i < missing.length; i += 100) {
        const { data } = await userApi.getUsers(missing.slice(i, i + 100))
        data.forEach((u) => (byId[u.id] = u))
      }
    } catch {
      /* 실패하면 '사용자 #id' 로 대체 표시 */
    } finally {
      missing.forEach((id) => pending.delete(id))
    }
  }

  function get(id: number): PublicUser | undefined {
    return byId[id]
  }

  function name(id: number): string {
    return byId[id]?.nickname ?? `사용자 #${id}`
  }

  /** X 의 @아이디 자리. handle 이 아직 없으면 #id 로 대신한다 */
  function handle(id: number): string {
    const h = byId[id]?.handle
    return h ? `@${h}` : `#${id}`
  }

  /** 프로필을 받았거나 수정했을 때 캐시를 맞춘다 (카드의 이름·사진이 바로 바뀐다) */
  function put(u: Partial<PublicUser> & { id: number }) {
    const prev = byId[u.id] ?? { id: u.id, nickname: `사용자 #${u.id}`, profileImageUrl: null, bio: null }
    byId[u.id] = { ...prev, ...u }
  }

  return { ensure, get, name, handle, put }
})
