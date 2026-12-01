import { assert, test } from 'orca/testing'
import { formatResetDuration } from './parse'
import { mergeAvailableModelsQuota, parseCloudCodeQuotaResponse } from './quota-parse'

test('mergeAvailableModelsQuota fills weekly/5h Gemini quota when retrieveUserQuotaSummary omits Gemini group', () => {
  const base = parseCloudCodeQuotaResponse({
    groups: [{ displayName: 'Claude and GPT models', buckets: [{ window: '5h', remainingFraction: 1 }] }]
  })
  const now = Date.parse('2026-12-01T04:30:00Z')
  const mergedWeekly = mergeAvailableModelsQuota(
    base,
    {
      models: {
        'gemini-2.5-flash': { quotaInfo: { remainingFraction: 0.02962355, resetTime: '2026-12-03T08:41:54Z' } },
        'claude-sonnet-5-5-high': { quotaInfo: { remainingFraction: 1, resetTime: '2026-12-01T09:30:00Z' } }
      }
    },
    now
  )
  assert.equal(mergedWeekly.geminiWeekly, 3)
  assert.equal(mergedWeekly.gemini5h, 100)
  assert.equal(mergedWeekly.effectiveGemini, 3)
  assert.equal(mergedWeekly.geminiWeeklyResetsAt, Date.parse('2026-12-03T08:41:54Z'))

  const merged5h = mergeAvailableModelsQuota(
    base,
    {
      models: {
        'gemini-3-flash': { quotaInfo: { remainingFraction: 0.9657, resetTime: '2026-12-01T09:06:22Z' } }
      }
    },
    now
  )
  assert.equal(merged5h.gemini5h, 96.6)
  assert.equal(merged5h.geminiWeekly, 100)
  assert.equal(merged5h.effectiveGemini, 96.6)
})

test('formatResetDuration formats days, hours, and minutes concisely', () => {
  const now = 1_000_000_000_000
  assert.equal(formatResetDuration(now - 1000, now), null)
  assert.equal(formatResetDuration(null, now), null)
  assert.equal(formatResetDuration(now + (4 * 60 + 22) * 60_000, now), '4ч 22м')
  assert.equal(formatResetDuration(now + ((2 * 24 + 12) * 60 + 23) * 60_000, now), '2д 12ч 23м')
  assert.equal(formatResetDuration(now + 15 * 60_000, now), '15м')
})
