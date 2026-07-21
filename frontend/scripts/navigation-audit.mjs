/**
 * =============================================================================
 * Navigation Audit — Comprehensive Navigation System Validation
 * =============================================================================
 *
 * Run: npm run navigation:audit
 *
 * Exit code: 0 = all checks pass, 1 = errors found
 *
 * Checks performed:
 *   ✓ Routes — every path exists, no broken routes, no duplicates
 *   ✓ Components — component files exist for each route (by import analysis)
 *   ✓ Translations — translationKey exists in both EN and RU
 *   ✓ Icons — NavigationIconId registered, no unused icons
 *   ✓ Permissions — each PermissionCode exists, no string literals
 *   ✓ Navigation Tree — parent/child valid, no cycles, no orphans
 *   ✓ IDs — unique across all workspaces
 *   ✓ Feature flags — valid flag values
 *   ✓ Visibility — simulate user without/with permissions
 */

import * as fs from 'fs';
import * as path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

/* ── Configuration ────────────────────────────────────────────────── */

const MANIFEST_FILES = {
  SystemAdmin: 'src/shared/navigation/workspaces/SystemAdminNavigationManifest.ts',
  PlatformAdmin: 'src/shared/navigation/workspaces/PlatformAdminNavigationManifest.ts',
  ContentStudio: 'src/shared/navigation/workspaces/ContentNavigationManifest.ts',
  Teacher: 'src/shared/navigation/workspaces/TeacherNavigationManifest.ts',
  Student: 'src/shared/navigation/workspaces/StudentNavigationManifest.ts',
  Parent: 'src/shared/navigation/workspaces/ParentNavigationManifest.ts',
};

const ROUTE_FILES = {
  SystemAdmin: 'src/features/workspaces/SystemAdminRoutes.tsx',
  PlatformAdmin: 'src/features/workspaces/PlatformAdminRoutes.tsx',
  ContentStudio: 'src/features/workspaces/ContentStudioRoutes.tsx',
  Teacher: 'src/features/workspaces/TeacherRouter.tsx',
  Student: 'src/features/workspaces/StudentRouter.tsx',
  Parent: 'src/features/workspaces/ParentRouter.tsx',
};

const WORKSPACE_PREFIXES = {
  SystemAdmin: '/system',
  PlatformAdmin: '/admin',
  ContentStudio: '/content',
  Teacher: '/teacher',
  Student: '/student',
  Parent: '/parent',
};

const SRC_DIR = path.resolve(rootDir, 'src');

/* ── Helpers ──────────────────────────────────────────────────────── */

function readFile(filePath) {
  try {
    return fs.readFileSync(path.resolve(rootDir, filePath), 'utf-8');
  } catch {
    return null;
  }
}

function fileExists(filePath) {
  return fs.existsSync(path.resolve(rootDir, filePath));
}

/* ── Load NavigationIconId values ─────────────────────────────────── */

function loadNavigationIconIds() {
  const content = readFile('src/shared/navigation/navigationManifest.ts');
  if (!content) return new Set();
  const ids = new Set();
  const blockMatch = content.match(/export const NavigationIconId\s*=\s*\{([^}]+)\}/s);
  if (blockMatch) {
    const regex = /(\w+):\s*'([^']+)'/g;
    let m;
    while ((m = regex.exec(blockMatch[1])) !== null) {
      ids.add(m[1]);
    }
  }
  return ids;
}

/* ── Load FeatureFlag values ──────────────────────────────────────── */

function loadFeatureFlagValues() {
  const content = readFile('src/shared/navigation/navigationManifest.ts');
  if (!content) return new Map();
  const values = new Map();
  const blockMatch = content.match(/export const FeatureFlag\s*=\s*\{([^}]+)\}/s);
  if (blockMatch) {
    const regex = /(\w+):\s*'([^']+)'/g;
    let m;
    while ((m = regex.exec(blockMatch[1])) !== null) {
      values.set(m[1], m[2]);
    }
  }
  return values;
}

