import { describe, expect, it } from 'vitest'
import { getCardDueStatus, getDaysOverdue, isCardInReview } from './cardStatus'

function offsetDate(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

describe('getCardDueStatus', () => {
  it('returns "overdue" for a date in the past', () => {
    expect(getCardDueStatus(offsetDate(-1))).toBe('overdue')
  })

  it('returns "overdue" for a date far in the past', () => {
    expect(getCardDueStatus('2020-01-01')).toBe('overdue')
  })

  it('returns "due" for today\'s date', () => {
    const today = new Date().toISOString().slice(0, 10)
    expect(getCardDueStatus(today)).toBe('due')
  })

  it('returns "future" for a date tomorrow', () => {
    expect(getCardDueStatus(offsetDate(1))).toBe('future')
  })

  it('returns "future" for a date far in the future', () => {
    expect(getCardDueStatus('2099-12-31')).toBe('future')
  })
})

describe('getDaysOverdue', () => {
  it('counts whole days since the due date', () => {
    expect(getDaysOverdue(offsetDate(-1))).toBe(1)
    expect(getDaysOverdue(offsetDate(-15))).toBe(15)
  })

  it('is zero for today and later', () => {
    expect(getDaysOverdue(offsetDate(0))).toBe(0)
    expect(getDaysOverdue(offsetDate(3))).toBe(0)
  })
})

describe('isCardInReview', () => {
  it('returns true for an enrolled, active card', () => {
    expect(isCardInReview({ inReview: true, archived: false })).toBe(true)
  })

  it('returns false for a card not enrolled in review', () => {
    expect(isCardInReview({ inReview: false, archived: false })).toBe(false)
  })

  it('returns false for an archived card even if enrolled', () => {
    expect(isCardInReview({ inReview: true, archived: true })).toBe(false)
  })
})
