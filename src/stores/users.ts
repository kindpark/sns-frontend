import { reactive } from 'vue'
import { defineStore } from 'pinia'
import { userApi } from '@/api'
import type { PublicUser } from '@/api/types'

/** 사용자 ID -> 공개 정보 캐시. 목록 화면에서 필요한 ID 를 모아 한 번에 조회한다. */
export const useUserStore = defineStore('users', () => {
  const byId = reactive<Record<number, PublicUser>>({})
  /**
   * 탈퇴한(또는 없는) 사용자. 조회가 성공했는데 응답에 빠진 ID 만 넣는다.
   * 조회 자체가 실패하면 넣지 않는다: user-service 가 잠깐 죽었다고 모두 탈퇴한 것처럼 보이면 안 된다
   */
  const gone = reactive<Record<number, true>>({})
  const pending = new Set<number>()

  async function ensure(ids: (number | null | undefined)[]) {
    // null 이 섞이면 ?ids=1,,3 처럼 나가 묶음 조회 전체가 실패한다. 먼저 걸러 낸다
    const valid = ids.filter((id): id is number => id != null)
    await fetchUsers(valid.filter((id) => byId[id] === undefined && !gone[id]))
  }

  /** 이미 받은 사용자도 다시 조회한다. 보고 있는 사이 이름을 바꾸거나 탈퇴한 것을 새로고침 없이 반영할 때 */
  async function refresh(ids: number[]) {
    await fetchUsers(ids)
  }

  async function fetchUsers(ids: number[]) {
    const missing = [...new Set(ids)].filter((id) => !pending.has(id))
    if (!missing.length) return
    missing.forEach((id) => pending.add(id))
    try {
      for (let i = 0; i < missing.length; i += 100) {
        const asked = missing.slice(i, i + 100)
        const { data } = await userApi.getUsers(asked)
        data.forEach((u) => {
          byId[u.id] = u
          delete gone[u.id]
        })
        const found = new Set(data.map((u) => u.id))
        for (const id of asked) {
          if (found.has(id)) continue
          gone[id] = true
          delete byId[id]
        }
      }
    } catch {
      /* 실패하면 갖고 있던 정보를 그대로 쓰고, 없으면 '사용자 #id' 로 대체 표시 */
    } finally {
      missing.forEach((id) => pending.delete(id))
    }
  }

  function get(id: number): PublicUser | undefined {
    return byId[id]
  }

  function isGone(id: number): boolean {
    return gone[id] === true
  }

  function name(id: number): string {
    if (gone[id]) return '(알 수 없음)'
    return byId[id]?.nickname ?? `사용자 #${id}`
  }

  /** X 의 @아이디 자리. handle 이 아직 없으면 #id 로 대신한다. 탈퇴한 사용자는 비운다 */
  function handle(id: number): string {
    if (gone[id]) return ''
    const h = byId[id]?.handle
    return h ? `@${h}` : `#${id}`
  }

  /** 프로필을 받았거나 수정했을 때 캐시를 맞춘다 (카드의 이름·사진이 바로 바뀐다) */
  function put(u: Partial<PublicUser> & { id: number }) {
    const prev = byId[u.id] ?? { id: u.id, nickname: `사용자 #${u.id}`, profileImageUrl: null, bio: null }
    byId[u.id] = { ...prev, ...u }
    delete gone[u.id]
  }

  return { ensure, refresh, get, isGone, name, handle, put }
})