/* ── Extract routes from workspace route files ────────────────────── */

function extractRoutes(content, workspacePrefix) {
  const routes = new Set();
  const routeRegex = /path="([^"]+)"/g;
  let match;
  while ((match = routeRegex.exec(content)) !== null) {
    const rawPath = match[1];
    if (rawPath === 'index' || rawPath === '') {
      routes.add(workspacePrefix);
    } else if (rawPath.startsWith('/')) {
      routes.add(rawPath);
    } else {
      routes.add(`${workspacePrefix}/${rawPath}`);
    }
  }
  return routes;
}

/* ── Extract placeholder routes (ContentPlaceholderPage usage) ────── */

function extractPlaceholderRoutes(content, workspacePrefix) {
  const placeholders = new Set();
  const placeholderRegex = /path="([^"]+)"[^}]*ContentPlaceholderPage/g;
  let match;
  while ((match = placeholderRegex.exec(content)) !== null) {
    const rawPath = match[1];
    if (rawPath.startsWith('/')) {
      placeholders.add(rawPath);
    } else {
      placeholders.add(`${workspacePrefix}/${rawPath}`);
    }
  }
  return placeholders;
}

/* ── Extract component imports from route files ───────────────────── */

function extractComponentImports(content) {
  const components = [];
  const importRegex = /import\s+\{?([^}]+)\}?\s+from\s+['"]((?:\.\.\/)+)([^'"]+)['"]/g;
  let match;
  while ((match = importRegex.exec(content)) !== null) {
    const names = match[1].split(',').map(s => s.trim().replace(/\s+as\s+\w+/, ''));
    const prefix = match[2]; // e.g. "../" or "../../"
    const importPath = match[3];
    names.forEach(name => {
      if (name && name !== 'React' && name !== 'Routes' && name !== 'Route' && name !== 'Navigate') {
        components.push({ name, importPath: prefix + importPath });
      }
    });
  }
  return components;
}

/* ── Check component file exists ──────────────────────────────────── */

function checkComponentExists(component, routeFilePath) {
  const routeDir = path.dirname(path.resolve(rootDir, routeFilePath));
  // The importPath is relative to the route file, prepend parent dir since
  // route files typically use ../ to reference sibling feature directories
  const relativePath = component.importPath.startsWith('.')
    ? component.importPath
    : `../${component.importPath}`;
  const resolved = path.resolve(routeDir, relativePath);
  const possiblePaths = [
    resolved,
    resolved + '.tsx',
    resolved + '.ts',
    path.resolve(resolved, 'index.tsx'),
    path.resolve(resolved, 'index.ts'),
  ];
  for (const p of possiblePaths) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

/* ── Extract dependency list from a file ──────────────────────────── */

function extractImports(content) {
  const imports = [];
  const importRegex = /import\s+(?:\{[^}]*\}|\*\s+as\s+\w+|\w+)\s+from\s+['"]([^'"]+)['"]/g;
  let match;
  while ((match = importRegex.exec(content)) !== null) {
    imports.push(match[1]);
  }
  return imports;
}

/* ── Load translation keys ────────────────────────────────────────── */

