export type User = {
  id: string
  email: string
  is_admin: boolean
  created_at: string
}

export type UserProfile = {
  user_id: string
  display_name: string
  avatar_url: string | null
  bio: string | null
  slug: string | null
  cover_image: string | null
  is_active: boolean
  author_activated_at: string | null
  updated_at: string
}

export type PostStatus = 'draft' | 'published' | 'archived'
export type PostAccessLevel = 'public' | 'subscribers'

export type Post = {
  id: string
  author_user_id: string
  title: string
  slug: string
  excerpt: string | null
  content_json: unknown | null
  cover_image: string | null
  status: PostStatus
  access_level: PostAccessLevel
  published_at: string | null
  meta_title: string | null
  meta_description: string | null
  og_image: string | null
  views_count: number
  created_at: string
  updated_at: string
}

export type Database = {
  public: {
    Tables: {
      users: {
        Row: User
        Insert: Partial<User> & { id: string; email: string }
        Update: Partial<Omit<User, 'id'>>
        Relationships: []
      }
      user_profiles: {
        Row: UserProfile
        Insert: Partial<UserProfile> & { user_id: string; display_name: string }
        Update: Partial<Omit<UserProfile, 'user_id'>>
        Relationships: []
      }
      posts: {
        Row: Post
        Insert: Partial<Post> & { author_user_id: string; title: string; slug: string }
        Update: Partial<Omit<Post, 'id'>>
        Relationships: []
      }
      test_folders: {
        Row: TestFolder
        Insert: Partial<TestFolder> & { author_user_id: string; name: string }
        Update: Partial<Omit<TestFolder, 'id'>>
        Relationships: []
      }
      tests: {
        Row: Test
        Insert: Partial<Test> & { author_user_id: string; title: string }
        Update: Partial<Omit<Test, 'id'>>
        Relationships: []
      }
      test_questions: {
        Row: TestQuestion
        Insert: Partial<TestQuestion> & { test_id: string; question_text: string; type: QuestionType; order_index: number }
        Update: Partial<Omit<TestQuestion, 'id'>>
        Relationships: []
      }
      test_answer_options: {
        Row: TestAnswerOption
        Insert: Partial<TestAnswerOption> & { question_id: string; option_text: string; order_index: number }
        Update: Partial<Omit<TestAnswerOption, 'id'>>
        Relationships: []
      }
      test_match_pairs: {
        Row: TestMatchPair
        Insert: Partial<TestMatchPair> & { question_id: string; prompt_text: string; match_text: string; order_index: number }
        Update: Partial<Omit<TestMatchPair, 'id'>>
        Relationships: []
      }
      test_attempts: {
        Row: TestAttempt
        Insert: Partial<TestAttempt> & { test_id: string; user_id: string; attempt_number: number }
        Update: Partial<Omit<TestAttempt, 'id'>>
        Relationships: []
      }
      test_attempt_answers: {
        Row: TestAttemptAnswer
        Insert: Partial<TestAttemptAnswer> & { attempt_id: string; question_id: string; response_data: ResponseData }
        Update: Partial<Omit<TestAttemptAnswer, 'id'>>
        Relationships: []
      }
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: {
      post_status: PostStatus
      post_access_level: PostAccessLevel
      question_type: QuestionType
      test_show_answers_mode: TestShowAnswersMode
    }
    CompositeTypes: Record<string, never>
  }
}

// ============================================================
// Тесты
// ============================================================

export type QuestionType = 'single_choice' | 'multiple_choice' | 'matching'
export type TestShowAnswersMode = 'never' | 'after_pass' | 'after_each_attempt'

export type TestFolder = {
  id: string
  author_user_id: string
  parent_folder_id: string | null
  name: string
  order_index: number
  created_at: string
  updated_at: string
}

export type Test = {
  id: string
  author_user_id: string
  folder_id: string | null
  title: string
  description: string | null
  shuffle_questions: boolean
  created_at: string
  updated_at: string
}

export type TestQuestion = {
  id: string
  test_id: string
  question_text: string
  type: QuestionType
  order_index: number
  is_active: boolean
}

export type TestAnswerOption = {
  id: string
  question_id: string
  option_text: string
  is_correct: boolean
  order_index: number
}

export type TestMatchPair = {
  id: string
  question_id: string
  prompt_text: string
  match_text: string
  order_index: number
}

export type TestAttempt = {
  id: string
  test_id: string
  user_id: string
  attempt_number: number
  started_at: string
  finished_at: string | null
  score: number | null
  max_score: number | null
  percentage: number | null
  is_passed: boolean | null
  assignment_id: string | null
  enrollment_id: string | null
}

export type TestAttemptAnswer = {
  id: string
  attempt_id: string
  question_id: string
  response_data: ResponseData
  points_earned: number
  is_fully_correct: boolean | null
}

// Дискриминированное объединение для response_data в test_attempt_answers.
// Хранится как jsonb в БД; тип используется и на клиенте, и при подсчёте баллов.
export type ResponseData =
  | { kind: 'single_choice'; selectedOptionId: string | null }
  | { kind: 'multiple_choice'; selectedOptionIds: string[] }
  | { kind: 'matching'; selections: Record<string, string> }
