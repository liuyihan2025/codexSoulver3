<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { evaluateWorksheet, formatNumber } from './lib/calculator'
import { isRemoteMode, loadLocalWorkspaces, saveLocalWorkspaces, workspaceApi } from './services/workspaceApi'

const now = () => new Date().toISOString()
const newId = () => `${Date.now()}-${Math.random().toString(16).slice(2)}`

const messages = {
  'zh-CN': {
    productName: '算笺', pageTitle: '算笺 · 自然语言计算器', newSheet: '新工作表', search: '搜索工作表',
    sheetList: '工作表列表', lineCount: '{count} 行', noMatches: '没有找到相关工作表', worksheets: '工作表',
    deleteCurrent: '删除当前工作表', openWorksheets: '打开工作表', viewResults: '查看计算结果',
    worksheetTitle: '工作表标题', addBlankLine: '新增空白行', lineLabel: '第 {count} 行', addLine: '添加一行',
    editorHint: '支持变量、百分比、万/亿、中文四则运算', realtime: '实时计算', results: '结果',
    closeResults: '关闭结果', cannotCalculate: '无法计算', resultsTotal: '所有结果之和',
    validCalculations: '{count} 项有效计算', closePanel: '关闭面板', language: '界面语言',
    untitled: '未命名工作表', emptySheet: '空白工作表', connectingSqlite: '正在连接 SQLite…',
    saving: '正在保存…', savedBrowser: '已保存在浏览器', savedLocal: '已保存在本机', savedSqlite: '已保存到 SQLite',
    backendOffline: '本地服务未连接 · 使用浏览器备份', saveConflict: '数据版本冲突 · 请刷新',
    databaseSaveFailed: '数据库保存失败 · 浏览器中有备份', databaseCreateFailed: '数据库新建失败 · 暂存于浏览器',
    databaseDeleteFailed: '数据库删除失败',
  },
  'en-US': {
    productName: 'Suanjian', pageTitle: 'Suanjian · Natural Language Calculator', newSheet: 'New worksheet',
    search: 'Search worksheets', sheetList: 'Worksheet list', lineCount: '{count} lines', noMatches: 'No matching worksheets',
    worksheets: 'Worksheets', deleteCurrent: 'Delete current worksheet', openWorksheets: 'Open worksheets',
    viewResults: 'View results', worksheetTitle: 'Worksheet title', addBlankLine: 'Add a blank line',
    lineLabel: 'Line {count}', addLine: 'Add line', editorHint: 'Supports variables, percentages, units, and natural-language arithmetic',
    realtime: 'Live calculation', results: 'Results', closeResults: 'Close results', cannotCalculate: 'Cannot calculate',
    resultsTotal: 'Sum of all results', validCalculations: '{count} valid calculations', closePanel: 'Close panel',
    language: 'Interface language', untitled: 'Untitled worksheet', emptySheet: 'Blank worksheet',
    connectingSqlite: 'Connecting to SQLite…', saving: 'Saving…', savedBrowser: 'Saved in browser',
    savedLocal: 'Saved locally', savedSqlite: 'Saved to SQLite', backendOffline: 'Local service offline · using browser backup',
    saveConflict: 'Version conflict · please refresh', databaseSaveFailed: 'Database save failed · browser backup is safe',
    databaseCreateFailed: 'Database create failed · saved in browser', databaseDeleteFailed: 'Database delete failed',
  },
}

const storedLanguage = localStorage.getItem('suanjian.language')
const language = ref(messages[storedLanguage] ? storedLanguage : 'zh-CN')
const t = (key, params = {}) => {
  let value = messages[language.value]?.[key] || messages['zh-CN'][key] || key
  for (const [name, replacement] of Object.entries(params)) value = value.replace(`{${name}}`, replacement)
  return value
}

watch(language, (value) => {
  localStorage.setItem('suanjian.language', value)
  document.documentElement.lang = value
  document.title = t('pageTitle')
}, { immediate: true })

