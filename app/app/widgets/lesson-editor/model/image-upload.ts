import { toast } from 'vue-sonner'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '~~/types/database.types'

export async function pickAndUploadImage(
  client: SupabaseClient<Database>,
  authUid: string,
): Promise<string | null> {
  const input = document.createElement('input')
  input.type = 'file'
  input.accept = 'image/*'
  input.style.position = 'fixed'
  input.style.top = '-9999px'
  input.style.left = '-9999px'
  document.body.appendChild(input)

  let url: string | null = null

  try {
    const file = await new Promise<File | null>((resolve) => {
      input.addEventListener('change', () => {
        if (!input.files || input.files.length === 0) {
          resolve(null)
        } else {
          resolve(input.files[0] ?? null)
        }
      })
      // Resolve null if user cancels (focus returns to window without change)
      window.addEventListener(
        'focus',
        () => {
          setTimeout(() => {
            if (!input.files || input.files.length === 0) {
              resolve(null)
            }
          }, 300)
        },
        { once: true },
      )
      input.click()
    })

    if (file === null) {
      return null
    }

    if (!file.type.startsWith('image/')) {
      toast.error('Нужен файл изображения')
      return null
    }

    if (file.size > 10 * 1024 * 1024) {
      toast.error('Слишком большой файл (максимум 10 МБ)')
      return null
    }

    const extFromName = file.name.split('.').pop()
    const extFromType = file.type.split('/')[1] ?? 'png'
    const ext = extFromName || extFromType

    const path = `${authUid}/${crypto.randomUUID()}.${ext}`

    const { error } = await client.storage
      .from('lesson-images')
      .upload(path, file, { upsert: false, contentType: file.type })

    if (error) {
      toast.error(`Загрузка не удалась: ${error.message}`)
      return null
    }

    const { data: publicData } = client.storage.from('lesson-images').getPublicUrl(path)
    url = `${publicData.publicUrl}?v=${Date.now()}`
  } finally {
    input.remove()
  }

  return url
}
