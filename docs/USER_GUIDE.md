# Swagger Diff - User Guide

Complete guide to using the Swagger Diff Chrome extension for tracking API changes.

## Table of Contents

- [Getting Started](#getting-started)
- [Taking Snapshots](#taking-snapshots)
- [Comparing Changes](#comparing-changes)
- [Understanding the Results](#understanding-the-results)
- [Managing Snapshots](#managing-snapshots)
- [Best Practices](#best-practices)
- [Troubleshooting](#troubleshooting)

## Getting Started

### What is Swagger Diff?

Swagger Diff is a Chrome extension that helps you:
- Track changes in your API documentation over time
- Compare different versions of your Swagger/OpenAPI specs
- Identify breaking changes before they reach production
- Document API evolution for your team

### When to Use It

- **Before deploying** - Compare staging vs production to spot breaking changes
- **During code review** - Verify that API changes match the PR description
- **Documentation audits** - Ensure your Swagger docs are up-to-date
- **Version control** - Keep snapshots of major API versions
- **Regression testing** - Verify that endpoints haven't changed unexpectedly

![Swagger Diff Initial State](../docs/images/image-1771420004200.png)
*The Swagger Diff toolbar appears in the bottom-right corner with auto-detected Swagger URL*

## Taking Snapshots

### Quick Snapshot

1. Navigate to any Swagger UI page
2. Wait for the Swagger Diff toolbar to appear (bottom-right corner)
3. Click the **📸 Snapshot** button
4. The snapshot is saved immediately with the current timestamp

### Labeled Snapshot

For better organization, add a label to your snapshot:

1. Click the **Snapshot label (optional)** input field
2. Enter a descriptive label:
   - Version numbers: `v1.2.0`, `v2.0.0-beta`
   - Environment: `Production`, `Staging`, `Development`
   - Feature names: `Before refactor`, `New payment API`
   - Dates: `Pre-migration`, `2026-02-18`
3. Click the **📸 Snapshot** button

**💡 Tip:** Use consistent naming conventions across your team for easier collaboration.

### Auto-Detection

The extension automatically detects the Swagger JSON URL from the page. It looks for:
- Standard Swagger UI configurations
- OpenAPI specification URLs
- Common patterns in the page source

If auto-detection fails, you can manually enter the URL (see [Custom URLs](#custom-urls)).

## Comparing Changes

### Basic Comparison

1. Take a snapshot of your current API (this becomes your baseline)
2. Make changes to your API (deploy new code, switch branches, etc.)
3. Refresh the Swagger UI page
4. Click the **🔄 Compare** button in the toolbar

The extension will:
- Fetch the current Swagger JSON
- Compare it against your saved snapshot
- Display a summary of changes
- Highlight modified routes in the Swagger UI

### What Gets Compared

The diff engine analyzes:

#### Route-Level Changes
- **Added routes** - New endpoints that didn't exist in the snapshot
- **Removed routes** - Endpoints that no longer exist
- **Modified routes** - Existing endpoints with changes

#### Detail-Level Changes
For modified routes, it detects:
- **Parameter changes** - New, removed, or modified query/path/header parameters
- **Response changes** - New status codes, removed responses, schema modifications
- **Request body changes** - Changes to POST/PUT/PATCH body schemas
- **Schema changes** - Deep comparison of nested object structures

### Custom URLs

Compare against any Swagger JSON URL:

1. Click the URL input field (shows "Auto-detected" by default)
2. Clear the field and enter a custom URL:
   ```
   https://api.example.com/v1/swagger.json
   https://localhost:8080/api-docs
   https://staging.example.com/openapi.json
   ```
3. Click **Compare** or **Snapshot**

**Common use cases:**
- Compare staging vs production
- Compare different API versions
- Compare local development vs deployed
- Compare forks or branches

## Understanding the Results

### Summary Card

At the top of the toolbar, you'll see a summary:

![Comparison Results](../docs/images/image-1771420067793.png)
*Example showing 1 added route (highlighted in green), 0 changed, and 1 removed route*

```
+3 ADDED    ±5 CHANGED    -1 REMOVED
```

- **Green (+)** - Routes added since the snapshot
- **Purple (±)** - Routes with modifications
- **Pink (-)** - Routes removed since the snapshot

### Inline Highlights

Routes in the Swagger UI are highlighted:

- 🟢 **Light green** - New routes with a "+ NEW" badge
- 🟡 **Light yellow** - Modified routes with a "⚠ CHANGED" badge
- No highlight - Unchanged routes

### Expandable Sections

Click on the summary numbers to expand detailed views:

#### Added Routes
```
+ GET /users1
+ POST /products/bulk
+ DELETE /cache
```

Shows the HTTP method and path for each new endpoint.

#### Removed Routes

![Removed Routes Panel](../docs/images/image-1771420083888.png)
*Click "Removed Routes" to see which endpoints were deleted*

```
- GET /users
- PUT /legacy-endpoint
```

Shows endpoints that existed in the snapshot but are now gone.

#### Changed Routes

![Route Details](../docs/images/image-1771420186277.png)
*Expand a route to see detailed changes like response modifications*

Click on a changed route to see detailed changes:

```
GET /users1
  ~ response: Response 200
  ~ parameter: limit (modified)
```

Types of changes shown:
- `+ added` - New parameter/response/field
- `- removed` - Deleted parameter/response/field
- `~ modified` - Existing item was changed

## Managing Snapshots

### Viewing History

1. Click the **🕐 History** button (clock icon)
2. You'll see a list of all saved snapshots for this API:
   ```
   📸 v1.2.0
   http://localhost:8001/openapi.json
   2/18/2026, 2:05:54 PM
   
   📸 Production baseline
   http://localhost:8001/openapi.json
   2/18/2026, 1:30:22 PM
   ```
3. Click on any snapshot to load and compare against it

### Deleting Snapshots

To delete a specific snapshot:
1. Open the History panel
2. Click the **🗑️** (trash) icon next to the snapshot
3. Confirm the deletion

### Clearing All Data

To start fresh:
1. Click the **🗑️ Clear** button in the toolbar
2. Confirm that you want to delete all snapshots for this API
3. All history is removed (this cannot be undone)

### Storage Limits

- Up to **20 snapshots** are kept per API origin
- When you take the 21st snapshot, the oldest one is automatically deleted
- Snapshots are stored in IndexedDB (can hold hundreds of MB)
- Storage is per-origin, so different APIs don't interfere

## Best Practices

### Naming Conventions

Use clear, consistent labels:

✅ **Good:**
- `v1.2.0` - Semantic version
- `Production - 2026-02-18` - Environment + date
- `Before user refactor` - Meaningful description

❌ **Avoid:**
- `test` - Too vague
- `asdf` - Not descriptive
- `123` - No context

### Workflow Recommendations

#### For API Development
1. Take a snapshot before starting work
2. Label it with the ticket/issue number
3. Make your changes
4. Compare to verify your changes
5. Take a new snapshot after merging

#### For Testing
1. Take a snapshot of production
2. Deploy to staging
3. Compare staging vs production snapshot
4. Review breaking changes with the team
5. Document differences in release notes

#### For Documentation
1. Take snapshots at major version releases
2. Label with version numbers
3. Keep a changelog of API changes
4. Use diff results to update migration guides

### Performance Tips

- **Large APIs** - Snapshots and diffs are slower with 500+ routes
- **Network** - Ensure stable connection when fetching remote URLs
- **Browser** - Close other tabs to free memory for large comparisons

## Troubleshooting

### Extension Not Appearing

**Problem:** The toolbar doesn't show up on a Swagger page.

**Solutions:**
1. Check that the URL contains "swagger", "api-docs", or "openapi"
2. Wait 10 seconds (the extension retries detection)
3. Manually activate: Click the extension icon in Chrome toolbar
4. Verify the extension is enabled in `chrome://extensions/`
5. Check the browser console for errors (F12)

### Auto-Detection Failed

**Problem:** "Auto-detected" URL is empty or incorrect.

**Solutions:**
1. Manually enter the Swagger JSON URL
2. Check the network tab (F12) to find the actual JSON endpoint
3. Look for URLs ending in `/swagger.json`, `/openapi.json`, `/api-docs`
4. Try both with and without trailing slashes

### Comparison Not Working

**Problem:** Clicking "Compare" shows no changes, even though you know there are differences.

**Solutions:**
1. Verify the snapshot was taken from the same URL
2. Refresh the page to get the latest Swagger JSON
3. Check if the API is actually returning different data
4. Clear highlights and try again
5. Delete the snapshot and take a fresh one

### Highlights Not Showing

**Problem:** Diff summary shows changes, but routes aren't highlighted in the UI.

**Solutions:**
1. Scroll down to refresh the Swagger UI
2. Click "Clear Highlights" then re-compare
3. Expand/collapse sections in Swagger UI
4. Check that you're looking at the correct section
5. Try refreshing the entire page

### Performance Issues

**Problem:** Extension is slow or browser becomes unresponsive.

**Solutions:**
1. Close unused tabs to free memory
2. Clear old snapshots you no longer need
3. Avoid comparing extremely large APIs (1000+ routes)
4. Disable other extensions temporarily
5. Try in a fresh browser profile

### Storage Quota Exceeded

**Problem:** Error about storage when taking a snapshot.

**Solutions:**
1. Delete old snapshots from history
2. Clear snapshots for other APIs you no longer use
3. Check browser storage settings
4. Consider using smaller snapshots (exclude examples if possible)

### Snapshots Lost After Browser Restart

**Problem:** Snapshots disappear when you close and reopen Chrome.

**Solutions:**
1. This should NOT happen - snapshots use IndexedDB, which persists
2. Check if you're in Incognito mode (storage is session-based)
3. Verify the extension isn't being uninstalled/disabled
4. Check browser settings for "Clear data on exit"
5. File a bug report if the issue persists

## Advanced Usage

### Comparing Across Environments

Compare production vs staging:

1. Take a snapshot of production: `https://api.example.com/swagger.json`
2. Enter staging URL: `https://staging.example.com/swagger.json`
3. Click Compare
4. Review for breaking changes

### API Versioning

Track multiple versions:

1. Take a snapshot of v1 API with label "v1.0.0"
2. Take a snapshot of v2 API with label "v2.0.0"
3. Use history to compare any two versions
4. Document breaking changes in migration guide

### Team Collaboration

Share snapshot data:

1. Export snapshot (manually from IndexedDB for now)
2. Share with team members
3. They can import and compare against it
4. Useful for release planning and documentation

---

## Need Help?

- 📖 Read the [main README](../README.md)
- 🐛 Report issues on GitHub
- 💡 Check the [technical documentation](TECHNICAL.md)
- 🤝 Contribute improvements

**Remember:** This extension is a tool to help you catch changes early. Always review and test your APIs thoroughly before deploying to production!
