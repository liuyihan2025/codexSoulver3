const CONSTANTS = { pi: Math.PI, π: Math.PI, e: Math.E }

const FUNCTIONS = {
  sqrt: ([value]) => Math.sqrt(value),
  abs: ([value]) => Math.abs(value),
  round: ([value]) => Math.round(value),
  ceil: ([value]) => Math.ceil(value),
  floor: ([value]) => Math.floor(value),
  min: (values) => Math.min(...values),
  max: (values) => Math.max(...values),
  sum: (values) => values.reduce((total, value) => total + value, 0),
  avg: (values) => values.reduce((total, value) => total + value, 0) / values.length,
}

const FUNCTION_ALIASES = {
  平方根: 'sqrt',
  绝对值: 'abs',
  四舍五入: 'round',
  向上取整: 'ceil',
  向下取整: 'floor',
  最小值: 'min',
  最大值: 'max',
  总和: 'sum',
  平均值: 'avg',
}

const UNIT_MULTIPLIERS = {
  亿: 100000000,
  万: 10000,
  千: 1000,
  百: 100,
  天: 86400,
  小时: 3600,
  时: 3600,
  分钟: 60,
  分: 60,
  秒: 1,
}

function normalizeExpression(source, variables) {
  let expression = source
    .trim()
    .replace(/[，]/g, ',')
    .replace(/(?<=\d),(?=\d{3}(?:\D|$))/g, '')
    .replace(/[￥¥$]/g, '')
    .replace(/[×✕xX]/g, '*')
    .replace(/[÷]/g, '/')
    .replace(/[−–—]/g, '-')
    .replace(/[（]/g, '(')
    .replace(/[）]/g, ')')
    .replace(/乘以|乘/g, '*')
    .replace(/除以|除/g, '/')
    .replace(/加上|加/g, '+')
    .replace(/减去|减/g, '-')
    .replace(/的\s*(\d+(?:\.\d+)?)\s*%/g, '*$1%')

  for (const [alias, name] of Object.entries(FUNCTION_ALIASES)) {
    expression = expression.split(alias).join(name)
  }

  const variableNames = [...variables.keys()].sort((a, b) => b.length - a.length)
  for (const name of variableNames) {
    expression = expression.split(name).join(`(${variables.get(name)})`)
  }

  expression = expression
    .replace(/(\d+(?:\.\d+)?)\s*(亿|万|千|百|小时|分钟|天|时|分|秒)/g, (_, number, unit) => `${number}*${UNIT_MULTIPLIERS[unit]}`)
    .replace(/(\d+(?:\.\d+)?)\s*%/g, '($1/100)')
    .replace(/\^/g, '**')

  return expression
}

function tokenize(expression) {
  const tokens = []
  let index = 0

  while (index < expression.length) {
    const char = expression[index]
    if (/\s/.test(char)) {
      index += 1
      continue
    }

    const number = expression.slice(index).match(/^(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/i)
    if (number) {
      tokens.push({ type: 'number', value: Number(number[0]) })
      index += number[0].length
      continue
    }

    const identifier = expression.slice(index).match(/^[a-zA-Zπ_][a-zA-Z0-9_]*/)
    if (identifier) {
      tokens.push({ type: 'identifier', value: identifier[0] })
      index += identifier[0].length
      continue
    }

    if (expression.slice(index, index + 2) === '**') {
      tokens.push({ type: 'operator', value: '^' })
      index += 2
      continue
    }

    if ('+-*/(),'.includes(char)) {
      tokens.push({ type: 'operator', value: char })
      index += 1
      continue
    }

    throw new Error(`无法识别“${char}”`)
  }
  return tokens
}

function calculate(tokens) {
  let cursor = 0
  const peek = () => tokens[cursor]
  const take = () => tokens[cursor++]

  function parsePrimary() {
    const token = take()
    if (!token) throw new Error('表达式不完整')
    if (token.type === 'number') return token.value

    if (token.type === 'identifier') {
      const name = token.value.toLowerCase()
      if (Object.hasOwn(CONSTANTS, name)) return CONSTANTS[name]
      if (!FUNCTIONS[name] || peek()?.value !== '(') throw new Error(`未知名称“${token.value}”`)
      take()
      const args = []
      if (peek()?.value !== ')') {
        do {
          args.push(parseAdditive())
          if (peek()?.value !== ',') break
          take()
        } while (peek())
      }
      if (take()?.value !== ')') throw new Error('缺少右括号')
      if (!args.length) throw new Error('函数需要参数')
      return FUNCTIONS[name](args)
    }

    if (token.value === '(') {
      const value = parseAdditive()
      if (take()?.value !== ')') throw new Error('缺少右括号')
      return value
    }

    if (token.value === '+' || token.value === '-') {
      const value = parsePrimary()
      return token.value === '-' ? -value : value
    }
    throw new Error('表达式格式不正确')
  }

  function parsePower() {
    let value = parsePrimary()
    if (peek()?.value === '^') {
      take()
      value **= parsePower()
    }
    return value
  }

  function parseMultiplicative() {
    let value = parsePower()
    while (peek() && ['*', '/'].includes(peek().value)) {
      const operator = take().value
      const right = parsePower()
      value = operator === '*' ? value * right : value / right
    }
    return value
  }

  function parseAdditive() {
    let value = parseMultiplicative()
    while (peek() && ['+', '-'].includes(peek().value)) {
      const operator = take().value
      const right = parseMultiplicative()
      value = operator === '+' ? value + right : value - right
    }
    return value
  }

  const result = parseAdditive()
  if (cursor < tokens.length) throw new Error('表达式后有多余内容')
  if (!Number.isFinite(result)) throw new Error('结果超出可计算范围')
  return Number(result.toPrecision(15))
}

function splitAssignment(line) {
  const match = line.match(/^(.+?)\s*(?:=|:=|是)\s*(.+)$/)
  if (!match) return { name: '', expression: line.trim() }
  return { name: match[1].trim(), expression: match[2].trim() }
}

export function evaluateExpression(source, variables = new Map()) {
  const normalized = normalizeExpression(source, variables)
  return calculate(tokenize(normalized))
}

export function evaluateWorksheet(lines) {
  const variables = new Map()
  return lines.map((rawLine) => {
    const trimmed = rawLine.trim()
    if (!trimmed || trimmed.startsWith('#') || trimmed.startsWith('//')) {
      return { value: null, variable: '', error: '' }
    }

    const { name, expression } = splitAssignment(trimmed)
    try {
      const value = evaluateExpression(expression, variables)
      if (name) variables.set(name, value)
      return { value, variable: name, error: '' }
    } catch (error) {
      return { value: null, variable: name, error: error.message }
    }
  })
}

export function formatNumber(value) {
  if (value === null || value === undefined) return ''
  const magnitude = Math.abs(value)
  if ((magnitude > 0 && magnitude < 0.000001) || magnitude >= 1e15) {
    return value.toExponential(6).replace(/\.0+e/, 'e')
  }
  return new Intl.NumberFormat('zh-CN', {
    maximumFractionDigits: 8,
    useGrouping: true,
  }).format(Number(value.toPrecision(12)))
}