const starterSheets = [
  {
    id: 'starter-plan',
    title: '录音工作量计划',
    updatedAt: now(),
    lines: [
      '时长 = 4 × 60',
      '单个录音 = 5',
      '工牌数 = 10,000',
      '录音条数 = 工牌数 × (时长 / 单个录音)',
      '假设 n 条录音为一个接待 = 6',
      '接待记录数 = 录音条数 / 假设 n 条录音为一个接待',
      '',
      '工作年数 = 3',
      '总录音量 = 录音条数 × 工作年数 × 365',
      '总接待量 = 接待记录数 × 工作年数 × 365',
    ],
  },
  {
    id: 'starter-budget',
    title: '旅行预算',
    updatedAt: new Date(Date.now() - 86400000).toISOString(),
    lines: ['机票 = 2,680 × 2', '酒店 = 620 × 4', '餐饮 = 300 × 5', '总预算 = 机票 + 酒店 + 餐饮', '每人 = 总预算 / 2'],
  },
  {
    id: 'starter-growth',
    title: '增长测算',
    updatedAt: new Date(Date.now() - 172800000).toISOString(),
    lines: ['当前用户 = 8万', '月增长率 = 12%', '三个月后 = 当前用户 × (1 + 月增长率) ^ 3'],
  },
]

const workspaces = ref(loadLocalWorkspaces(starterSheets))
const activeId = ref(workspaces.value[0]?.id || '')
const query = ref('')
const sidebarOpen = ref(false)
const resultOpen = ref(false)
const saveStateKey = ref('connectingSqlite')
const lineHeights = ref([])
const remoteAvailable = ref(false)
const suppressRemoteSync = ref(true)
const lineRefs = new Map()

const activeSheet = computed(() => workspaces.value.find((sheet) => sheet.id === activeId.value) || workspaces.value[0])
const calculations = computed(() => evaluateWorksheet(activeSheet.value?.lines || []))
const filteredSheets = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  if (!keyword) return workspaces.value
  return workspaces.value.filter((sheet) => `${sheet.title} ${sheet.lines.join(' ')}`.toLowerCase().includes(keyword))
})
const validResults = computed(() => calculations.value.filter((item) => item.value !== null))
const resultTotal = computed(() => validResults.value.reduce((total, item) => total + item.value, 0))
const saveState = computed(() => t(saveStateKey.value))
const variableNames = computed(() => {
  const names = (activeSheet.value?.lines || [])
    .map((line) => line.match(/^(.+?)\s*(?:=|:=|是)\s*(.+)$/)?.[1]?.trim())
    .filter(Boolean)
  return [...new Set(names)].sort((a, b) => b.length - a.length)
})

let saveTimer
let remoteSaveTimer
watch(workspaces, (value) => {
  saveStateKey.value = 'saving'
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    saveLocalWorkspaces(value)
    if (!remoteAvailable.value) saveStateKey.value = 'savedBrowser'
  }, 280)

  window.clearTimeout(remoteSaveTimer)
  if (isRemoteMode() && remoteAvailable.value && !suppressRemoteSync.value) {
    remoteSaveTimer = window.setTimeout(syncActiveWorkspace, 520)
  }
}, { deep: true })

onMounted(async () => {
  if (!isRemoteMode()) {
    suppressRemoteSync.value = false
    return
  }
  try {
    const response = await workspaceApi.list()
    if (response?.data?.length) {
      workspaces.value = response.data
      activeId.value = response.data[0].id
    } else {
      const migrated = []
      for (const sheet of workspaces.value) {
        const created = await workspaceApi.create({ title: sheet.title, lines: sheet.lines })
        if (created?.data) migrated.push(created.data)
      }
      if (migrated.length) {
        workspaces.value = migrated
        activeId.value = migrated[0].id
      }
    }
    remoteAvailable.value = true
    saveLocalWorkspaces(workspaces.value)
    saveStateKey.value = 'savedSqlite'
  } catch {
    remoteAvailable.value = false
    saveStateKey.value = 'backendOffline'
  } finally {
    await nextTick()
    suppressRemoteSync.value = false
  }
})

