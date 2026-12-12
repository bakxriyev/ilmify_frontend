'use client'
// Renders one question group of the CD IELTS paper. Answers are keyed by question number ("L7", "R23").
import { Fragment, memo, type ReactNode } from 'react'
import { type Answers, LETTERS, media, type PaperGroup, ROMAN } from '@/lib/cd'

type SetAnswer = (key: string, value: string | number | number[]) => void
interface Props { g: PaperGroup; pre: string; answers: Answers; set: SetAnswer }

const qid = (key: string) => `q-${key}`

function Num({ n }: { n: number }) {
  return <span className="cd-num" aria-hidden>{n}</span>
}

function Gap({ k, n, value, set }: { k: string; n: number; value: any; set: SetAnswer }) {
  return (
    <input
      id={qid(k)}
      className="cd-gap"
      aria-label={`Savol ${n}`}
      placeholder={String(n)}
      value={value ?? ''}
      maxLength={60}
      autoComplete="off"
      autoCorrect="off"
      autoCapitalize="off"
      spellCheck={false}
      onChange={(e) => set(k, e.target.value)}
    />
  )
}

/** Text with {1}{2}… turned into numbered blanks; `blank` draws each. */
function withBlanks(text: string, blank: (local: number) => ReactNode) {
  const parts = text.split(/\{(\d+)\}/)
  return parts.map((p, i) => (i % 2 ? <Fragment key={i}>{blank(Number(p) - 1)}</Fragment> : <Fragment key={i}>{p}</Fragment>))
}

function Choice({ name, checked, onPick, label, letter, multi, id }: { name: string; checked: boolean; onPick: () => void; label: ReactNode; letter?: string; multi?: boolean; id?: string }) {
  return (
    <label className="cd-choice" data-checked={checked || undefined}>
      <input id={id} type={multi ? 'checkbox' : 'radio'} name={name} checked={checked} onChange={onPick} />
      {letter && <span className="cd-letter">{letter}</span>}
      <span>{label}</span>
    </label>
  )
}

function Select({ k, n, value, options, set }: { k: string; n: number; value: any; options: Array<{ v: number; label: string }>; set: SetAnswer }) {
  return (
    <span className="cd-select">
      <select id={qid(k)} aria-label={`Savol ${n}`} value={value === undefined || value === '' ? '' : String(value)} onChange={(e) => set(k, e.target.value === '' ? '' : Number(e.target.value))}>
        <option value="">{n}</option>
        {options.map((o) => (
          <option key={o.v} value={o.v}>{o.label}</option>
        ))}
      </select>
    </span>
  )
}

