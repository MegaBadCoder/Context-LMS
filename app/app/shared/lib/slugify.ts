const CYRILLIC_MAP: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'yo', ж: 'zh',
  з: 'z', и: 'i', й: 'j', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
  п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'kh', ц: 'ts',
  ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu',
  я: 'ya',
}

/**
 * Преобразует строку в URL-slug.
 *
 * Для input с хотя бы одним [a-zA-Z0-9] или транслитерируемым кириллическим
 * символом возвращает строку, матчащую /^[a-z0-9-]+$/. Для пустого input
 * или input целиком из не-алфавит-символов («!!!», «   », «¿») возвращает
 * пустую строку — caller обязан валидировать перед submit.
 */
export function slugify(input: string): string {
  const transliterated = input
    .toLowerCase()
    .split('')
    .map((ch) => CYRILLIC_MAP[ch] ?? ch)
    .join('')

  return transliterated
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
