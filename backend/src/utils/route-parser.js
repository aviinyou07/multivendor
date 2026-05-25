const fs = require('fs');
const path = require('path');

// Recursive file scanner
function scanDirectory(dir, filter = () => true) {
  const results = [];
  const list = fs.readdirSync(dir);
  list.forEach((file) => {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat && stat.isDirectory()) {
      results.push(...scanDirectory(filePath, filter));
    } else if (filter(file)) {
      results.push(filePath);
    }
  });
  return results;
}

/**
 * Extracts and maps all system routes by combining static file parsing and dynamic routing verification.
 */
function parseAllRoutes() {
  const realModulesDir = path.join(__dirname, '../modules');
  
  // 1. Scan and parse route files statically
  const routeFiles = scanDirectory(realModulesDir, f => f.endsWith('.routes.js'));
  const routesInventory = [];

  routeFiles.forEach((file) => {
    const content = fs.readFileSync(file, 'utf8');
    const relativePath = path.relative(realModulesDir, file);
    const lines = content.split('\n');
    
    // Check if there is a router-level role restriction, e.g. router.use(auth, allowRoles('vendor'));
    let routerLevelRoles = [];
    const routerRoleMatch = content.match(/router\.use\s*\([^)]*?allowRoles\s*\(\s*['"]([^'"]+)['"]\s*\)[^)]*?\)/);
    if (routerRoleMatch) {
      routerLevelRoles.push(routerRoleMatch[1]);
    }

    lines.forEach((line, index) => {
      // Matches: router.get('/foo', ...), router.post('/bar', ...)
      const match = line.match(/router\.(get|post|put|delete|patch)\s*\(\s*['"]([^'"]+)['"]/i);
      if (match) {
        const method = match[1].toUpperCase();
        const routePath = match[2];
        const lineText = line.trim();
        
        let isSecured = content.includes('router.use(auth)') || lineText.includes('auth') || content.includes('auth.middleware');
        let roles = [...routerLevelRoles];
        
        // Find line-specific allowRoles, e.g. allowRoles('admin')
        const roleMatch = lineText.match(/allowRoles\s*\(\s*['"]([^'"]+)['"]\s*\)/);
        if (roleMatch) {
          roles = [roleMatch[1]];
        }
        
        routesInventory.push({
          file: relativePath,
          line: index + 1,
          method,
          path: routePath,
          isSecured,
          roles: Array.from(new Set(roles))
        });
      }
    });
  });

  // 2. Boot Express App and match dynamic route mappings
  console.log('[Route Parser] Booting Express application to check dynamic route maps...');
  const app = require('../app');
  const dynamicRoutes = [];

  function parseExpressStack(stack, prefix = '') {
    stack.forEach(layer => {
      if (layer.route) {
        // Direct route
        const fullPath = (prefix + layer.route.path).replace(/\/+/g, '/').replace(/\/$/, '');
        const methods = Object.keys(layer.route.methods).map(m => m.toUpperCase());
        
        methods.forEach(method => {
          dynamicRoutes.push({
            method,
            path: fullPath || '/'
          });
        });
      } else if (layer.name === 'router' && layer.handle && layer.handle.stack) {
        // Sub-router prefix resolution
        let routePrefix = prefix;
        if (layer.regexp) {
          const regStr = layer.regexp.toString();
          // Extract prefix string from express router regex pattern
          const prefixMatch = regStr.match(/^\/\^\\(.*?)\\\/?\(\?\:/);
          if (prefixMatch) {
            routePrefix += '/' + prefixMatch[1].replace(/\\/g, '');
          }
        }
        parseExpressStack(layer.handle.stack, routePrefix);
      }
    });
  }

  if (app._router && app._router.stack) {
    parseExpressStack(app._router.stack);
  }

  // Cross-reference static parsing with Express dynamic routes
  const compiledRegistry = [];

  routesInventory.forEach(staticRoute => {
    // Resolve absolute API path
    // Wishlist sits on '/api/wishlist', categories on '/api/categories', etc.
    let modulePrefix = '';
    const fileBase = staticRoute.file.split(path.sep)[0];
    
    // Custom mapping of prefixes from src/routes/index.js
    const prefixes = {
      auth: '/api/auth',
      cart: '/api/cart',
      orders: '/api/orders',
      vendors: '/api/vendor',
      admin: '/api/admin',
      ranking: '/api/admin/ranking',
      subscriptions: '/api/subscriptions',
      ads: '/api/ads',
      coupons: '/api/coupons',
      categories: '/api/categories',
      banners: '/api/banners',
      wishlist: '/api/wishlist',
      reviews: '/api/reviews',
      notifications: '/api/notifications',
      users: '/api/users',
      support: '/api/support',
    };
    
    modulePrefix = prefixes[fileBase] || '/api';
    const fullApiPath = (modulePrefix + staticRoute.path).replace(/\/+/g, '/').replace(/\/$/, '');
    
    // Check if verified at runtime by Express
    const isVerifiedAtRuntime = dynamicRoutes.some(
      dr => dr.method === staticRoute.method && 
            (dr.path === fullApiPath || dr.path === (fullApiPath || '/'))
    );

    compiledRegistry.push({
      ...staticRoute,
      fullApiPath: fullApiPath || '/',
      isVerifiedAtRuntime
    });
  });

  // Also include health check and webhook endpoints
  compiledRegistry.push({
    file: 'routes/index.js',
    line: 79,
    method: 'GET',
    path: '/health',
    fullApiPath: '/api/health',
    isSecured: false,
    roles: [],
    isVerifiedAtRuntime: true
  });
  
  compiledRegistry.push({
    file: 'app.js',
    line: 60,
    method: 'POST',
    path: '/api/webhooks/razorpay',
    fullApiPath: '/api/webhooks/razorpay',
    isSecured: false,
    roles: [],
    isVerifiedAtRuntime: true
  });

  return compiledRegistry;
}

if (require.main === module) {
  const routes = parseAllRoutes();
  const dir = path.join(__dirname, '../../postman');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir);
  
  fs.writeFileSync(
    path.join(dir, 'dynamic-route-matrix.json'),
    JSON.stringify(routes, null, 2),
    'utf8'
  );
  console.log(`[Route Parser] Successfully wrote dynamic matrix for ${routes.length} routes to postman/dynamic-route-matrix.json`);
}

module.exports = {
  parseAllRoutes
};
