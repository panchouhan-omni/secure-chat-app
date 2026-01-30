# Installation Guide

This guide covers all system-level dependencies and installation steps needed to run the Secure Messenger Desktop application.

## Important Note About SQLite

**You do NOT need to install SQLite separately!** 

The application uses `better-sqlite3`, which bundles SQLite as a native Node.js module. SQLite is compiled as part of the `better-sqlite3` installation process. You only need the build tools to compile it.

---

## Step-by-Step Installation

### Step 1: Install Node.js

**Required:** Node.js version 18 or higher

#### Check if Node.js is installed:
```bash
node --version
npm --version
```

#### If not installed, install Node.js:

**Linux (Ubuntu/Debian):**
```bash
# Using NodeSource repository (recommended)
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# Or using snap
sudo snap install node --classic
```

**Linux (Fedora/RHEL):**
```bash
sudo dnf install nodejs npm
```

**macOS:**
```bash
# Using Homebrew (recommended)
brew install node

# Or download from https://nodejs.org/
```

**Windows:**
- Download and install from https://nodejs.org/
- Or use Chocolatey: `choco install nodejs`

---

### Step 2: Install Build Tools (Required for better-sqlite3)

`better-sqlite3` is a native Node.js module that needs to be compiled. You need build tools on your system.

#### Linux (Ubuntu/Debian):
```bash
sudo apt-get update
sudo apt-get install -y build-essential python3
```

**What this installs:**
- `gcc` / `g++` - C/C++ compiler
- `make` - Build automation tool
- `python3` - Required by node-gyp (Node.js native module builder)

#### Linux (Fedora/RHEL):
```bash
sudo dnf groupinstall "Development Tools"
sudo dnf install python3
```

#### macOS:
```bash
# Install Xcode Command Line Tools
xcode-select --install

# Or if you have Homebrew:
brew install python3
```

**Note:** macOS usually has these pre-installed. If `npm install` fails, run the command above.

#### Windows:
```bash
# Option 1: Install Windows Build Tools (recommended)
npm install --global windows-build-tools

# Option 2: Install Visual Studio Build Tools manually
# Download from: https://visualstudio.microsoft.com/downloads/
# Select "Desktop development with C++" workload
```

---

### Step 3: Install Project Dependencies

Navigate to the project directory and install npm packages:

```bash
cd "/home/developer/Workplace/chat app"
npm install
```

**What happens during `npm install`:**
1. Downloads all JavaScript dependencies (React, Redux, etc.)
2. Downloads Electron binaries for your platform
3. **Compiles `better-sqlite3`** - This is where build tools are needed
4. Downloads TypeScript and build tools

**Expected output:**
- If successful, you'll see: `added XXX packages`
- If `better-sqlite3` fails, you'll see an error about `node-gyp` or compilation

**Troubleshooting `better-sqlite3` installation:**

If you see errors like:
```
npm ERR! command failed
npm ERR! command sh -c prebuild-install || node-gyp rebuild --release
```

**Solutions:**
1. **Verify build tools are installed:**
   ```bash
   # Linux
   gcc --version
   make --version
   python3 --version
   
   # macOS
   xcode-select -p  # Should return a path
   
   # Windows
   # Check if Visual Studio Build Tools are installed
   ```

2. **Try rebuilding better-sqlite3:**
   ```bash
   npm rebuild better-sqlite3
   ```

3. **Use prebuilt binaries (if available):**
   ```bash
   npm install better-sqlite3 --build-from-source=false
   ```

---

### Step 4: Build the Application

```bash
npm run build
```

This will:
- Compile TypeScript to JavaScript
- Bundle the Electron main process
- Bundle the React renderer
- Copy HTML files

**Expected output:**
```
> secure-messenger-desktop@0.1.0 build
> tsc -b && node scripts/esbuild.js
```

