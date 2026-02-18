> This extension is wibecoded, take it with grain of salt

# Swagger Diff - Chrome Extension

![Swagger Diff Extension](./docs/images/initial.png)

**Swagger Diff** is a Chrome extension that helps developers track and visualize changes in Swagger/OpenAPI documentation. Take snapshots of your API specs and instantly see what's been added, removed, or modified between versions.

> **Note:** This extension is currently not available on the Chrome Web Store. You need to install it manually in developer mode.

## ✨ Features

- 🎯 **Auto-Detection** - Automatically detects Swagger UI pages and activates the toolbar
- 📸 **Snapshots** - Take snapshots of API specifications with optional labels
- 🔍 **Visual Diff** - See added, removed, and modified routes at a glance
- 🎨 **Inline Highlights** - Routes are highlighted directly in the Swagger UI with color-coded badges
- 📊 **Detailed Changes** - View granular changes in parameters, responses, request bodies, and schemas
- 💾 **Persistent Storage** - Snapshots are saved locally using IndexedDB (up to hundreds of MB)
- 🕐 **History** - Access up to 20 previous snapshots per API endpoint
- 🌐 **Custom URLs** - Compare against any Swagger JSON URL, not just the current page

## 🚀 How It Works

### Initial State

When you visit a Swagger UI page, the extension automatically injects a floating toolbar in the bottom-right corner:

![Initial Toolbar](./docs/images/image-1771420004200.png)

The toolbar auto-detects the Swagger JSON URL from the page.

### Taking a Snapshot

1. Click the **Snapshot** button to save the current state of your API
2. Optionally add a label (e.g., "v1.2.0", "Before refactor", "Production")
3. The snapshot is saved locally with a timestamp

### Comparing Changes

After taking a snapshot, click the **Compare** button to see differences:

![Diff Results](./docs/images/image-1771420067793.png)

The summary shows:
- **+1 ADDED** - New routes added since the snapshot
- **0 CHANGED** - Routes with modifications
- **-1 REMOVED** - Routes that no longer exist

Routes are highlighted directly in the Swagger UI with color-coded backgrounds. In this example, the new `/users1` route is highlighted in green with a "+ NEW" badge.

### Viewing Removed Routes

Click on "Removed Routes" to see which endpoints were deleted:

![Removed Routes](./docs/images/image-1771420083888.png)

Each removed route shows:
- HTTP method (GET, POST, PUT, DELETE, etc.)
- Endpoint path
- Easy-to-scan color-coded badges

### Viewing Changed Routes

When routes are modified, expand them to see detailed changes:

![Changed Routes](./docs/images/image-1771420186277.png)

You can see:
- Parameter changes (added, removed, modified)
- Response schema changes (shown as "~ response: Response 200")
- Request body modifications
- Status code changes

### Inline Highlights

Routes are highlighted directly in the Swagger UI for quick visual scanning:
- 🟢 **Green background** - New routes (with "+ NEW" badge)
- 🟡 **Yellow background** - Modified routes
- No highlight - Unchanged routes

## 📦 Installation

Since the extension is not yet published to the Chrome Web Store, you need to install it manually:

### Prerequisites

- Node.js 16+ and npm
- Chrome or any Chromium-based browser (Edge, Brave, etc.)

### Steps

1. **Clone the repository**
   ```bash
   git clone https://github.com/yourusername/swagger-chrome-diff.git
   cd swagger-chrome-diff
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Build the extension**
   ```bash
   npm run build
   ```
   This creates a `dist` folder with the compiled extension.

4. **Load in Chrome**
   - Open Chrome and navigate to `chrome://extensions/`
   - Enable **Developer mode** (toggle in the top-right)
   - Click **Load unpacked**
   - Select the `dist` folder from your project

5. **Verify installation**
   - Visit any Swagger UI page (e.g., `https://petstore.swagger.io/`)
   - You should see the Swagger Diff toolbar appear in the bottom-right

## 🎮 Usage

### Basic Workflow

1. **Navigate to a Swagger UI page**
   - The extension automatically activates on pages with Swagger UI
   - Supported URL patterns: `*swagger*`, `*api-docs*`, `*openapi*`

2. **Take a baseline snapshot**
   - Click the 📸 **Snapshot** button
   - Add an optional label (e.g., "Production v1.0")
   - The snapshot is saved with a timestamp

3. **Make changes to your API**
   - Deploy a new version of your API
   - Refresh the Swagger UI page

4. **Compare the changes**
   - Click the 🔄 **Compare** button
   - View the diff summary and detailed changes
   - Routes are highlighted inline for easy scanning

