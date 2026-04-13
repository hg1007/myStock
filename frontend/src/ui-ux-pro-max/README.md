# UI UX Pro Max 接入配置

本目录为项目中 **UI UX Pro Max Skill** 设计体系的适配层：所有页面与组件均通过此目录的组件和规范实现，禁止在业务代码中自创一套视觉体系。

## 1. 项目级约定（宪法）

- 规范出处：`.specify/memory/constitution.md` 第四节「UI/UX 统一规范（基于 UI UX Pro Max Skill）」。
- 要求摘要：
  - 一律使用本设计体系的颜色、排版、间距、圆角、阴影、交互动效；
  - 优先复用本适配层提供的基础组件，不足时在**本目录内**扩展，保持设计语言一致；
  - 布局与响应式、交互状态（hover/loading/error/empty）需符合统一规范。

## 2. 前端中的“配置”方式

- **无单独配置文件**：未接入外部 UI UX Pro Max 的 npm 包，而是通过本目录的 Vue 组件实现。
- **入口**：`main.ts` 仅挂载 Vue + Pinia + Router；无需为 UI UX Pro Max 做额外 `app.use()`。
- **使用方式**：在页面或组件中按需从本目录 **import** 布局与卡片等组件即可。

## 3. 组件与入口

| 文件 | 说明 | 使用示例 |
|------|------|----------|
| `UiProLayout.vue` | 页面布局：顶栏导航（热门股票 / 新股打新）、站内提醒、主内容区 slot | `<UiProLayout title="热门股票"><!-- 页面内容 --></UiProLayout>` |
| `UiProCard.vue` | 卡片容器：统一圆角、阴影、内边距 | `<UiProCard>内容</UiProCard>` |
| `index.ts` | 统一导出 | `import { UiProLayout, UiProCard } from "@/ui-ux-pro-max";` 或相对路径 |

## 4. 在业务中的引用方式

```ts
// 页面中（如 HotStocksPage.vue）
import UiProLayout from "../ui-ux-pro-max/UiProLayout.vue";
import UiProCard from "../ui-ux-pro-max/UiProCard.vue";

// 或使用 index
import { UiProLayout, UiProCard } from "../ui-ux-pro-max";
```

若配置了 `@` 别名（如 `@` → `src`）：

```ts
import { UiProLayout, UiProCard } from "@/ui-ux-pro-max";
```

## 5. 全局样式（可选）

- 当前全局样式在 `frontend/src/style.css`，由 `main.ts` 引入。
- 若需统一主题变量（主色、间距、圆角等），可在 `style.css` 的 `:root` 中定义 CSS 变量，本目录组件内通过 `var(--ui-pro-*)` 引用，以保持与 UI UX Pro Max 设计语言一致。

## 6. 扩展新组件

- 新组件放在 **本目录** `frontend/src/ui-ux-pro-max/` 下，命名建议保持 `UiPro*` 前缀。
- 在 `index.ts` 中导出，供业务按需引用。
- 扩展时遵守宪法：配色、字号、间距、圆角、阴影等与本目录现有组件一致，不引入另一套视觉体系。

## 7. 与 Cursor Skill 的关系

- 项目宪法要求 UI 遵守「UI UX Pro Max Skill」；实现上由本适配层落地。
- 使用 Cursor 的 frontend-design 等技能时，生成的新界面应基于本目录的 `UiProLayout` / `UiProCard` 及同目录下的扩展组件，而不是从零写一套样式。
