<script setup lang="ts">
import { MoreHorizontal, Pencil, Trash2 } from 'lucide-vue-next'
import type { Course, CourseStatus } from '~~/types/database.types'
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from '~/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'
import { Button } from '~/components/ui/button'
import { Badge } from '~/components/ui/badge'

const props = defineProps<{
  course: Course
}>()

const emit = defineEmits<{
  edit: []
  delete: []
}>()

const STATUS_LABELS: Record<CourseStatus, string> = {
  draft: 'Черновик',
  published: 'Опубликован',
  archived: 'Архив',
}

const STATUS_VARIANTS: Record<CourseStatus, 'secondary' | 'default' | 'outline'> = {
  draft: 'secondary',
  published: 'default',
  archived: 'outline',
}

function onCardClick() {
  emit('edit')
}

function onMenuClick(event: MouseEvent) {
  event.stopPropagation()
}
</script>

<template>
  <Card
    :data-course-id="props.course.id"
    class="group cursor-pointer gap-0 overflow-hidden py-0 shadow-none transition-colors duration-200 hover:border-foreground/15 hover:bg-accent/40"
    @click="onCardClick"
  >
    <div
      v-if="props.course.cover_image"
      class="aspect-video w-full overflow-hidden bg-muted"
    >
      <img
        :src="props.course.cover_image"
        :alt="props.course.title"
        class="size-full object-cover"
      />
    </div>

    <CardHeader class="flex flex-row items-start gap-2 border-b border-border/60 px-4 py-3.5">
      <div class="min-w-0 flex-1 space-y-1.5 text-left">
        <CardTitle class="line-clamp-2 text-left text-sm font-semibold leading-snug">
          {{ props.course.title }}
        </CardTitle>
        <div class="flex flex-wrap items-center justify-start gap-1.5">
          <Badge
            :variant="STATUS_VARIANTS[props.course.status]"
            class="h-5 px-1.5 text-[10px] font-medium"
          >
            {{ STATUS_LABELS[props.course.status] }}
          </Badge>
          <span class="text-[10px] text-muted-foreground/70 font-mono">
            /{{ props.course.slug }}
          </span>
        </div>
      </div>

      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <Button
            variant="ghost"
            size="icon-sm"
            class="-mr-1 size-8 shrink-0 opacity-70 transition-opacity duration-200 hover:opacity-100"
            aria-label="Действия с курсом"
            @click="onMenuClick"
          >
            <MoreHorizontal class="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" @click.stop>
          <DropdownMenuItem @click="emit('edit')">
            <Pencil class="mr-2 size-4" />
            Редактировать
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem class="text-destructive focus:text-destructive" @click="emit('delete')">
            <Trash2 class="mr-2 size-4" />
            Удалить
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </CardHeader>

    <CardContent v-if="props.course.description" class="px-4 py-3">
      <p class="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
        {{ props.course.description }}
      </p>
    </CardContent>

    <CardFooter class="mt-auto gap-2 border-t border-border/60 bg-muted/20 px-4 py-2.5" @click.stop>
      <p class="flex min-w-0 flex-1 items-center gap-1.5 text-xs text-muted-foreground">
        <span class="truncate">Обновлено {{ new Date(props.course.updated_at).toLocaleDateString('ru-RU') }}</span>
      </p>
    </CardFooter>
  </Card>
</template>