async function syncActiveWorkspace() {
  const sheet = activeSheet.value
  if (!sheet || !remoteAvailable.value) return
  try {
    const response = await workspaceApi.update(sheet.id, {
      title: sheet.title,
      lines: sheet.lines,
      version: sheet.version,
    })
    if (response?.data) {
      suppressRemoteSync.value = true
      sheet.version = response.data.version
      sheet.updatedAt = response.data.updatedAt
      await nextTick()
      suppressRemoteSync.value = false
    }
    saveLocalWorkspaces(workspaces.value)
    saveStateKey.value = 'savedSqlite'
  } catch (error) {
    saveStateKey.value = error.status === 409 ? 'saveConflict' : 'databaseSaveFailed'
  }
}

function updateLine(index, value) {
  if (!activeSheet.value) return
  activeSheet.value.lines[index] = value
  activeSheet.value.updatedAt = now()
  resizeLine(index)
}

function setLineRef(index, element) {
  if (!element) return lineRefs.delete(index)
  lineRefs.set(index, element)
  nextTick(() => resizeElement(element, index))
}

function resizeElement(element, index) {
  element.style.height = '0px'
  const height = Math.max(48, element.scrollHeight + 8)
  element.style.height = `${height}px`
  lineHeights.value[index] = height
}

function resizeLine(index) {
  nextTick(() => {
    const element = lineRefs.get(index)
    if (element) resizeElement(element, index)
  })
}

function focusLine(index, position = 'end') {
  nextTick(() => {
    const element = lineRefs.get(index)
    if (!element) return
    element.focus()
    const cursor = position === 'start' ? 0 : element.value.length
    element.setSelectionRange(cursor, cursor)
  })
}

function handleKeydown(event, index) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 's') {
    event.preventDefault()
    saveLocalWorkspaces(workspaces.value)
    saveStateKey.value = remoteAvailable.value ? 'saving' : 'savedLocal'
    if (remoteAvailable.value) syncActiveWorkspace()
    return
  }
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault()
    const element = event.target
    const before = element.value.slice(0, element.selectionStart)
    const after = element.value.slice(element.selectionEnd)
    activeSheet.value.lines.splice(index, 1, before, after)
    focusLine(index + 1, 'start')
  } else if (event.key === 'Backspace' && !event.target.value && activeSheet.value.lines.length > 1) {
    event.preventDefault()
    activeSheet.value.lines.splice(index, 1)
    focusLine(Math.max(0, index - 1))
  } else if (event.key === 'ArrowUp' && event.target.selectionStart === 0 && index > 0) {
    event.preventDefault()
    focusLine(index - 1)
  } else if (event.key === 'ArrowDown' && event.target.selectionStart === event.target.value.length && index < activeSheet.value.lines.length - 1) {
    event.preventDefault()
    focusLine(index + 1, 'start')
  }
}

function handlePaste(event, index) {
  const text = event.clipboardData?.getData('text') || ''
  if (!text.includes('\n')) return
  event.preventDefault()
  const pasted = text.replace(/\r/g, '').split('\n')
  const element = event.target
  const before = element.value.slice(0, element.selectionStart)
  const after = element.value.slice(element.selectionEnd)
  pasted[0] = before + pasted[0]
  pasted[pasted.length - 1] += after
  activeSheet.value.lines.splice(index, 1, ...pasted)
  focusLine(index + pasted.length - 1)
}

async function addWorkspace() {
  let sheet = { id: newId(), title: t('untitled'), updatedAt: now(), lines: [''] }
  if (remoteAvailable.value) {
    try {
      const response = await workspaceApi.create({ title: sheet.title, lines: sheet.lines })
      if (response?.data) sheet = response.data
    } catch {
      saveStateKey.value = 'databaseCreateFailed'
    }
  }
  workspaces.value.unshift(sheet)
  activeId.value = sheet.id
  sidebarOpen.value = false
  focusLine(0, 'start')
}

function selectWorkspace(id) {
  activeId.value = id
  sidebarOpen.value = false
  nextTick(() => activeSheet.value?.lines.forEach((_, index) => resizeLine(index)))
}

