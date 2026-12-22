/**
 * Generates the three-layer architecture diagram of the provider ecosystem.
 *
 * The scene is written as JSON so the diagram is reproducible and reviewable in
 * a diff instead of being a binary blob. Run it with:
 *
 *   node docs/architecture/generate-scene.mjs
 *
 * @module docs/architecture/generate-scene
 */

import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

let seed = 1
const nextSeed = () => {
  seed += 1
  return seed * 1013
}

const elements = []

/**
 * Add a rectangle.
 *
 * @param {object} options - geometry and paint.
 */
function rect(options) {
  const element = {
    id: `rect-${elements.length}`,
    type: 'rectangle',
    x: options.x,
    y: options.y,
    width: options.width,
    height: options.height,
    strokeColor: options.stroke ?? '#1e1e1e',
    backgroundColor: options.background ?? 'transparent',
    fillStyle: 'solid',
    strokeWidth: options.strokeWidth ?? 2,
    strokeStyle: options.strokeStyle ?? 'solid',
    roughness: 1,
    opacity: 100,
    seed: nextSeed(),
    version: 1,
    versionNonce: nextSeed(),
    isDeleted: false,
    groupIds: [],
    frameId: null,
    roundness: { type: 3 },
    boundElements: [],
    updated: 1,
    link: null,
    locked: false,
  }
  elements.push(element)
  return element
}

/**
 * Add a text label.
 *
 * @param {object} options - geometry, content and paint.
 */
function text(options) {
  const lines = options.lines ?? [options.text]
  const content = lines.join('\n')
  const lineHeight = (options.fontSize ?? 16) * 1.25
  const width = options.width ?? 260
  const height = lineHeight * lines.length
  const element = {
    id: `text-${elements.length}`,
    type: 'text',
    x: options.x,
    y: options.y,
    width,
    height,
    text: content,
    fontSize: options.fontSize ?? 16,
    fontFamily: 1,
    textAlign: options.align ?? 'center',
    verticalAlign: 'middle',
    containerId: null,
    originalText: content,
    autoResize: true,
    lineHeight,
    strokeColor: options.color ?? '#1e1e1e',
    backgroundColor: 'transparent',
    fillStyle: 'solid',
    strokeWidth: 1,
    strokeStyle: 'solid',
    roughness: 1,
    opacity: 100,
    seed: nextSeed(),
    version: 1,
    versionNonce: nextSeed(),
    isDeleted: false,
    groupIds: [],
    frameId: null,
    roundness: null,
    boundElements: [],
    updated: 1,
    link: null,
    locked: false,
  }
  elements.push(element)
  return element
}

/**
 * Add an arrow between two points.
 *
 * @param {object} options - endpoints and paint.
 */
function arrow(options) {
  const [x1, y1] = options.from
  const [x2, y2] = options.to
  const points = [
    [0, 0],
    [x2 - x1, y2 - y1],
  ]
  const element = {
    id: `arrow-${elements.length}`,
    type: 'arrow',
    x: x1,
    y: y1,
    width: x2 - x1,
    height: y2 - y1,
    points,
    lastCommittedPoint: null,
    startBinding: null,
    endBinding: null,
    startArrowhead: options.startArrowhead ?? null,
    endArrowhead: options.endArrowhead ?? 'arrow',
    elbowed: false,
    strokeColor: options.color ?? '#1e1e1e',
    backgroundColor: 'transparent',
    fillStyle: 'solid',
    strokeWidth: options.strokeWidth ?? 2,
    strokeStyle: options.strokeStyle ?? 'solid',
    roughness: 1,
    opacity: 100,
    seed: nextSeed(),
    version: 1,
    versionNonce: nextSeed(),
    isDeleted: false,
    groupIds: [],
    frameId: null,
    roundness: { type: 2 },
    boundElements: [],
    updated: 1,
    link: null,
    locked: false,
  }
  elements.push(element)
  return element
}

/** Title. */
text({
  x: 120,
  y: 24,
  width: 1200,
  fontSize: 28,
  text: 'DSH Provider Ecosystem — 三层解耦架构',
})

text({
  x: 120,
  y: 66,
  width: 1200,
  fontSize: 15,
  color: '#6b7280',
  text: '合并发生在 UI 层（L2）· 升级发生在 provider 包层（L1）· 共享契约层不依赖任何一方（L0）',
})

/* ---------------------------------------------------------------- L2 ---- */
text({ x: 40, y: 120, width: 160, fontSize: 18, text: 'L2' })
text({
  x: 40,
  y: 146,
  width: 160,
  fontSize: 13,
  color: '#6b7280',
  lines: ['统一 UI 壳', 'dsh-provider-hub'],
})

rect({ x: 230, y: 108, width: 1040, height: 92, stroke: '#4338ca', background: '#eef2ff' })
text({
  x: 250,
  y: 124,
  width: 1000,
  fontSize: 19,
  text: 'dsh-provider-hub — 共享 UI 壳（唯一实现 UI 的地方）',
})
text({
  x: 250,
  y: 154,
  width: 1000,
  fontSize: 14,
  color: '#4338ca',
  lines: [
    '遍历 ProviderRegistry：每个 provider 一个区块（账号 / 配额 / 用量 / 模型）',
    '失败 provider 降级为错误卡片，不影响其它 provider',
  ],
})

