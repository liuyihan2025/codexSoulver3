import assert from 'node:assert/strict'
import { evaluateExpression, evaluateWorksheet, formatNumber } from '../src/lib/calculator.js'

assert.equal(evaluateExpression('4 × 60'), 240)
assert.equal(evaluateExpression('8万 × (1 + 12%)'), 89600)
assert.equal(evaluateExpression('100 的 15%'), 15)
assert.equal(evaluateExpression('10 加 8 乘以 2'), 26)
assert.equal(evaluateExpression('平均值(10, 20, 30)'), 20)
assert.equal(evaluateExpression('1小时 + 30分钟'), 5400)

const results = evaluateWorksheet([
  '时长 = 4 × 60',
  '单个录音 = 5',
  '工牌数 = 10,000',
  '录音条数 = 工牌数 × (时长 / 单个录音)',
  '接待记录数 = 录音条数 / 6',
])

assert.deepEqual(results.map((item) => item.value), [240, 5, 10000, 480000, 80000])
assert.equal(formatNumber(525600000), '525,600,000')
assert.match(evaluateWorksheet(['未知变量 + 1'])[0].error, /无法识别|未知名称/)

console.log('calculator: 9 checks passed')
