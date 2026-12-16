# btools

Fast, 100% client-side browser utilities built with React, TypeScript, Vite, and Tailwind CSS. Every file and input is processed locally in your browser with zero server uploads.

**Live App:** https://btools-ankur.vercel.app

---

## Included Tools

### CSV & TSV Reader
- Drag-and-drop, file picker (`.csv`, `.tsv`, `.txt`), raw text paste, and built-in sample datasets
- Auto or manual delimiter detection (`,`, `\t`, `;`, `|`) and header row toggle
- Inline cell editing (double-click any cell or edit inside the Row Editor modal), plus **Add Row**, **Delete Row**, and **Reset**
- Search across **all columns** or target a **specific column**, plus toggleable **Column Filters** for multi-column filtering with inline match highlighting
- Numeric-aware column sorting, column pinning, and column visibility controls
- Per-column statistics (inferred type, unique/empty counts, min/max/avg, top value)
- Paginated table view (`25`–`500` rows/page) and CSV/JSON copy & download

### Markdown Viewer
- **Split**, **Preview**, and **Editor** layout modes with local draft auto-save
- GitHub Flavored Markdown (`remark-gfm`) for tables, task lists, and strikethrough
- Syntax-highlighted code blocks (`rehype-highlight`) with one-click copy
- Anchor slugs (`rehype-slug`) and a toggleable **On This Page** Table of Contents
- Word, character, line, and reading-time stats, plus `.md` / standalone `.html` download and print-to-PDF

### JSON Formatter
- **Beautify** (`2 spaces`, `4 spaces`, or `Tab`) and **Minify** modes
- Recursive **Sort Keys** option and real-time validation with line/column error reporting
- **Text** and interactive **Tree** views with expand/collapse all and click-to-copy JSONPath
- Node count, max depth, top-level type, and input/output byte size stats
- File upload / drag-and-drop for `.json` and `.geojson`, copy output, and `.json` download

### Diff Viewer
- **Split** (side-by-side) and **Unified** diff views with inline word-level change highlights
- Collapsible input editors with per-side file upload, drag-and-drop, and one-click swap
- **Only changes** context collapsing, **Ignore whitespace**, and **Ignore case** toggles
- Added, removed, unchanged, and similarity percentage stats, plus `.patch` copy/download

---

## Shell & UX Features

- **Global Drag & Drop:** Drop `.csv`, `.tsv`, `.md`, `.markdown`, `.mdx`, `.json`, or `.geojson` anywhere in the app to route directly to the matching tool.
- **Quick Switcher:** Press `⌘K` (macOS) or `Ctrl+K` (Windows/Linux) to jump between tools.
- **Hash Routing:** Direct deep links via `#/tools/csv-reader`, `#/tools/markdown-viewer`, `#/tools/json-formatter`, and `#/tools/diff-viewer`.
- **Light & Dark Theme:** Toggleable theme persisted in `localStorage`.

---

## Tech Stack

- **Framework:** React 19, TypeScript, Vite 6
- **Styling:** Tailwind CSS v4, Lucide Icons
- **Parsing & Rendering:** `papaparse`, `react-markdown`, `remark-gfm`, `rehype-highlight`, `rehype-slug`, `highlight.js`
- **Testing:** Vitest

---

## Getting Started

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Run unit tests
npm test

# Type-check and build for production
npm run build

# Preview production build locally
npm run preview
```

---

## Project Structure

```text
src/
├── components/          # AppShell, HomeView, CommandPalette
├── hooks/               # useTheme, useHashToolRoute
├── tools/
│   ├── types.ts         # ToolDefinition & ToolProps contracts
│   ├── registry.ts      # Central lazy-loaded tool registry
│   ├── csv-reader/      # CSV Reader tool & utilities
│   ├── markdown-viewer/ # Markdown Viewer tool & utilities
│   ├── json-formatter/  # JSON Formatter tool & utilities
│   ├── diff-viewer/     # Diff Viewer tool & utilities
│   └── __tests__/       # Vitest unit tests
└── utils/               # Shared formatting, download & clipboard helpers
```

---

## Adding a New Tool

`btools` is structured around a central registry in `src/tools/registry.ts`. To add a new tool:

1. Create a folder under `src/tools/<your-tool>/` with a default-exported React component accepting `ToolProps` (`initialFile`, `onConsumeInitialFile`).
2. Register a `ToolDefinition` entry in `src/tools/registry.ts` using `React.lazy(...)`:

```ts
{
  id: 'my-tool',
  name: 'My Tool',
  shortDescription: 'Concise description shown on cards and in search.',
  category: 'developer', // 'data' | 'documents' | 'developer' | 'text'
  icon: Wrench,
  keywords: ['example', 'utility'],
  acceptedFileExtensions: ['.txt'],
  component: lazy(() => import('./my-tool/MyTool')),
}
```

Once registered, the tool automatically appears in the sidebar, home launcher, `⌘K` command palette, and global drag-and-drop router.
