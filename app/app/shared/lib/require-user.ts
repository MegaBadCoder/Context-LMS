/**
 * Возвращает id текущего юзера, дожидаясь его появления.
 * `useSupabaseUser()` на клиенте заполняется асинхронно (после `onAuthStateChange`),
 * поэтому синхронная проверка в `onMounted` или сразу после монтирования может вернуть null
 * даже у авторизованного юзера.
 *
 * В @nuxtjs/supabase v2 ref содержит decoded JWT payload — id лежит в `sub` (стандарт JWT),
 * а не в `id`. Поддерживаем оба варианта на случай обновления модуля.
 */
export function extractId(u: unknown): string | undefined {
  if (!u || typeof u !== 'object') return undefined
  const obj = u as Record<string, unknown>
  if (typeof obj.id === 'string') return obj.id
  if (typeof obj.sub === 'string') return obj.sub
  return undefined
}

export async function requireUserId(timeoutMs = 5000): Promise<string> {
  const user = useSupabaseUser()
  const initial = extractId(user.value)
  if (initial) return initial

  return new Promise<string>((resolve, reject) => {
    const stop = watch(user, (u) => {
      const id = extractId(u)
      if (id) {
        clearTimeout(timer)
        stop()
        resolve(id)
      }
    })
    const timer = setTimeout(() => {
      stop()
      reject(new Error('Пользователь не авторизован'))
    }, timeoutMs)
  })
}