async function deleteWorkspace(id) {
  if (remoteAvailable.value) {
    try {
      await workspaceApi.remove(id)
    } catch {
      saveStateKey.value = 'databaseDeleteFailed'
      return
    }
  }
  if (workspaces.value.length === 1) {
    workspaces.value.splice(0, 1)
    await addWorkspace()
    return
  }
  const index = workspaces.value.findIndex((sheet) => sheet.id === id)
  workspaces.value.splice(index, 1)
  activeId.value = workspaces.value[Math.max(0, index - 1)].id
}

function formatDate(date) {
  return new Intl.DateTimeFormat(language.value, { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(date))
}

function firstLine(sheet) {
  return sheet.lines.find((line) => line.trim()) || t('emptySheet')
}

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;')
}

function colorExpression(expression) {
  let html = ''
  let cursor = 0
  const numberPattern = /^(?:[￥¥$]\s*)?(?:\d[\d,]*\.?\d*|\.\d+)(?:e[+-]?\d+)?(?:\s*(?:%|亿|万|千|百|小时|分钟|秒|天|时|分))?/i
  const functionNames = ['平方根', '绝对值', '四舍五入', '向上取整', '向下取整', '最小值', '最大值', '总和', '平均值', 'sqrt', 'abs', 'round', 'ceil', 'floor', 'min', 'max', 'sum', 'avg']

  while (cursor < expression.length) {
    const rest = expression.slice(cursor)
    const variable = variableNames.value.find((name) => rest.startsWith(name))
    if (variable) {
      html += `<span class="syntax-variable">${escapeHtml(variable)}</span>`
      cursor += variable.length
      continue
    }

    const number = rest.match(numberPattern)?.[0]
    if (number) {
      html += `<span class="syntax-number">${escapeHtml(number)}</span>`
      cursor += number.length
      continue
    }

    const fn = functionNames.find((name) => rest.toLowerCase().startsWith(name.toLowerCase()))
    if (fn) {
      const actual = rest.slice(0, fn.length)
      html += `<span class="syntax-function">${escapeHtml(actual)}</span>`
      cursor += actual.length
      continue
    }

    const operator = rest.match(/^(?:乘以|除以|加上|减去|:=|[=+\-×✕xX*÷/^(),（）])/u)?.[0]
    if (operator) {
      html += `<span class="syntax-operator">${escapeHtml(operator)}</span>`
      cursor += operator.length
      continue
    }

    html += escapeHtml(rest[0])
    cursor += 1
  }
  return html
}

