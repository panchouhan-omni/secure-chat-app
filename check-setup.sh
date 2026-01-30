#!/bin/bash
# Quick setup verification script

echo "=== Secure Messenger Desktop - Setup Check ==="
echo ""

# Check Node.js
echo "1. Checking Node.js..."
if command -v node &> /dev/null; then
    NODE_VERSION=$(node --version)
    echo "   ✅ Node.js installed: $NODE_VERSION"
    
    # Check if version is 18+
    NODE_MAJOR=$(echo $NODE_VERSION | sed 's/v\([0-9]*\).*/\1/')
    if [ "$NODE_MAJOR" -ge 18 ]; then
        echo "   ✅ Version is 18+ (required)"
    else
        echo "   ⚠️  Version is below 18, upgrade recommended"
    fi
else
    echo "   ❌ Node.js NOT FOUND"
    echo "   Install from: https://nodejs.org/"
    exit 1
fi

# Check npm
echo ""
echo "2. Checking npm..."
if command -v npm &> /dev/null; then
    NPM_VERSION=$(npm --version)
    echo "   ✅ npm installed: $NPM_VERSION"
else
    echo "   ❌ npm NOT FOUND"
    exit 1
fi

# Check build tools
echo ""
echo "3. Checking build tools..."
BUILD_TOOLS_OK=true

if command -v gcc &> /dev/null || command -v g++ &> /dev/null; then
    echo "   ✅ C/C++ compiler found"
else
    echo "   ❌ C/C++ compiler NOT FOUND"
    echo "   Install: sudo apt-get install build-essential"
    BUILD_TOOLS_OK=false
fi

if command -v python3 &> /dev/null; then
    PYTHON_VERSION=$(python3 --version)
    echo "   ✅ Python3 found: $PYTHON_VERSION"
else
    echo "   ❌ Python3 NOT FOUND"
    echo "   Install: sudo apt-get install python3"
    BUILD_TOOLS_OK=false
fi

if command -v make &> /dev/null; then
    echo "   ✅ make found"
else
    echo "   ❌ make NOT FOUND"
    echo "   Install: sudo apt-get install build-essential"
    BUILD_TOOLS_OK=false
fi

# Check project dependencies
echo ""
echo "4. Checking project dependencies..."
if [ -d "node_modules" ]; then
    echo "   ✅ node_modules directory exists"
    
    if [ -d "node_modules/better-sqlite3" ]; then
        if find node_modules/better-sqlite3 -name "*.node" 2>/dev/null | grep -q .; then
            NATIVE_FILE=$(find node_modules/better-sqlite3 -name "*.node" 2>/dev/null | head -1)
            echo "   ✅ better-sqlite3 compiled successfully"
            echo "      Native module: $NATIVE_FILE"
        else
            echo "   ⚠️  better-sqlite3 installed but native module not compiled"
            if [ "$BUILD_TOOLS_OK" = true ]; then
                echo ""
                echo "   🔧 Attempting to rebuild better-sqlite3..."
                npm rebuild better-sqlite3 > /dev/null 2>&1
                if find node_modules/better-sqlite3 -name "*.node" 2>/dev/null | grep -q .; then
                    echo "   ✅ Successfully rebuilt better-sqlite3"
                else
                    echo "   ❌ Rebuild failed. Try manually: npm rebuild better-sqlite3"
                fi
            else
                echo "   Install build tools first, then run: npm rebuild better-sqlite3"
            fi
        fi
    else
        echo "   ❌ better-sqlite3 NOT INSTALLED"
        echo "   Run: npm install"
    fi
    
    if [ -d "node_modules/electron" ]; then
        if [ -f "node_modules/electron/dist/electron" ] || \
           [ -f "node_modules/electron/dist/electron.exe" ]; then
            echo "   ✅ Electron binaries found"
        else
            echo "   ⚠️  Electron installed but binaries may be missing"
            echo "   Try: npm install electron --force"
            echo "   Or: npx electron-rebuild"
        fi
    else
        echo "   ❌ Electron NOT INSTALLED"
        echo "   Run: npm install"
    fi
else
    echo "   ❌ node_modules NOT FOUND"
    echo "   Run: npm install"
fi

# Check build output
echo ""
echo "5. Checking build output..."
if [ -d "dist" ]; then
    if [ -f "dist/main/main.js" ]; then
        echo "   ✅ Main process built"
    else
        echo "   ⚠️  Main process not built"
        echo "   Run: npm run build"
    fi
    
    if [ -f "dist/renderer/bundle.js" ]; then
        echo "   ✅ Renderer bundle built"
    else
        echo "   ⚠️  Renderer bundle not built"
        echo "   Run: npm run build"
    fi
else
    echo "   ⚠️  dist directory not found"
    echo "   Run: npm run build"
fi

# Summary
echo ""
echo "=== Summary ==="
if [ "$BUILD_TOOLS_OK" = true ] && [ -d "node_modules" ] && [ -d "dist" ]; then
    echo "✅ Setup looks good! You can run: npm start"
else
    echo "⚠️  Some components are missing. Follow the steps above."
    echo ""
    echo "Quick fix commands:"
    echo "  # Install build tools (Linux):"
    echo "  sudo apt-get install build-essential python3"
    echo ""
    echo "  # Install dependencies:"
    echo "  npm install"
    echo ""
    echo "  # Build:"
    echo "  npm run build"
fi