/* ---------------------------------------------------------------- L1 ---- */
text({ x: 40, y: 250, width: 160, fontSize: 18, text: 'L1' })
text({
  x: 40,
  y: 276,
  width: 160,
  fontSize: 13,
  color: '#6b7280',
  lines: ['provider 实现', '各自独立升级'],
})

rect({ x: 230, y: 238, width: 500, height: 150, stroke: '#0f766e', background: '#f0fdfa' })
text({
  x: 250,
  y: 254,
  width: 460,
  fontSize: 17,
  text: 'dsh-commandcode-provider (fork)',
})
text({
  x: 250,
  y: 284,
  width: 460,
  fontSize: 13,
  color: '#0f766e',
  lines: [
    '协议专属：/v1 + /alpha 回退、专属请求头',
    'Studio 回环登录、模型快照与价格表',
    '适配层 → ProviderContract',
  ],
})

rect({ x: 770, y: 238, width: 500, height: 150, stroke: '#b45309', background: '#fffbeb' })
text({
  x: 790,
  y: 254,
  width: 460,
  fontSize: 17,
  text: 'dsh-opencode-go (fork)',
})
text({
  x: 790,
  y: 284,
  width: 460,
  fontSize: 13,
  color: '#b45309',
  lines: [
    '协议专属：@opencode/ai SDK、/usage 端点',
    'dsh-go 面板桥、analytics 控制台',
    '适配层 → ProviderContract',
  ],
})

/* ---------------------------------------------------------------- L0 ---- */
text({ x: 40, y: 440, width: 160, fontSize: 18, text: 'L0' })
text({
  x: 40,
  y: 466,
  width: 160,
  fontSize: 13,
  color: '#6b7280',
  lines: ['dsh-provider-kit', '共享契约层'],
})

rect({ x: 230, y: 428, width: 1040, height: 152, stroke: '#1d4ed8', background: '#eff6ff' })
text({
  x: 250,
  y: 444,
  width: 1000,
  fontSize: 19,
  text: 'dsh-provider-kit — 共享契约层（无 endpoint / 无 header / 无价格常量）',
})
text({
  x: 250,
  y: 474,
  width: 1000,
  fontSize: 14,
  color: '#1d4ed8',
  lines: [
    'contracts.ts：ProviderContract / ProviderAccount / QuotaWindow / UsageSeries / ProviderModel',
    'registry.ts：globalThis 符号单例注册表，snapshot() 逐 provider 隔离异常',
    'normalize.ts + host/account-policy.ts：成本算术、账号轮换与退避决策',
    'client/components.tsx：纯 React 组件（仅 react + --dsw-alias-* 主题变量）',
  ],
})

/* -------------------------------------------------------------- arrows ---- */
arrow({ from: [750, 200], to: [750, 238], color: '#4338ca' })
text({
  x: 764,
  y: 202,
  width: 420,
  fontSize: 13,
  align: 'left',
  color: '#4338ca',
  text: '读取注册表（只读）',
})

arrow({ from: [480, 388], to: [480, 428], color: '#0f766e' })
text({
  x: 494,
  y: 392,
  width: 420,
  fontSize: 13,
  align: 'left',
  color: '#0f766e',
  text: '注册契约（宿主侧 external → 单一注册表实例）',
})

arrow({ from: [1020, 388], to: [1020, 428], color: '#b45309' })
text({
  x: 620,
  y: 392,
  width: 380,
  fontSize: 13,
  align: 'right',
  color: '#b45309',
  text: '注册契约',
})

/* --------------------------------------------------------- ground rules ---- */
rect({ x: 230, y: 620, width: 1040, height: 118, stroke: '#9ca3af', background: '#f9fafb', strokeStyle: 'dashed' })
text({
  x: 250,
  y: 636,
  width: 1000,
  fontSize: 16,
  text: '约束',
})
text({
  x: 250,
  y: 664,
  width: 1000,
  fontSize: 13,
  color: '#4b5563',
  lines: [
    'L1 不导入 L2；L2 不导入 L1；L0 不导入任何一方 —— 只经由注册表相遇',
    'provider 保持独立 bundle 身份，DSH 的单包 Update 按钮仍然有效',
    'kit 版本与契约修订号解耦：kit 升级不牵动 provider，provider 升级不需 hub 同步',
  ],
})

const scene = {
  type: 'excalidraw',
  version: 2,
  source: 'dsh-provider-kit/docs/architecture/generate-scene.mjs',
  elements,
  appState: { gridSize: null, viewBackgroundColor: '#ffffff' },
  files: {},
}

const target = join(here, 'architecture.excalidraw')
writeFileSync(target, `${JSON.stringify(scene, null, 2)}\n`, 'utf8')
console.log(`wrote ${target} with ${elements.length} elements`)