function highlightLine(line) {
  if (!line) return '&nbsp;'
  if (/^\s*(?:#|\/\/)/.test(line)) return `<span class="syntax-comment">${escapeHtml(line)}</span>`
  const assignment = line.match(/^(.+?)(\s*(?:=|:=|是)\s*)(.+)$/)
  if (!assignment) return colorExpression(line)
  return `<span class="syntax-definition">${escapeHtml(assignment[1])}</span><span class="syntax-operator">${escapeHtml(assignment[2])}</span>${colorExpression(assignment[3])}`
}
</script>

<template>
  <main class="app-shell" :class="{ 'sidebar-visible': sidebarOpen, 'results-visible': resultOpen }">
    <aside class="sidebar panel">
      <div class="window-dots" aria-hidden="true"><i></i><i></i><i></i></div>
      <button class="new-sheet" type="button" @click="addWorkspace"><span>＋</span> {{ t('newSheet') }}</button>
      <label class="search-box">
        <span>⌕</span>
        <input v-model="query" type="search" :placeholder="t('search')" :aria-label="t('search')" />
      </label>

      <div class="sheet-list" :aria-label="t('sheetList')">
        <button
          v-for="sheet in filteredSheets"
          :key="sheet.id"
          class="sheet-card"
          :class="{ active: sheet.id === activeId }"
          type="button"
          @click="selectWorkspace(sheet.id)"
        >
          <strong>{{ firstLine(sheet) }}</strong>
          <span class="sheet-meta"><time>{{ formatDate(sheet.updatedAt) }}</time><em>{{ t('lineCount', { count: sheet.lines.length }) }}</em></span>
        </button>
        <p v-if="!filteredSheets.length" class="empty-search">{{ t('noMatches') }}</p>
      </div>

      <div class="sidebar-footer">
        <button class="footer-item active" type="button"><span>▤</span> {{ t('worksheets') }}</button>
        <button class="footer-item danger" type="button" @click="deleteWorkspace(activeId)"><span>♲</span> {{ t('deleteCurrent') }}</button>
      </div>
    </aside>

    <section class="workspace panel">
      <header class="mobile-header">
        <button type="button" :aria-label="t('openWorksheets')" @click="sidebarOpen = !sidebarOpen">☰</button>
        <span>{{ t('productName') }}</span>
        <button type="button" :aria-label="t('viewResults')" @click="resultOpen = !resultOpen">＝</button>
      </header>

      <div class="document-header">
        <input v-if="activeSheet" v-model="activeSheet.title" class="document-title" :aria-label="t('worksheetTitle')" @input="activeSheet.updatedAt = now()" />
        <div class="document-actions">
          <span class="save-state"><i></i>{{ saveState }}</span>
          <label class="language-picker">
            <span aria-hidden="true">文</span>
            <select v-model="language" :title="t('language')" :aria-label="t('language')">
              <option value="zh-CN">中文</option>
              <option value="en-US">English</option>
            </select>
          </label>
          <button type="button" :title="t('addBlankLine')" :aria-label="t('addBlankLine')" @click="activeSheet.lines.push('')">＋</button>
        </div>
      </div>

      <div v-if="activeSheet" class="editor-scroll">
        <div class="editor-grid">
          <div v-for="(line, index) in activeSheet.lines" :key="`${activeSheet.id}-${index}`" class="editor-row">
            <span class="line-number">{{ index + 1 }}</span>
            <div class="line-editor">
              <div class="syntax-layer" aria-hidden="true" v-html="highlightLine(line)"></div>
              <textarea
                :ref="(el) => setLineRef(index, el)"
                :value="line"
                rows="1"
                spellcheck="false"
                :aria-label="t('lineLabel', { count: index + 1 })"
                @input="updateLine(index, $event.target.value)"
                @keydown="handleKeydown($event, index)"
                @paste="handlePaste($event, index)"
              ></textarea>
            </div>
          </div>
        </div>
        <button class="append-line" type="button" @click="activeSheet.lines.push(''); focusLine(activeSheet.lines.length - 1)">＋ {{ t('addLine') }}</button>
        <div class="editor-hint"><kbd>Enter</kbd> {{ t('addLine') }} <span>·</span> {{ t('editorHint') }}</div>
      </div>
    </section>

    <aside class="results panel">
      <header class="results-header">
        <div>
          <span class="eyebrow">{{ t('realtime') }}</span>
          <h2>{{ t('results') }}</h2>
        </div>
        <button class="close-results" type="button" :aria-label="t('closeResults')" @click="resultOpen = false">×</button>
      </header>
      <div class="results-list">
        <div v-for="(item, index) in calculations" :key="index" class="result-row" :class="{ empty: item.value === null }" :style="{ minHeight: `${lineHeights[index] || 48}px` }">
          <span v-if="item.value !== null">{{ formatNumber(item.value) }}</span>
          <span v-else-if="item.error" class="result-error" :title="item.error">{{ t('cannotCalculate') }}</span>
          <span v-else>&nbsp;</span>
        </div>
      </div>
      <footer class="total-card">
        <span>{{ t('resultsTotal') }}</span>
        <strong>{{ formatNumber(resultTotal) }}</strong>
        <small>{{ t('validCalculations', { count: validResults.length }) }}</small>
      </footer>
    </aside>

    <button v-if="sidebarOpen || resultOpen" class="backdrop" type="button" :aria-label="t('closePanel')" @click="sidebarOpen = false; resultOpen = false"></button>
  </main>
</template>