function GapGroup({ g, pre, answers, set }: Props) {
  const c = g.content
  const blank = (local: number) => {
    const n = g.from + local
    const k = `${pre}${n}`
    return <Gap k={k} n={n} value={answers[k]} set={set} />
  }
  if (c.layout === 'table' && Array.isArray(c.table)) {
    return (
      <div className="cd-table-wrap">
        <table className="cd-table">
          <tbody>
            {c.table.map((row: string[], r: number) => (
              <tr key={r}>
                {row.map((cell, i) => (r === 0 ? <th key={i}>{cell}</th> : <td key={i}>{withBlanks(cell, blank)}</td>))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }
  const lines = String(c.text || '').split('\n')
  return (
    <div className={`cd-notes cd-notes-${c.layout || 'notes'}`}>
      {lines.map((line, i) => {
        const bullet = /^\s*[•\-–]\s*/.test(line)
        const clean = line.replace(/^\s*[•\-–]\s*/, '')
        const heading = !bullet && !/\{\d+\}/.test(line) && clean.length < 60 && i > 0 && c.layout !== 'sentences' && c.layout !== 'summary'
        if (!clean.trim()) return <div key={i} className="h-2" />
        if (i === 0 && !/\{\d+\}/.test(line) && c.layout !== 'sentences' && c.layout !== 'summary') return <p key={i} className="cd-notes-title">{clean}</p>
        return (
          <p key={i} className={bullet ? 'cd-bullet' : heading ? 'cd-notes-head' : 'cd-line'}>
            {withBlanks(clean, blank)}
          </p>
        )
      })}
    </div>
  )
}

function GroupBody({ g, pre, answers, set }: Props) {
  const c = g.content
  switch (g.type) {
    case 'mcq_single':
      return (
        <div className="space-y-6">
          {c.questions.map((q: any, i: number) => {
            const n = g.from + i
            const k = `${pre}${n}`
            return (
              <fieldset key={i} id={qid(k)} tabIndex={-1} className="cd-q">
                <legend className="cd-q-text"><Num n={n} />{q.text}</legend>
                <div className="cd-choices">
                  {q.options.map((o: string, j: number) => (
                    <Choice key={j} name={k} letter={LETTERS[j]} label={o} checked={answers[k] === j} onPick={() => set(k, j)} />
                  ))}
                </div>
              </fieldset>
            )
          })}
        </div>
      )
    case 'mcq_multi': {
      const k = `${pre}${g.from}`
      const chosen = Array.isArray(answers[k]) ? (answers[k] as number[]) : []
      const toggle = (j: number) => {
        if (chosen.includes(j)) set(k, chosen.filter((x) => x !== j))
        else if (chosen.length < c.pick) set(k, [...chosen, j].sort((a, b) => a - b))
      }
      return (
        <fieldset id={qid(k)} tabIndex={-1} className="cd-q">
          <legend className="cd-q-text">
            <span className="cd-num cd-num-wide" aria-hidden>{g.from}–{g.from + g.count - 1}</span>
            {c.text}
          </legend>
          <p className="cd-hint">{chosen.length} / {c.pick} tanlandi</p>
          <div className="cd-choices">
            {c.options.map((o: string, j: number) => (
              <Choice key={j} multi name={k} letter={LETTERS[j]} label={o} checked={chosen.includes(j)} onPick={() => toggle(j)} />
            ))}
          </div>
        </fieldset>
      )
    }
    case 'tfng':
    case 'ynng':
      return (
        <div className="space-y-5">
          {c.statements.map((q: any, i: number) => {
            const n = g.from + i
            const k = `${pre}${n}`
            return (
              <fieldset key={i} id={qid(k)} tabIndex={-1} className="cd-q">
                <legend className="cd-q-text"><Num n={n} />{q.text}</legend>
                <div className="cd-choices cd-choices-row">
                  {c.choices.map((ch: string) => (
                    <Choice key={ch} name={k} label={ch} checked={answers[k] === ch} onPick={() => set(k, ch)} />
                  ))}
                </div>
              </fieldset>
            )
          })}
        </div>
      )
    case 'gap':
      return <GapGroup g={g} pre={pre} answers={answers} set={set} />
    case 'gap_bank': {
      const opts = c.bank.map((w: string, j: number) => ({ v: j, label: `${LETTERS[j]}  ${w}` }))
      return (
        <div className="space-y-5">
          <div className="cd-box">
            <ul className="cd-bank">
              {c.bank.map((w: string, j: number) => (
                <li key={j}><span className="cd-letter">{LETTERS[j]}</span>{w}</li>
              ))}
            </ul>
          </div>
          <p className="cd-line leading-[2.4]">
            {withBlanks(c.text, (local) => {
              const n = g.from + local
              const k = `${pre}${n}`
              return <Select k={k} n={n} value={answers[k]} options={opts} set={set} />
            })}
          </p>
        </div>
      )
    }
    case 'matching': {
      const roman = c.layout === 'headings'
      const mark = (j: number) => (roman ? ROMAN[j] : LETTERS[j])
      // The list is printed above, so the dropdown holds only the letter (or numeral) and stays narrow.
      const opts = c.options.map((_o: string, j: number) => ({ v: j, label: mark(j) }))
      return (
        <div className="space-y-5">
          <div className="cd-box">
            <p className="cd-box-title">{roman ? 'List of headings' : c.layout === 'endings' ? 'Endings' : 'Options'}</p>
            <ul className="cd-bank cd-bank-list">
              {c.options.map((o: string, j: number) => (
                <li key={j}><span className="cd-letter">{mark(j)}</span>{o}</li>
              ))}
            </ul>
          </div>
          <div className="space-y-3">
            {c.questions.map((q: any, i: number) => {
              const n = g.from + i
              const k = `${pre}${n}`
              return (
                <div key={i} className="cd-match">
                  <Num n={n} />
                  <span className="flex-1">{q.text}</span>
                  <Select k={k} n={n} value={answers[k]} options={opts} set={set} />
                </div>
              )
            })}
          </div>
        </div>
      )
    }
    case 'map':
      return (
        <div className="space-y-5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={media(c.image)} alt="Savollar uchun xarita yoki chizma" className="cd-figure" draggable={false} />
          <div className="cd-table-wrap">
            <table className="cd-grid">
              <thead>
                <tr>
                  <th />
                  {c.options.map((o: string) => <th key={o}>{o}</th>)}
                </tr>
              </thead>
              <tbody>
                {c.questions.map((q: any, i: number) => {
                  const n = g.from + i
                  const k = `${pre}${n}`
                  return (
                    <tr key={i} id={qid(k)} tabIndex={-1}>
                      <th scope="row"><span className="cd-rowhead"><Num n={n} />{q.text}</span></th>
                      {c.options.map((o: string, j: number) => (
                        <td key={o}>
                          <label className="cd-cell">
                            <input type="radio" name={k} aria-label={`${n}: ${o}`} checked={answers[k] === j} onChange={() => set(k, j)} />
                          </label>
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )
    case 'short':
      return (
        <div className="space-y-4">
          {c.questions.map((q: any, i: number) => {
            const n = g.from + i
            const k = `${pre}${n}`
            return (
              <div key={i} className="cd-short">
                <p className="cd-q-text"><Num n={n} />{q.text}</p>
                <Gap k={k} n={n} value={answers[k]} set={set} />
              </div>
            )
          })}
        </div>
      )
    default:
      return null
  }
}

export const QuestionGroup = memo(function QuestionGroup(p: Props) {
  const last = p.g.from + p.g.count - 1
  // The heading already names the questions; drop a repeated "Questions 1–7." from the instructions.
  const instr = (p.g.instructions || '').replace(/^\s*questions?\s+\d+\s*(?:[–—-]\s*\d+)?\s*[.:]?\s*/i, '')
  return (
    <section className="cd-group" aria-label={`Savollar ${p.g.from}–${last}`}>
      <h3 className="cd-group-title">Questions {p.g.from}{p.g.count > 1 ? `–${last}` : ''}</h3>
      {instr && <p className="cd-instr">{instr}</p>}
      {p.g.content?.word_limit && !/word/i.test(p.g.instructions) && <p className="cd-instr">Write <b>{p.g.content.word_limit}</b> for each answer.</p>}
      <GroupBody {...p} />
    </section>
  )
})