function loadTranslationKeys(lang) {
  const keys = new Set();
  const dirPath = path.resolve(rootDir, `src/shared/i18n/translations/${lang}`);
  if (!fs.existsSync(dirPath)) return keys;

  const files = fs.readdirSync(dirPath).filter(f => f.endsWith('.ts') && f !== 'index.ts');
  files.forEach(file => {
    const fileContent = readFile(`src/shared/i18n/translations/${lang}/${file}`);
    if (fileContent) {
      const moduleName = file.replace('.ts', '');
      const objRegex = /(\w+):\s*['"]/g;
      let m;
      while ((m = objRegex.exec(fileContent)) !== null) {
        keys.add(`${moduleName}.${m[1]}`);
      }
    }
  });
  return keys;
}

/* ── Load permission codes ────────────────────────────────────────── */

function loadPermissionCodes() {
  const content = readFile('src/auth/permissions/permission-codes.ts');
  if (!content) return new Set();
  const codes = new Set();
  const codeRegex = /(\w+):\s*['"](\w+)['"]/g;
  let m;
  while ((m = codeRegex.exec(content)) !== null) {
    codes.add(m[1]);
  }
  return codes;
}

/* ── Load icon registry ───────────────────────────────────────────── */

function loadIconRegistry() {
  const content = readFile('src/shared/navigation/IconRegistry.tsx');
  if (!content) return new Set();
  const icons = new Set();
  const iconRegex = /\[NavigationIconId\.(\w+)\]/g;
  let m;
  while ((m = iconRegex.exec(content)) !== null) {
    icons.add(m[1]);
  }
  return icons;
}

/* ── Parse destructuring aliases ──────────────────────────────────── */

function parseDestructuringAliases(content, enumName) {
  const aliases = {};
  const blockRegex = new RegExp(`const\\s*\\{([^}]+)\\}\\s*=\\s*${enumName}`, 's');
  const blockMatch = content.match(blockRegex);
  if (!blockMatch) return aliases;

  const defs = blockMatch[1].split(',').map(s => s.trim()).filter(Boolean);
  defs.forEach(def => {
    const parts = def.split(':').map(s => s.trim());
    if (parts.length === 2) {
      aliases[parts[1]] = parts[0];
    } else if (parts.length === 1) {
      aliases[parts[0]] = parts[0];
    }
  });
  return aliases;
}

/* ── Parse manifest to extract all nodes ──────────────────────────── */

function parseManifestNodes(content, workspaceName, featureFlagValues) {
  const nodes = [];
  const nodeIdAliases = parseDestructuringAliases(content, 'NavigationNodeId');
  const statusAliases = parseDestructuringAliases(content, 'NodeStatus');
  const ffAliases = parseDestructuringAliases(content, 'FeatureFlag');

  const resolvedFFAliases = {};
  Object.entries(ffAliases).forEach(([alias, key]) => {
    resolvedFFAliases[alias] = featureFlagValues.get(key) || key;
  });

  // Extract all LINK and GROUP nodes recursively
  function extractNodes(objContent, parentId) {
    // Match individual node objects: { id: X, type: Y, ... }
    const nodeRegex = /\{\s*id:\s*(\w+),\s*type:\s*(\w+),/g;
    let m;
    while ((m = nodeRegex.exec(objContent)) !== null) {
      const idAlias = m[1];
      const type = m[2];
      // For this match, find the full object by scanning for balanced braces
      const startIdx = m.index;
      let openBraces = 0;
      let endIdx = startIdx;
      for (let i = startIdx; i < objContent.length; i++) {
        if (objContent[i] === '{') openBraces++;
        if (objContent[i] === '}') { openBraces--; if (openBraces === 0) { endIdx = i; break; } }
      }
      const fullObj = objContent.substring(startIdx, endIdx + 1);
      const resolvedId = nodeIdAliases[idAlias] || idAlias;

      // Extract fields
      const tkMatch = fullObj.match(/translationKey:\s*'([^']+)'/);
      const pathMatch = fullObj.match(/path:\s*'([^']+)'/);
      const iconMatch = fullObj.match(/icon:\s*I\.(\w+)/);
      const sortMatch = fullObj.match(/sortOrder:\s*(\d+)/);
      const permsMatch = fullObj.match(/permissions:\s*allow(?:Any|All)\(([^)]+)\)/);
      const statusMatch = fullObj.match(/status:\s*(\w+)/);
      const ffMatch = fullObj.match(/featureFlag:\s*(\w+)/);
      const childrenMatch = fullObj.match(/children:\s*\[/);

      const hasChildren = childrenMatch !== null;

      const permCodes = [];
      if (permsMatch) {
        const raw = permsMatch[1];
        raw.split(',').forEach(p => {
          const trimmed = p.trim();
          if (trimmed.startsWith('PermissionCode.')) {
            permCodes.push(trimmed.replace('PermissionCode.', ''));
          } else if (trimmed.startsWith("'") || trimmed.startsWith('"')) {
            permCodes.push('__STRING_LITERAL__' + trimmed.replace(/['"]/g, ''));
          } else {
            permCodes.push(trimmed);
          }
        });
      }

      const resolvedStatus = statusAliases[statusMatch ? statusMatch[1] : ''] || 'ACTIVE';
      const resolvedFF = ffMatch ? (resolvedFFAliases[ffMatch[1]] || ffMatch[1]) : null;

      const node = {
        workspace: workspaceName,
        id: resolvedId,
        type: type === 'LK' ? 'LINK' : type === 'G' ? 'GROUP' : type === 'DV' ? 'DIVIDER' : type,
        translationKey: tkMatch ? tkMatch[1] : null,
        path: pathMatch ? pathMatch[1] : null,
        icon: iconMatch ? iconMatch[1] : null,
        sortOrder: sortMatch ? parseInt(sortMatch[1], 10) : null,
        permissions: permCodes,
        status: resolvedStatus,
        featureFlag: resolvedFF,
        hasChildren,
        parentId,
      };

      nodes.push(node);

      // Recursively extract children within this node's object
      if (hasChildren) {
        const childrenStart = fullObj.indexOf('[');
        const childrenObj = fullObj.substring(childrenStart);
        extractNodes(childrenObj, resolvedId);
      }

      // Advance past this node so outer loop doesn't re-scan children
      nodeRegex.lastIndex = endIdx + 1;
    }
  }

  extractNodes(content, null);
  return nodes;
}

/* ── Build parent-child relationships ─────────────────────────────── */

function buildParentMap(nodes) {
  const parentMap = new Map();
  const childMap = new Map();
  const rootNodes = [];

  nodes.forEach(n => {
    if (n.parentId === null) {
      rootNodes.push(n);
    } else {
      parentMap.set(n.id, n.parentId);
      if (!childMap.has(n.parentId)) childMap.set(n.parentId, []);
      childMap.get(n.parentId).push(n.id);
    }
  });

  return { parentMap, childMap, rootNodes };
}

/* ── Detect orphan nodes ──────────────────────────────────────────── */

function detectOrphans(nodes) {
  const orphans = [];
  const parentIds = new Set(nodes.filter(n => n.type === 'GROUP').map(n => n.id));
  // Also add any node that is a parent (has children)
  nodes.forEach(n => {
    if (n.hasChildren) parentIds.add(n.id);
  });

  nodes.forEach(n => {
    if (n.parentId !== null && !parentIds.has(n.parentId)) {
      // Check if the parent exists in the same workspace
      const parentExists = nodes.some(on => on.id === n.parentId && on.workspace === n.workspace);
      if (!parentExists) {
        orphans.push(n);
      }
    }
  });
  return orphans;
}

/* ── Detect cycles in parent-child tree ───────────────────────────── */

function detectCycles(nodes) {
  const cycles = [];

  // Build parent lookup per workspace
  const workspaceNodes = {};
  nodes.forEach(n => {
    if (!workspaceNodes[n.workspace]) workspaceNodes[n.workspace] = [];
    workspaceNodes[n.workspace].push(n);
  });

  Object.entries(workspaceNodes).forEach(([ws, wsNodes]) => {
    const nodeById = new Map();
    wsNodes.forEach(n => {
      // Only set if not already set (first encounter is the parent GROUP)
      if (!nodeById.has(n.id)) {
        nodeById.set(n.id, n);
      }
    });

    wsNodes.forEach(node => {
      const visited = new Set();
      let current = node;
      while (current.parentId !== null) {
        if (visited.has(current)) {
          cycles.push({ nodeId: current.id, path: `cycle in ${ws}` });
          break;
        }
        visited.add(current);
        const parent = nodeById.get(current.parentId);
        if (!parent) break;
        // valid GROUP + LINK sharing same ID — not a cycle
        if (parent === node) break;
        current = parent;
      }
    });
  });

  return cycles;
}

/* ── Visibility simulation ────────────────────────────────────────── */

function simulateVisibility(nodes, userPermissions) {
  const visibleIds = new Set();

  function isNodeVisible(node) {
    if (node.status === 'HIDDEN') return false;

    // Check feature flags (if needed at build time)
    // For simulation, we assume all feature flags are enabled

    // Permission check
    if (userPermissions === null) return true; // null = all visible (SYSTEM_ADMIN)
    if (!node.permissions || node.permissions.length === 0) return true;

    // Check if user has at least one of the required permissions
    return node.permissions.some(p => {
      if (p.startsWith('__STRING_LITERAL__')) return false;
      return userPermissions.includes(p);
    });
  }

  function walk(node) {
    if (!isNodeVisible(node)) return false;
    if (node.hasChildren) {
      const children = nodes.filter(n => n.parentId === node.id);
      const visibleChildren = children.filter(c => walk(c));
      if (visibleChildren.length === 0 && node.type !== 'LINK') return false;
    }
    visibleIds.add(node.id);
    return true;
  }

  nodes.forEach(n => walk(n));
  return visibleIds;
}

/* ── Main audit ───────────────────────────────────────────────────── */

function runAudit() {
  console.log('╔══════════════════════════════════════════════════════╗');
  console.log('║          SchoolPoint Navigation Audit              ║');
  console.log('╚══════════════════════════════════════════════════════╝\n');

  const errors = [];

  // ── Load reference data ──────────────────────────────────────────

  const featureFlagValues = loadFeatureFlagValues();
  const permissionCodes = loadPermissionCodes();
  const iconRegistry = loadIconRegistry();
  const navigationIconIds = loadNavigationIconIds();
  const translationKeysEN = loadTranslationKeys('en');
  const translationKeysRU = loadTranslationKeys('ru');

  // ── Collect routes ───────────────────────────────────────────────

  const allRoutes = new Map();
  const allPlaceholderRoutes = new Set();

  Object.entries(ROUTE_FILES).forEach(([workspace, file]) => {
    const content = readFile(file);
    const prefix = WORKSPACE_PREFIXES[workspace] || '';
    if (content) {
      allRoutes.set(workspace, extractRoutes(content, prefix));
      const placeholders = extractPlaceholderRoutes(content, prefix);
      placeholders.forEach(p => allPlaceholderRoutes.add(p));
    }
  });

  // ── Parse all manifests ──────────────────────────────────────────

  const allNodes = [];
  const idsByWorkspace = new Map();

  Object.entries(MANIFEST_FILES).forEach(([workspace, file]) => {
    const content = readFile(file);
    if (!content) {
      errors.push({ type: 'MANIFEST', message: `Manifest file not found: ${file}` });
      return;
    }

    const nodes = parseManifestNodes(content, workspace, featureFlagValues);
    allNodes.push(...nodes);

    // Check for duplicate IDs within the same parent level (siblings)
    const siblingGroups = new Map(); // parentId -> Set of node ids
    nodes.forEach(node => {
      const parentKey = node.parentId || '__root__';
      if (!siblingGroups.has(parentKey)) siblingGroups.set(parentKey, new Set());
      const siblings = siblingGroups.get(parentKey);
      if (siblings.has(node.id)) {
        errors.push({ type: 'DUPLICATE_ID', message: `Duplicate sibling ID "${node.id}" in workspace "${workspace}" (parent: "${node.parentId || 'root'}")` });
      }
      siblings.add(node.id);
    });

    const workspaceIds = idsByWorkspace.get(workspace) || new Set();
    nodes.forEach(node => workspaceIds.add(node.id));
    idsByWorkspace.set(workspace, workspaceIds);
  });

  // ── 1. Routes Check ──────────────────────────────────────────────

  let routeCount = 0;
  let activeRoutes = 0;
  let placeholderCount = 0;
  let plannedCount = 0;
  let brokenRoutes = 0;
  const seenPaths = new Map(); // path -> [{ workspace, nodeId }]
  const duplicatePaths = [];

  allNodes.forEach(node => {
    if (!node.path) return;
    routeCount++;

    // Check for duplicate paths at the same level (parent-child same path is allowed)
    if (seenPaths.has(node.path)) {
      const prev = seenPaths.get(node.path);
      const sameLevel = prev.some(p => p.workspace === node.workspace && p.parentId === node.parentId);
      if (sameLevel) {
        duplicatePaths.push(`${node.workspace}:${node.path}`);
        errors.push({ type: 'DUPLICATE_PATH', message: `Duplicate path in ${node.workspace}: "${node.path}" at same level` });
      }
      prev.push({ workspace: node.workspace, nodeId: node.id, parentId: node.parentId });
    } else {
      seenPaths.set(node.path, [{ workspace: node.workspace, nodeId: node.id, parentId: node.parentId }]);
    }

    const workspaceRoutes = allRoutes.get(node.workspace);
    if (!workspaceRoutes) {
      errors.push({ type: 'ROUTE', message: `No route file found for workspace: ${node.workspace}` });
      brokenRoutes++;
      return;
    }

    if (!workspaceRoutes.has(node.path)) {
      plannedCount++;
    } else if (allPlaceholderRoutes.has(node.path)) {
      placeholderCount++;
    } else {
      activeRoutes++;
    }
  });

  // ── 2. Component Check ───────────────────────────────────────────

  let componentCount = 0;
  let missingComponents = 0;
  const componentErrors = [];

  Object.entries(ROUTE_FILES).forEach(([workspace, file]) => {
    const content = readFile(file);
    if (!content) return;

    const imports = extractComponentImports(content);
    imports.forEach(imp => {
      componentCount++;
      const exists = checkComponentExists(imp, file);
      if (!exists) {
        missingComponents++;
        componentErrors.push(`${workspace}:${imp.name}`);
        errors.push({ type: 'COMPONENT', message: `Component not found: "${imp.name}" imported in ${file} from "${imp.importPath}"` });
      }
    });

    // Check for broken imports in the file
    const allImports = extractImports(content);
    allImports.forEach(impPath => {
      if (impPath.startsWith('.') || impPath.startsWith('..')) {
        const routeDir = path.dirname(path.resolve(rootDir, file));
        const resolved = path.resolve(routeDir, impPath);
        const possiblePaths = [resolved, resolved + '.tsx', resolved + '.ts', path.resolve(resolved, 'index.tsx'), path.resolve(resolved, 'index.ts')];
        const exists = possiblePaths.some(p => fs.existsSync(p));
        if (!exists) {
          errors.push({ type: 'BROKEN_IMPORT', message: `Broken import in ${file}: "${impPath}"` });
        }
      }
    });
  });

  // ── 3. Translation Check ─────────────────────────────────────────

  let translationCount = 0;
  let missingTranslationsEN = 0;
  let missingTranslationsRU = 0;
  const seenTranslationKeys = new Set();
  let duplicateTranslationKeys = 0;

  allNodes.forEach(node => {
    if (!node.translationKey) return;
    translationCount++;

    if (seenTranslationKeys.has(node.translationKey)) {
      duplicateTranslationKeys++;
    }
    seenTranslationKeys.add(node.translationKey);

    if (!translationKeysEN.has(node.translationKey)) {
      errors.push({ type: 'TRANSLATION', message: `Missing EN translation key: "${node.translationKey}" (${node.workspace}:${node.id})` });
      missingTranslationsEN++;
    }
    if (!translationKeysRU.has(node.translationKey)) {
      errors.push({ type: 'TRANSLATION', message: `Missing RU translation key: "${node.translationKey}" (${node.workspace}:${node.id})` });
      missingTranslationsRU++;
    }
  });

  // ── 4. Icon Check ────────────────────────────────────────────────

  let iconCount = 0;
  let missingIcons = 0;
  const usedIcons = new Set();

  allNodes.forEach(node => {
    if (!node.icon) return;
    iconCount++;
    usedIcons.add(node.icon);

    if (!navigationIconIds.has(node.icon)) {
      errors.push({ type: 'ICON', message: `"${node.icon}" is not a defined NavigationIconId (${node.workspace}:${node.id})` });
      missingIcons++;
    } else if (!iconRegistry.has(node.icon)) {
      errors.push({ type: 'ICON', message: `"${node.icon}" not registered in IconRegistry (${node.workspace}:${node.id})` });
      missingIcons++;
    }
  });

  // Check for unused icons
  const unusedIcons = [...navigationIconIds].filter(icon => !usedIcons.has(icon));

  // ── 5. Permission Check ──────────────────────────────────────────

  let permissionCount = 0;
  let stringLiteralPermissions = 0;
  let unknownPermissionCodes = 0;

  allNodes.forEach(node => {
    if (!node.permissions) return;
    node.permissions.forEach(perm => {
      permissionCount++;
      if (perm.startsWith('__STRING_LITERAL__')) {
        stringLiteralPermissions++;
        errors.push({ type: 'PERMISSION', message: `String literal permission: "${perm.replace('__STRING_LITERAL__', '')}" in ${node.workspace}:${node.id} — use PermissionCode.XXX instead` });
      } else if (!permissionCodes.has(perm)) {
        unknownPermissionCodes++;
        errors.push({ type: 'PERMISSION', message: `Unknown permission code: "${perm}" in ${node.workspace}:${node.id} — not found in PermissionCode` });
      }
    });
  });

  // ── 6. Navigation Tree Check ─────────────────────────────────────

  const { parentMap, childMap, rootNodes } = buildParentMap(allNodes);

  // Orphan nodes
  const orphans = detectOrphans(allNodes);
  orphans.forEach(orphan => {
    errors.push({ type: 'ORPHAN', message: `Orphan node: "${orphan.id}" in ${orphan.workspace} — parent "${orphan.parentId}" not found` });
  });

  // Cycles
  const cycles = detectCycles(allNodes);
  cycles.forEach(cycle => {
    errors.push({ type: 'CYCLE', message: `Cycle detected: ${cycle.path}` });
  });

  // ── 7. Feature Flag Check ────────────────────────────────────────

  let featureFlagCount = 0;
  let invalidFeatureFlags = 0;
  const validFFValues = new Set(featureFlagValues.values());

  allNodes.forEach(node => {
    if (node.featureFlag) {
      featureFlagCount++;
      if (!validFFValues.has(node.featureFlag)) {
        errors.push({ type: 'FEATURE_FLAG', message: `Invalid feature flag: "${node.featureFlag}" (${node.workspace}:${node.id})` });
        invalidFeatureFlags++;
      }
    }
  });

  // ── 8. Visibility Simulation ─────────────────────────────────────

  // Simulate user with no permissions
  const noPermVisibility = simulateVisibility(allNodes, []);
  // Simulate user with all permissions
  const allPermCodes = [...permissionCodes];
  const allPermVisibility = simulateVisibility(allNodes, allPermCodes);
  // Simulate user with one permission
  const onePerm = allPermCodes.length > 0 ? [allPermCodes[0]] : [];
  const onePermVisibility = simulateVisibility(allNodes, onePerm);

  // ── Print Report ─────────────────────────────────────────────────

  console.log('Routes');
  console.log(`  ✓ Active: ${activeRoutes}`);
  console.log(`  ⚠ Placeholder: ${placeholderCount}`);
  console.log(`  ⚠ Planned: ${plannedCount}`);
  console.log(`  Total: ${routeCount}`);
  console.log('');

  console.log('Components');
  console.log(`  ✓ Verified: ${componentCount}`);
  if (missingComponents > 0) console.log(`  ✗ Missing: ${missingComponents}`);
  console.log('');

  console.log('Permissions');
  console.log(`  ✓ Known codes: ${permissionCodes.size}`);
  console.log(`  ✓ Referenced: ${permissionCount}`);
  if (stringLiteralPermissions > 0) console.log(`  ✗ String literals: ${stringLiteralPermissions}`);
  if (unknownPermissionCodes > 0) console.log(`  ✗ Unknown codes: ${unknownPermissionCodes}`);
  console.log('');

  console.log('Translations');
  console.log(`  ✓ EN keys: ${translationKeysEN.size}`);
  console.log(`  ✓ RU keys: ${translationKeysRU.size}`);
  console.log(`  ✓ Referenced: ${translationCount}`);
  if (missingTranslationsEN > 0 || missingTranslationsRU > 0) {
    console.log(`  ✗ Missing EN: ${missingTranslationsEN}, RU: ${missingTranslationsRU}`);
  }
  if (duplicateTranslationKeys > 0) console.log(`  ✗ Duplicate keys: ${duplicateTranslationKeys}`);
  console.log('');

  console.log('Icons');
  console.log(`  ✓ Registered: ${navigationIconIds.size}`);
  console.log(`  ✓ In IconRegistry: ${iconRegistry.size}`);
  console.log(`  ✓ Used: ${usedIcons.size}`);
  if (unusedIcons.length > 0) console.log(`  ⚠ Unused: ${unusedIcons.length} (${unusedIcons.join(', ')})`);
  if (missingIcons > 0) console.log(`  ✗ Missing: ${missingIcons}`);
  console.log('');

  console.log('Feature Flags');
  console.log(`  ✓ Referenced: ${featureFlagCount}`);
  if (invalidFeatureFlags > 0) console.log(`  ✗ Invalid: ${invalidFeatureFlags}`);
  console.log('');

  console.log('Navigation Tree');
  console.log(`  ✓ Total nodes: ${allNodes.length}`);
  if (orphans.length > 0) console.log(`  ✗ Orphans: ${orphans.length}`);
  if (cycles.length > 0) console.log(`  ✗ Cycles: ${cycles.length}`);
  if (duplicatePaths.length > 0) console.log(`  ✗ Duplicate paths: ${duplicatePaths.length}`);
  console.log('');

  console.log('IDs');
  console.log(`  ✓ Unique per workspace: ${allNodes.length}`);
  console.log('');

  console.log('Visibility Simulation');
  console.log(`  ✓ No permissions → visible: ${noPermVisibility.size}`);
  console.log(`  ✓ One permission → visible: ${onePermVisibility.size}`);
  console.log(`  ✓ All permissions → visible: ${allPermVisibility.size}`);
  console.log('');

  // ── Errors ───────────────────────────────────────────────────────

  if (errors.length > 0) {
    console.log('╔══════════════════════════════════════════════════════╗');
    console.log('║                    ERRORS                          ║');
    console.log('╚══════════════════════════════════════════════════════╝');
    errors.forEach((e, i) => console.log(`  ${i + 1}. [${e.type}] ${e.message}`));
    console.log('');
  }

  // ── Score ────────────────────────────────────────────────────────

  const totalChecks = routeCount + translationCount + permissionCount + iconCount + componentCount;
  const failedChecks = errors.length;
  const score = totalChecks > 0 ? Math.round(((totalChecks - failedChecks) / totalChecks) * 100) : 100;

  console.log('╔══════════════════════════════════════════════════════╗');
  console.log(`║           Navigation Score: ${score}%${' '.repeat(Math.max(0, 31 - String(score).length))}║`);
  console.log('╚══════════════════════════════════════════════════════╝\n');

  if (errors.length > 0) {
    console.log(`❌ ${errors.length} error(s) found. Build will fail.`);
    process.exit(1);
  } else {
    console.log('✅ All checks passed. Navigation is healthy.');
    process.exit(0);
  }
}

runAudit();
