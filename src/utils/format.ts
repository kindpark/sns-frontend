/** 서버는 UTC 기준 LocalDateTime(타임존 없음)을 내려준다. 타임존이 없으면 UTC 로 해석한다. */
export function parseServerDate(value: string): Date {
  const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(value)
  return new Date(hasZone ? value : value + 'Z')
}

/** 상세 화면용: "오후 3:04 · 2026. 11. 12." */
export function fullDate(value: string): string {
  const d = parseServerDate(value)
  const time = d.toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' })
  return `${time} · ${d.toLocaleDateString('ko-KR')}`
}

/** 프로필용: "2026년 11월 가입" */
export function joinedText(value: string): string {
  const d = parseServerDate(value)
  return `${d.getFullYear()}년 ${d.getMonth() + 1}월 가입`
}

export function timeAgo(value: string): string {
  const diff = Math.floor((Date.now() - parseServerDate(value).getTime()) / 1000)
  if (diff < 10) return '방금 전'
  if (diff < 60) return `${diff}초 전`
  if (diff < 3600) return `${Math.floor(diff / 60)}분 전`
  if (diff < 86400) return `${Math.floor(diff / 3600)}시간 전`
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)}일 전`
  return parseServerDate(value).toLocaleDateString('ko-KR')
}