You should see `dist/` folder created with:
- `dist/main/main.js` - Electron main process
- `dist/main/preload.js` - Preload script
- `dist/renderer/bundle.js` - React application
- `dist/renderer/index.html` - HTML entry point

---

### Step 5: Run the Application

```bash
npm start
```

This will:
1. Build the application (if not already built)
2. Launch Electron
3. Open the desktop window
4. Automatically seed the database on first run (200 chats, ~20,000 messages)

**First run:**
- The database file will be created at: `~/.config/secure-messenger-desktop/secure-messenger.sqlite` (Linux)
- Or: `~/Library/Application Support/secure-messenger-desktop/secure-messenger.sqlite` (macOS)
- Or: `%APPDATA%/secure-messenger-desktop/secure-messenger.sqlite` (Windows)

---

## Verification Checklist

After installation, verify everything works:

### ✅ Check Node.js:
```bash
node --version  # Should be v18 or higher
npm --version    # Should be v9 or higher
```

### ✅ Check Build Tools:
```bash
# Linux
gcc --version
python3 --version

# macOS
xcode-select -p
```

### ✅ Check Dependencies:
```bash
cd "/home/developer/Workplace/chat app"
ls node_modules/better-sqlite3/lib/  # Should contain compiled .node files
ls node_modules/electron/dist/      # Should contain Electron binaries
```

### ✅ Check Build Output:
```bash
ls dist/main/main.js      # Should exist
ls dist/renderer/bundle.js # Should exist
```

---

## Common Issues & Solutions

### Issue: "better-sqlite3 installation fails"

**Cause:** Missing build tools or incompatible Node.js version

**Solution:**
1. Install build tools (see Step 2)
2. Ensure Node.js is v18+
3. Try: `npm cache clean --force && npm install`

### Issue: "Electron failed to install correctly"

**Cause:** Electron binaries didn't download properly

**Solution:**
```bash
rm -rf node_modules/electron
npm install electron --force
```

### Issue: "Port 3499 already in use"

**Cause:** Another instance is running or another app is using the port

**Solution:**
- Close other instances
- Or modify `src/main/main.ts` line 38 to use a different port

### Issue: "Database locked" or SQLite errors

**Cause:** Multiple instances trying to access the same database

**Solution:**
- Close all instances
- Delete the database file and restart (it will be recreated)

### Issue: "Module not found" errors

**Cause:** Dependencies not installed or build failed

**Solution:**
```bash
rm -rf node_modules package-lock.json
npm install
npm run build
```

---

## System Requirements Summary

| Component | Requirement | Notes |
|-----------|-------------|-------|
| **Node.js** | v18+ | Required for running the app |
| **npm** | v9+ | Comes with Node.js |
| **Build Tools** | Platform-specific | Required only for installation |
| **SQLite** | ❌ Not needed | Bundled with better-sqlite3 |
| **Electron** | Auto-downloaded | Platform-specific binaries |
| **Disk Space** | ~500MB | For node_modules and Electron |

---

## Quick Start (All Steps Combined)

For a fresh system, run these commands in order:

```bash
# 1. Install Node.js (if not installed)
# See Step 1 above for your OS

# 2. Install build tools (Linux example)
sudo apt-get update
sudo apt-get install -y build-essential python3

# 3. Navigate to project
cd "/home/developer/Workplace/chat app"

# 4. Install dependencies
npm install

# 5. Build
npm run build

# 6. Run
npm start
```

---

## Development vs Production

- **Development:** Use `npm start` (rebuilds on each run)
- **Production:** Build once, then distribute the `dist/` folder with Electron

For production distribution, you'd typically use:
- `electron-builder` or `electron-forge` to create installers
- This is beyond the scope of this test assignment

---

## Need Help?

If you encounter issues:
1. Check the error message carefully
2. Verify all prerequisites are installed (Node.js, build tools)
3. Try `npm cache clean --force && npm install`
4. Check the Electron console (DevTools) for runtime errors
5. Verify the database file location and permissions
