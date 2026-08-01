<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { evaluateWorksheet, formatNumber } from './lib/calculator'
import { isRemoteMode, loadLocalWorkspaces, saveLocalWorkspaces, workspaceApi } from './services/workspaceApi'

const now = () => new Date().toISOString()
const newId = () => `${Date.now()}-${Math.random().toString(16).slice(2)}`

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
const saveState = ref('已保存在本机')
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
const variableNames = computed(() => {
  const names = (activeSheet.value?.lines || [])
    .map((line) => line.match(/^(.+?)\s*(?:=|:=|是)\s*(.+)$/)?.[1]?.trim())
    .filter(Boolean)
  return [...new Set(names)].sort((a, b) => b.length - a.length)
})

let saveTimer
let remoteSaveTimer
watch(workspaces, (value) => {
  saveState.value = '正在保存…'
  window.clearTimeout(saveTimer)
  saveTimer = window.setTimeout(() => {
    saveLocalWorkspaces(value)
    if (!remoteAvailable.value) saveState.value = '已保存在浏览器'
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
    saveState.value = '已保存到 SQLite'
  } catch {
    remoteAvailable.value = false
    saveState.value = '后端未连接 · 使用本机数据'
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
    saveState.value = '已保存到 SQLite'
  } catch (error) {
    saveState.value = error.status === 409 ? '数据版本冲突 · 请刷新' : '数据库保存失败 · 浏览器中有备份'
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
    saveState.value = '已保存在本机'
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
  let sheet = { id: newId(), title: '未命名工作表', updatedAt: now(), lines: [''] }
  if (remoteAvailable.value) {
    try {
      const response = await workspaceApi.create({ title: sheet.title, lines: sheet.lines })
      if (response?.data) sheet = response.data
    } catch {
      saveState.value = '数据库新建失败 · 暂存于浏览器'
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
      saveState.value = '数据库删除失败'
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
  return new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(date))
}

function firstLine(sheet) {
  return sheet.lines.find((line) => line.trim()) || '空白工作表'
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
      <button class="new-sheet" type="button" @click="addWorkspace"><span>＋</span> 新工作表</button>
      <label class="search-box">
        <span>⌕</span>
        <input v-model="query" type="search" placeholder="搜索工作表" aria-label="搜索工作表" />
      </label>

      <div class="sheet-list" aria-label="工作表列表">
        <button
          v-for="sheet in filteredSheets"
          :key="sheet.id"
          class="sheet-card"
          :class="{ active: sheet.id === activeId }"
          type="button"
          @click="selectWorkspace(sheet.id)"
        >
          <strong>{{ firstLine(sheet) }}</strong>
          <span class="sheet-meta"><time>{{ formatDate(sheet.updatedAt) }}</time><em>{{ sheet.lines.length }} 行</em></span>
        </button>
        <p v-if="!filteredSheets.length" class="empty-search">没有找到相关工作表</p>
      </div>

      <div class="sidebar-footer">
        <button class="footer-item active" type="button"><span>▤</span> 工作表</button>
        <button class="footer-item danger" type="button" @click="deleteWorkspace(activeId)"><span>♲</span> 删除当前工作表</button>
      </div>
    </aside>

    <section class="workspace panel">
      <header class="mobile-header">
        <button type="button" aria-label="打开工作表" @click="sidebarOpen = !sidebarOpen">☰</button>
        <span>算笺</span>
        <button type="button" aria-label="查看计算结果" @click="resultOpen = !resultOpen">＝</button>
      </header>

      <div class="document-header">
        <input v-if="activeSheet" v-model="activeSheet.title" class="document-title" aria-label="工作表标题" @input="activeSheet.updatedAt = now()" />
        <div class="document-actions">
          <span class="save-state"><i></i>{{ saveState }}</span>
          <button type="button" title="新增空白行" aria-label="新增空白行" @click="activeSheet.lines.push('')">＋</button>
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
                :aria-label="`第 ${index + 1} 行`"
                @input="updateLine(index, $event.target.value)"
                @keydown="handleKeydown($event, index)"
                @paste="handlePaste($event, index)"
              ></textarea>
            </div>
          </div>
        </div>
        <button class="append-line" type="button" @click="activeSheet.lines.push(''); focusLine(activeSheet.lines.length - 1)">＋ 添加一行</button>
        <div class="editor-hint"><kbd>Enter</kbd> 新建一行 <span>·</span> 支持变量、百分比、万/亿、中文四则运算</div>
      </div>
    </section>

    <aside class="results panel">
      <header class="results-header">
        <div>
          <span class="eyebrow">实时计算</span>
          <h2>结果</h2>
        </div>
        <button class="close-results" type="button" aria-label="关闭结果" @click="resultOpen = false">×</button>
      </header>
      <div class="results-list">
        <div v-for="(item, index) in calculations" :key="index" class="result-row" :class="{ empty: item.value === null }" :style="{ minHeight: `${lineHeights[index] || 48}px` }">
          <span v-if="item.value !== null">{{ formatNumber(item.value) }}</span>
          <span v-else-if="item.error" class="result-error" :title="item.error">无法计算</span>
          <span v-else>&nbsp;</span>
        </div>
      </div>
      <footer class="total-card">
        <span>所有结果之和</span>
        <strong>{{ formatNumber(resultTotal) }}</strong>
        <small>{{ validResults.length }} 项有效计算</small>
      </footer>
    </aside>

    <button v-if="sidebarOpen || resultOpen" class="backdrop" type="button" aria-label="关闭面板" @click="sidebarOpen = false; resultOpen = false"></button>
  </main>
</template>
