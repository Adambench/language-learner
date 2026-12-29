// Reads the course files. A small format so lessons stay easy to edit.
export type Question = { q: string; type: 'choice' | 'type'; options: string[]; answer: string; why: string };
export type Lesson = { id: string; title: string; body: string; questions: Question[] };
export type Unit = { id: string; title: string; about: string; lessons: Lesson[] };

export function parseCourse(md: string): Unit[] {
  const units: Unit[] = [];
  let lesson: Lesson | null = null;
  let question: Question | null = null;
  for (const line of md.split('\n')) {
    if (line.startsWith('# unit:')) {
      const [id, title, about = ''] = line.slice(7).split('|').map((s) => s.trim());
      units.push({ id, title, about, lessons: [] });
      lesson = null;
      question = null;
    } else if (line.startsWith('## lesson:')) {
      const [id, title] = line.slice(10).split('|').map((s) => s.trim());
      lesson = { id, title, body: '', questions: [] };
      units.at(-1)!.lessons.push(lesson);
      question = null;
    } else if (!lesson) {
      continue;
    } else if (line.startsWith('?? ') || line.startsWith('?= ')) {
      question = { q: line.slice(3).trim(), type: line[1] === '?' ? 'choice' : 'type', options: [], answer: '', why: '' };
      lesson.questions.push(question);
    } else if (question) {
      if (line.startsWith('* ')) {
        question.answer = line.slice(2).trim();
        question.options.push(question.answer);
      } else if (line.startsWith('- ')) question.options.push(line.slice(2).trim());
      else if (line.startsWith('= ')) question.answer = line.slice(2).trim();
      else if (line.startsWith('! ')) question.why = line.slice(2).trim();
    } else {
      lesson.body += line + '\n';
    }
  }
  return units;
}
