import { reactive } from 'vue'
import { defineStore } from 'pinia'
import { userApi } from '@/api'

/** 사용자 ID -> 닉네임 캐시. 목록 화면에서 필요한 ID 를 모아 한 번에 조회한다. */
export const useUserStore = defineStore('users', () => {
  const names = reactive<Record<number, string>>({})
  const pending = new Set<number>()

  async function ensure(ids: number[]) {
    const missing = [...new Set(ids)].filter((id) => names[id] === undefined && !pending.has(id))
    if (!missing.length) return
    missing.forEach((id) => pending.add(id))
    try {
      for (let i = 0; i < missing.length; i += 100) {
        const { data } = await userApi.getUsers(missing.slice(i, i + 100))
        data.forEach((u) => (names[u.id] = u.nickname))
      }
    } catch {
      /* 실패하면 '사용자 #id' 로 대체 표시 */
    } finally {
      missing.forEach((id) => pending.delete(id))
    }
  }

  function name(id: number): string {
    return names[id] ?? `사용자 #${id}`
  }

  return { ensure, name }
})
