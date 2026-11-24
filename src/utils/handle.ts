/**
 * @아이디(핸들) 규칙 (API_SPEC §4.1, §8.3). 회원가입과 프로필 수정이 같이 쓴다.
 * 4~15자, 영문 소문자·숫자·_ 만, 첫 글자는 영문. 대문자는 소문자로 바꿔 저장한다.
 */
export const HANDLE_MIN = 4
export const HANDLE_MAX = 15
export const HANDLE_HINT = '영문·숫자·_ 4~15자, 첫 글자는 영문'

/** 앞뒤 공백과 맨 앞 @ 를 떼고 소문자로 */
export function normalizeHandle(raw: string): string {
  return raw.trim().replace(/^@/, '').toLowerCase()
}

/** 쓸 수 없으면 그 이유, 괜찮으면 null. normalizeHandle 을 거친 값을 넣는다 */
export function handleError(handle: string): string | null {
  if (!handle) return '@아이디를 입력하세요.'
  if (!/^[a-z0-9_]+$/.test(handle)) return '@아이디는 영문, 숫자, _ 만 쓸 수 있습니다.'
  if (!/^[a-z]/.test(handle)) return '@아이디의 첫 글자는 영문이어야 합니다.'
  if (handle.length < HANDLE_MIN || handle.length > HANDLE_MAX) return `@아이디는 ${HANDLE_MIN}~${HANDLE_MAX}자여야 합니다.`
  return null
}