5. **Clear highlights or reset**
   - Click **Clear Highlights** to remove visual indicators
   - Click **Reset All** to clear the current comparison

### Advanced Features

#### Custom Swagger URLs

If the auto-detection fails or you want to compare against a different version:

1. Click the URL field in the toolbar
2. Enter a custom Swagger JSON URL
3. Click **Snapshot** or **Compare**

#### Snapshot History

- Click the 🕐 **History** icon to view previous snapshots
- Select any snapshot to load and compare against
- Delete old snapshots to free up space
- Up to 20 snapshots are kept per API origin

#### Multiple APIs

The extension stores snapshots separately for each API origin and path, so you can:
- Work with multiple Swagger UIs simultaneously
- Switch between development, staging, and production environments
- Compare different versions of the same API

## 🏗️ Technical Architecture

### Technology Stack

- **React 18** - UI framework
- **TypeScript** - Type safety
- **Vite** - Build tool and dev server
- **IndexedDB** - Client-side storage (via custom wrapper)
- **Lucide React** - Icon library
- **Chrome Extension Manifest V3** - Latest extension API

### Project Structure

```
swagger-chrome-diff/
├── src/
│   ├── content/             # Content script (injected into pages)
│   │   ├── index.tsx        # Entry point, page detection, mounting
│   │   ├── SwaggerDiffToolbar.tsx  # Main UI component
│   │   └── highlighter.ts   # DOM manipulation for inline highlights
│   ├── services/
│   │   ├── swaggerService.ts   # Snapshot storage, history management
│   │   └── diffService.ts      # Diff computation algorithm
│   ├── types/
│   │   ├── swagger.ts       # Swagger/OpenAPI type definitions
│   │   └── global.d.ts      # Global type augmentations
│   └── assets/              # Images, fonts, etc.
├── public/
│   ├── manifest.json        # Chrome extension manifest
│   └── background.js        # Service worker (minimal)
├── dist/                    # Build output (git-ignored)
└── package.json
```

### Key Components

#### Content Script (`content/index.tsx`)
- Detects Swagger UI pages automatically
- Mounts React app in an isolated shadow DOM
- Handles page lifecycle and cleanup

#### Toolbar (`content/SwaggerDiffToolbar.tsx`)
- Main UI with buttons, inputs, and status indicators
- Manages state for snapshots, diffs, and history
- Coordinates with services for data operations

#### Swagger Service (`services/swaggerService.ts`)
- Fetches Swagger JSON from URLs
- Saves/loads snapshots to/from IndexedDB
- Manages snapshot history (max 20 per origin)

#### Diff Service (`services/diffService.ts`)
- Deep comparison of two Swagger specifications
- Detects added, removed, and modified routes
- Identifies granular changes in parameters, responses, schemas

#### Highlighter (`content/highlighter.ts`)
- Manipulates Swagger UI DOM to add visual indicators
- Color-codes routes based on diff status
- Injects badges for added/modified/removed routes

## 🛠️ Development

### Run in development mode

```bash
npm run dev
```

This starts Vite in watch mode. You'll need to:
1. Build once: `npm run build`
2. Load the `dist` folder as an unpacked extension
3. Reload the extension in `chrome://extensions/` after each change

### Build for production

```bash
npm run build
```

### Lint and type-check

```bash
npm run lint
npm run type-check
```

## 🤝 Contributing

Contributions are welcome! Please:

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/amazing-feature`
3. Commit your changes: `git commit -m 'Add amazing feature'`
4. Push to the branch: `git push origin feature/amazing-feature`
5. Open a Pull Request

## 📝 License

[MIT License](LICENSE) - feel free to use this project for personal or commercial purposes.

## 🐛 Known Issues

- The extension relies on Swagger UI's DOM structure, which may change between versions
- Very large API specs (1000+ routes) may cause performance issues
- Diff computation is synchronous and may block the UI for large specs

## 🗺️ Roadmap

- [ ] Publish to Chrome Web Store
- [ ] Support for Firefox and Edge stores
- [ ] Export diff reports (JSON, Markdown, HTML)
- [ ] Customizable highlight colors
- [ ] Dark mode support
- [ ] Keyboard shortcuts
- [ ] Compare any two snapshots (not just current vs. snapshot)

## 💬 Support

If you encounter issues or have questions:
- Open an issue on GitHub
- Check existing issues for solutions
- Provide console logs and screenshots when reporting bugs

---

Made with ❤️ for API developers who value documentation quality
