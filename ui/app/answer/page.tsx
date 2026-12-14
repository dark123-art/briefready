import type { Metadata } from 'next'
import { AnswerForm } from '@/components/briefready/answer-form'

export const metadata: Metadata = {
  title: 'Answer a few project questions — BriefReady',
  description: 'Answer your freelancer’s questions and copy the reply back. Nothing is uploaded.',
  robots: { index: false },
}

export default function AnswerPage() {
  return <AnswerForm />
}
